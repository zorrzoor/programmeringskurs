// HTTP handler: the JSON API for names and progress, plus the static files of the course.
// No dependencies. Requests are logged as one JSON line without names (they are personal).
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import {
  DEFAULT_BACKUP_KEEP,
  DEFAULT_MAX_DB_MB,
  DEFAULT_MAX_EXERCISES_PER_NAME,
  DEFAULT_MAX_NAMES,
  DEFAULT_PORT,
  DEFAULT_WRITES_PER_MINUTE,
  type Config,
} from "./config.ts";
import type { Store } from "./db.ts";
import { nextReset } from "./rensning.ts";
import { cleanAccessCode, cleanCode, cleanId, cleanName, cleanTime, hashCode, MAX_BODY_BYTES, newCode } from "./validate.ts";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".zip": "application/zip",
  ".csv": "text/csv; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

// Pyodide needs WebAssembly compilation ('wasm-unsafe-eval') and a worker; nothing else leaves the origin. No 'unsafe-inline'
// (#250): CodeMirror's <style> tags carry a nonce, fresh in every page (see NONCE_PLACEHOLDER). The browser tests fail on
// any CSP violation (tests/browser/csp.ts).
const csp = (styleSrc: string) =>
  `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src ${styleSrc}; img-src 'self' data:; ` +
  "worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

// A page containing this gets it replaced by a random nonce, which its CSP then allows for <style> tags (web/index.html).
export const NONCE_PLACEHOLDER = "__CSP_NONCE__";

const SECURITY_HEADERS = {
  "content-security-policy": csp("'self'"),
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin",
  // With COOP this makes the page cross-origin isolated: SharedArrayBuffer (input() in the Python worker) needs it.
  "cross-origin-embedder-policy": "require-corp",
};

// security.txt (RFC 9116, #248): where to report a vulnerability, the same place as SECURITY.md. Expires must be less than a
// year ahead; a test fails a month before it runs out, so it is renewed in time.
export const SECURITY_TXT = [
  "Contact: https://github.com/zorrzoor/programmeringskurs/security/advisories/new",
  "Policy: https://github.com/zorrzoor/programmeringskurs/blob/main/SECURITY.md",
  "Expires: 2027-11-30T23:00:00.000Z",
  "Preferred-Languages: sv, en",
  "Canonical: https://kursen.feuerliden.se/.well-known/security.txt",
  "Canonical: https://kurs.feuerliden.se/.well-known/security.txt",
  "",
].join("\n");

export interface Options {
  store: Store;
  webDir: string;
  /** Mode and limits of this instance. Defaults: the private mode with the original limits. */
  config?: Partial<Config>;
  /** Writes per minute, all clients together (there is one pod behind one proxy address). Overrides config. */
  writesPerMinute?: number;
  log?: (line: string) => void;
  now?: () => number;
}

class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const bad = (code: string, message: string) => new HttpError(422, code, message);

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "for-stort", "Anropet är för stort.");
    chunks.push(chunk as Buffer);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    if (value !== null && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // fall through
  }
  throw new HttpError(400, "ogiltig-json", "Anropet var inte giltig JSON.");
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw bad("ogiltigt-namn", "Namnet gick inte att läsa.");
  }
}

export function createHandler(opts: Options): (req: IncomingMessage, res: ServerResponse) => void {
  const { store, webDir } = opts;
  const config: Config = {
    lage: "privat",
    maxNames: DEFAULT_MAX_NAMES,
    writesPerMinute: DEFAULT_WRITES_PER_MINUTE,
    writesPerMinutePerClient: 0,
    newNamesPerIpPerDay: 0,
    newNamesPerHour: 0,
    unusedNameHours: 0,
    namesClosed: false,
    maxExercisesPerName: DEFAULT_MAX_EXERCISES_PER_NAME,
    maxDbBytes: DEFAULT_MAX_DB_MB * 1024 * 1024,
    port: DEFAULT_PORT,
    backupDir: "",
    backupKeep: DEFAULT_BACKUP_KEEP,
    resetEveryMonths: 0,
    ...opts.config,
  };
  const limit = opts.writesPerMinute ?? config.writesPerMinute;
  const now = opts.now ?? Date.now;
  const log = opts.log ?? ((line: string) => console.log(line));
  let windowStart = now();
  let writes = 0;
  const writesByClient = new Map<string, number>(); // this minute only; never larger than the total limit
  let clientRefused = false;

  // Limits per client (public instance): new names, and writes per minute. Only in memory, reset by a restart. The address is never stored or logged: it is
  // hashed with a salt that exists only in this process. CF-Connecting-IP is set by Cloudflare (all traffic comes through the
  // tunnel); anyone who reaches Traefik directly could fake it, which the hourly total still covers.
  const salt = randomBytes(16);
  const DAY = 24 * 3600_000;
  const HOUR = 3600_000;
  const perClient = new Map<string, number[]>();
  let created: number[] = [];
  const recent = (times: number[], span: number) => times.filter((t) => now() - t < span);
  const clientKey = (req: IncomingMessage): string => {
    const header = req.headers["cf-connecting-ip"];
    const address = (Array.isArray(header) ? header[0] : header) ?? req.socket.remoteAddress ?? "";
    return createHash("sha256").update(salt).update(address).digest("base64url").slice(0, 16);
  };
  // Database size (#195): a warning in the log at 80 % of the limit (once until it drops below again), and new data refused at
  // the limit. 507 is a server-side condition: the client keeps the work and tries again later.
  let sizeWarned = false;
  const checkSpace = (): void => {
    const size = store.sizeBytes();
    if (size >= config.maxDbBytes * 0.8 && !sizeWarned) {
      sizeWarned = true;
      log(JSON.stringify({ level: "warn", handelse: "databasstorlek", byte: size, grans: config.maxDbBytes }));
    } else if (size < config.maxDbBytes * 0.8) {
      sizeWarned = false;
    }
    if (size >= config.maxDbBytes) {
      throw new HttpError(507, "fullt", "Servern har inte plats för mer just nu. Det du skrivit finns kvar i webbläsaren.");
    }
  };
  const refuse = (reason: string): void => log(JSON.stringify({ level: "warn", handelse: "namngrans", orsak: reason }));
  function checkNewName(req: IncomingMessage): string {
    if (config.namesClosed) {
      refuse("stangt");
      throw new HttpError(503, "namn-stangda", "Det går inte att skapa nya namn just nu. Försök igen senare.");
    }
    const key = clientKey(req);
    created = recent(created, HOUR);
    const mine = recent(perClient.get(key) ?? [], DAY);
    if (config.newNamesPerHour > 0 && created.length >= config.newNamesPerHour) {
      refuse("timme");
      throw new HttpError(429, "for-manga-nya-namn", "Många nya namn skapas just nu. Försök igen om en stund.");
    }
    if (config.newNamesPerIpPerDay > 0 && mine.length >= config.newNamesPerIpPerDay) {
      refuse("ip");
      throw new HttpError(429, "for-manga-nya-namn", "Du har skapat många namn i dag. Försök igen i morgon, eller använd ett av dina befintliga namn.");
    }
    return key;
  }
  function countNewName(key: string): void {
    created.push(now());
    perClient.set(key, [...recent(perClient.get(key) ?? [], DAY), now()]);
    if (perClient.size > 20_000) for (const [k, v] of perClient) if (recent(v, DAY).length === 0) perClient.delete(k);
  }

  function json(res: ServerResponse, status: number, body?: unknown): void {
    const data = body === undefined ? "" : JSON.stringify(body);
    res.writeHead(status, { ...SECURITY_HEADERS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(data);
  }

  function allowWrite(req: IncomingMessage): boolean {
    if (now() - windowStart >= 60_000) {
      windowStart = now();
      writes = 0;
      writesByClient.clear();
      clientRefused = false;
    }
    if (writes >= limit) return false;
    if (config.writesPerMinutePerClient > 0) {
      const key = clientKey(req);
      const mine = writesByClient.get(key) ?? 0;
      // Refused before it counts towards the total: otherwise one client could still use it all up (#259).
      if (mine >= config.writesPerMinutePerClient) {
        if (!clientRefused) log(JSON.stringify({ level: "warn", handelse: "skrivgrans", orsak: "klient" })); // once a minute
        clientRefused = true;
        return false;
      }
      writesByClient.set(key, mine + 1);
    }
    writes += 1;
    return true;
  }

  async function api(req: IncomingMessage, res: ServerResponse, path: string[]): Promise<string> {
    const method = req.method ?? "GET";
    const write = method !== "GET" && method !== "HEAD";
    if (write && !allowWrite(req)) throw new HttpError(429, "for-manga-anrop", "För många anrop. Vänta en stund.");
    const [, , resource, rawName, sub, rawId] = path; // ["", "api", resource, name, sub, id]

    if (resource === "halsa" && path.length === 3) {
      if (method !== "GET") throw new HttpError(405, "metod", "Metoden stöds inte.");
      json(res, 200, { ok: true });
      return "/api/halsa";
    }
    if (resource === "config" && path.length === 3) {
      if (method !== "GET") throw new HttpError(405, "metod", "Metoden stöds inte.");
      // The day of the next reset and how often (months) (#165), so that the page can say when; null when nothing is reset.
      const nastaRensning = config.resetEveryMonths > 0 ? nextReset(now(), config.resetEveryMonths) : null;
      const rensaVarje = config.resetEveryMonths > 0 ? config.resetEveryMonths : null;
      json(res, 200, { lage: config.lage, maxNamn: config.maxNames, nastaRensning, rensaVarje });
      return "GET /api/config";
    }
    if (resource !== "namn") throw new HttpError(404, "saknas", "Sidan finns inte.");

    if (path.length === 3) {
      if (method === "GET") {
        if (config.lage === "publik") {
          // Thousands of names: search, and never the whole list.
          const q = new URL(req.url ?? "/", "http://localhost").searchParams.get("q") ?? "";
          json(res, 200, store.searchNames(q.slice(0, 60), 50));
        } else json(res, 200, { namn: store.names() });
        return "GET /api/namn";
      }
      if (method === "POST") {
        const name = cleanName((await readJson(req)).namn);
        if (name === null) throw bad("ogiltigt-namn", "Namnet ska vara 1–30 tecken: bokstäver, siffror, mellanslag och bindestreck.");
        // The public instance has no Access in front: a code per name, shown once, only its hash is kept.
        const key = checkNewName(req);
        const code = config.lage === "publik" ? newCode() : null;
        const result = store.addName(name, config.maxNames, code === null ? null : hashCode(cleanAccessCode(code) as string), now());
        if (result === "exists") throw new HttpError(409, "namnet-finns", "Namnet finns redan.");
        if (result === "full") throw new HttpError(409, "for-manga-namn", "Det finns redan för många namn. Ta bort ett först.");
        countNewName(key);
        json(res, 201, code === null ? { namn: name } : { namn: name, kod: code });
        return "POST /api/namn";
      }
      throw new HttpError(405, "metod", "Metoden stöds inte.");
    }

    const name = cleanName(decodeSegment(rawName ?? ""));
    if (name === null) throw bad("ogiltigt-namn", "Namnet är inte giltigt.");
    const notFound = new HttpError(404, "okant-namn", "Det namnet finns inte.");
    if (config.lage === "publik") {
      const header = req.headers["x-kod"];
      const given = cleanAccessCode(Array.isArray(header) ? header[0] : header);
      const access = store.checkCode(name, given);
      if (access === "unknown") throw notFound;
      if (access === "denied") throw new HttpError(403, "fel-kod", "Koden stämmer inte.");
    }

    if (path.length === 4) {
      if (method !== "DELETE") throw new HttpError(405, "metod", "Metoden stöds inte.");
      if (!store.removeName(name)) throw notFound;
      json(res, 204);
      return "DELETE /api/namn/:namn";
    }
    if (path.length === 5 && sub === "framsteg" && method === "GET") {
      const progress = store.progress(name);
      if (!progress) throw notFound;
      json(res, 200, progress);
      return "GET /api/namn/:namn/framsteg";
    }
    if (path.length === 6 && sub === "ovningar" && method === "PUT") {
      const id = cleanId(rawId);
      if (id === null) throw bad("ogiltigt-id", "Övningens id är inte giltigt.");
      const body = await readJson(req);
      const tid = cleanTime(body.tid);
      if (tid === null) throw bad("ogiltig-tid", "Tiden ska vara ett heltal (millisekunder).");
      const kod = body.kod === undefined ? undefined : cleanCode(body.kod);
      if (kod === null) throw bad("ogiltig-kod", "Koden är för lång (högst 20 kB).");
      if (body.klar !== undefined && typeof body.klar !== "boolean") throw bad("ogiltigt-klar", "klar ska vara sant eller falskt.");
      // Storage limits (#195): a new exercise or longer code is refused when the name has too many exercises or the
      // database is full. What is already stored can still be updated, and shortened code is always accepted.
      const stats = store.exerciseStats(name, id);
      if (!stats) throw notFound;
      if (stats.codeBytes === null && stats.count >= config.maxExercisesPerName) {
        throw new HttpError(409, "for-manga-ovningar", `Namnet har redan ${stats.count} sparade övningar, mer än kursen har.`);
      }
      const grows = stats.codeBytes === null || (kod !== undefined && Buffer.byteLength(kod) > stats.codeBytes);
      if (grows) checkSpace();
      const saved = store.saveExercise(name, id, { kod, klar: body.klar as boolean | undefined, tid }, now());
      if (!saved) throw notFound;
      json(res, 200, saved);
      return "PUT /api/namn/:namn/ovningar/:id";
    }
    if (path.length === 5 && sub === "senast" && method === "PUT") {
      const lesson = cleanId((await readJson(req)).lektion);
      if (lesson === null) throw bad("ogiltigt-id", "Lektionens id är inte giltigt.");
      if (!store.saveLastLesson(name, lesson)) throw notFound;
      json(res, 204);
      return "PUT /api/namn/:namn/senast";
    }
    const known = (path.length === 5 && (sub === "framsteg" || sub === "senast")) || (path.length === 6 && sub === "ovningar");
    throw known ? new HttpError(405, "metod", "Metoden stöds inte.") : new HttpError(404, "saknas", "Sidan finns inte.");
  }

  async function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string): Promise<string> {
    if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "metod", "Metoden stöds inte.");
    let rel: string;
    try {
      rel = normalize(decodeURIComponent(pathname));
    } catch {
      throw new HttpError(400, "ogiltig-sokvag", "Sökvägen går inte att läsa.");
    }
    const root = normalize(webDir + sep);
    let file = join(webDir, rel);
    if (!file.startsWith(root) && file !== normalize(webDir)) throw new HttpError(404, "saknas", "Sidan finns inte.");
    let info = await stat(file).catch(() => null);
    if (info?.isDirectory()) {
      file = join(file, "index.html");
      info = await stat(file).catch(() => null);
    }
    // Single-page app: unknown paths without a file extension get the start page.
    if (!info && extname(rel) === "") {
      file = join(webDir, "index.html");
      info = await stat(file).catch(() => null);
    }
    if (!info?.isFile()) throw new HttpError(404, "saknas", "Sidan finns inte.");
    // A page with a nonce placeholder is never the same twice: no ETag, no 304.
    if (extname(file) === ".html") {
      const html = await readFile(file, "utf8");
      if (html.includes(NONCE_PLACEHOLDER)) {
        const nonce = randomBytes(16).toString("base64");
        const body = Buffer.from(html.replaceAll(NONCE_PLACEHOLDER, nonce));
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          "content-security-policy": csp(`'self' 'nonce-${nonce}'`),
          "content-type": TYPES[".html"],
          "content-length": body.length,
          "cache-control": "no-store",
        });
        res.end(req.method === "HEAD" ? undefined : body);
        return "static";
      }
    }
    // Content-hashed file names (Vite: index-D7mG7dK_.js, or 12 hex digits) never change: cache them for a year.
    // Validators for the rest (Pyodide's files are big): the browser asks, the server answers 304 when unchanged.
    const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304, { ...SECURITY_HEADERS, etag, "cache-control": "no-cache" });
      res.end();
      return "static";
    }
    const hashed = /-(?=[A-Za-z0-9_-]*[0-9A-Z])[A-Za-z0-9_-]{8,}\.(?:js|mjs|css|wasm|woff2|png|svg)$/.test(file) || /[.-][0-9a-f]{12}\.[a-z0-9]+$/.test(file);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
      "content-length": info.size,
      "cache-control": hashed ? "public, max-age=31536000, immutable" : "no-cache",
      ...(hashed ? {} : { etag }),
    });
    if (req.method === "HEAD") res.end();
    else createReadStream(file).pipe(res);
    return "static";
  }

  function securityTxt(req: IncomingMessage, res: ServerResponse): string {
    if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "metod", "Metoden stöds inte.");
    const body = Buffer.from(SECURITY_TXT);
    res.writeHead(200, { ...SECURITY_HEADERS, "content-type": TYPES[".txt"], "content-length": body.length, "cache-control": "no-cache" });
    res.end(req.method === "HEAD" ? undefined : body);
    return "security.txt";
  }

  return (req, res) => {
    const started = now();
    let route = "?";
    const run = async () => {
      // Parsed in here: an address that cannot be parsed must give a 400, not an uncaught error that ends the process.
      const url = URL.parse(req.url ?? "/", "http://localhost");
      if (!url) throw new HttpError(400, "ogiltig-adress", "Adressen går inte att läsa.");
      if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
        route = await api(req, res, url.pathname.replace(/\/+$/, "").split("/"));
      } else if (url.pathname === "/.well-known/security.txt") {
        route = securityTxt(req, res);
      } else {
        route = await serveStatic(req, res, url.pathname);
      }
    };
    run()
      .catch((err: unknown) => {
        const e = err instanceof HttpError ? err : new HttpError(500, "internt", "Något gick fel hos servern.");
        if (!(err instanceof HttpError)) log(JSON.stringify({ level: "error", fel: String(err) }));
        if (!res.headersSent) json(res, e.status, { fel: e.code, meddelande: e.message });
        else res.destroy();
      })
      .finally(() => {
        log(JSON.stringify({ level: "info", metod: req.method, rutt: route, status: res.statusCode, ms: now() - started }));
      });
  };
}

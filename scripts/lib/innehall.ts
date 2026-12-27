// Parses the course content (Markdown with a few special blocks, docs/skriva-lektioner.md) into the types in
// web/src/kurs-typer.ts. Every problem is reported with file and line, so that an invalid block stops the build.
import { parse as parseYaml } from "yaml";
import type { Block, Lektion, Modul, Ord, Ratta, Fall } from "../../web/src/kurs-typer.ts";

export class ContentError extends Error {
  constructor(file: string, line: number, message: string) {
    super(`${file}:${line}: ${message}`);
  }
}

const SPECIAL = new Set(["python-exempel", "forutsag", "ovning", "ruta", "fil"]);
/** What an exercise can require of the code itself; see `_krav` in web/src/py/python-kod.ts. */
const KRAV_RE = /^(uträkning|kommentar-först|kommentar|f-sträng|for|while|loop|and|or|break|continue|funktion|jämförelse|if|else|elif|in|lista|uppslag|(import|inte-anropa):[A-Za-z_][A-Za-z0-9_]*|anropa:[A-Za-z_][A-Za-z0-9_]*(,[A-Za-z_][A-Za-z0-9_]*)*|sql:[A-Z]+)$/u;
const FILNAMN_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/;
const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const FENCE_RE = /^(`{3,}|~{3,})\s*([^\s`]*)\s*$/;

function yamlOf(text: string, file: string, line: number, what: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = parseYaml(text);
  } catch (err) {
    throw new ContentError(file, line, `${what}: ogiltig YAML (${String(err).split("\n")[0]})`);
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new ContentError(file, line, `${what} ska vara en YAML-post`);
  return value as Record<string, unknown>;
}

function str(o: Record<string, unknown>, key: string, file: string, line: number, what: string, optional = false): string {
  const v = o[key];
  if (v === undefined && optional) return "";
  if (typeof v !== "string" || v.trim() === "") throw new ContentError(file, line, `${what}: "${key}" saknas eller är tomt`);
  return v;
}

function stdinOf(o: Record<string, unknown>, file: string, line: number, what: string): string[] {
  if (o.stdin === undefined) return [];
  if (!Array.isArray(o.stdin) || !o.stdin.every((s) => typeof s === "string")) throw new ContentError(file, line, `${what}: "stdin" ska vara en lista med text`);
  return o.stdin as string[];
}

/** ratta.fall (#204): a list of cases, each with what differs and the expected `utdata` (or `innehall`, for a file). */
function fallOf(raw: unknown, file: string, line: number, vantat: "utdata" | "innehall"): Fall[] {
  const fel = `ovning: ratta.fall ska vara en lista med fall, var och ett med "${vantat}" och "varden" (variabler att byta), "stdin", "andra_tal: true" (andra tal i filerna), "byt" (text i filerna) och/eller "anrop" (ett anrop sist i programmet)`;
  if (!Array.isArray(raw) || raw.length === 0) throw new ContentError(file, line, fel);
  return raw.map((f) => {
    if (f === null || typeof f !== "object" || Array.isArray(f)) throw new ContentError(file, line, fel);
    const o = f as Record<string, unknown>;
    if (typeof o[vantat] !== "string" || (o.varden === undefined && o.stdin === undefined && o.andra_tal !== true && o.byt === undefined && o.anrop === undefined)) throw new ContentError(file, line, fel);
    if (o.varden !== undefined && (o.varden === null || typeof o.varden !== "object" || Array.isArray(o.varden) || Object.keys(o.varden).length === 0)) {
      throw new ContentError(file, line, "ovning: ratta.fall.varden ska vara en post, t.ex. {betyg: 75}");
    }
    if (o.stdin !== undefined && !(Array.isArray(o.stdin) && o.stdin.every((s) => typeof s === "string" || typeof s === "number"))) {
      throw new ContentError(file, line, 'ovning: ratta.fall.stdin ska vara en lista med svar, t.ex. ["8"]');
    }
    if (o.byt !== undefined && (o.byt === null || typeof o.byt !== "object" || Array.isArray(o.byt) || Object.keys(o.byt).length === 0 || !Object.values(o.byt).every((v) => typeof v === "string"))) {
      throw new ContentError(file, line, 'ovning: ratta.fall.byt ska vara en post med text, t.ex. {"te,2,25": "te,5,25"}');
    }
    if (o.anrop !== undefined && (typeof o.anrop !== "string" || !/^[A-Za-z_]\w*\(.*\)$/.test(o.anrop))) {
      throw new ContentError(file, line, "ovning: ratta.fall.anrop ska vara ett anrop, t.ex. addera(10, 5)");
    }
    return {
      utdata: o[vantat] as string,
      ...(o.varden !== undefined ? { varden: o.varden as Record<string, unknown> } : {}),
      ...(o.stdin !== undefined ? { stdin: (o.stdin as unknown[]).map(String) } : {}),
      ...(o.andra_tal === true ? { andraTal: true } : {}),
      ...(o.anrop !== undefined ? { anrop: o.anrop as string } : {}),
      ...(o.byt !== undefined ? { byt: o.byt as Record<string, string> } : {}),
    };
  });
}

function variablerOf(v: unknown, file: string, line: number): Record<string, unknown> {
  if (v === null || typeof v !== "object" || Array.isArray(v) || Object.keys(v).length === 0) throw new ContentError(file, line, 'ovning: ratta.variabler ska vara en post med minst en variabel');
  return v as Record<string, unknown>;
}

function rattaOf(raw: unknown, file: string, line: number): Ratta {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) throw new ContentError(file, line, 'ovning: "ratta" ska vara en post');
  const r = raw as Record<string, unknown>;
  const kinds = ["utdata", "variabler", "funktion", "fil"].filter((k) => r[k] !== undefined);
  const badeOch = kinds.join() === "utdata,variabler"; // output, and what the variables hold afterwards (#271)
  if (kinds.length !== 1 && !badeOch) throw new ContentError(file, line, 'ovning: "ratta" ska ha exakt en av utdata, variabler, funktion, fil (eller utdata och variabler tillsammans)');
  if (kinds[0] === "utdata") {
    if (typeof r.utdata !== "string") throw new ContentError(file, line, 'ovning: ratta.utdata ska vara text (skriv t.ex. "26000")');
    if (r.ordning !== undefined && r.ordning !== "fri") throw new ContentError(file, line, 'ovning: ratta.ordning kan bara vara "fri" (raderna får komma i vilken ordning som helst)');
    const fall = r.fall === undefined ? undefined : fallOf(r.fall, file, line, "utdata");
    return {
      typ: "utdata",
      forvantat: r.utdata,
      ignoreraVersaler: r.ignorera_versaler === true,
      ...(r.ordning === "fri" ? { friOrdning: true } : {}),
      ...(fall ? { fall } : {}),
      ...(badeOch ? { variabler: variablerOf(r.variabler, file, line) } : {}),
    };
  }
  if (kinds[0] === "fil") {
    if (typeof r.fil !== "string" || !FILNAMN_RE.test(r.fil)) throw new ContentError(file, line, "ovning: ratta.fil ska vara ett filnamn utan katalog, t.ex. resultat.csv");
    if (typeof r.innehall !== "string") throw new ContentError(file, line, 'ovning: ratta.fil kräver "innehall" (text, skriv med | för flera rader)');
    return { typ: "fil", namn: r.fil, forvantat: r.innehall, ...(r.fall === undefined ? {} : { fall: fallOf(r.fall, file, line, "innehall") }) };
  }
  if (kinds[0] === "variabler") {
    return { typ: "variabler", forvantat: variablerOf(r.variabler, file, line) };
  }
  if (typeof r.funktion !== "string" || !/^[^\W\d]\w*$/u.test(r.funktion)) throw new ContentError(file, line, "ovning: ratta.funktion ska vara ett funktionsnamn");
  const tester = r.tester;
  if (!Array.isArray(tester) || tester.length === 0) throw new ContentError(file, line, 'ovning: ratta.tester ska vara en lista med minst ett test');
  return {
    typ: "funktion",
    namn: r.funktion,
    tester: tester.map((t, i) => {
      if (t === null || typeof t !== "object" || !Array.isArray((t as Record<string, unknown>).in) || !("ut" in (t as object))) {
        throw new ContentError(file, line, `ovning: test ${i + 1} ska ha "in" (lista) och "ut"`);
      }
      return { indata: (t as { in: unknown[] }).in, svar: (t as { ut: unknown }).ut };
    }),
  };
}

function blockOf(kind: string, body: string, file: string, line: number, lessonId: string, counter: { forutsag: number }): Block {
  if (kind === "python-exempel") {
    // The body is plain code. A first line "# stdin: Anna | 7" gives the answers to input().
    const m = /^# stdin: (.*)\n?/.exec(body);
    return { typ: "exempel", kod: (m ? body.slice(m[0].length) : body).replace(/\n+$/, ""), stdin: m ? (m[1] ?? "").split(" | ") : [] };
  }
  const o = yamlOf(body, file, line, kind);
  if (kind === "fil") {
    const namn = str(o, "namn", file, line, "fil");
    if (!FILNAMN_RE.test(namn)) throw new ContentError(file, line, `fil: ogiltigt filnamn "${namn}" (inga kataloger, inga mellanslag)`);
    return { typ: "fil", namn, innehall: str(o, "innehall", file, line, `fil ${namn}`) };
  }
  if (kind === "ruta") return { typ: "ruta", rubrik: str(o, "rubrik", file, line, "ruta"), markdown: str(o, "text", file, line, "ruta") };
  if (kind === "forutsag") {
    // Only questions without an id of their own are counted: one with an id can be put first in a lesson without moving the
    // ids after it, which the learners' saved progress uses (#267).
    const id = o.id === undefined ? `${lessonId}-f${++counter.forutsag}` : String(o.id);
    if (!ID_RE.test(id)) throw new ContentError(file, line, `forutsag: ogiltigt id "${id}"`);
    const kod = str(o, "kod", file, line, "forutsag").replace(/\n+$/, "");
    if (o.kor !== undefined && typeof o.kor !== "boolean") throw new ContentError(file, line, 'forutsag: "kor" ska vara true eller false');
    const kor = o.kor !== false;
    if (o.alternativ !== undefined) {
      const alt = o.alternativ;
      if (!Array.isArray(alt) || alt.length < 2 || !alt.every((a) => typeof a === "string")) throw new ContentError(file, line, 'forutsag: "alternativ" ska vara minst två texter');
      if (!Number.isInteger(o.ratt) || (o.ratt as number) < 0 || (o.ratt as number) >= alt.length) throw new ContentError(file, line, 'forutsag: "ratt" ska vara numret (från 0) på det rätta alternativet');
      return { typ: "forutsag", id, kod, kor, stdin: stdinOf(o, file, line, "forutsag"), alternativ: alt as string[], ratt: o.ratt as number, svar: "", forklaring: str(o, "forklaring", file, line, "forutsag", true) };
    }
    return { typ: "forutsag", id, kod, kor, stdin: stdinOf(o, file, line, "forutsag"), alternativ: [], ratt: -1, svar: str(o, "svar", file, line, "forutsag"), forklaring: str(o, "forklaring", file, line, "forutsag", true) };
  }
  // ovning
  const id = str(o, "id", file, line, "ovning");
  if (!ID_RE.test(id)) throw new ContentError(file, line, `ovning: ogiltigt id "${id}" (små bokstäver, siffror, punkt, bindestreck)`);
  const hints = o.ledtradar;
  if (!Array.isArray(hints) || hints.length !== 3 || !hints.every((h) => typeof h === "string" && h.trim() !== "")) throw new ContentError(file, line, `ovning ${id}: "ledtradar" ska vara exakt tre texter (en knuff, en tydligare, nästan svaret)`);
  const uppgift = str(o, "uppgift", file, line, `ovning ${id}`);
  if (o.krav !== undefined && (!Array.isArray(o.krav) || o.krav.length === 0 || !o.krav.every((k) => typeof k === "string" && KRAV_RE.test(k)))) {
    throw new ContentError(file, line, `ovning ${id}: "krav" ska vara en lista med kända krav (uträkning, kommentar-först, kommentar, f-sträng, for, while, loop, and, or, break, continue, funktion, jämförelse, if, else, elif, in, lista, uppslag, import:<modul>, anropa:<namn>, inte-anropa:<namn>, sql:<ORD>)`);
  }
  const ratta = rattaOf(o.ratta, file, line);
  return {
    typ: "ovning",
    id,
    uppgift,
    start: typeof o.start === "string" ? o.start.replace(/\n+$/, "") : "",
    stdin: stdinOf(o, file, line, `ovning ${id}`),
    ratta,
    ledtradar: hints as [string, string, string],
    facit: str(o, "facit", file, line, `ovning ${id}`).replace(/\n+$/, ""),
    ...(visaForvantadUtskrift(uppgift, ratta) ? { visaUtskrift: true } : {}),
    ...(o.krav ? { krav: o.krav as string[] } : {}),
  };
}

/**
 * How long a lesson takes a beginner, in minutes (rounded up to a multiple of 5, at least 10). Reading is slow when
 * everything is new (100 words a minute); an example is run and changed (2 min), a prediction is thought through
 * (1.5 min) and an exercise takes the longest, with hints and a second try (6 min). Checked against real learners in #27.
 */
export function uppskattaMinuter(block: Block[]): number {
  const ord = (t: string) => t.split(/\s+/).filter(Boolean).length;
  let min = 0;
  for (const b of block) {
    if (b.typ === "text" || b.typ === "ruta") min += ord(b.markdown) / 100;
    else if (b.typ === "fil") min += 0.5;
    else if (b.typ === "exempel") min += 2;
    else if (b.typ === "forutsag") min += 1.5;
    else min += 6 + ord(b.uppgift) / 100;
  }
  return Math.max(10, Math.ceil(min / 5) * 5);
}

/**
 * The page puts one heading ("Test" or "Övning") before a run of questions or exercises. A generic heading written
 * just before one in the lesson text ("Fråga", "Din tur") would double it, so the build removes it.
 */
const GENERISK_RUBRIK = /^#{1,4} (Fråga|Ett test|Test|Din tur|Uppgift|Uppgifter|Övning|Övningar)\s*$/;
export function taBortGeneriskaRubriker(block: Block[]): Block[] {
  const ut: Block[] = [];
  for (const [i, b] of block.entries()) {
    const nasta = block[i + 1];
    if (b.typ === "text" && (nasta?.typ === "forutsag" || nasta?.typ === "ovning")) {
      const rader = b.markdown.split("\n");
      while (rader.length > 0 && (rader[rader.length - 1] ?? "").trim() === "") rader.pop();
      if (GENERISK_RUBRIK.test(rader[rader.length - 1] ?? "")) rader.pop();
      const markdown = rader.join("\n").replace(/\n+$/, "");
      if (markdown.trim() !== "") ut.push({ ...b, markdown });
      continue;
    }
    ut.push(b);
  }
  return ut;
}

/** One lesson file (front matter + Markdown with special blocks). */
export function parseLektion(text: string, file: string, modul: number, nr: number, slug: string): Lektion {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines[0] !== "---") throw new ContentError(file, 1, 'filen ska börja med front matter ("---")');
  const end = lines.indexOf("---", 1);
  if (end < 0) throw new ContentError(file, 1, "front matter saknar avslutande ---");
  const meta = yamlOf(lines.slice(1, end).join("\n"), file, 2, "front matter");
  const id = `m${modul}-${slug}`;
  const lektion: Lektion = { id, titel: str(meta, "titel", file, 2, "front matter"), mal: str(meta, "mal", file, 2, "front matter"), modul, nr, minuter: 0, block: [] };
  if (meta.tid !== undefined && (!Number.isInteger(meta.tid) || (meta.tid as number) < 5 || (meta.tid as number) > 90)) throw new ContentError(file, 2, 'front matter: "tid" ska vara minuter, ett heltal mellan 5 och 90');

  const counter = { forutsag: 0 };
  let md: string[] = [];
  const flush = () => {
    const markdown = md.join("\n").replace(/^\n+|\n+$/g, "");
    if (markdown) lektion.block.push({ typ: "text", markdown });
    md = [];
  };
  let i = end + 1;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const fence = FENCE_RE.exec(line);
    if (!fence) {
      md.push(line);
      i += 1;
      continue;
    }
    const marker = fence[1] as string;
    const kind = fence[2] as string;
    const close = new RegExp(`^\\${marker[0]}{${marker.length},}\\s*$`);
    let j = i + 1;
    while (j < lines.length && !close.test(lines[j] ?? "")) j += 1;
    if (j >= lines.length) throw new ContentError(file, i + 1, `kodblocket som börjar här avslutas aldrig`);
    if (SPECIAL.has(kind)) {
      flush();
      lektion.block.push(blockOf(kind, lines.slice(i + 1, j).join("\n"), file, i + 2, id, counter));
    } else {
      md.push(...lines.slice(i, j + 1));
    }
    i = j + 1;
  }
  flush();
  lektion.block = taBortGeneriskaRubriker(lektion.block);
  // The lesson's files go with every example, prediction and exercise in it, so that the code can open them.
  const filer: Record<string, string> = {};
  for (const b of lektion.block) {
    if (b.typ !== "fil") continue;
    if (b.namn in filer) throw new ContentError(file, end + 2, `filen "${b.namn}" finns två gånger i lektionen`);
    filer[b.namn] = b.innehall;
  }
  if (Object.keys(filer).length > 0) {
    for (const b of lektion.block) if (b.typ === "exempel" || b.typ === "forutsag" || b.typ === "ovning") b.filer = filer;
  }
  // A replacement that no longer matches the file would silently test the same values again.
  for (const b of lektion.block) {
    if (b.typ !== "ovning" || !("fall" in b.ratta)) continue;
    for (const f of b.ratta.fall ?? []) {
      for (const text of Object.keys(f.byt ?? {})) {
        if (!Object.values(filer).some((innehall) => innehall.includes(text))) throw new ContentError(file, end + 2, `${b.id}: ratta.fall.byt: "${text}" finns inte i lektionens filer`);
      }
    }
  }
  lektion.minuter = typeof meta.tid === "number" ? meta.tid : uppskattaMinuter(lektion.block);
  if (!lektion.block.some((b) => b.typ !== "text")) throw new ContentError(file, end + 2, "lektionen har inget exempel, ingen förutsägelse och ingen övning");
  return lektion;
}

/**
 * Whether the page shows the expected output as a block under the task. Only when the task text already quotes all of
 * it (so nothing is given away) and it is multi-line or ends with punctuation, where a sentence's own full stop is
 * easy to mistake for part of the output.
 */
export function visaForvantadUtskrift(uppgift: string, ratta: Ratta): boolean {
  if (ratta.typ !== "utdata") return false;
  const rader = ratta.forvantat.split("\n").map((r) => r.trimEnd()).filter((r) => r.trim() !== "");
  if (rader.length === 0 || !rader.every((r) => uppgift.includes(`\`${r}\``))) return false;
  return rader.length > 1 || /[.!?:]$/.test(rader[0] as string);
}

/** modul.yml of a module directory. */
export function parseModul(text: string, file: string, id: number): Omit<Modul, "lektioner"> {
  const o = yamlOf(text, file, 1, "modul.yml");
  return { id, titel: str(o, "titel", file, 1, "modul.yml"), beskrivning: str(o, "beskrivning", file, 1, "modul.yml"), kopplas: str(o, "kopplas", file, 1, "modul.yml", true) };
}

/** The anchor of a glossary entry: lower case, without å ä ö, other characters as hyphens. */
export const ordId = (ord: string): string =>
  ord
    .toLowerCase()
    .replace(/[åä]/g, "a")
    .replace(/ö/g, "o")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** ordlista.yml: a list of entries with `ord`, `forklaring` and optionally `former`, `ej` and `python`. */
export function parseOrdlista(text: string, file: string): Ord[] {
  let value: unknown;
  try {
    value = parseYaml(text);
  } catch (err) {
    throw new ContentError(file, 1, `ordlistan: ogiltig YAML (${String(err).split("\n")[0]})`);
  }
  if (!Array.isArray(value) || value.length === 0) throw new ContentError(file, 1, "ordlistan ska vara en lista med ord");
  const seen = new Set<string>();
  return value.map((raw, i) => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) throw new ContentError(file, 1, `ord ${i + 1} ska vara en post`);
    const o = raw as Record<string, unknown>;
    const ord = str(o, "ord", file, 1, `ord ${i + 1}`);
    const id = ordId(ord);
    if (id === "" || seen.has(id)) throw new ContentError(file, 1, `ordet "${ord}" finns redan i ordlistan (eller har inget giltigt id)`);
    seen.add(id);
    const former = o.former ?? [];
    if (!Array.isArray(former) || !former.every((f) => typeof f === "string" && f.trim() !== "")) throw new ContentError(file, 1, `${ord}: "former" ska vara en lista med text`);
    const ej = o.ej ?? [];
    if (!Array.isArray(ej) || !ej.every((e) => typeof e === "string" && e.includes("«") && e.includes("»"))) {
      throw new ContentError(file, 1, `${ord}: "ej" ska vara en lista med mönster som markerar ordet med « och »`);
    }
    for (const e of ej as string[]) {
      try {
        new RegExp(e, "u");
      } catch {
        throw new ContentError(file, 1, `${ord}: ogiltigt mönster i "ej": ${e}`);
      }
    }
    if (o.python !== undefined && typeof o.python !== "boolean") throw new ContentError(file, 1, `${ord}: "python" ska vara true eller false`);
    return {
      id,
      ord,
      former: former as string[],
      forklaring: str(o, "forklaring", file, 1, ord),
      ...(ej.length > 0 ? { ej: ej as string[] } : {}),
      ...(o.python === true ? { python: true } : {}),
    };
  });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Text that must not get glossary links: code, and links that already exist.
const SKYDDAT = /(`[^`]*`|\[[^\]]*\]\([^)]*\))/gu;
// How much text on each side of a mention the `ej` patterns of a glossary word can see.
const SIKT = 40;

/**
 * Whether a mention may be linked. The word's meaning depends on its surroundings, so a mention is left alone when it is
 * part of a domain name (python.org), or when one of the word's `ej` patterns matches the text around it. The patterns
 * mark the mention with « and », for example `valfria? «modul»` (a course module, not a Python module).
 */
function fornuftigtLankat(o: Ord, line: string, idx: number, len: number): boolean {
  if (/^\.\p{L}{2,}/u.test(line.slice(idx + len))) return false;
  const runt = `${line.slice(Math.max(0, idx - SIKT), idx)}«${line.slice(idx, idx + len)}»${line.slice(idx + len, idx + len + SIKT)}`;
  return !(o.ej ?? []).some((e) => new RegExp(e, "u").test(runt));
}

/**
 * Links the first mention of every glossary word in a lesson's running text (not in headings, code or existing
 * links). `lankade` holds the words already linked and is shared by the lessons of a module, so that a word is linked
 * once per module and the text does not fill up with links. A mention that has another meaning than the glossary's is
 * skipped (see `fornuftigtLankat`), so that the link goes to a place where it is right.
 */
export function lankaOrd(lektion: Lektion, ordlista: Ord[], lankade: Set<string> = new Set()): void {
  // Python's words are code: in running text "in", "len" and "and" are Swedish words (#205).
  const monster = ordlista.filter((o) => !o.python).map((o) => {
    const former = [o.ord, ...o.former].sort((a, b) => b.length - a.length).map(escapeRe);
    return { o, re: new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${former.join("|")})(?![\\p{L}\\p{N}_-])`, "giu") };
  });
  const rad = (line: string): string => {
    // Code and existing links are hidden from the search, but the patterns still see them in `line`.
    const dold = line.replace(SKYDDAT, (m) => "\u0000".repeat(m.length));
    let ut = "";
    let pos = 0;
    for (;;) {
      let bast: { idx: number; len: number; id: string } | undefined;
      for (const { o, re } of monster) {
        if (lankade.has(o.id)) continue;
        re.lastIndex = pos;
        for (let m = re.exec(dold); m; m = re.exec(dold)) {
          if (!fornuftigtLankat(o, line, m.index, m[0].length)) continue;
          if (!bast || m.index < bast.idx || (m.index === bast.idx && m[0].length > bast.len)) bast = { idx: m.index, len: m[0].length, id: o.id };
          break;
        }
      }
      if (!bast) return ut + line.slice(pos);
      lankade.add(bast.id);
      ut += `${line.slice(pos, bast.idx)}[${line.slice(bast.idx, bast.idx + bast.len)}](#/ordlista/${bast.id})`;
      pos = bast.idx + bast.len;
    }
  };
  for (const b of lektion.block) {
    if (b.typ !== "text" && b.typ !== "ruta") continue;
    let kod = false;
    b.markdown = b.markdown
      .split("\n")
      .map((line) => {
        if (/^\s*(`{3,}|~{3,})/.test(line)) {
          kod = !kod;
          return line;
        }
        return kod || /^#{1,6} /.test(line) ? line : rad(line);
      })
      .join("\n");
  }
}

/** Course-wide rules: every exercise and prediction id is unique, and every link inside the course leads somewhere. */
export function kontrolleraKurs(moduler: Modul[], ordlista: Ord[] = []): void {
  const lektionIds = new Set(moduler.flatMap((m) => m.lektioner.map((l) => l.id)));
  const ordIds = new Set(ordlista.map((o) => o.id));
  for (const m of moduler) {
    for (const l of m.lektioner) {
      for (const b of l.block) {
        if (b.typ !== "text" && b.typ !== "ruta") continue;
        for (const [, vart, id] of b.markdown.matchAll(/\]\(#\/(lektion|ordlista)\/([^)\s]+)\)/g)) {
          if (!(vart === "lektion" ? lektionIds : ordIds).has(id as string)) throw new Error(`${l.id}: länken #/${vart}/${id} leder ingenstans`);
        }
      }
    }
  }
  const seen = new Map<string, string>();
  for (const m of moduler) {
    for (const l of m.lektioner) {
      for (const b of l.block) {
        if (b.typ !== "ovning" && b.typ !== "forutsag") continue;
        const where = seen.get(b.id);
        if (where) throw new Error(`id "${b.id}" finns både i ${where} och i ${l.id}`);
        seen.set(b.id, l.id);
      }
    }
  }
}

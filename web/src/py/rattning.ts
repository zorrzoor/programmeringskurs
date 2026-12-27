// Comparing what a program printed with what an exercise wants, and kind Swedish feedback (docs/koncept.md §2, §7):
// say what was almost right and where to look, never only "wrong". Pure functions: no Pyodide here.
import type { Fall } from "../kurs-typer.ts";

/** Output compared the forgiving way: line endings, spaces at the end of lines and blank lines at the end do not count. */
export function normalisera(utdata: string, ignoreraVersaler: boolean): string[] {
  const rader = utdata.replace(/\r\n/g, "\n").split("\n").map((r) => r.replace(/\s+$/, ""));
  while (rader.length > 0 && rader[rader.length - 1] === "") rader.pop();
  return ignoreraVersaler ? rader.map((r) => r.toLocaleLowerCase("sv")) : rader;
}

/** A value from the course data as Python writes it (#272): True and None, not true and null. */
export function pyVarde(v: unknown, citat: '"' | "'" = "'"): string {
  if (v === null || v === undefined) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "string") {
    const c = v.includes(citat) ? (citat === '"' ? "'" : '"') : citat;
    return c + v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replaceAll(c, `\\${c}`) + c;
  }
  if (Array.isArray(v)) return `[${v.map((x) => pyVarde(x, citat)).join(", ")}]`;
  if (typeof v === "object") return `{${Object.entries(v).map(([k, x]) => `${pyVarde(k, citat)}: ${pyVarde(x, citat)}`).join(", ")}}`;
  return String(v);
}

/** Output inside a sentence: every line on its own, and how many they are. */
export function visaUtskrift(utdata: string): string {
  const rader = normalisera(utdata, false);
  if (rader.length === 0) return "ingenting";
  if (rader.length === 1) return visa(rader[0] as string);
  return `${rader.slice(0, -1).map(visa).join(", ")} och ${visa(rader[rader.length - 1] as string)} (${rader.length} rader)`;
}

export const INGEN_UTSKRIFT = "Programmet skrev inte ut något. Glömde du `print(...)`?";

/** Nothing was printed: say why when the code shows it, instead of asking for a print that is there (#272). */
export function ingenUtskrift(varfor: { oanropade: string[]; sql: boolean; print: boolean }): string {
  const [namn] = varfor.oanropade;
  if (namn) return `Programmet skrev inte ut något, för funktionen \`${namn}\` anropas aldrig. Skriv \`${namn}(...)\` på en egen rad under funktionen, utan indrag.`;
  if (varfor.sql) return "SQL-frågan hittade inga rader, så inget skrevs ut. Kolla villkoret, och att texten är skriven precis som i tabellen: stora och små bokstäver räknas.";
  if (varfor.print) return "Programmet skrev inte ut något, fast det finns en `print(...)` i koden. Kom programmet dit? Titta på villkoret eller loopen som den står i.";
  return INGEN_UTSKRIFT;
}

/** Extra help when the output shows a common misunderstanding (#272): the text in input() and None. */
export function tipsForUtskrift(kod: string, faktisk: string, forvantat: string): string[] {
  const tips: string[] = [];
  const fragor = [...kod.matchAll(/\binput\(\s*f?(["'])(.+?)\1/g)].map((m) => (m[2] as string).trim()).filter((f) => f !== "");
  if (fragor.some((f) => faktisk.includes(f) && !forvantat.includes(f))) tips.push("Texten i `input(\"...\")` räknas som utskrift. Lämna parentesen tom i den här uppgiften: `input()`.");
  if (/\bNone\b/.test(faktisk) && !/\bNone\b/.test(forvantat)) {
    if (/\.(append|sort|insert|remove|extend|reverse|shuffle)\(/.test(kod)) tips.push("`None` betyder \"inget\". Till exempel `append` och `sort` ändrar listan på plats och lämnar inte tillbaka den. Skriv dem på en egen rad, och skriv ut listan på raden efter.");
    else if (/\bdef\b/.test(kod)) tips.push("`None` betyder \"inget\". En funktion utan `return` lämnar tillbaka `None`.");
  }
  return tips;
}

/** A case that failed, explained. `fast`: the program prints the same whatever the values are. */
export function fallFel(fall: Fall, skrev: string, fast: boolean): string {
  const nar = beskrivFall(fall);
  const vantat = normalisera(fall.utdata, false).length === 0 ? `${nar} ska programmet inte skriva ut något, men det skrev ${visaUtskrift(skrev)}` : `${nar} ska utskriften vara ${visaUtskrift(fall.utdata)}, men programmet skrev ${visaUtskrift(skrev)}`;
  let rad = "";
  if (fast) rad = " Använder koden variablerna (eller svaren) i stället för färdiga värden?";
  else if (fall.varden) rad = " Prova själv: ändra värdet i koden och följ den med Stegvis.";
  else if (fall.stdin) rad = " Prova själv: kör koden och svara så.";
  return `Rätt för värdena i uppgiften, men programmet ska fungera för andra värden också: ${vantat}.${rad}`;
}

const visa = (r: string) => (r === "" ? "(en tom rad)" : `\`${r}\``);

/**
 * When two lines differ in one simple way, say exactly which way (a missing full stop, a comma instead of a point,
 * upper/lower case, spaces), without accepting them: the rating stays strict, the message is what helps.
 */
export function skillnad(rad: number, skrev: string, ville: string, vad: string): string | null {
  const s = `du skrev ${visa(skrev)}, vi ville ha ${visa(ville)}`;
  if (skrev !== ville && skrev.toLocaleLowerCase("sv") === ville.toLocaleLowerCase("sv")) return `På ${vad} ${rad} skiljer det bara på stora och små bokstäver: ${s}`;
  if (skrev.replace(/,/g, ".") === ville && /\d,\d/.test(skrev)) return `På ${vad} ${rad} står ett komma i ett decimaltal. Decimaltal skrivs med punkt, inte komma: ${s}`;
  const sist = /[.!?,:;]$/;
  if (ville.startsWith(skrev) && ville.length === skrev.length + 1 && sist.test(ville)) return `På ${vad} ${rad} saknas ett ${ville.slice(-1)} sist: ${s}`;
  if (skrev.startsWith(ville) && skrev.length === ville.length + 1 && sist.test(skrev)) return `På ${vad} ${rad} har du ett ${skrev.slice(-1)} för mycket sist: ${s}`;
  if (skrev.replace(/\s+/g, " ") === ville.replace(/\s+/g, " ")) return `På ${vad} ${rad} skiljer antalet mellanslag: ${s}`;
  return null;
}

/**
 * Lines in any order (#203): the same lines, each as many times, count as right. Otherwise say which lines are missing
 * and which should not be there, without line numbers (they mean nothing here).
 */
function jamforUtanOrdning(a: string[], f: string[]): string[] {
  const kvar = [...f];
  const extra: string[] = [];
  for (const r of a) {
    const i = kvar.indexOf(r);
    if (i >= 0) kvar.splice(i, 1);
    else extra.push(r);
  }
  if (kvar.length === 0 && extra.length === 0) return [];
  if (a.length === 0) return [INGEN_UTSKRIFT];
  const messages = ["Ordningen på raderna spelar ingen roll här, men innehållet stämmer inte."];
  if (kvar.length > 0) messages.push(`Det saknas: ${kvar.map(visa).join(", ")}`);
  if (extra.length > 0) messages.push(`Det här ska inte vara med: ${extra.map(visa).join(", ")}`);
  return messages;
}

/** Messages for output that is not the expected one; an empty list when it matches. */
export function jamforUtdata(faktisk: string, forvantat: string, ignoreraVersaler: boolean, friOrdning = false): string[] {
  const a = normalisera(faktisk, ignoreraVersaler);
  const f = normalisera(forvantat, ignoreraVersaler);
  if (friOrdning) return jamforUtanOrdning(a, f);
  if (a.length === f.length && a.every((r, i) => r === f[i])) return [];
  if (a.length === 0) return [INGEN_UTSKRIFT];
  const rader = a.map((r, i) => ({ r, i })).find(({ r, i }) => r !== f[i]);
  const forstaAvvikelse = rader ?? { r: "", i: Math.min(a.length, f.length) };
  const messages: string[] = [];
  if (a.length !== f.length) {
    messages.push(`Du skrev ut ${a.length} ${a.length === 1 ? "rad" : "rader"}, men vi väntade oss ${f.length}.`);
  }
  if (forstaAvvikelse.i < a.length && forstaAvvikelse.i < f.length) {
    const i = forstaAvvikelse.i;
    messages.push(skillnad(i + 1, a[i] as string, f[i] as string, "rad") ?? `På rad ${i + 1} av utskriften skrev du ${visa(a[i] as string)}, men vi ville ha ${visa(f[i] as string)}`);
  } else if (a.length > f.length) {
    messages.push(`Du har en extra rad i slutet: ${visa(a[f.length] as string)}`);
  } else {
    messages.push(`Det saknas en rad i slutet: vi ville ha ${visa(f[a.length] as string)}`);
  }
  return messages;
}

/** What the task asked for in the code that the code does not do (the names are the `krav` of an exercise). */
export function kravMeddelande(krav: string): string {
  const [vad, namn] = krav.split(":");
  switch (vad) {
    case "uträkning": return "Uppgiften ber om en uträkning, men koden räknar inte ut något (till exempel `20 + 5`) utan skriver bara ut ett färdigt värde.";
    case "kommentar-först": return "Uppgiften ber om en kommentar på första raden, men första raden i koden börjar inte med `#`.";
    case "kommentar": return "Uppgiften ber om en kommentar, men koden har ingen rad med `#`.";
    case "f-sträng": return "Uppgiften ber om en f-sträng, men koden använder ingen (en text med ett `f` framför första citattecknet).";
    case "for": return "Uppgiften ber om en for-loop, men koden har ingen.";
    case "while": return "Uppgiften ber om en while-loop, men koden har ingen.";
    case "loop": return "Uppgiften ber om en loop, men koden har ingen (`for` eller `while`).";
    case "and": return "Uppgiften ber dig använda `and`, men koden gör inte det.";
    case "or": return "Uppgiften ber dig använda `or`, men koden gör inte det.";
    case "break": return "Uppgiften ber dig använda `break`, men koden gör inte det.";
    case "continue": return "Uppgiften ber dig använda `continue`, men koden gör inte det.";
    case "funktion": return "Uppgiften ber om en funktion, men koden har ingen `def`.";
    case "jämförelse": return "Uppgiften ber om en jämförelse (till exempel `7 > 5`), men koden skriver bara ut ett färdigt svar.";
    case "if": return "Uppgiften ber om ett villkor med `if`, men koden har inget.";
    case "else": return "Uppgiften ber om både `if` och `else`, men koden har ingen `else`.";
    case "elif": return "Uppgiften ber om `elif`, men koden har ingen.";
    case "in": return "Uppgiften ber dig använda `in`, men koden gör inte det.";
    case "lista": return "Uppgiften ber om en lista (med hakparenteser, `[...]`), men koden skapar ingen.";
    case "uppslag": return "Uppgiften ber om ett uppslag (med klamrar, `{...}`), men koden skapar inget.";
    case "import": return `Uppgiften ber dig använda modulen \`${namn}\`, men koden hämtar den inte med \`import ${namn}\`.`;
    case "anropa": if (namn === "seed") return "Börja med `random.seed(...)`, med talet som står i uppgiften. Utan den blir slumptalen olika varje gång, och då går svaret inte att kontrollera.";
      if (namn?.includes(",")) return `Uppgiften ska lösas med ${namn.split(",").map((n) => `\`${n}\``).join(" eller ")}, men koden anropar inget av dem.`;
      return `Uppgiften ber dig använda \`${namn}\`, men koden anropar den inte.`;
    case "sql": return `Uppgiften ska lösas med en SQL-fråga som använder \`${namn}\`, men koden har ingen sådan fråga.`;
    case "inte-anropa": return `Uppgiften ber dig lösa det utan \`${namn}\`, men koden använder den.`;
    default: return `Uppgiften har ett krav (${krav}) som koden inte uppfyller.`;
  }
}

/** The case of an output exercise in words (#204): "när betyg är 75" or "när svaret är 8". */
export function beskrivFall(fall: Omit<Fall, "utdata">): string {
  const delar = [
    ...(fall.andraTal ? ["filerna innehåller andra tal"] : []),
    ...Object.entries(fall.byt ?? {}).map(([fran, till]) => `\`${fran}\` i filen är \`${till}\``),
    ...Object.entries(fall.varden ?? {}).map(([namn, v]) => `\`${namn}\` är \`${pyVarde(v, '"')}\``),
    ...(fall.anrop ? [`programmet också kör \`${fall.anrop}\``] : []),
    ...(fall.stdin && fall.stdin.length > 0 ? [`svaret är ${fall.stdin.map((s) => `\`${s}\``).join(" och sedan ")}`] : []),
  ];
  return `när ${delar.join(" och ")}`;
}

/** The lesson's files with other numbers (#220): every whole number n becomes 2n + 1, so their order stays the same. */
export function andraTal(filer: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!filer) return filer;
  return Object.fromEntries(Object.entries(filer).map(([namn, text]) => [namn, text.replace(/(?<![\w.])\d+(?![\w.])/g, (n) => String(2 * Number(n) + 1))]));
}

/** The lesson's files with some text replaced (#271), for cases where the order between the values must change. */
export function bytIFiler(filer: Record<string, string> | undefined, byt: Record<string, string>): Record<string, string> | undefined {
  if (!filer) return filer;
  return Object.fromEntries(Object.entries(filer).map(([namn, text]) => [namn, Object.entries(byt).reduce((t, [fran, till]) => t.replaceAll(fran, till), text)]));
}

const decimalkomma = (faktisk: string, forvantat: unknown): string[] =>
  typeof forvantat === "number" && /^\(-?\d+, \d+\)$/.test(faktisk) ? ["Det ser ut som du skrev ett komma i ett decimaltal. Decimaltal skrivs med punkt, inte komma."] : [];

/** Messages for a function that gave the wrong answer. */
export function jamforSvar(anrop: string, faktisk: string, forvantat: unknown): string[] {
  const hint = faktisk === "None" && forvantat !== null ? ["`None` betyder att funktionen inte lämnade tillbaka något. Saknas `return`?"] : decimalkomma(faktisk, forvantat);
  return [`\`${anrop}\` gav \`${faktisk}\`, men det ska bli \`${pyVarde(forvantat)}\`.`, ...hint];
}

export const jamforVariabel = (namn: string, svar: { finns: boolean; lika: boolean; faktisk: string }, forvantat: unknown): string[] => {
  if (!svar.finns) return [`Variabeln \`${namn}\` finns inte. Har du stavat den rätt, och skapat den i ditt program?`];
  if (svar.lika) return [];
  const hint = decimalkomma(svar.faktisk, forvantat);
  return [`\`${namn}\` har värdet \`${svar.faktisk}\`, men det ska vara \`${pyVarde(forvantat)}\`.`, ...hint];
};

/** Messages for a file that the program should have written; an empty list when its content matches. */
export function jamforFil(namn: string, svar: { finns: boolean; text: string; annanKodning?: boolean }, forvantat: string): string[] {
  if (!svar.finns) return [`Filen \`${namn}\` finns inte. Har du skrivit den med \`open("${namn}", "w")\`?`];
  if (svar.annanKodning) return [`Filen \`${namn}\` finns, men den är sparad med en annan teckenkodning än uppgiften väntar sig. Öppna den med \`encoding="utf-8"\` när du skriver till den.`];
  const a = normalisera(svar.text, false);
  const f = normalisera(forvantat, false);
  if (a.length === f.length && a.every((r, i) => r === f[i])) return [];
  if (a.length === 0) return [`Filen \`${namn}\` är tom. Skrev du något till den?`];
  const messages: string[] = [];
  if (a.length !== f.length) messages.push(`Filen \`${namn}\` har ${a.length} ${a.length === 1 ? "rad" : "rader"}, men vi väntade oss ${f.length}.`);
  const i = a.findIndex((r, k) => r !== f[k]);
  if (i >= 0 && i < f.length) messages.push(skillnad(i + 1, a[i] as string, f[i] as string, "rad i filen") ?? `På rad ${i + 1} i filen står ${visa(a[i] as string)}, men vi ville ha ${visa(f[i] as string)}`);
  else if (a.length > f.length) messages.push(`Filen har en extra rad i slutet: ${visa(a[f.length] as string)}`);
  else messages.push(`Filen saknar en rad i slutet: vi ville ha ${visa(f[a.length] as string)}`);
  return messages;
}

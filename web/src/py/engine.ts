// Runs learner code in Pyodide and checks exercises. Pyodide itself is passed in (a worker in the browser, the npm
// package in Node tests), so everything here is the same in both places.
import type { Fall, Filer, Ratta } from "../kurs-typer.ts";
import { forklaraFel, type PyFel } from "./felmeddelanden.ts";
import { PYTHON_KOD } from "./python-kod.ts";
import { andraTal, beskrivFall, bytIFiler, jamforFil, jamforUtdata, jamforVariabel, kravMeddelande, normalisera } from "./rattning.ts";

/** The part of Pyodide that the engine uses (so a test can pass a fake). */
export interface PyodideLite {
  runPython(code: string): unknown;
  globals: { get(name: string): (...args: unknown[]) => string };
  setStdin(opts: { stdin: () => string | undefined }): void;
}

export interface KorAlternativ {
  /** Answers for input(), used first. */
  stdin?: string[];
  /** Asked when stdin has run out: the browser asks the learner, a test gives nothing (an EOFError). */
  fragaEfter?: (prompt?: string) => string | undefined;
  onUtdata?: (text: string) => void;
  /** The lesson's files, placed in the working directory before the run. */
  filer?: Filer;
  /** What the task asks for in the code itself (docs/skriva-lektioner.md, `krav`), checked when rating. */
  krav?: string[];
  /** Most characters a program may print. */
  grans?: number;
}

export interface KorResultat {
  utdata: string;
  fel: PyFel | null;
}

/** One step of the step-by-step view: the row about to run, the variables as they are now, and the output so far. */
export interface Steg {
  /** null for the last step: the program has ended and this is how it ended up. */
  rad: number | null;
  variabler: [string, string][];
  utdata: string;
  /** The function the row is in, or null at the top level. */
  funktion: string | null;
}

export interface StegResultat {
  steg: Steg[];
  fel: PyFel | null;
  /** The program took more steps than the limit: the first ones are shown. */
  avbruten: boolean;
}

export interface Kontroll {
  ok: boolean;
  /** What to tell the learner. Empty when everything was right. */
  meddelanden: string[];
  /** Shown with "Rätt!" when something was accepted that does not look identical (e.g. upper and lower case). */
  notering?: string;
  utdata: string;
  fel: PyFel | null;
}

export class PyEngine {
  private readonly py: PyodideLite;

  constructor(py: PyodideLite) {
    this.py = py;
    py.runPython(PYTHON_KOD);
  }

  private fn(name: string) {
    return this.py.globals.get(name);
  }

  run(kod: string, alt: KorAlternativ = {}): KorResultat {
    const rader = [...(alt.stdin ?? [])];
    this.py.setStdin({ stdin: () => (rader.length > 0 ? rader.shift() : alt.fragaEfter?.()) });
    this.fn("_satt_filer")(JSON.stringify(alt.filer ?? {}));
    let utdata = "";
    const cb = (s: string) => {
      utdata += s;
      alt.onUtdata?.(s);
    };
    const svar = JSON.parse(this.fn("_kor")(kod, cb, alt.grans ?? 20000)) as { fel: PyFel | null };
    return { utdata, fel: svar.fel };
  }

  /** Runs the code while recording every row that is executed (at most `maxSteg`). */
  stega(kod: string, alt: KorAlternativ & { maxSteg?: number } = {}): StegResultat {
    const rader = [...(alt.stdin ?? [])];
    this.py.setStdin({ stdin: () => (rader.length > 0 ? rader.shift() : alt.fragaEfter?.()) });
    this.fn("_satt_filer")(JSON.stringify(alt.filer ?? {}));
    const cb = (s: string) => alt.onUtdata?.(s);
    return JSON.parse(this.fn("_stega")(kod, cb, alt.grans ?? 20000, alt.maxSteg ?? 500)) as StegResultat;
  }

  private granskaVariabler(vantade: Record<string, unknown>): string[] {
    return Object.entries(vantade).flatMap(([namn, forvantat]) => {
      const svar = JSON.parse(this.fn("_variabel")(namn, JSON.stringify(forvantat))) as { finns: boolean; lika: boolean; faktisk: string };
      return jamforVariabel(namn, svar, forvantat);
    });
  }

  /** Runs the program again with the values of one case. */
  private korFall(kod: string, fall: Fall, alt: KorAlternativ): KorResultat {
    const kodFall = fall.varden ? this.fn("_satt_varden")(kod, JSON.stringify(fall.varden)) : kod;
    const filer = fall.andraTal ? andraTal(alt.filer) : alt.filer;
    return this.run(kodFall, { stdin: fall.stdin ?? alt.stdin, filer: fall.byt ? bytIFiler(filer, fall.byt) : filer, grans: alt.grans });
  }

  /** Runs the code and rates it against the exercise's rule. */
  kontrollera(kod: string, ratta: Ratta, alt: KorAlternativ = {}): Kontroll {
    const k = this.run(kod, alt);
    if (k.fel) return { ok: false, meddelanden: [], utdata: k.utdata, fel: k.fel };
    let meddelanden: string[] = [];
    if (ratta.typ === "utdata") {
      meddelanden = jamforUtdata(k.utdata, ratta.forvantat, ratta.ignoreraVersaler, ratta.friOrdning);
      if (meddelanden.length === 0 && ratta.variabler) meddelanden = this.granskaVariabler(ratta.variabler);
      // #204: the other cases run only when the first is right; the first case that fails is explained.
      for (const fall of meddelanden.length === 0 ? (ratta.fall ?? []) : []) {
        const r = this.korFall(kod, fall, alt);
        const nar = beskrivFall(fall);
        if (r.fel) {
          const f = forklaraFel(r.fel);
          meddelanden.push(`Rätt för värdena i uppgiften, men ${nar} stoppas programmet av ett fel. ${f.rubrik}: ${f.forklaring}`);
          break;
        }
        if (jamforUtdata(r.utdata, fall.utdata, ratta.ignoreraVersaler, ratta.friOrdning).length > 0) {
          const skrev = normalisera(r.utdata, false).join(" / ") || "(ingenting)";
          meddelanden.push(
            `Rätt för värdena i uppgiften, men programmet ska fungera för andra värden också: ${nar} ska utskriften vara \`${normalisera(fall.utdata, false).join(" / ")}\`, men programmet skrev \`${skrev}\`. Använder koden variablerna (eller svaren) i stället för färdiga värden?`,
          );
          break;
        }
      }
    } else if (ratta.typ === "fil") {
      const granska = (forvantat: string) => jamforFil(ratta.namn, JSON.parse(this.fn("_las_fil")(ratta.namn)) as { finns: boolean; text: string; annanKodning?: boolean }, forvantat);
      meddelanden = granska(ratta.forvantat);
      for (const fall of meddelanden.length === 0 ? (ratta.fall ?? []) : []) {
        const r = this.korFall(kod, fall, alt);
        const f = r.fel ? forklaraFel(r.fel) : null;
        const fel = f ? [`Programmet stoppas av ett fel. ${f.rubrik}: ${f.forklaring}`] : granska(fall.utdata);
        if (fel.length === 0) continue;
        meddelanden = [`Rätt för värdena i uppgiften, men programmet ska fungera för andra värden också. Det här blev fel ${beskrivFall(fall)}:`, ...fel];
        break;
      }
    } else if (ratta.typ === "variabler") {
      meddelanden = this.granskaVariabler(ratta.forvantat);
    } else {
      for (const t of ratta.tester) {
        const svar = JSON.parse(this.fn("_funktion")(ratta.namn, JSON.stringify(t.indata), JSON.stringify(t.svar))) as {
          finns: boolean;
          lika: boolean;
          faktisk: string;
          fel: PyFel | null;
        };
        const anrop = `${ratta.namn}(${t.indata.map((x) => JSON.stringify(x)).join(", ")})`;
        if (!svar.finns) {
          meddelanden.push(`Funktionen \`${ratta.namn}\` finns inte. Har du skrivit \`def ${ratta.namn}(...)\`?`);
          break;
        }
        if (svar.fel) {
          const f = forklaraFel(svar.fel);
          meddelanden.push(`\`${anrop}\` stoppades av ett fel. ${f.rubrik}: ${f.forklaring} ${f.tips}`);
        }
        else if (!svar.lika) meddelanden.push(`\`${anrop}\` gav \`${svar.faktisk}\`, men det ska bli \`${JSON.stringify(t.svar)}\`.`);
      }
    }
    if (alt.krav && alt.krav.length > 0) {
      const saknas = JSON.parse(this.fn("_krav")(kod, JSON.stringify(alt.krav))) as string[];
      meddelanden.push(...saknas.map(kravMeddelande));
    }
    let notering: string | undefined;
    if (meddelanden.length === 0 && ratta.typ === "utdata" && ratta.ignoreraVersaler && jamforUtdata(k.utdata, ratta.forvantat, false, ratta.friOrdning).length > 0) {
      notering = "Här spelade stora och små bokstäver ingen roll, så svaret räknades som rätt fast det inte ser likadant ut.";
    }
    return { ok: meddelanden.length === 0, meddelanden, utdata: k.utdata, fel: null, ...(notering ? { notering } : {}) };
  }
}

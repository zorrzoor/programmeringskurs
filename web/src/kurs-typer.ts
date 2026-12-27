// The course as the build script (scripts/build-content.ts) writes it to web/src/generated/kurs.json, and as the site
// reads it. Types only: no runtime code, so that both Node and the browser bundle can import them.

/** How an exercise is checked: by behaviour, never by the exact code (docs/koncept.md §7). */
export type Ratta =
  /**
   * `friOrdning`: the lines may come in any order (e.g. SQL without ORDER BY, #203). `fall` (#204): more cases, each run
   * anew with other values for variables of the start code (`varden`) and/or other answers to input() (`stdin`), and its
   * own expected output. A program that only prints the answer fails them. `variabler` (#271): what the program must have
   * left in its variables too.
   */
  | { typ: "utdata"; forvantat: string; ignoreraVersaler: boolean; friOrdning?: boolean; fall?: Fall[]; variabler?: Record<string, unknown> }
  | { typ: "variabler"; forvantat: Record<string, unknown> }
  | { typ: "funktion"; namn: string; tester: { indata: unknown[]; svar: unknown }[] }
  /** A file the program must have written: its content is compared line by line like output. */
  | { typ: "fil"; namn: string; forvantat: string; fall?: Fall[] };

/** One more case of an exercise rated on its output or on a file it writes (#204, #271). */
export interface Fall {
  varden?: Record<string, unknown>;
  stdin?: string[];
  /** Every whole number in the lesson's files becomes 2n + 1 (#220): other values, the same order between them. */
  andraTal?: boolean;
  /** Text in the lesson's files to replace (#271), for values whose order must change: {"bulle,4,15": "bulle,12,15"}. */
  byt?: Record<string, string>;
  /** A call added after the learner's program (#272), e.g. addera(10, 5): `utdata` is then what that call alone prints. */
  anrop?: string;
  /** The expected output, or the expected content of the file. */
  utdata: string;
}

/** Files a lesson shows (block `fil`), by name: placed in the program's working directory before every run. */
export type Filer = Record<string, string>;

export type Block =
  | { typ: "text"; markdown: string }
  | { typ: "fil"; namn: string; innehall: string }
  | { typ: "exempel"; kod: string; stdin: string[]; filer?: Filer }
  | {
      typ: "forutsag";
      id: string;
      kod: string;
      /** False when the code is pseudo-code that Python cannot run: then there is no "run it" button. */
      kor: boolean;
      stdin: string[];
      filer?: Filer;
      /** Multiple choice: the alternatives and the index of the right one. Otherwise a free-text answer in `svar`. */
      alternativ: string[];
      ratt: number;
      svar: string;
      forklaring: string;
    }
  | {
      typ: "ovning";
      id: string;
      uppgift: string;
      start: string;
      stdin: string[];
      filer?: Filer;
      ratta: Ratta;
      /** The task already quotes the whole expected output: show it as a block, so that punctuation is unambiguous. */
      visaUtskrift?: boolean;
      /** What the task asks for in the code itself ("for", "uträkning", "anropa:max" …), checked when rating. */
      krav?: string[];
      ledtradar: [string, string, string];
      facit: string;
    }
  | { typ: "ruta"; rubrik: string; markdown: string };

export interface Lektion {
  id: string;
  titel: string;
  mal: string;
  modul: number;
  nr: number;
  /** Realistic time for a beginner, in minutes (a multiple of 5): calculated by the build, or `tid` in the front matter. */
  minuter: number;
  block: Block[];
}

export interface Modul {
  id: number;
  titel: string;
  beskrivning: string;
  /** What the module is compared with from Office and databases. */
  kopplas: string;
  lektioner: Lektion[];
}

/** A glossary entry. The build links the first mention of `ord` (or one of `former`) in each lesson to it. */
export interface Ord {
  id: string;
  ord: string;
  /** Other spellings that link here (the definite form, the plural …). */
  former: string[];
  forklaring: string;
  /** Patterns (with the mention marked « ») where the word has another meaning and must not be linked. */
  ej?: string[];
  /** One of Python's own words (for, in, len …, #205): a group of its own on the page, never linked from running text. */
  python?: boolean;
}

export interface Kurs {
  moduler: Modul[];
  ordlista: Ord[];
  /** Markdown of the "I'm stuck" page. */
  fastnat: string;
}

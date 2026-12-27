// @vitest-environment node
// The engine against real Pyodide (the npm package, in Node): the same Python and the same checks as in the browser.
import { loadPyodide } from "pyodide";
import { beforeAll, describe, expect, test } from "vitest";
import type { Ratta } from "../src/kurs-typer.ts";
import { PyEngine, type PyodideLite } from "../src/py/engine.ts";
import { alla } from "../src/kurs.ts";
import { forklaraFel } from "../src/py/felmeddelanden.ts";

let e: PyEngine;
beforeAll(async () => {
  e = new PyEngine((await loadPyodide()) as unknown as PyodideLite);
}, 60_000);

describe("run", () => {
  test("output is collected and streamed", () => {
    const chunks: string[] = [];
    const r = e.run('print("Hej")\nprint(2 + 3)', { onUtdata: (s) => chunks.push(s) });
    expect(r).toEqual({ utdata: "Hej\n5\n", fel: null });
    expect(chunks.join("")).toBe("Hej\n5\n");
  });

  test("each run starts clean: variables do not leak between runs", () => {
    e.run("a = 5");
    expect(e.run("print(a)").fel?.typ).toBe("NameError");
  });

  test("an error carries type, message and row", () => {
    const r = e.run("x = 1\nprint(x)\nprint(y)");
    expect(r.utdata).toBe("1\n");
    expect(r.fel).toEqual({ typ: "NameError", meddelande: "name 'y' is not defined", rad: 3, kod: "print(y)" });
  });

  test("a syntax error has its row", () => {
    const r = e.run('print("a")\nprint("b)');
    expect(r.fel?.typ).toBe("SyntaxError");
    expect(r.fel?.rad).toBe(2);
  });

  test("input() takes the prepared answers, then asks, then gives an EOFError", () => {
    expect(e.run('namn = input("Namn? ")\nprint("Hej", namn)', { stdin: ["Anna"] }).utdata).toBe("Namn? Hej Anna\n");
    expect(e.run("print(input() + input())", { stdin: ["a"], fragaEfter: () => "b" }).utdata).toBe("ab\n");
    expect(e.run("input()").fel?.typ).toBe("EOFError");
  });

  test("too much output stops the program", () => {
    const r = e.run("while True:\n    print('x' * 100)", { grans: 1000 });
    expect(r.fel?.typ).toBe("_ForMycket");
    expect(r.utdata.length).toBeLessThanOrEqual(1000);
  });

  test("the learner cannot break the engine by replacing print or stdout", () => {
    e.run("import sys\nsys.stdout = None\nprint = 5");
    expect(e.run("print('fortfarande')").utdata).toBe("fortfarande\n");
  });
});

describe("real Python errors get a specific Swedish explanation (not the general fallback)", () => {
  const SNIPPETS: [string, string][] = [
    ["print(pris)", "NameError"],
    ['print("Hej)', "SyntaxError"],
    ["print(1", "SyntaxError"],
    ["if 1 == 1\n    print(1)", "SyntaxError"],
    ["if True:\nprint(1)", "IndentationError"],
    ['print("a" + 1)', "TypeError"],
    ["print(1 / 0)", "ZeroDivisionError"],
    ['int("abc")', "ValueError"],
    ["[1, 2][5]", "IndexError"],
    ['{"a": 1}["b"]', "KeyError"],
    ["(1).append(2)", "AttributeError"],
    ["import finnsinte", "ModuleNotFoundError"],
    ["x = 'hej'\nx()", "TypeError"],
    ["def f(a):\n    return a\nf(1, 2)", "TypeError"],
    ["print 'hej'", "SyntaxError"],
  ];
  test.each(SNIPPETS)("%j", (kod, typ) => {
    const fel = e.run(kod).fel;
    expect(fel?.typ).toBe(typ);
    expect(forklaraFel(fel as NonNullable<typeof fel>).rubrik).not.toBe("Programmet stoppades av ett fel");
  });
});

describe("stega", () => {
  const vars = (r: ReturnType<PyEngine["stega"]>) => r.steg.map((s) => [s.rad, s.variabler.map(([n, v]) => `${n}=${v}`).join(",")]);
  test("one step per executed row, with the variables as they are before the row, and a last step", () => {
    const r = e.stega("pris = 20\npris = pris + 5\nprint(pris)");
    expect(vars(r)).toEqual([[1, ""], [2, "pris=20"], [3, "pris=25"], [null, "pris=25"]]);
    expect(r.steg[3]?.utdata).toBe("25\n");
    expect(r.steg[2]?.utdata).toBe(""); // output so far, before row 3 ran
    expect(r.fel).toBeNull();
    expect(r.avbruten).toBe(false);
  });
  test("a loop gives a step for every pass over its rows", () => {
    const r = e.stega("total = 0\nfor i in range(3):\n    total = total + i");
    expect(r.steg.filter((s) => s.rad === 3)).toHaveLength(3);
    expect(r.steg.at(-1)?.variabler).toEqual([["total", "3"], ["i", "2"]]);
  });
  test("rows inside a function say which function, with the function's own variables", () => {
    const r = e.stega("def dubbla(a):\n    b = a * 2\n    return b\nprint(dubbla(3))");
    const inne = r.steg.filter((s) => s.funktion === "dubbla");
    expect(inne.map((s) => s.rad)).toEqual([2, 3]);
    expect(inne[1]?.variabler).toEqual([["a", "3"], ["b", "6"]]);
    expect(r.steg.at(-1)?.variabler).toEqual([["dubbla", "<funktion dubbla>"]]);
  });
  test("an error ends the steps and is returned; what ran before is kept", () => {
    const r = e.stega("x = 1\nprint(y)");
    expect(r.fel?.typ).toBe("NameError");
    expect(r.steg.map((s) => s.rad)).toEqual([1, 2, null]);
  });
  test("a program with too many steps is cut off", () => {
    const r = e.stega("while True:\n    pass", { maxSteg: 50 });
    expect(r.avbruten).toBe(true);
    expect(r.steg).toHaveLength(51);
  });
  // #274: a statement written over several rows is one step, on its first row, and the arrow never goes backwards
  // except in a loop.
  test.each([
    ["a list", "x = [\n    1,\n    2,\n]\ny = 2", [1, 5]],
    ["a list comprehension", "x = [\n    a\n    for a in [1, 2]\n]", [1]],
    ["a generator expression", "x = sum(\n    a\n    for a in [1, 2]\n)", [1]],
    ["a lambda", "x = sorted([2, 1], key=lambda a: a)\ny = 1", [1, 2]],
    ["calls to the learner's function", "def f(a):\n    return a\nx = [\n    f(1),\n    f(2),\n]", [1, 3, 2, 2]],
    ["the condition of a loop", "i = 0\nwhile (\n    i < 2\n    and i < 5\n):\n    i += 1", [1, 2, 6, 2, 6, 2]],
    ["the condition of an if", "i = 1\nif (i\n    and i):\n    i = 2", [1, 2, 4]],
    ["the head of a for", "for i in [\n    1,\n    2,\n]:\n    print(i)", [1, 5, 1, 5, 1]],
    ["try and except", "try:\n    int(\n        'a'\n    )\nexcept (\n    ValueError\n):\n    x = 1", [1, 2, 5, 8]],
    ["with: closing the file is no step", 'with open("a", "w") as f:\n    f.write("a")\nx = 1', [1, 2, 3]],
    ["with in a loop", 'for i in range(2):\n    with open("a", "w") as f:\n        f.write("a")', [1, 2, 3, 1, 2, 3, 1]],
    ["a loop on one row", "for i in range(2): print(i)", [1, 1, 1]],
  ])("one step per statement: %s", (_namn, kod, rader) => {
    const r = e.stega(kod);
    expect(r.fel).toBeNull();
    expect(r.steg.slice(0, -1).map((s) => s.rad)).toEqual(rader);
  });
  test("an endless loop around a statement over several rows is still cut off (#274)", () => {
    const r = e.stega("while True:\n    print(\n        1,\n    )", { maxSteg: 6 });
    expect(r.avbruten).toBe(true);
    expect(r.steg.map((s) => s.rad)).toEqual([1, 2, 1, 2, 1, 2, null]);
  });
  test("modules, files and the database are shown by what they are (#274)", () => {
    const r = e.stega('import csv, sqlite3\nfrom datetime import date\nfrom math import sqrt\ndb = sqlite3.connect(":memory:")\nwith open("a.txt", "w") as ut:\n    skrivare = csv.DictWriter(ut, ["a"])\nx = "<b object at 0x1>"');
    expect(Object.fromEntries(r.steg.at(-2)?.variabler ?? []).ut).toBe("<fil a.txt, stängd>");
    expect(Object.fromEntries(r.steg.at(-3)?.variabler ?? []).ut).toBe("<fil a.txt>");
    expect(Object.fromEntries(r.steg.at(-1)?.variabler ?? [])).toEqual({
      csv: "<modul csv>", sqlite3: "<modul sqlite3>", date: "<typen date>", sqrt: "<funktion sqrt>", db: "<databas>",
      ut: "<fil a.txt, stängd>", skrivare: "<DictWriter>", x: "'<b object at 0x1>'",
    });
  });
  test("long values are shortened; input() works; tracing is switched off afterwards", () => {
    expect(e.stega("lista = list(range(100))\nx = 1").steg.at(-1)?.variabler[0]?.[1]).toMatch(/\.\.\.$/);
    expect(e.stega("n = input()\nprint(n)", { stdin: ["Anna"] }).steg.at(-1)?.utdata).toBe("Anna\n");
    expect(e.run("print(1)").utdata).toBe("1\n");
  });
});

describe("kontrollera", () => {
  test("output: right and wrong, with the learner told where", () => {
    const ratta: Ratta = { typ: "utdata", forvantat: "26000", ignoreraVersaler: false };
    expect(e.kontrollera("lon = 25000\nlon = lon + 1000\nprint(lon)", ratta).ok).toBe(true);
    expect(e.kontrollera("print(26000)", ratta).ok).toBe(true); // behaviour, not the exact code
    const fel = e.kontrollera("print(25000)", ratta);
    expect(fel.ok).toBe(false);
    expect(fel.meddelanden[0]).toContain("På rad 1");
  });

  test("a program that fails is not rated, its error is returned", () => {
    const r = e.kontrollera("print(x)", { typ: "utdata", forvantat: "1", ignoreraVersaler: false });
    expect(r.ok).toBe(false);
    expect(r.fel?.typ).toBe("NameError");
  });

  test("variables, also lists and floats", () => {
    const r = (kod: string) => e.kontrollera(kod, { typ: "variabler", forvantat: { lon: 26000, namn: "Anna", lista: [1, 2, 3], pi: 3.14 } });
    expect(r('lon = 26000\nnamn = "Anna"\nlista = [1, 2, 3]\npi = 3.14').ok).toBe(true);
    expect(r('lon = 26000\nnamn = "Anna"\nlista = (1, 2, 3)\npi = 22/7').meddelanden).toEqual(["`pi` har värdet `3.142857142857143`, men det ska vara `3.14`."]);
    expect(r("lon = 1").meddelanden.join(" ")).toContain("`lon` har värdet `1`");
    expect(r("lon = 26000").meddelanden.join(" ")).toContain("`namn` finns inte");
  });

  test("True is not 1 for a variable check", () => {
    expect(e.kontrollera("ok = 1", { typ: "variabler", forvantat: { ok: true } }).ok).toBe(false);
  });

  test("functions: right, wrong, missing and failing", () => {
    const ratta: Ratta = { typ: "funktion", namn: "dubbla", tester: [{ indata: [2], svar: 4 }, { indata: [0], svar: 0 }] };
    expect(e.kontrollera("def dubbla(x):\n    return x * 2", ratta).ok).toBe(true);
    expect(e.kontrollera("def dubbla(x):\n    return x + 2", ratta).meddelanden).toEqual(["`dubbla(0)` gav `2`, men det ska bli `0`."]);
    expect(e.kontrollera("x = 1", ratta).meddelanden[0]).toContain("`dubbla` finns inte");
    expect(e.kontrollera("def dubbla(x):\n    return x / 0", ratta).meddelanden[0]).toContain("Division med noll");
  });
});

describe("files", () => {
  const CSV = "namn,belopp\nAnna,100\nBo,250\n";
  test("the program can read a file of the lesson, and every run starts clean", () => {
    const kod = 'import csv\nrader = list(csv.DictReader(open("f.csv", encoding="utf-8")))\nprint(sum(int(r["belopp"]) for r in rader))';
    expect(e.run(kod, { filer: { "f.csv": CSV } })).toEqual({ utdata: "350\n", fel: null });
    // Nothing is left from the earlier run: without the file it is missing again.
    expect(e.run('open("f.csv")').fel?.typ).toBe("FileNotFoundError");
    expect(e.run('open("ny.txt", "w").write("x")').fel).toBeNull();
    expect(e.run('open("ny.txt")').fel?.typ).toBe("FileNotFoundError");
  });

  test("the step-by-step view has the files too", () => {
    expect(e.stega('print(open("f.csv").read().strip())', { filer: { "f.csv": "a,b" } }).steg.at(-1)?.utdata).toBe("a,b\n");
  });

  test("a file the program wrote is rated against the expected content", () => {
    const ratta: Ratta = { typ: "fil", namn: "ut.txt", forvantat: "Anna: 100\nBo: 250" };
    const bra = 'with open("ut.txt", "w") as f:\n    f.write("Anna: 100\\nBo: 250\\n")';
    expect(e.kontrollera(bra, ratta).ok).toBe(true);
    expect(e.kontrollera("print(1)", ratta).meddelanden[0]).toContain("finns inte");
    expect(e.kontrollera('open("ut.txt", "w").write("Anna: 100\\n")', ratta).meddelanden[0]).toContain("1 rad");
  });
});

describe("explanations that point the learner the right way", () => {
  test("a = inside print(...) suggests ==", () => {
    const fel = e.run('print(namn = "Anna")').fel;
    expect(fel?.typ).toBe("TypeError");
    expect(forklaraFel(fel as NonNullable<typeof fel>).tips).toContain("==");
  });
  test("text plus a number from input() suggests int(...)", () => {
    const fel = e.run('alder = "30"\nprint(alder + 1)').fel;
    expect(forklaraFel(fel as NonNullable<typeof fel>).tips).toContain("int(");
  });
});

describe("rating stays strict but explains, and checks how the task was solved", () => {
  const utdata = (forvantat: string, ignoreraVersaler = false): Ratta => ({ typ: "utdata", forvantat, ignoreraVersaler });
  test("a missing full stop is not accepted, and the message says exactly that", () => {
    const k = e.kontrollera('print("Klart")', utdata("Klart."));
    expect(k.ok).toBe(false);
    expect(k.meddelanden.join(" ")).toContain("saknas ett . sist");
  });
  test("upper and lower case is only accepted when the exercise says so, and then the learner is told", () => {
    expect(e.kontrollera('print("hej")', utdata("Hej")).ok).toBe(false);
    const k = e.kontrollera('print("hej")', utdata("Hej", true));
    expect(k.ok).toBe(true);
    expect(k.notering).toContain("stora och små bokstäver");
    expect(e.kontrollera('print("Hej")', utdata("Hej", true)).notering).toBeUndefined();
  });
  test("krav: a calculation, a loop, a comment first, a call to a named function", () => {
    const ok = (kod: string, krav: string[]) => e.kontrollera(kod, utdata("70"), { krav });
    expect(ok("print(70)", ["uträkning"]).ok).toBe(false);
    expect(ok("print(70)", ["uträkning"]).meddelanden.join(" ")).toContain("uträkning");
    expect(ok("print(3 * 20 + 10)", ["uträkning"]).ok).toBe(true);
    expect(ok("print(70)", ["kommentar-först"]).ok).toBe(false);
    expect(ok("# 70\nprint(70)", ["kommentar-först"]).ok).toBe(true);
    expect(ok("x = 0\nfor i in range(7):\n    x += 10\nprint(x)", ["for"]).ok).toBe(true);
    expect(ok("print(70)", ["loop"]).ok).toBe(false);
    expect(ok("print(70)", ["f-sträng"]).ok).toBe(false);
    expect(ok('x = 70\nprint(f"{x}")', ["f-sträng"]).ok).toBe(true);
    expect(ok("print(max([70]))", ["inte-anropa:max"]).ok).toBe(false);
    expect(ok("import math\nprint(70)", ["import:math"]).ok).toBe(true);
    expect(ok("print(70)", ["import:math"]).ok).toBe(false);
    expect(ok("print(len([1]) + 69)", ["anropa:len", "uträkning"]).ok).toBe(true);
    expect(ok("print(1 < 2 and 70)", ["and"]).ok).toBe(true);
    expect(ok("for i in range(3):\n    if i == 1:\n        break\nprint(70)", ["break"]).ok).toBe(true);
    expect(ok("print(70)", ["break"]).ok).toBe(false);
    expect(ok("for i in range(3):\n    if i == 1:\n        continue\nprint(70)", ["continue"]).ok).toBe(true);
    expect(ok("print(70)", ["continue"]).ok).toBe(false);
  });
  test("a decimal with a comma gets a hint", () => {
    const k = e.kontrollera("pris = 12,5", { typ: "variabler", forvantat: { pris: 12.5 } });
    expect(k.meddelanden.join(" ")).toContain("punkt");
  });
});

// Real code with a beginner's mistake, not made-up messages: a new Python version that words an error differently is
// noticed here (#257).
describe("the explanation of a real error", () => {
  const dubbla = "def dubbla(x):\n    return x * 2\n";
  const sql = (fraga: string) => `import sqlite3\ndb = sqlite3.connect(":memory:")\ndb.execute("CREATE TABLE varor (namn TEXT)")\ndb.execute("${fraga}")`;
  const FALL: [string, string, string, RegExp][] = [
    ["forgotten return, +", "def f(x):\n    x * 2\nprint(f(2) + 1)", "Ett värde saknas", /return/],
    ["forgotten return, text", 'def f():\n    print("a")\nprint("Svar: " + f())', "Ett värde saknas", /return/],
    ["forgotten return, comparison", "def f(x):\n    x * 2\nprint(f(2) > 1)", "Ett värde saknas", /return/],
    ["the answer of sort()", "a = [2, 1].sort()\nprint(a[0])", "Ett värde saknas", /sort/],
    ["one argument missing", `${dubbla}dubbla()`, "Funktionen fick för få värden", /`dubbla` utan .* `x`\./],
    ["three arguments missing", "def f(a, b, c):\n    return a\nf()", "Funktionen fick för få värden", /`a`, `b` och `c`\./],
    ["wrong parameter name", `${dubbla}dubbla(y=2)`, "Funktionen har ingen sådan parameter", /`y`/],
    ["= in print", 'print(namn = "Anna")', "Ett = där det ska vara ==, eller ett namn som inte finns", /==/],
    ["list + number", "print([1] + 1)", "En lista går bara att sätta ihop med en annan lista", /append/],
    ["number + list", "print(1 + [1])", "En lista går bara att sätta ihop med en annan lista", /append/],
    ["text + list", 'print("a" + [1])', "En text och en lista går inte att sätta ihop med +", /join/],
    ["text + number", 'print("a" + 1)', "Text och tal går inte att sätta ihop med +", /str\(/],
    ["number + text", 'print(1.5 + "a")', "Text och tal går inte att sätta ihop med +", /str\(/],
    ["outer variable changed", "n = 0\ndef oka():\n    n = n + 1\noka()", "Variabeln har inget värde än inne i funktionen", /`n`/],
    ["pop from an empty list", "[].pop()", "Listan är tom", /pop/],
    ["place in a list", "print([1][5])", "Platsen finns inte i listan", /från 0/],
    ["place in a text", 'print("Hej"[5])', "Platsen finns inte i texten", /från 0/],
    ["max of nothing", "max([])", "Det finns inget att välja bland", /största/],
    ["min of nothing", "min([])", "Det finns inget att välja bland", /minsta/],
    ["misspelt file", 'open("lonr.csv")', "Filen finns inte", /`lonr\.csv`/],
    ["file from Excel", 'with open("a.csv", "w", encoding="cp1252") as f:\n    f.write("smörgås")\nopen("a.csv", encoding="utf-8").read()', "Filen är sparad med en annan teckenkodning", /cp1252/],
    ["SQL: table", sql("SELECT * FROM kunder"), "Tabellen finns inte i databasen", /`kunder`/],
    ["SQL: text without quotes", sql("SELECT * FROM varor WHERE namn = kaffe"), "Kolumnen finns inte i tabellen", /`kaffe`.*citattecken/s],
    ["SQL: misspelt word", sql("SELEC * FROM varor"), "SQL-frågan är fel skriven", /`SELEC`/],
    ["SQL: unfinished", sql("SELECT * FROM"), "SQL-frågan är fel skriven", /för tidigt/],
  ];
  test.each(FALL)("%s", (_namn, kod, rubrik, text) => {
    const { fel } = e.run(kod);
    const f = forklaraFel(fel as NonNullable<typeof fel>);
    expect(f.rubrik).toBe(rubrik);
    expect(`${f.forklaring} ${f.tips}`).toMatch(text);
  });
});

describe("Menade du …? (#266)", () => {
  const forslag = (kod: string) => e.run(kod).fel?.forslag;
  test.each([
    ["a letter too many", "pris = 20\nprint(prise)", "pris"],
    ["a letter missing", "antal = 2\nprint(anta)", "antal"],
    ["a letter changed", "ålder = 30\nprint(alder)", "ålder"],
    ["swapped letters", "namn = 1\nprint(nman)", "namn"],
    ["upper and lower case", "Namn = 1\nprint(namn)", "Namn"],
    ["a function in Python", 'prnt("Hej")', "print"],
    ["a function in Python, upper case", 'Print("Hej")', "print"],
    ["a short function, swapped", 'print(itn("3"))', "int"],
    ["true", "klar = true", "True"],
    ["the learner's own function", "def dubbla(x):\n    return x * 2\nprint(dubla(2))", "dubbla"],
    ["a name inside a function", "def f(summa):\n    return suma\nf(1)", "summa"],
  ])("%s", (_namn, kod, ratt) => {
    expect(forslag(kod)).toBe(ratt);
  });
  test.each([
    ["forgotten quotes", "namn = 1\nprint(Hej)"],
    ["forgotten quotes around a word like a function", "print(prins)"],
    ["a variable that was never created", "pris = 20\nprint(antal)"],
    ["another number", "tal1 = 1\nprint(tal2)"],
    ["another letter at the end", "pris_a = 1\nprint(pris_b)"],
    ["a short name", "rad = 1\nprint(röd)"],
    ["two names equally close", "vara = 1\nvark = 2\nprint(varg)"],
    ["the Swedish word lista", "print(lista(3))"],
    ["used before a value in a function", "x = 1\ndef f():\n    x += 1\nf()"],
    ["a NameError the learner raises", 'raise NameError("pris")'],
  ])("no suggestion: %s", (_namn, kod) => {
    const { fel } = e.run(kod);
    expect(fel).not.toBeNull();
    expect(fel?.forslag).toBeUndefined();
  });
  test("the explanation asks, and the step-by-step view gets the same suggestion", () => {
    const { fel } = e.stega("pris = 20\nprint(prise)");
    expect(forklaraFel(fel as NonNullable<typeof fel>).forklaring).toBe("Python hittar inget som heter `prise`. Menade du `pris`?");
  });
  test("a function called by the rating gets a suggestion too", () => {
    const k = e.kontrollera("def dubbla(tal):\n    return tall * 2", { typ: "funktion", namn: "dubbla", tester: [{ indata: [2], svar: 4 }] });
    expect(k.ok).toBe(false);
    expect(k.meddelanden[0]).toContain("Menade du `tal`?");
    expect(k.meddelanden[0]).toContain("NameError: name 'tall' is not defined"); // the original is kept here too
    const l = e.kontrollera("def dubbla(antal):\n    return antl * 2", { typ: "funktion", namn: "dubbla", tester: [{ indata: [2], svar: 4 }] });
    expect(l.meddelanden[0]).toContain("Menade du `antal`?");
  });
});

describe("limits and files (#258)", () => {
  test("the learner's except does not hide that the steps were cut", () => {
    for (const fangar of ["except Exception:", "except:"]) {
      const r = e.stega(`i = 0\nwhile i < 1000:\n    try:\n        i = i + 1\n    ${fangar}\n        pass`, { maxSteg: 50 });
      expect(r.avbruten, fangar).toBe(true);
      expect(r.steg).toHaveLength(51);
    }
  });
  test("the learner's except Exception does not hide that too much was printed", () => {
    expect(e.run('for i in range(100):\n    try:\n        print("x" * 50)\n    except Exception:\n        pass', { grans: 1000 }).fel?.typ).toBe("_ForMycket");
  });
  test("a file in another encoding is explained, not a crash", () => {
    const k = e.kontrollera('with open("ut.txt", "w", encoding="cp1252") as f:\n    f.write("å")', { typ: "fil", namn: "ut.txt", forvantat: "å" });
    expect(k.ok).toBe(false);
    expect(k.meddelanden.join(" ")).toContain("teckenkodning");
  });
  test("a missing last row is said in correct Swedish", () => {
    expect(e.kontrollera("print(1)", { typ: "utdata", forvantat: "1\n2", ignoreraVersaler: false }).meddelanden.join(" ")).toContain("Det saknas en rad i slutet");
  });
});

describe("what the rating says (#272)", () => {
  const ovning = (id: string) => {
    for (const b of alla().flatMap((l) => l.block)) if (b.typ === "ovning" && b.id === id) return b;
    throw new Error(`no exercise ${id}`);
  };
  const ge = (id: string, kod: string) => {
    const b = ovning(id);
    return e.kontrollera(kod, b.ratta, { stdin: b.stdin, filer: b.filer, krav: b.krav });
  };
  const medFacit = (id: string, fran: string | RegExp, till: string) => {
    const { facit } = ovning(id);
    const kod = facit.replace(fran, till);
    expect(kod).not.toBe(facit);
    return ge(id, kod);
  };

  test.each([
    ["the lesson's own way to write a date", "m10-datum-dagar", 'from datetime import date\nprint((date.fromisoformat("2026-12-24") - date.fromisoformat("2026-10-18")).days)'],
    ["strptime", "m10-datum-dagar", 'from datetime import datetime\nprint((datetime.strptime("2026-12-24", "%Y-%m-%d") - datetime.strptime("2026-10-18", "%Y-%m-%d")).days)'],
  ])("right: %s", (_vad, id, kod) => {
    expect(ge(id, kod)).toMatchObject({ ok: true, meddelanden: [] });
  });
  test("right: rows in another order when the task asks for none", () => {
    expect(medFacit("m8-select-kolumner", "FROM varor", "FROM varor ORDER BY pris").ok).toBe(true);
  });
  test("a pattern without r is right, with a note in Swedish and no English in the output", () => {
    const k = medFacit("m10-regex-summa", /(?<=\()r"/, '"');
    expect(k).toMatchObject({ ok: true, utdata: "60\n" });
    expect(k.notering).toContain('`r"\\d+"`');
  });

  test("True and None are written as in Python", () => {
    expect(ge("m6-dela-ar-jamnt", "def ar_jamnt(tal):\n    return str(tal % 2 == 0)").meddelanden[0]).toBe("`ar_jamnt(4)` gav `'True'`, men det ska bli `True`.");
    expect(ge("m6-return-dubbla", "def dubbla(x):\n    print(x * 2)").meddelanden[1]).toContain("Saknas `return`?");
    expect(ge("m6-return-moms", "def moms(pris):\n    return pris * 0,25").meddelanden.join(" ")).toContain("punkt, inte komma");
  });

  test.each([
    ["m6-funktion-skapa", 'def tack():\n    print("Tack!")', "funktionen `tack` anropas aldrig"],
    ["m6-funktion-skapa", 'def tack():\n    print("Tack!")\n    tack()\n    tack()', "funktionen `tack` anropas aldrig"],
    ["m6-funktion-skapa", 'def tack():\n    print("Tack!")\ntack', "funktionen `tack` anropas aldrig"],
    ["m3-if-varmt", 'temp = 25\nif temp > 30:\n    print("Varmt")', "Titta på villkoret"],
    ["m3-if-varmt", "temp = 25", "Glömde du `print(...)`?"],
  ])("nothing printed in %s: %j", (id, kod, text) => {
    expect(ge(id, kod).meddelanden[0]).toContain(text);
  });
  test("nothing printed: an SQL query without rows", () => {
    expect(medFacit("m8-where-och", "'dryck'", "'Dryck'").meddelanden[0]).toContain("SQL-frågan hittade inga rader");
  });

  test("a function that prints a fixed answer is not accepted", () => {
    expect(medFacit("m6-param-tva", "a + b", "11").meddelanden[0]).toContain("när programmet också kör `addera(10, 5)` ska utskriften vara `15`, men programmet skrev `11`. Använder koden variablerna");
    expect(medFacit("m6-param-pris", "{pris}", "25").ok).toBe(false);
  });

  test("random numbers without the seed are never right, and the message says why", () => {
    for (const id of ["m10-slump-tarning", "m10-slump-val", "m10-slump-fem", "m10-slump-blanda"]) {
      const k = medFacit(id, /random\.seed\(\d+\)\n/, "");
      expect(k.ok, id).toBe(false);
      expect(k.meddelanden, id).toHaveLength(1);
      expect(k.meddelanden[0], id).toContain("Börja med `random.seed(...)`");
    }
  });

  test("a case that failed is explained: fixed values, or a limit that is wrong", () => {
    const fast = ge("m3-jamfor-alder", "alder = 17\nprint(False)").meddelanden[0];
    expect(fast).toContain("i stället för färdiga värden?");
    const grans = medFacit("m3-jamfor-alder", ">=", ">").meddelanden[0];
    expect(grans).toContain("när `alder` är `18` ska utskriften vara `True`, men programmet skrev `False`.");
    expect(grans).not.toContain("färdiga värden");
    expect(grans).toContain("Stegvis");
    expect(medFacit("m3-elif-temp", "elif temp > 10", "if temp > 10").meddelanden[0]).toContain("skrev `Varmt` och `Lagom` (2 rader)");
    expect(ge("m3-if-varmt", 'temp = 25\nprint("Varmt")').meddelanden[0]).toContain("ska programmet inte skriva ut något, men det skrev `Varmt`");
  });

  test("the text in input() and None in the output are explained", () => {
    expect(medFacit("m3-else-input", "input()", 'input("Tal? ")').meddelanden[1]).toContain("räknas som utskrift");
    expect(ge("m5-andra-lagg-till", "tal = [1, 2, 3]\nprint(tal.append(4))").meddelanden[1]).toContain("ändrar listan på plats");
  });
});

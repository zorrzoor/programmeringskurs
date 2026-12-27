// @vitest-environment node
// The advice for common beginner mistakes, with real code (#273): what the explanation must say, and must not say.
import { loadPyodide } from "pyodide";
import { beforeAll, describe, expect, test } from "vitest";
import { PyEngine, type PyodideLite } from "../src/py/engine.ts";
import { forklaraFel, type PyFel } from "../src/py/felmeddelanden.ts";

let e: PyEngine;
beforeAll(async () => {
  e = new PyEngine((await loadPyodide()) as unknown as PyodideLite);
}, 60_000);

const filer = { "f.csv": "vara,antal\nte,2\n" };
const text = (kod: string): string => {
  const { fel } = e.run(kod, { filer, stdin: ["7", "8"] });
  expect(fel, kod).not.toBeNull();
  const f = forklaraFel(fel as PyFel);
  expect(f.rubrik, kod).not.toBe("Programmet stoppades av ett fel");
  // Python's own text is shown below the explanation, not twice.
  expect(f.tips).not.toContain("Pythons egen text");
  return `${f.rubrik}. ${f.forklaring} ${f.tips}`;
};
const om = (rad: string) => `a = 3\nif a > 5:\n    print(1)\n${rad}\n    print(2)`;
const sql = (fraga: string) => `import sqlite3\nd = sqlite3.connect(":memory:")\nd.executescript("CREATE TABLE a (id INT); CREATE TABLE b (id INT, a_id INT);")\nd.execute("${fraga}")`;

const RAD: [string, string][] = [
  // how the row is written
  ['bil = {"marke" = "Volvo"}', "kolon mellan|kolon, inte ="],
  ['bil = {\n    "marke" = "Volvo",\n}', "kolon, inte ="],
  ["bil = {marke = 1}", "kolon, inte ="],
  ['s = "a"\nif s = "b":\n    print(1)', "= och == är olika saker"],
  ["i = 1\nwhile i = 5:\n    print(1)", "= och == är olika saker"],
  ["tal = 4\nif tal % 2 = 0:\n    print(1)", "= och == är olika saker"],
  ["print(7=5)", "= och == är olika saker"],
  [om("else a < 2:"), "else har inget villkor"],
  [om("else if a < 2:"), "`elif`"],
  [om("elseif a < 2:"), "`elif`"],
  [om("elif:"), "Villkoret saknas"],
  ["If 3 > 2:\n    print(1)", "Skriv `if`"],
  ["if 3 > 2 AND 1 < 2:\n    print(1)", "Skriv `and`"],
  ["i = 2\nprint(5 x i)", "`5 \\* i`"],
  ["print(09)", "9 i stället för 09"],
  ["return 5", "`def`"],
  ["break", "`for` eller `while`"],
  ["def f():\nprint(1)", "Efter `def`"],
  ['def visa(s):\n    pass\nvisa("WHERE k = "dryck"")', "enkla citattecken"],
  // names
  ["print(math.sqrt(4))", "`import math`"],
  ["tal = [1]\nappend(4)", "`tal.append\\(4\\)`"],
  ["tal = [1]\nsort(tal)", "`sorted\\(tal\\)`"],
  ["tal = [1]\ntal.apend(4)", "Menade du `append`"],
  ["import math\nmath.sqr(4)", "Menade du `sqrt`"],
  ["from collections import counter", "Menade du `Counter`"],
  ["pris = 1\nprint(prs)", "Menade du `pris`"],
  ["def tack():\n    pass\ntak()", "Menade du `tack`"],
  // kinds of values
  ['frukt = ["a"]\nprint(frukt(0))', "`frukt\\[0\\]`"],
  ['bil = {"a": 1}\nprint(bil("a"))', "ett uppslag"],
  ["sum = 3\nprint(sum([1]))", "Byt namn på variabeln"],
  ["from datetime import date\nprint(date(2026, 1, 1).year())", "utan parenteser"],
  ['p = [{"a": 1}]\nprint(p["a"])', "loopvariabeln"],
  ["for i in 4:\n    print(i)", "range\\(4\\)"],
  ["for i in range[4]:\n    print(i)", "`range\\(4\\)`"],
  ["print({1, 2}[0])", "`set`"],
  ["print(input() % 2)", "`int\\(...\\)`"],
  ["print(input() < 7)", "`int\\(...\\)`"],
  ["print(input() * input())", "`int\\(...\\)`"],
  ["print(input() - 1)", "`int\\(...\\)`"],
  ['s = 0\ns += "3"', "ett värde från en fil"],
  ['print("a: " + ["b"])', "join"],
  ["x = 3,5\nprint(x + 1)", "`3.5`"],
  ["print(sorted([2, 1], reversed=True))", "Menade du `reverse`"],
  ["import csv\ncsv.DictReader([], delimeter=';')", "Menade du `delimiter`"],
  ["ny = [1].append(2)\nprint(3 in ny)", "Har du sparat svaret från `lista.append"],
  // dictionaries, files and SQL
  ['s = {}\ns["a"] = s["a"] + 1', ".get\\(vara, 0\\)"],
  ['s = {}\ns["a"] += 1', ".get\\(vara, 0\\)"],
  ['s = {"mat": 1}\nprint(s["k"])', "ingen nyckel som heter"],
  ['s = {"a": 1}\nfor p, t in s:\n    print(p)', "`.items\\(\\)`"],
  ['s = {"abc": 1}\nfor p, t in s:\n    print(p)', "`.items\\(\\)`"],
  ["a, b = [1, 2, 3]", "Antalet variabler"],
  ['with open("rapport.txt", encoding="utf-8") as ut:\n    ut.write("a")', 'behövs `"w"`'],
  ['with open("f.csv") as f:\n    pass\nprint(f.read())', "Filen är redan stängd"],
  ['with open("f.csv", "w") as f:\n    print(f.read())', 'Ta bort `"w"`'],
  ['with open("f.csv") as f:\n    f.write("a")', 'Lägg till `"w"`'],
  ['with open("u.txt", "w") as f:\n    f.write(3)', "str\\(summa\\)"],
  ['import csv\ncsv.DictWriter(open("u", "w"), fieldnames=["a"]).writerow({"a": 1}, 2)', "`writerow` vill ha 1 värde men fick 2"],
  ['import csv\ncsv.writer(open("u", "w")).writerow("a", 2)', "`writerow` vill ha 1 värde men fick 2"],
  ['import csv\ncsv.DictWriter(open("u", "w"), fieldnames=["a"]).writerow({"b": 1})', "innehåller `b`"],
  [sql("SELECT 1 WHERE COUNT(*) > 2"), "`HAVING`"],
  [sql("SELECT * FROM a JOIN b ON id = a_id"), "`varor.id`"],
  [sql("SELECT 1 LIMIT 1 ORDER BY 1"), "ORDER BY, LIMIT"],
];

describe("advice for common mistakes (#273)", () => {
  test.each(RAD)("%j", (kod, re) => {
    expect(text(kod)).toMatch(new RegExp(re));
  });

  test("a similar row with another mistake does not get the special advice", () => {
    expect(text("for i in range(3)\n    print(i)")).toContain("Ett kolon saknas");
    expect(text('print("a" 5)')).toContain("komma");
    expect(text('print("If AND" 5 5)')).not.toContain("små bokstäver");
    expect(text('x = 5\nprint("5 x 3" x)')).not.toContain("Gånger");
    expect(text("tal = 5\ntal.append(3)")).not.toContain("Menade du");
    expect(text("def f(a, b):\n    return a\nf(1, 2, 3)")).toContain("`f` vill ha 2 värden men fick 3");
  });

  test("the row is sent along, also from the step-by-step view", () => {
    expect(e.run("x = 1\n  \nprint(5 / 0)  ").fel?.kod).toBe("print(5 / 0)");
    expect(e.stega("if 1 = 2:\n    pass").fel?.kod).toBe("if 1 = 2:");
  });
});

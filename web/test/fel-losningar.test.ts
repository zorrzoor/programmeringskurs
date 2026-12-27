// @vitest-environment node
// Wrong solutions that beginners write and that the rating must not accept (#271): each is the facit with one mistake.
import { loadPyodide } from "pyodide";
import { beforeAll, describe, expect, test } from "vitest";
import { alla } from "../src/kurs.ts";
import { PyEngine, type PyodideLite } from "../src/py/engine.ts";

let e: PyEngine;
beforeAll(async () => {
  e = new PyEngine((await loadPyodide()) as unknown as PyodideLite);
}, 60_000);

const ovning = (id: string) => {
  for (const b of alla().flatMap((l) => l.block)) if (b.typ === "ovning" && b.id === id) return b;
  throw new Error(`no exercise ${id}`);
};

const SUMMA_BARA_ANTAL: [RegExp, string] = [/ \* int\(rad\["pris"\]\)/, ""];
const BARA_PRIS: [RegExp, string] = [/summor\[vara\] = .*/, 'summor[vara] = int(rad["pris"])'];

// Exercise, the mistake, and what to replace in the facit.
const FEL: [string, string, RegExp, string][] = [
  ["m3-jamfor-alder", "> for minst", />=/, ">"],
  ["m3-if-varmt", ">= for större än", /> 20/, ">= 20"],
  ["m3-if-ratta-indrag", "the if removed", /if .*\n +/, ""],
  ["m3-else-betyg", "> for minst", />=/, ">"],
  ["m3-elif-temp", ">= at the first limit", /> 20/, ">= 20"],
  ["m3-elif-temp", ">= at the second limit", /> 10/, ">= 10"],
  ["m3-elif-biljett", "<= at the first limit", /< 7/, "<= 7"],
  ["m3-elif-biljett", "<= at the second limit", /< 18/, "<= 18"],
  ["m3-och-lagom", "other limits", />= 10 and temp <= 20/, "> 0 and temp < 100"],
  ["m3-och-lagom", "the lower limit not included", />= 10/, "> 10"],
  ["m3-och-lagom", "the upper limit not included", /<= 20/, "< 20"],
  ["m3-eller-helg", "or with only a text", /or dag == /, "or "],
  ["m3-eller-helg", "the wrong second day", /"söndag"/, '"fredag"'],
  ["m3-blandat-rabatt", "> at the first limit", />= 1000/, "> 1000"],
  ["m3-blandat-rabatt", "> at the second limit", />= 500/, "> 500"],
  ["m5-poster-namn-over", ">= for äldre än", /> 28/, ">= 28"],
  ["m5-andra-finns", "only one place in the list", /"Bo" in namn/, 'namn[1] == "Bo"'],
  ["m5-uppslag-skapa", "another key", /"marke"/g, '"märke"'],
  ["m5-blandat-storst", "a fixed place", /print\(storst\)/, "print(tal[1])"],
  ["m5-blandat-storst", "starts at 0", /storst = tal\[0\]/, "storst = 0"],
  ["m5-gruppera-minst", "a fixed place", /print\(minst\)/, "print(sorted(grupper)[1])"],
  ["m7-rakna-dyraste", "int() forgotten", /hogsta = 0([^]*)int\(rad\["pris"\]\)/, 'hogsta = ""$1rad["pris"]'],
  ["m7-grupp-basta", "the price forgotten", ...SUMMA_BARA_ANTAL],
  ["m7-grupp-basta", "the price only", ...BARA_PRIS],
  ["m7-grupp-basta", "the last row only", /summor\.get\(vara, 0\) \+ /, ""],
  ["m7-topp-sist", "key forgotten", /, key=summor\.get/, ""],
  ["m7-topp-sist", "the price only", ...BARA_PRIS],
  ["m7-topp-tva", "the price only", ...BARA_PRIS],
  ["m7-blandat-storkunder", ">= for över", /> 500/, ">= 500"],
  ["m8-sortera-dyrast", "sorts by id", /ORDER BY pris/, "ORDER BY id"],
  ["m8-blandat-dyraste-bakverk", "sorts by name", /ORDER BY pris/, "ORDER BY namn"],
  ["m9-budget-rapport", "fixed categories", /if summor.*:/, 'if k == "mat" or k == "nöje":'],
  ["m9-budget-hela", "fixed last row", /print\("Över budget: .*/, 'print("Över budget: mat, nöje")'],
  ["m9-fraga-visa-ratt", "fixed answer", /"Fel! Rätt svar: " \+ f\["svar"\]/, '"Fel! Rätt svar: 4"'],
  ["m9-rapport-fil", "fixed total", /\{total\}/, "30"],
  ["m10-regex-epost", "the point not escaped", /\\\./, "."],
];

describe("wrong solutions are not accepted (#271)", () => {
  test.each(FEL)("%s: %s", (id, _vad, fran, till) => {
    const b = ovning(id);
    const kod = b.facit.replace(fran, till);
    expect(kod, "the mistake must change the facit").not.toBe(b.facit);
    const k = e.kontrollera(kod, b.ratta, { stdin: b.stdin, filer: b.filer, krav: b.krav });
    expect(k.ok, kod).toBe(false);
    // It is a mistake in the values, so the program itself runs: the learner gets an explanation, not an error.
    expect(k.meddelanden.length).toBeGreaterThan(0);
  });

  test("a dictionary filled in row by row is as right as one written at once", () => {
    const b = ovning("m5-uppslag-skapa");
    const k = e.kontrollera('bil = {}\nbil["marke"] = "Volvo"\nbil["ar"] = 2020\nprint(bil["marke"])', b.ratta, { krav: b.krav });
    expect(k.meddelanden).toEqual([]);
    expect(k.ok).toBe(true);
  });

  test("the explanation says what was different in the file", () => {
    const b = ovning("m7-topp-sist");
    const k = e.kontrollera(b.facit.replace(", key=summor.get", ""), b.ratta, { filer: b.filer });
    expect(k.meddelanden[0]).toContain("när `bulle,4,15` i filen är `bulle,40,15` ska utskriften vara `te`, men programmet skrev `bulle`");
    const f = ovning("m9-rapport-fil");
    const r = e.kontrollera(f.facit.replace("{total}", "30"), f.ratta, { filer: f.filer });
    expect(r.meddelanden[0]).toContain("när filerna innehåller andra tal");
    expect(r.meddelanden[1]).toContain("`Totalt: 65 timmar`");
  });

  test("an exercise that writes a file does not accept the content copied from the task", () => {
    const godkanda: string[] = [];
    for (const b of alla().flatMap((l) => l.block)) {
      if (b.typ !== "ovning" || b.ratta.typ !== "fil") continue;
      const fusk = `${b.start}\nwith open(${JSON.stringify(b.ratta.namn)}, "w", encoding="utf-8") as ut:\n    ut.write(${JSON.stringify(b.ratta.forvantat)})\n`;
      if (e.kontrollera(fusk, b.ratta, { stdin: b.stdin, filer: b.filer }).ok) godkanda.push(b.id);
    }
    expect(godkanda, "add `fall` with other values").toEqual([]);
  });
});

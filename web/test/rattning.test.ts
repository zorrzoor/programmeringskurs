import { describe, expect, test } from "vitest";
import { andraTal, beskrivFall, bytIFiler, jamforFil, jamforUtdata, jamforVariabel, kravMeddelande, normalisera, pyVarde, visaUtskrift } from "../src/py/rattning.ts";

describe("normalisera", () => {
  test("trailing spaces, line endings and blank lines at the end do not count", () => {
    expect(normalisera("a  \r\nb\n\n\n", false)).toEqual(["a", "b"]);
    expect(normalisera("", false)).toEqual([]);
  });
  test("capitals can be ignored", () => {
    expect(normalisera("Hej Åsa", true)).toEqual(["hej åsa"]);
  });
});

describe("jamforUtdata", () => {
  test("equal output gives no messages", () => {
    expect(jamforUtdata("26000\n", "26000", false)).toEqual([]);
    expect(jamforUtdata("Hej", "hej", true)).toEqual([]);
  });
  test("nothing printed", () => {
    expect(jamforUtdata("", "5", false)[0]).toContain("inte ut något");
  });
  test("a wrong line is pointed out", () => {
    expect(jamforUtdata("5\n", "6", false)).toEqual(["På rad 1 av utskriften skrev du `5`, men vi ville ha `6`"]);
  });
  test("too many and too few lines", () => {
    expect(jamforUtdata("1\n2\n3", "1\n2", false)).toEqual(["Du skrev ut 3 rader, men vi väntade oss 2.", "Du har en extra rad i slutet: `3`"]);
    expect(jamforUtdata("1", "1\n2", false)).toEqual(["Du skrev ut 1 rad, men vi väntade oss 2.", "Det saknas en rad i slutet: vi ville ha `2`"]);
  });
  test("blank lines are shown in words", () => {
    expect(jamforUtdata("a\n\nb", "a\nb", false)[1]).toContain("(en tom rad)");
  });
});

describe("jamforVariabel", () => {
  test("missing, wrong and right", () => {
    expect(jamforVariabel("lon", { finns: false, lika: false, faktisk: "" }, 1)[0]).toContain("finns inte");
    expect(jamforVariabel("lon", { finns: true, lika: false, faktisk: "25000" }, 26000)).toEqual(["`lon` har värdet `25000`, men det ska vara `26000`."]);
    expect(jamforVariabel("lon", { finns: true, lika: true, faktisk: "26000" }, 26000)).toEqual([]);
  });
});

describe("jamforFil", () => {
  test("says what is wrong with a file, and nothing when it matches", () => {
    expect(jamforFil("ut.txt", { finns: true, text: "a\nb\n" }, "a\nb")).toEqual([]);
    expect(jamforFil("ut.txt", { finns: false, text: "" }, "a")[0]).toContain("finns inte");
    expect(jamforFil("ut.txt", { finns: true, text: "" }, "a")[0]).toContain("är tom");
    expect(jamforFil("ut.txt", { finns: true, text: "a\nx\n" }, "a\nb")).toEqual(["På rad 2 i filen står `x`, men vi ville ha `b`"]);
    expect(jamforFil("ut.txt", { finns: true, text: "a\nb\nc\n" }, "a\nb")[1]).toContain("extra rad");
  });
});

describe("skillnad: the rating is strict but says what differs", () => {
  test("each simple difference gets its own message", () => {
    expect(jamforUtdata("Klart", "Klart.", false)[0]).toBe("På rad 1 saknas ett . sist: du skrev `Klart`, vi ville ha `Klart.`");
    expect(jamforUtdata("Klart!!", "Klart!", false)[0]).toContain("för mycket sist");
    expect(jamforUtdata("hej", "Hej", false)[0]).toContain("stora och små bokstäver");
    expect(jamforUtdata("2,5", "2.5", false)[0]).toContain("Decimaltal skrivs med punkt");
    expect(jamforUtdata("a  b", "a b", false)[0]).toContain("antalet mellanslag");
    expect(jamforUtdata("5", "6", false)[0]).toBe("På rad 1 av utskriften skrev du `5`, men vi ville ha `6`");
  });
  test("a comma in a decimal in a variable gets a hint", () => {
    expect(jamforVariabel("pris", { finns: true, lika: false, faktisk: "(12, 5)" }, 12.5)).toHaveLength(2);
    expect(jamforVariabel("pris", { finns: true, lika: false, faktisk: "12" }, 12.5)).toHaveLength(1);
  });
  test("every requirement has a message", () => {
    for (const k of ["uträkning", "kommentar-först", "kommentar", "f-sträng", "for", "while", "loop", "and", "or", "break", "continue", "funktion", "import:math", "anropa:len", "inte-anropa:max"]) {
      expect(kravMeddelande(k)).toMatch(/^Uppgiften ber/);
    }
  });

  describe("lines in any order (#203)", () => {
    test("the same lines in another order are right, but only with ordning: fri", () => {
      expect(jamforUtdata("kaffe\nbulle\n", "bulle\nkaffe", false, true)).toEqual([]);
      expect(jamforUtdata("kaffe\nbulle\n", "bulle\nkaffe", false)).not.toEqual([]);
    });

    test("missing and extra lines are named, a line counts as often as it is wanted", () => {
      expect(jamforUtdata("te\nkaka\n", "te\nbulle\nkaka", false, true)).toEqual([
        "Ordningen på raderna spelar ingen roll här, men innehållet stämmer inte.",
        "Det saknas: `bulle`",
      ]);
      expect(jamforUtdata("te\nte\n", "te", false, true)).toEqual([
        "Ordningen på raderna spelar ingen roll här, men innehållet stämmer inte.",
        "Det här ska inte vara med: `te`",
      ]);
      expect(jamforUtdata("", "te", false, true)).toEqual(["Programmet skrev inte ut något. Glömde du `print(...)`?"]);
    });
  });
});

describe("cases with other numbers in the files (#220)", () => {
  test("every whole number n becomes 2n + 1 (also each side of a decimal comma), a decimal with a point and words stay", () => {
    expect(andraTal({ "a.csv": "vara,antal,pris\nkaffe,4,30\nte,3,25", "b.txt": "lön 31583,39 och 2.5" })).toEqual({
      "a.csv": "vara,antal,pris\nkaffe,9,61\nte,7,51",
      "b.txt": "lön 63167,79 och 2.5",
    });
    expect(andraTal(undefined)).toBeUndefined();
  });

  test("text in the files can be replaced, so that the order between the values changes (#271)", () => {
    expect(bytIFiler({ "a.csv": "te,2,25\nte,1,25" }, { "te,1,25": "te,9,25" })).toEqual({ "a.csv": "te,2,25\nte,9,25" });
    expect(bytIFiler(undefined, { a: "b" })).toBeUndefined();
    expect(beskrivFall({ byt: { "te,1,25": "te,9,25" } })).toBe("när `te,1,25` i filen är `te,9,25`");
  });

  test("the case is described in words", () => {
    expect(beskrivFall({ andraTal: true })).toBe("när filerna innehåller andra tal");
    expect(beskrivFall({ varden: { betyg: 75 } })).toBe("när `betyg` är `75`");
    expect(kravMeddelande("sql:HAVING")).toContain("`HAVING`");
  });
});


describe("values and output in a sentence (#272)", () => {
  test("values are written as Python writes them", () => {
    expect([true, false, null, 2.5, "Åsa", "it's", ["a", 1], { a: [true] }].map((v) => pyVarde(v))).toEqual(["True", "False", "None", "2.5", "'Åsa'", '"it\'s"', "['a', 1]", "{'a': [True]}"]);
    expect(pyVarde("a\nb\\d", '"')).toBe('"a\\nb\\\\d"');
  });
  test("several lines are told apart", () => {
    expect(visaUtskrift("")).toBe("ingenting");
    expect(visaUtskrift("a\n")).toBe("`a`");
    expect(visaUtskrift("a\n\nb")).toBe("`a`, (en tom rad) och `b` (3 rader)");
  });
});

// Python's errors explained in Swedish, calmly (docs/koncept.md §8): an error is information, not a failure. The
// original text from Python is always kept and shown too, so that the learner can recognise it later.
export interface PyFel {
  typ: string;
  meddelande: string;
  rad: number | null;
  /** The row itself: Python often says the same about different mistakes, and the row tells them apart (#273). */
  kod?: string;
  /** For an unknown name (a variable, a method, something to import): the name the learner probably meant (python-kod.ts). Left out when nothing is close enough. */
  forslag?: string;
}

export interface Forklaring {
  rubrik: string;
  forklaring: string;
  tips: string;
}

const q = (s: string) => `\`${s}\``;

interface Regel {
  typ: RegExp;
  meddelande?: RegExp;
  /** Something the row must look like. Not used when the row is unknown. */
  kod?: (kod: string) => boolean;
  gor: (m: RegExpExecArray | null, fel: PyFel) => { rubrik: string; forklaring: string; tips?: string };
}

const varden = (n: number) => (n === 0 ? "inga värden" : `${n} ${n === 1 ? "värde" : "värden"}`);

/** Python's list of names, "'a', 'b', and 'c'", as Swedish text with the names in code style. */
const namnlista = (s: string) => s.replace(/,? and /g, " och ").replace(/'(\w+)'/g, (_, namn: string) => q(namn));

/** The row without the texts in it, so that a word inside quotes is not taken for code. */
const utanText = (kod: string) => kod.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""');

const VERSALA = /(?:^|\s)(If|IF|Else|ELSE|Elif|ELIF|For|FOR|While|WHILE|Def|DEF|Return|RETURN|Import|IMPORT|From|FROM|And|AND|Or|OR|Not|NOT|In|IN)(?=[\s:(]|$)/;

const MODULER = "math|random|csv|re|sqlite3|datetime|json";

const TILL_TAL = "Svaret från input() och allt som läses från en fil är text, även siffror. Gör om det till ett tal först med `int(...)` eller `float(...)`.";

// The first rule that fits is used: a narrow one must stand before a wider one for the same type.
const REGLER: Regel[] = [
  {
    typ: /^NameError$/,
    meddelande: /name '(append|sort|remove|insert)' is not defined/,
    gor: (m) => ({
      rubrik: "Listans namn saknas framför",
      forklaring: `${q(m?.[1] ?? "?")} hör till en lista och skrivs efter listans namn, med en punkt emellan.`,
      tips: m?.[1] === "sort" ? "Skriv till exempel `tal.sort()`, eller `sorted(tal)` för en ny sorterad lista." : `Skriv till exempel ${q(`tal.${m?.[1]}(4)`)}.`,
    }),
  },
  {
    typ: /^NameError$/,
    meddelande: new RegExp(`name '(${MODULER})' is not defined`),
    gor: (m) => ({
      rubrik: "Modulen är inte hämtad",
      forklaring: `${q(m?.[1] ?? "?")} är en modul, och den måste hämtas innan du kan använda den.`,
      tips: `Skriv ${q(`import ${m?.[1]}`)} högst upp i programmet.`,
    }),
  },
  {
    typ: /^NameError$/,
    meddelande: /name '(.+)' is not defined/,
    gor: (m, fel) => ({
      rubrik: "Python känner inte till namnet",
      forklaring: `Python hittar inget som heter ${q(m?.[1] ?? "?")}.${fel.forslag ? ` Menade du ${q(fel.forslag)}?` : ""}`,
      tips: fel.forslag
        ? "Namnet ska skrivas likadant överallt, och Python skiljer på stora och små bokstäver. Är det en text ska den stå inom citattecken."
        : "Har du stavat fel? Python skiljer på stora och små bokstäver. Eller har du glömt att skapa variabeln på en rad högre upp? Är det en text ska den stå inom citattecken.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /'(.)' was never closed/,
    gor: (m) => ({
      rubrik: "En parentes eller ett tecken stängs aldrig",
      forklaring: `Du har öppnat ${q(m?.[1] ?? "(")} men aldrig stängt det.`,
      tips: "Titta på raden och räkna: varje öppnande parentes ska ha en stängande.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /unterminated string literal|unterminated triple-quoted string/,
    gor: () => ({
      rubrik: "En text avslutas aldrig",
      forklaring: "En text ska börja och sluta med samma sorts citattecken, men här saknas det avslutande.",
      tips: 'Skriv till citattecknet på slutet, till exempel print("Hej").',
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /expected ':'|invalid syntax/,
    kod: (kod) => /^(else\s+if|elseif|elsif)\b/i.test(kod),
    gor: () => ({
      rubrik: "Ett villkor till skrivs med elif",
      forklaring: "I Python skrivs \"annars om\" som ett enda ord: `elif`.",
      tips: "Skriv till exempel `elif temp > 10:`.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /expected ':'/,
    kod: (kod) => /^else\b\s*[^:\s]/.test(kod),
    gor: () => ({
      rubrik: "else har inget villkor",
      forklaring: "`else` betyder \"annars\": den tar allt som blev över, så det ska bara stå ett kolon efter.",
      tips: "Skriv `else:`. Vill du pröva ett villkor till heter det `elif`, till exempel `elif temp > 10:`.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /invalid syntax/,
    kod: (kod) => /^(if|elif|while)\s*:/.test(kod),
    gor: () => ({
      rubrik: "Villkoret saknas",
      forklaring: "Efter `if`, `elif` och `while` ska det stå ett villkor, före kolonet.",
      tips: "Skriv till exempel `elif temp > 10:`. Ska raden ta allt som blev över heter den `else:`.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /invalid syntax/,
    kod: (kod) => VERSALA.test(utanText(kod)),
    gor: (_m, fel) => ({
      rubrik: "Pythons ord skrivs med små bokstäver",
      forklaring: `Python skiljer på stora och små bokstäver, och ${q(VERSALA.exec(utanText(fel.kod ?? ""))?.[1] ?? "If")} betyder inget för Python.`,
      tips: `Skriv ${q((VERSALA.exec(utanText(fel.kod ?? ""))?.[1] ?? "if").toLowerCase())}.`,
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /expected ':'/,
    gor: () => ({
      rubrik: "Ett kolon saknas",
      forklaring: `Raden ska sluta med ett kolon (${q(":")}).`,
      tips: "Rader som börjar med if, else, for, while och def slutar alltid med kolon.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /unmatched '(.)'/,
    gor: (m) => ({
      rubrik: "Ett stängande tecken har ingen start",
      forklaring: `Det finns en ${q(m?.[1] ?? ")")} utan en motsvarande öppnande parentes.`,
      tips: "Ta bort den extra, eller lägg till parentesen som saknas tidigare på raden.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /invalid syntax/,
    kod: (kod) => /[\w)] x [\w(]/.test(utanText(kod)),
    gor: () => ({
      rubrik: "Gånger skrivs med *",
      forklaring: "I Python är `x` ett namn, inte ett gångertecken.",
      tips: "Skriv till exempel `5 * i`.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /Is this intended to be part of the string/,
    gor: () => ({
      rubrik: "Texten tar slut för tidigt",
      forklaring: "Citattecknet inne i texten avslutar den, så resten av raden blir obegriplig för Python.",
      tips: "Använd den andra sortens citattecken inuti: `'dryck'` inne i en text med `\"`. I en SQL-fråga ska texter alltid stå inom enkla citattecken.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /Perhaps you forgot a comma/,
    gor: () => ({
      rubrik: "Kanske saknas ett komma",
      forklaring: "Python förstår inte raden. Det ser ut som att två saker står bredvid varandra utan komma mellan.",
      tips: 'Om du skriver ut flera saker: print("Summan är", summa) med ett komma mellan.',
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /Maybe you meant '=='/,
    kod: (kod) => /\{\s*(?:"[^"]*"|'[^']*'|\w+)\s*=(?!=)/.test(kod) || /^(?:"[^"]*"|'[^']*')\s*=(?!=).*,$/.test(kod),
    gor: () => ({
      rubrik: "I ett uppslag står det kolon, inte =",
      forklaring: "Mellan nyckeln och värdet i ett uppslag ska det stå ett kolon.",
      tips: "Skriv till exempel `{\"marke\": \"Volvo\", \"ar\": 2020}`.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /Maybe you meant '=='|perhaps you meant "=="/,
    gor: () => ({
      rubrik: "= och == är olika saker",
      forklaring: `${q("=")} betyder "spara i" medan ${q("==")} betyder "är lika med" (en jämförelse).`,
      tips: "Om du vill jämföra två saker ska du använda dubbla likhetstecken.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /Missing parentheses in call to 'print'/,
    gor: () => ({
      rubrik: "print behöver parenteser",
      forklaring: "I Python skrivs det som ska skrivas ut inom parenteser.",
      tips: 'Skriv print("Hej") i stället för print "Hej".',
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /leading zeros in decimal/,
    gor: () => ({
      rubrik: "Tal skrivs utan nolla först",
      forklaring: "Ett heltal får inte börja med 0 i Python.",
      tips: "Skriv 9 i stället för 09, till exempel `date(2026, 9, 18)`.",
    }),
  },
  {
    typ: /^SyntaxError$/,
    meddelande: /'(return|break|continue)' (?:outside|not properly)/,
    gor: (m) => ({
      rubrik: `${m?.[1]} står på fel ställe`,
      forklaring: m?.[1] === "return" ? "`return` får bara stå inne i en funktion." : `${q(m?.[1] ?? "break")} får bara stå inne i en loop.`,
      tips: `Kolla indraget: raden ska vara inflyttad under ${m?.[1] === "return" ? "`def`" : "`for` eller `while`"}.`,
    }),
  },
  {
    typ: /^SyntaxError$/,
    gor: (_m, fel) => ({
      rubrik: "Python förstår inte hur raden är skriven",
      forklaring: `Det är ett skrivfel i koden (Python kallar det ${q("SyntaxError")}). Felet ligger oftast på raden Python pekar ut, eller på raden strax innan.`,
      tips: "Läs raden långsamt. Saknas ett citattecken, en parentes eller ett kolon?",
    }),
  },
  {
    typ: /^(IndentationError|TabError)$/,
    meddelande: /expected an indented block after '?(\w+)'?/,
    gor: (m) => ({
      rubrik: "Raden efter ska flyttas in",
      forklaring: `Efter ${q(m?.[1] === "function" ? "def" : (m?.[1] ?? "if"))} ska nästa rad ha ett indrag, alltså några mellanslag först.`,
      tips: "Använd fyra mellanslag. Raderna som hör ihop ska ligga lika långt in.",
    }),
  },
  {
    typ: /^(IndentationError|TabError)$/,
    gor: () => ({
      rubrik: "Indraget stämmer inte",
      forklaring: "Raderna börjar inte lika långt in som de borde. I Python betyder indraget vilka rader som hör ihop.",
      tips: "Gör så att rader som hör ihop börjar på exakt samma ställe, och att de som hör till en if eller for är indragna med fyra mellanslag.",
    }),
  },
  {
    typ: /^UnboundLocalError$/,
    meddelande: /local variable '(.+?)'/,
    gor: (m) => ({
      rubrik: "Variabeln har inget värde än inne i funktionen",
      forklaring: `Funktionen ändrar ${q(m?.[1] ?? "?")}, och då räknar Python den som funktionens egen variabel. Den har inte fått något värde när raden körs, även om det finns en variabel med samma namn utanför.`,
      tips: "Skicka in värdet som en parameter och lämna tillbaka det nya med return. Eller ge variabeln ett värde först i funktionen.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /NoneType/,
    gor: () => ({
      rubrik: "Ett värde saknas",
      forklaring: `Något på raden är ${q("None")}, som betyder "inget", och det går inte att räkna med eller använda som ett vanligt värde.`,
      tips: "Har du sparat svaret från `lista.append(...)` eller `lista.sort()`? De ändrar listan på plats och ger None, så skriv dem på en egen rad. Kommer värdet från en egen funktion saknas troligen `return` i den: print visar bara värdet, return lämnar tillbaka det.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /can only concatenate str \(not "list"\)/,
    gor: () => ({
      rubrik: "En text och en lista går inte att sätta ihop med +",
      forklaring: "Du försökte lägga en lista efter en text med `+`.",
      tips: "Gör om listan till en text: `\", \".join(lista)` sätter ihop texterna i den med komma emellan. Eller skriv ut dem med komma: `print(\"Svar:\", lista)`.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /can only concatenate tuple|'tuple' and|and 'tuple'/,
    gor: () => ({
      rubrik: "Kanske ett komma i ett decimaltal",
      forklaring: "`3,5` blir två värden i Python, 3 och 5, och dem går det inte att räkna med som ett tal.",
      tips: "Decimaltal skrivs med punkt: `3.5`.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /can only concatenate list|unsupported operand type\(s\) for \+=?: (?:'\w+' and 'list'|'list' and '\w+')/,
    gor: () => ({
      rubrik: "En lista går bara att sätta ihop med en annan lista",
      forklaring: `Du försökte använda ${q("+")} mellan en lista och något som inte är en lista.`,
      tips: "Vill du lägga till ett värde sist i listan: skriv lista.append(värde). Vill du använda ett av värdena i listan: skriv dess plats, till exempel lista[0].",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /can only concatenate str \(not "(?:int|float)"\) to str|unsupported operand type\(s\) for \+=?: (?:'(?:int|float)' and 'str'|'str' and '(?:int|float)')/,
    gor: () => ({
      rubrik: "Text och tal går inte att sätta ihop med +",
      forklaring: `Du försökte lägga ihop en text och ett tal med ${q("+")}. Det är som att försöka lägga ihop ordet "sju" med siffran 7.`,
      tips: "Vill du skriva ut talet i en text: gör om det med str(...), eller skriv en f-sträng: f\"Du är {alder} år\". Vill du räkna med ett svar från input() eller ett värde från en fil: gör om det till ett tal med int(...) eller float(...).",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /got an unexpected keyword argument '(\w+)'\. Did you mean '(\w+)'/,
    gor: (m) => ({
      rubrik: "Funktionen har ingen sådan parameter",
      forklaring: `Det finns ingen parameter som heter ${q(m?.[1] ?? "?")}. Menade du ${q(m?.[2] ?? "?")}?`,
      tips: "Namnet före = inne i parentesen måste vara skrivet precis som funktionen vill ha det.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /(?:'(\w+)' is an invalid keyword argument for (\w+)\(\)|(print|input|len|int|float|str|sum|max|min|round|sorted)\(\) got an unexpected keyword argument '(\w+)')/,
    gor: (m) => ({
      rubrik: "Ett = där det ska vara ==, eller ett namn som inte finns",
      forklaring: `Inom parentesen till ${q(m?.[2] ?? m?.[3] ?? "funktionen")} står ${q(`${m?.[1] ?? m?.[4] ?? "namn"} = …`)}. Ett enkelt = sparar ett värde, det jämför inte.`,
      tips: `Vill du jämföra två värden ska du skriva ${q("==")}, till exempel ${q('namn == "Anna"')}. Vill du skriva ut en text, sätt den inom citattecken.`,
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /(\w+)\(\) got an unexpected keyword argument '(\w+)'/,
    gor: (m) => ({
      rubrik: "Funktionen har ingen sådan parameter",
      forklaring: `Du skrev ${q(`${m?.[2]} = …`)} i anropet, men ${q(m?.[1] ?? "?")} har ingen parameter som heter ${q(m?.[2] ?? "?")}.`,
      tips: "Titta på def-raden: namnet ska vara stavat likadant där och i anropet. Vill du jämföra två värden ska du skriva `==`.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /(\w+)\(\) missing \d+ required positional arguments?: (.+)/,
    gor: (m) => ({
      rubrik: "Funktionen fick för få värden",
      forklaring: `Du anropade ${q(m?.[1] ?? "?")} utan att skicka med något värde till ${namnlista(m?.[2] ?? "?")}.`,
      tips: "Skriv ett värde inom parentesen för varje parameter på def-raden, med komma mellan.",
    }),
  },
  {
    // Python counts the value before the dot too, so one less is what the learner sees.
    typ: /^TypeError$/,
    meddelande: /\w+\.(\w+)\(\) takes (?:(\d+) positional arguments? but (\d+) (?:was|were) given|exactly one argument \((\d+) given\))/,
    gor: (m) => ({
      rubrik: "Fel antal värden till funktionen",
      forklaring: `${q(m?.[1] ?? "?")} vill ha ${varden(m?.[2] ? Number(m[2]) - 1 : 1)} men fick ${m?.[3] ? Number(m[3]) - 1 : m?.[4]}.`,
      tips: m?.[1] === "writerow" ? "Hela raden skickas som ett enda värde: ett uppslag till DictWriter, `writerow({\"vara\": \"te\", \"antal\": 2})`, eller en lista till writer, `writerow([\"te\", 2])`." : "Skicka ett värde i taget, eller sätt ihop dem till ett först.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /(\w+)\(\) takes (\d+) positional arguments? but (\d+) (?:was|were) given/,
    gor: (m) => ({
      rubrik: "Fel antal värden till funktionen",
      forklaring: `Funktionen ${q(m?.[1] ?? "?")} vill ha ${varden(Number(m?.[2]))} men fick ${m?.[3]}.`,
      tips: "Titta på hur funktionen är skriven (def-raden) och hur du anropar den. Antalet ska vara lika.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /'(list|dict|tuple)' object is not callable/,
    kod: (kod) => !/\b(list|dict|tuple|sum|print|len|max|min|set|str|int)\s*\(\s*\)?$|\b(list|dict|tuple)\(/.test(kod),
    gor: (m) => ({
      rubrik: "Hakparenteser, inte runda parenteser",
      forklaring: `Du skrev runda parenteser efter ${m?.[1] === "dict" ? "ett uppslag" : "en lista"}, som om det vore en funktion.`,
      tips: m?.[1] === "dict" ? "Hämta ett värde med hakparenteser: `bil[\"marke\"]`." : "Hämta ett värde med hakparenteser: `frukt[0]`.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /'int' object is not callable/,
    kod: (kod) => /\.(days|year|month|day)\(\)/.test(kod),
    gor: () => ({
      rubrik: "Parenteserna ska bort",
      forklaring: "`.days`, `.year`, `.month` och `.day` är färdiga värden, inte funktioner.",
      tips: "Skriv till exempel `skillnad.days`, utan parenteser.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /'(\w+)' object is not callable/,
    gor: (m) => ({
      rubrik: "Du försöker använda något som en funktion",
      forklaring: `Något av typen ${q(m?.[1] ?? "?")} följs av parenteser, som om det vore ett kommando.`,
      tips: "Har du döpt en variabel till samma namn som ett kommando, till exempel print eller sum? Byt namn på variabeln.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /list indices must be integers or slices, not str/,
    gor: () => ({
      rubrik: "Du använder hela listan, inte en post",
      forklaring: "En lista har platser med nummer, men du skrev en text inom hakparenteserna.",
      tips: "Är det en lista av poster? Använd loopvariabeln: `for p in personer:` och sedan `p[\"alder\"]`. Vill du ha en viss plats ska det vara ett tal: `personer[0]`.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /'(?:int|float)' object is not iterable/,
    gor: () => ({
      rubrik: "Ett tal går inte att gå igenom",
      forklaring: "Här behövs något med flera värden, som en lista, men det är ett enda tal.",
      tips: "Vill du upprepa något ett visst antal gånger: `for i in range(4):`.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /type '(\w+)' is not subscriptable|'(?:type|function|builtin_function_or_method)' object is not subscriptable/,
    gor: () => ({
      rubrik: "Runda parenteser, inte hakparenteser",
      forklaring: "En funktion anropas med runda parenteser.",
      tips: "Skriv till exempel `range(4)` eller `len(lista)`.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /'set' object is not subscriptable/,
    gor: () => ({
      rubrik: "En mängd har inga platser",
      forklaring: "En mängd (`set`) har ingen ordning, så det går inte att be om en viss plats.",
      tips: "Gör om den till en sorterad lista först: `sorted(unika)[0]`.",
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /not all arguments converted during string formatting/,
    gor: () => ({
      rubrik: "Du räknar med en text",
      forklaring: "Ett av värdena är en text, och `%` ger bara resten vid delning när båda är tal.",
      tips: TILL_TAL,
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /not supported between instances of (?:'str' and '(?:int|float)'|'(?:int|float)' and 'str')/,
    gor: () => ({
      rubrik: "Text och tal går inte att jämföra",
      forklaring: "Det ena värdet är en text och det andra ett tal, och då vet Python inte vilket som är störst.",
      tips: TILL_TAL,
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /can't multiply sequence by non-int of type 'str'|unsupported operand type\(s\) for [^+\s]+: (?:'str' and '(?:str|int|float)'|'(?:int|float)' and 'str')/,
    gor: () => ({
      rubrik: "Du räknar med en text",
      forklaring: "Minst ett av värdena är en text, och det går inte att räkna med.",
      tips: TILL_TAL,
    }),
  },
  {
    typ: /^TypeError$/,
    meddelande: /write\(\) argument must be str/,
    gor: () => ({
      rubrik: "Bara text går att skriva till en fil",
      forklaring: "`write` tar emot en text, men fick något annat.",
      tips: "Gör om värdet till text: `ut.write(str(summa))`, eller använd en f-sträng: `ut.write(f\"{summa}\\n\")`.",
    }),
  },
  {
    typ: /^TypeError$/,
    gor: () => ({
      rubrik: "Typerna passar inte ihop",
      forklaring: "Du försökte göra något med värden av olika sorter som inte går ihop (till exempel text och tal).",
      tips: "Kolla vad som är text och vad som är tal på raden.",
    }),
  },
  {
    typ: /^ZeroDivisionError$/,
    gor: () => ({
      rubrik: "Division med noll",
      forklaring: "Du delade med noll. Det går inte, varken på papper eller i Python.",
      tips: "Kolla värdet du delar med: kan det vara 0?",
    }),
  },
  {
    typ: /^ValueError$/,
    meddelande: /invalid literal for int\(\) with base 10: '(.*)'/,
    gor: (m) => ({
      rubrik: "Det går inte att göra texten till ett heltal",
      forklaring: `Texten ${q(m?.[1] ?? "")} ser inte ut som ett heltal, så int() kan inte göra om den.`,
      tips: "int() klarar bara hela tal som 7 eller 42, inga bokstäver och inga decimaler.",
    }),
  },
  {
    typ: /^ValueError$/,
    meddelande: /could not convert string to float: '(.*)'/,
    gor: (m) => ({
      rubrik: "Det går inte att göra texten till ett tal",
      forklaring: `Texten ${q(m?.[1] ?? "")} går inte att göra om till ett decimaltal.`,
      tips: "Använd punkt som decimaltecken (3.5), inte komma.",
    }),
  },
  {
    typ: /^ValueError$/,
    meddelande: /values to unpack/,
    kod: (kod) => /^for\s+\w+\s*,/.test(kod) && !kod.includes(".items()"),
    gor: () => ({
      rubrik: "Uppslaget ger bara nycklarna",
      forklaring: "Loopen vill ha två värden i varje varv, men en loop över ett uppslag ger bara nyckeln.",
      tips: "Skriv `.items()` efter uppslaget, så får du både nyckel och värde: `for vara, summa in summor.items():`.",
    }),
  },
  {
    typ: /^ValueError$/,
    meddelande: /values to unpack/,
    gor: () => ({
      rubrik: "Antalet variabler stämmer inte",
      forklaring: "Raden delar upp något i flera variabler, men det finns inte lika många värden som variabler.",
      tips: "Räkna variablerna till vänster om `=`, och skriv ut det till höger för att se vad det innehåller.",
    }),
  },
  {
    typ: /^ValueError$/,
    meddelande: /I\/O operation on closed file/,
    gor: () => ({
      rubrik: "Filen är redan stängd",
      forklaring: "När blocket under `with` är slut stängs filen, och då går den inte att läsa eller skriva.",
      tips: "Flytta in raderna som använder filen, så att de hör till `with`. Eller spara innehållet i en lista där inne.",
    }),
  },
  {
    typ: /^ValueError$/,
    meddelande: /fields not in fieldnames: (.+)/,
    gor: (m) => ({
      rubrik: "En kolumn saknas i fieldnames",
      forklaring: `Raden innehåller ${namnlista(m?.[1] ?? "?")}, men den kolumnen står inte i \`fieldnames\`.`,
      tips: "Listan `fieldnames` ska ha med alla nycklar som finns i raderna, stavade likadant.",
    }),
  },
  {
    typ: /^UnsupportedOperation$/,
    meddelande: /not (readable|writable)/,
    gor: (m) => ({
      rubrik: m?.[1] === "readable" ? "Filen är öppnad för att skriva" : "Filen är öppnad för att läsa",
      forklaring: m?.[1] === "readable" ? "Du öppnade filen med `\"w\"`, och då går det bara att skriva till den. Obs: `\"w\"` tömmer också filen." : "Utan `\"w\"` går det bara att läsa filen, inte skriva till den.",
      tips: m?.[1] === "readable" ? "Ta bort `\"w\"` när du ska läsa." : "Lägg till `\"w\"` när du öppnar filen: `open(\"rapport.txt\", \"w\", encoding=\"utf-8\")`.",
    }),
  },
  {
    typ: /^ValueError$/,
    meddelande: /(max|min)\(\).* empty/,
    gor: (m) => ({
      rubrik: "Det finns inget att välja bland",
      forklaring: `${q(`${m?.[1]}()`)} fick en tom lista, och där finns inget ${m?.[1] === "min" ? "minsta" : "största"} värde.`,
      tips: "Skriv ut listan på raden innan. Blev den aldrig fylld, eller valde ett villkor bort allt?",
    }),
  },
  {
    typ: /^UnicodeDecodeError$/,
    gor: () => ({
      rubrik: "Filen är sparad med en annan teckenkodning",
      forklaring: "Python kan inte läsa tecknen i filen, oftast å, ä och ö. Filen är sparad på ett annat sätt än det du angav när du öppnade den.",
      tips: 'Kommer filen från Excel? Prova open(..., encoding="cp1252").',
    }),
  },
  {
    typ: /^FileNotFoundError$/,
    meddelande: /No such file or directory: '(.*)'/,
    gor: (m) => ({
      rubrik: "Filen finns inte",
      forklaring: `Python hittar ingen fil som heter ${q(m?.[1] ?? "?")}.`,
      tips: "Ska programmet skapa filen? Då behövs `\"w\"` som andra värde: `open(\"rapport.txt\", \"w\", encoding=\"utf-8\")`. Ska det läsa en fil: kolla stavningen, och att slutet på namnet är med, till exempel .txt eller .csv.",
    }),
  },
  {
    typ: /^OperationalError$/,
    meddelande: /no such table: (.+)/,
    gor: (m) => ({
      rubrik: "Tabellen finns inte i databasen",
      forklaring: `SQL-frågan använder en tabell som heter ${q(m?.[1] ?? "?")}, men det finns ingen sådan.`,
      tips: "Kolla stavningen efter FROM och JOIN. Tabellernas namn står i filen som visas i lektionen.",
    }),
  },
  {
    typ: /^OperationalError$/,
    meddelande: /no such column: (.+)/,
    gor: (m) => ({
      rubrik: "Kolumnen finns inte i tabellen",
      forklaring: `SQL-frågan använder ${q(m?.[1] ?? "?")} som ett kolumnnamn, men det finns ingen sådan kolumn.`,
      tips: "Kolla stavningen. Är det en text du letar efter ska den stå inom enkla citattecken, till exempel WHERE kategori = 'dryck'.",
    }),
  },
  {
    typ: /^OperationalError$/,
    meddelande: /misuse of aggregate/,
    gor: () => ({
      rubrik: "COUNT och SUM får inte stå i WHERE",
      forklaring: "`WHERE` väljer rader innan de räknas, så där finns ingen summa än.",
      tips: "Villkor på `COUNT(...)` och `SUM(...)` skrivs med `HAVING`, efter `GROUP BY`: `HAVING COUNT(*) > 2`.",
    }),
  },
  {
    typ: /^OperationalError$/,
    meddelande: /ambiguous column name: (.+)/,
    gor: (m) => ({
      rubrik: "Kolumnen finns i båda tabellerna",
      forklaring: `Båda tabellerna har en kolumn som heter ${q(m?.[1] ?? "?")}, och databasen vet inte vilken du menar.`,
      tips: `Skriv tabellens namn framför: ${q(`varor.${m?.[1]}`)}.`,
    }),
  },
  {
    typ: /^OperationalError$/,
    meddelande: /near "(.+)": syntax error|incomplete input/,
    gor: (m) => ({
      rubrik: "SQL-frågan är fel skriven",
      forklaring: m?.[1] ? `Databasen förstår inte frågan. Den fastnade vid ${q(m[1])}, så felet ligger där eller strax innan.` : "Databasen förstår inte frågan. Den tar slut för tidigt.",
      tips: "Delarna ska komma i ordningen SELECT, FROM, JOIN, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT. Saknas ett ord eller ett komma? Felet ligger i SQL-frågan, även om Python pekar ut en annan rad.",
    }),
  },
  {
    typ: /^IndexError$/,
    meddelande: /pop from empty list/,
    gor: () => ({
      rubrik: "Listan är tom",
      forklaring: `${q("pop()")} tar bort ett värde ur listan, men det finns inget kvar att ta bort.`,
      tips: "Kontrollera att listan har något i sig först, till exempel med if len(lista) > 0:",
    }),
  },
  {
    typ: /^IndexError$/,
    meddelande: /string index out of range/,
    gor: () => ({
      rubrik: "Platsen finns inte i texten",
      forklaring: "Du bad om ett tecken på en plats som inte finns. Texten är kortare än så.",
      tips: "Platserna räknas från 0: i texten \"Hej\" är plats 0, 1 och 2 de som finns.",
    }),
  },
  {
    typ: /^IndexError$/,
    gor: () => ({
      rubrik: "Platsen finns inte i listan",
      forklaring: "Du bad om ett element på en plats som inte finns. Listan är kortare än så.",
      tips: "Platserna räknas från 0: i en lista med tre element är plats 0, 1 och 2 de som finns.",
    }),
  },
  {
    typ: /^KeyError$/,
    kod: (kod) => /^(\w+\[.+?\])\s*(?:[+-]=|=\s*\1)/.test(kod),
    gor: (_m, fel) => ({
      rubrik: "Nyckeln har inget värde än",
      forklaring: `Raden räknar vidare på ${q(fel.meddelande)} i uppslaget, men den nyckeln finns inte första gången.`,
      tips: "Börja på 0 när nyckeln saknas: `summor[vara] = summor.get(vara, 0) + 1`.",
    }),
  },
  {
    typ: /^KeyError$/,
    gor: (_m, fel) => ({
      rubrik: "Nyckeln finns inte",
      forklaring: `Det finns ingen nyckel som heter ${q(fel.meddelande)} i uppslaget.`,
      tips: "Kolla stavningen. En nyckel som är en text ska stå inom citattecken, men en variabel som innehåller nyckeln ska inte det. Kommer uppslaget från en CSV-fil med semikolon mellan kolumnerna behövs `delimiter=\";\"`.",
    }),
  },
  {
    typ: /^AttributeError$/,
    gor: (_m, fel) => ({
      rubrik: "Det finns ingen sådan egenskap",
      forklaring: `Du försökte använda en funktion eller egenskap som det här värdet inte har.${fel.forslag ? ` Menade du ${q(fel.forslag)}?` : ""}`,
      tips: "Kolla stavningen, och vilken sorts värde det är: en lista, en text och ett tal kan olika saker.",
    }),
  },
  {
    typ: /^ImportError$/,
    meddelande: /cannot import name '(\w+)' from '(\w+)'/,
    gor: (m, fel) => ({
      rubrik: "Namnet finns inte i modulen",
      forklaring: `Modulen ${q(m?.[2] ?? "?")} finns, men inget i den heter ${q(m?.[1] ?? "?")}.${fel.forslag ? ` Menade du ${q(fel.forslag)}?` : ""}`,
      tips: "Namnet ska skrivas precis som i lektionen: Python skiljer på stora och små bokstäver.",
    }),
  },
  {
    typ: /^(ModuleNotFoundError|ImportError)$/,
    gor: () => ({
      rubrik: "Python hittar inte det du vill hämta",
      forklaring: "Raden med import hittar ingen sådan modul.",
      tips: "Kolla stavningen. Modulernas namn skrivs med små bokstäver.",
    }),
  },
  {
    typ: /^EOFError$/,
    gor: () => ({
      rubrik: "Programmet fick inget svar",
      forklaring: "Programmet bad om ett svar med input(), men det fanns inget svar att ge.",
      tips: "Skriv ditt svar i rutan som visas när programmet väntar, och tryck Skicka.",
    }),
  },
  {
    typ: /^RecursionError$/,
    gor: () => ({
      rubrik: "Funktionen anropar sig själv i all oändlighet",
      forklaring: "En funktion har anropat sig själv om och om igen utan att stanna.",
      tips: "Det måste finnas ett fall där funktionen slutar anropa sig själv.",
    }),
  },
  {
    typ: /^_Timeout$/,
    gor: () => ({
      rubrik: "Programmet tog för lång tid",
      forklaring: "Programmet höll på i över tio sekunder och stoppades, så att sidan inte hänger sig.",
      tips: "Har du en loop som aldrig tar slut? Kontrollera att den har ett villkor som blir sant till slut.",
    }),
  },
  {
    typ: /^_Avbrutet$/,
    gor: () => ({
      rubrik: "Programmet avbröts",
      forklaring: "Programmet väntade på ditt svar när du körde något annat, så det stoppades.",
      tips: "Kör det igen och svara i rutan, eller tryck Stoppa innan du går vidare.",
    }),
  },
  {
    typ: /^_ForMycket$/,
    gor: () => ({
      rubrik: "Programmet skrev ut för mycket",
      forklaring: "Programmet skrev ut väldigt mycket text (över 20 000 tecken) och stoppades.",
      tips: "Har du en loop som aldrig tar slut? Kontrollera att den har ett villkor som blir sant till slut.",
    }),
  },
];

/** Swedish explanation for an error from the engine. Unknown errors get a general one that names the original. */
export function forklaraFel(fel: PyFel): Forklaring {
  for (const regel of REGLER) {
    if (!regel.typ.test(fel.typ)) continue;
    const m = regel.meddelande ? regel.meddelande.exec(fel.meddelande) : null;
    if (regel.meddelande && !m) continue;
    if (regel.kod && !(fel.kod && regel.kod(fel.kod))) continue;
    const r = regel.gor(m, fel);
    return { rubrik: r.rubrik, forklaring: r.forklaring, tips: r.tips ?? "" };
  }
  return {
    rubrik: "Programmet stoppades av ett fel",
    forklaring: `Python stoppade programmet med felet ${q(fel.typ)}.`,
    tips: "Läs Pythons egen text långsamt: den säger oftast vad som är fel.",
  };
}

/** Plain text of the whole explanation (also for tests and a screen reader summary). */
export function felText(fel: PyFel): string {
  const f = forklaraFel(fel);
  return [f.rubrik, fel.rad ? `Rad ${fel.rad}` : "", f.forklaring, f.tips].filter(Boolean).join(". ");
}

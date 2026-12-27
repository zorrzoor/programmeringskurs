---
titel: Läsa en textfil
mal: Efter den här lektionen kan du öppna en fil och läsa innehållet, hela eller rad för rad.
---

## Minns du från modul 5 och 6?

```forutsag
id: m7-minns-1
kod: |
  def dubbla(x):
      print(x * 2)

  svar = dubbla(4)
  print(svar)
alternativ: ["8", "8 och 8", "8 och None", "Ett felmeddelande"]
ratt: 2
forklaring: "Funktionen skriver ut 8 men har inget return, så svar blir None. Med return x * 2 hade svar blivit 8."
```

```forutsag
id: m7-minns-2
kod: |
  pris = {"kaffe": 30}
  pris["te"] = 25
  print(pris["kaffe"] + pris["te"])
svar: "55"
forklaring: "pris[\"te\"] = 25 lägger till en ny nyckel i uppslaget. Sedan slås båda värdena upp och läggs ihop."
```

Den här lektionen har en fil, `namn.txt`. Den följer med varje exempel och övning i lektionen, så du kan öppna den i koden.

```fil
namn: namn.txt
innehall: |
  Anna
  Bo
  Cia
  Dan
```

## Prova först

Kör koden. Ändra sedan filnamnet till något som inte finns och kör igen. Vad händer?

```python-exempel
with open("namn.txt", encoding="utf-8") as fil:
    text = fil.read()
print(text)
print(len(text))
```

## Så öppnar du en fil

`open("namn.txt", encoding="utf-8")` (*öppna*) öppnar filen. Raden `with … as fil:` (*med … som fil*) ser till att filen stängs när indraget är slut, även om något går fel. Inne i indraget kan du läsa:

- `fil.read()` ger **hela** innehållet som en enda text.
- Med en `for`-loop får du **en rad i taget**: `for rad in fil:`.

Varje rad slutar med ett radbyte (`\n`) som följer med. Det tar du bort med `.strip()`, som också tar bort mellanslag i början och slutet.

```ruta
rubrik: Du kanske känner igen det från Excel
text: |
  I Excel öppnas en fil med Arkiv, Öppna, och programmet stänger den när du är klar. `with` gör det åt dig i Python. Skillnaden är att Python läser filen som rå text, utan kolumner och celler.
```

Om filen inte finns får du felet `FileNotFoundError`. Kontrollera stavningen, och att filen verkligen följer med i lektionen.

```forutsag
kod: |
  with open("namn.txt", encoding="utf-8") as fil:
      for rad in fil:
          print(rad.strip() + "!")
alternativ: ["Anna!, Bo!, Cia!, Dan!, på varsin rad", "Anna! Bo! Cia! Dan! på en rad", "Namnen på varsin rad, och ett enda ! sist", "Ett felmeddelande"]
ratt: 0
forklaring: "Loopen tar en rad i taget. strip tar bort radbytet, så att utropstecknet hamnar direkt efter namnet, och print skriver varje namn på en egen rad."
```

## Din tur

```ovning
id: m7-lasa-antal-rader
uppgift: "Läs filen `namn.txt` rad för rad och skriv ut hur många rader den har."
krav: ["anropa:open"]
start: |
  # skriv din kod här
ratta: {utdata: "4"}
ledtradar:
  - Öppna filen med with open(...), och gå igenom raderna med en for-loop.
  - Skapa en räknare före loopen och öka den för varje rad. Skriv ut den efter loopen.
  - |
    Så här kan det se ut. Sista raden har inget indrag:
    antal = 0
    with open("namn.txt", encoding="utf-8") as fil:
        for rad in fil:
            antal = antal + 1
    print(antal)
facit: |
  antal = 0
  with open("namn.txt", encoding="utf-8") as fil:
      for rad in fil:
          antal = antal + 1
  print(antal)
```

```ovning
id: m7-lasa-hej
uppgift: "Skriv ut `Hej` följt av namnet, för varje namn i filen `namn.txt`, till exempel `Hej Anna`."
krav: ["anropa:open"]
start: |
  # skriv din kod här
ratta: {utdata: "Hej Anna\nHej Bo\nHej Cia\nHej Dan"}
ledtradar:
  - Gå igenom filen rad för rad.
  - Använd rad.strip() så att radbytet inte följer med, och en f-sträng.
  - "print(f\"Hej {rad.strip()}\") inne i loopen."
facit: |
  with open("namn.txt", encoding="utf-8") as fil:
      for rad in fil:
          print(f"Hej {rad.strip()}")
```

## Det här lärde du dig

- `with open("fil.txt", encoding="utf-8") as fil:` öppnar och stänger en fil.
- `fil.read()` ger allt som text, och `for rad in fil:` ger en rad i taget.
- `.strip()` tar bort radbytet i slutet av raden.

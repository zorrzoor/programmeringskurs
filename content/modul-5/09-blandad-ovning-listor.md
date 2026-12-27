---
titel: "Blandad övning: listor och uppslag"
mal: Efter den här lektionen har du övat listor, uppslag och loopar tillsammans.
---

## Innan du börjar

Modulens sammanfattning: uppgifter som blandar listor, uppslag, loopar och val. Använd **Stegvis** och ledtrådarna om du fastnar.

## Uppgifter

```ovning
id: m5-blandat-storst
uppgift: "Skriv ut det största talet i listan `tal`, genom att gå igenom listan med en loop och hålla koll på det största hittills. Python har en färdig funktion för det, `max`, som du lär dig i modul 6. Använd den inte här."
krav: ["loop", "inte-anropa:max"]
start: |
  tal = [4, 17, 9, 12]
ratta: {utdata: "17", fall: [{varden: {"tal": [9, 35, 19, 25]}, utdata: "35"}, {varden: {"tal": [21, 3, 8]}, utdata: "21"}, {varden: {"tal": [-5, -9, -2]}, utdata: "-2"}]}
ledtradar:
  - Skapa en variabel för det största hittills, och starta den på det första elementet.
  - Jämför varje element med den, och byt ut den om elementet är större.
  - |
    Så här kan det se ut. Sista raden har inget indrag:
    storst = tal[0]
    for t in tal:
        if t > storst:
            storst = t
    print(storst)
facit: |
  tal = [4, 17, 9, 12]
  storst = tal[0]
  for t in tal:
      if t > storst:
          storst = t
  print(storst)
```

```ovning
id: m5-blandat-ordrakning
uppgift: "Räkna hur många gånger ordet `ja` förekommer i listan `svar`, och skriv ut antalet."
start: |
  svar = ["ja", "nej", "ja", "kanske", "ja"]
ratta: {utdata: "3", fall: [{varden: {"svar": ["nej", "ja", "nej"]}, utdata: "1"}]}
ledtradar:
  - Skapa en räknare som börjar på 0.
  - Gå igenom listan och öka räknaren när elementet är ja.
  - |
    Så här kan det se ut. Sista raden har inget indrag:
    antal = 0
    for s in svar:
        if s == "ja":
            antal = antal + 1
    print(antal)
facit: |
  svar = ["ja", "nej", "ja", "kanske", "ja"]
  antal = 0
  for s in svar:
      if s == "ja":
          antal = antal + 1
  print(antal)
```

```ovning
id: m5-blandat-medelvarde
uppgift: "Räkna ut medelvärdet av talen i listan `tal` (summan delad med antalet) och skriv ut det."
start: |
  tal = [4, 8, 6, 10]
ratta: {utdata: "7.0", fall: [{varden: {"tal": [9, 17, 13, 21]}, utdata: "15.0"}]}
ledtradar:
  - Du behöver summan av talen och antalet element.
  - Summera i en loop, och dela summan med len(tal).
  - |
    Så här kan det se ut. Sista raden har inget indrag:
    total = 0
    for t in tal:
        total = total + t
    print(total / len(tal))
facit: |
  tal = [4, 8, 6, 10]
  total = 0
  for t in tal:
      total = total + t
  print(total / len(tal))
```

## Det här lärde du dig i modulen

- Listor samlar värden på platser (från 0), uppslag på nycklar.
- En tabell är en lista av uppslag, och du går igenom den med `for`.
- Du kan summera, räkna, söka och välja ut i en lista med det du lärt dig i tidigare moduler.

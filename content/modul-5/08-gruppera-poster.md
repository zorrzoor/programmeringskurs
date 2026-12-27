---
titel: "Gruppera poster"
mal: "Efter den här lektionen kan du sortera in poster i grupper, så att varje grupp har en lista med sina poster."
tid: 45
---

## Prova först

Kör koden. Varje stad blir en nyckel, och värdet är en lista med de som bor där.

```python-exempel
personer = [
    {"namn": "Anna", "stad": "Lund"},
    {"namn": "Bo", "stad": "Umeå"},
    {"namn": "Cia", "stad": "Lund"},
    {"namn": "Dan", "stad": "Malmö"},
    {"namn": "Eva", "stad": "Umeå"},
]
grupper = {}
for p in personer:
    stad = p["stad"]
    if stad not in grupper:
        grupper[stad] = []
    grupper[stad].append(p["namn"])
print(grupper)
```

## Ett uppslag med listor

När du vill samla flera värden under samma nyckel låter du värdet vara en **lista**:

1. Om nyckeln inte finns än, skapa en tom lista: `grupper[stad] = []`.
2. Lägg till posten i gruppens lista med `.append(...)`.

En genväg för båda stegen är `grupper.setdefault(stad, []).append(namn)`: den skapar listan om den saknas och ger tillbaka den.

För att skriva ut en lista som text med ett tecken emellan använder du `", ".join(lista)`. Texten före `.join` är det som sätts mellan elementen: `", ".join(["Anna", "Cia"])` blir `"Anna, Cia"`. Elementen måste vara text.

```ruta
rubrik: Du kanske känner igen det från Excel
text: |
  Det är samma sak som att sortera rader efter en kolumn och sedan titta på varje grupp för sig, som en pivottabell där varje grupp visar sina rader i stället för bara en summa.
```

## Fråga

```forutsag
kod: |
  grupper = {}
  for tal in [1, 2, 3, 4, 5, 6]:
      if tal % 2 == 0:
          nyckel = "jamn"
      else:
          nyckel = "udda"
      grupper.setdefault(nyckel, []).append(tal)
  print(grupper["udda"])
kor: true
alternativ: ["[1, 3, 5]", "[2, 4, 6]", "[1, 2, 3, 4, 5, 6]", "3"]
ratt: 0
forklaring: "Talen delas in efter om de är jämna eller udda. Gruppen udda får 1, 3 och 5. Det som skrivs ut är gruppens hela lista."
```

## Din tur

```ovning
id: m5-gruppera-skriv
uppgift: "Posterna i `personer` finns redan. Gruppera namnen per stad och skriv ut en rad per stad i bokstavsordning, på formen `Lund: Anna, Cia`."
start: |
  # personerna finns redan
  personer = [
      {"namn": "Anna", "stad": "Lund"},
      {"namn": "Bo", "stad": "Umeå"},
      {"namn": "Cia", "stad": "Lund"},
      {"namn": "Dan", "stad": "Malmö"},
      {"namn": "Eva", "stad": "Umeå"},
  ]
ratta: {"utdata": "Lund: Anna, Cia\nMalmö: Dan\nUmeå: Bo, Eva", fall: [{varden: {"personer": [{"namn": "Eva", "stad": "Umeå"}, {"namn": "Dan", "stad": "Malmö"}, {"namn": "Cia", "stad": "Lund"}, {"namn": "Bo", "stad": "Umeå"}, {"namn": "Anna", "stad": "Lund"}]}, utdata: "Lund: Cia, Anna\nMalmö: Dan\nUmeå: Eva, Bo"}]}
ledtradar:
  - "Bygg ett uppslag med staden som nyckel och en lista med namn som värde."
  - "grupper.setdefault(p[\"stad\"], []).append(p[\"namn\"]) i loopen."
  - "Skriv ut med for stad in sorted(grupper): print(f\"{stad}: \" + \", \".join(grupper[stad]))."
facit: |
  personer = [
      {"namn": "Anna", "stad": "Lund"},
      {"namn": "Bo", "stad": "Umeå"},
      {"namn": "Cia", "stad": "Lund"},
      {"namn": "Dan", "stad": "Malmö"},
      {"namn": "Eva", "stad": "Umeå"},
  ]
  grupper = {}
  for p in personer:
      grupper.setdefault(p["stad"], []).append(p["namn"])
  for stad in sorted(grupper):
      print(f"{stad}: " + ", ".join(grupper[stad]))
```

```ovning
id: m5-gruppera-antal
uppgift: "Posterna i `personer` finns redan. Skriv ut hur många personer det finns i varje stad, på formen `Lund: 2`, en stad per rad i bokstavsordning."
start: |
  # personerna finns redan
  personer = [
      {"namn": "Anna", "stad": "Lund"},
      {"namn": "Bo", "stad": "Umeå"},
      {"namn": "Cia", "stad": "Lund"},
      {"namn": "Dan", "stad": "Malmö"},
      {"namn": "Eva", "stad": "Umeå"},
  ]
ratta: {"utdata": "Lund: 2\nMalmö: 1\nUmeå: 2", fall: [{varden: {"personer": [{"namn": "Annaa", "stad": "Lunda"}, {"namn": "Boa", "stad": "Umeåa"}, {"namn": "Ciaa", "stad": "Lunda"}, {"namn": "Dana", "stad": "Malmöa"}, {"namn": "Evaa", "stad": "Umeåa"}]}, utdata: "Lunda: 2\nMalmöa: 1\nUmeåa: 2"}]}
ledtradar:
  - "Gruppera namnen per stad, och räkna sedan längden på varje lista."
  - "len(grupper[stad]) ger antalet personer i en stad."
  - "for stad in sorted(grupper): print(f\"{stad}: {len(grupper[stad])}\")"
facit: |
  personer = [
      {"namn": "Anna", "stad": "Lund"},
      {"namn": "Bo", "stad": "Umeå"},
      {"namn": "Cia", "stad": "Lund"},
      {"namn": "Dan", "stad": "Malmö"},
      {"namn": "Eva", "stad": "Umeå"},
  ]
  grupper = {}
  for p in personer:
      grupper.setdefault(p["stad"], []).append(p["namn"])
  for stad in sorted(grupper):
      print(f"{stad}: {len(grupper[stad])}")
```

```ovning
id: m5-gruppera-minst
uppgift: "Posterna i `personer` finns redan. Skriv ut namnet på den stad som har minst antal personer."
start: |
  # personerna finns redan
  personer = [
      {"namn": "Anna", "stad": "Lund"},
      {"namn": "Bo", "stad": "Umeå"},
      {"namn": "Cia", "stad": "Lund"},
      {"namn": "Dan", "stad": "Malmö"},
      {"namn": "Eva", "stad": "Umeå"},
  ]
ratta: {"utdata": "Malmö", fall: [{varden: {"personer": [{"namn": "Annaa", "stad": "Lunda"}, {"namn": "Boa", "stad": "Umeåa"}, {"namn": "Ciaa", "stad": "Lunda"}, {"namn": "Dana", "stad": "Malmöa"}, {"namn": "Evaa", "stad": "Umeåa"}]}, utdata: "Malmöa"}, {varden: {"personer": [{"namn": "Anna", "stad": "Lund"}, {"namn": "Bo", "stad": "Malmö"}, {"namn": "Cia", "stad": "Göteborg"}, {"namn": "Dan", "stad": "Lund"}, {"namn": "Eva", "stad": "Malmö"}, {"namn": "Finn", "stad": "Lund"}, {"namn": "Gun", "stad": "Göteborg"}, {"namn": "Hugo", "stad": "Malmö"}]}, utdata: "Göteborg"}]}
ledtradar:
  - "Gruppera först, och leta sedan upp gruppen med kortast lista."
  - "len(grupper[stad]) är antalet personer i staden. Håll reda på den minsta hittills i en variabel, och börja med minst = \"\", en tom text som betyder att du inte har valt någon stad än."
  - |
    När grupperna är klara kan det se ut så här. Skriv ut minst efter loopen:
    minst = ""
    for stad in grupper:
        if minst == "" or len(grupper[stad]) < len(grupper[minst]):
            minst = stad
facit: |
  personer = [
      {"namn": "Anna", "stad": "Lund"},
      {"namn": "Bo", "stad": "Umeå"},
      {"namn": "Cia", "stad": "Lund"},
      {"namn": "Dan", "stad": "Malmö"},
      {"namn": "Eva", "stad": "Umeå"},
  ]
  grupper = {}
  for p in personer:
      grupper.setdefault(p["stad"], []).append(p["namn"])
  minst = ""
  for stad in grupper:
      if minst == "" or len(grupper[stad]) < len(grupper[minst]):
          minst = stad
  print(minst)
```

## Det här lärde du dig

- Ett uppslag med listor samlar flera värden under en nyckel: `grupper.setdefault(nyckel, []).append(x)`.
- `", ".join(lista)` sätter ihop en lista med text till en enda text.
- Det liknar en pivottabell, men varje grupp samlar själva posterna i stället för en summa.

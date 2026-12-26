---
titel: Listor
mal: Efter den här lektionen kan du skapa en lista, hämta ett element ur den och se hur lång den är.
---

## Minns du från modul 4?

```forutsag
id: m5-minns-1
kod: |
  total = 0
  for i in range(1, 4):
      total = total + i
  print(total)
alternativ: ["3", "4", "6", "10"]
ratt: 2
forklaring: "range(1, 4) ger 1, 2 och 3, eftersom slutet inte ingår. 1 + 2 + 3 = 6."
```

```forutsag
id: m5-minns-2
kod: |
  for i in range(5):
      if i % 2 == 0:
          print(i)
alternativ: ["0, 2, 4", "2, 4", "1, 3", "0, 1, 2, 3, 4"]
ratt: 0
forklaring: "range(5) ger 0 till 4. Bara talen utan rest vid delning med 2 skrivs ut, och 0 är ett av dem."
```

## Prova först

Kör koden. Ändra ett av namnen och kör igen.

```python-exempel
namn = ["Anna", "Bo", "Cia"]
print(namn)
print(namn[0])
print(len(namn))
```

## Vad är en lista?

En **lista** (på engelska *list*) samlar flera värden under ett namn. Den skrivs med hakparenteser, och värdena skiljs åt med kommatecken: `["Anna", "Bo", "Cia"]`.

- Varje värde i listan har en **plats**, och platserna räknas från **noll**, precis som `range` börjar på 0: `namn[0]` är det första, `namn[1]` det andra och `namn[2]` det tredje. I `["Anna", "Bo", "Cia"]` ligger alltså "Anna" på plats 0, "Bo" på plats 1 och "Cia" på plats 2, och det sista elementet har plats `len(namn) - 1`.
- `len(namn)` ger **antalet** element, här 3. `len` är en förkortning av engelskans *length*, längd.
- Det sista elementet är `namn[-1]`.
- En lista kan innehålla tal, text eller en blandning.

```ruta
rubrik: Du kanske känner igen det från Excel
text: |
  En lista liknar en **kolumn** i Excel: flera värden under varandra. Skillnaden är att platserna numreras från 0, inte från 1, och att hela kolumnen har ett namn.
```

```forutsag
kod: |
  farger = ["röd", "grön", "blå"]
  print(farger[2])
svar: "blå"
forklaring: "Platserna räknas från noll: 0 är röd, 1 är grön och 2 är blå."
```

```forutsag
kod: |
  tal = [10, 20, 30, 40]
  print(len(tal))
svar: "4"
forklaring: "len ger antalet element, och det finns fyra."
```

## Din tur

```ovning
id: m5-listor-andra
uppgift: "Listan `frukt` finns redan. Skriv ut det andra elementet, alltså `banan`."
start: |
  frukt = ["äpple", "banan", "citron"]
ratta: {utdata: "banan", fall: [{varden: {"frukt": ["äpplea", "banana", "citrona"]}, utdata: "banana"}]}
ledtradar:
  - Det andra elementet har inte plats 2.
  - Platserna räknas från noll, så det andra elementet har plats 1.
  - print(frukt[1])
facit: |
  frukt = ["äpple", "banan", "citron"]
  print(frukt[1])
```

```ovning
id: m5-listor-antal
uppgift: "Skapa en lista `tal` med talen `5`, `10`, `15` och `20`, och skriv ut hur många element den har."
krav: ["lista", "anropa:len"]
start: |
  # skriv din kod här
ratta: {utdata: "4"}
ledtradar:
  - Skapa listan med hakparenteser och kommatecken, utan citattecken runt talen.
  - Antalet får du med len(...).
  - "tal = [5, 10, 15, 20] och print(len(tal))."
facit: |
  tal = [5, 10, 15, 20]
  print(len(tal))
```

## Det här lärde du dig

- En lista samlar flera värden: `["a", "b", "c"]`.
- Platserna räknas från 0, och `len(lista)` ger antalet.
- `lista[-1]` är det sista elementet.

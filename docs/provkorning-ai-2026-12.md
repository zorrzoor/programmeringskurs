# Provkörning med AI-nybörjare (december 2026)

Uppföljning av [provkörningen i oktober](provkorning-ai-2026-10.md), som bara gjorde stickprov i de senare modulerna.
Den här gången gick tre AI-agenter igenom alla lektioner i modul 3–10 (#261). Det är ett komplement till provkörningen
med en riktig nybörjare (#27), inte en ersättning.

## Så gick det till

- Agenterna delade på modulerna: 3–5, 6–7 och 8–10. De läste texten som eleven ser den, svarade på frågorna, körde
  exemplen och löste övningarna. Kursens källa fick de inte läsa, och facit först efter en egen lösning.
- I övningarna provade de också andra rätta lösningar, felaktiga lösningar och vanliga nybörjarfel.
- De tre projekten i modul 9 byggdes och kördes som hela program.
- Utseendet granskades för sig, från skärmbilder av telefon, surfplatta och dator i ljust och mörkt läge.
- Fynden kontrollerades mot kursen innan de rättades.

## Resultat

Kursen håller i grunden: svaren på frågorna stämmer, exemplen gör det texten säger och övningarna går att lösa med det
som har lärts ut. Granskningen av utseendet gav inga fynd. Resten blev sex ärenden, och alla är rättade:

| Ärende | Fynd | Rättat i |
|---|---|---|
| #271 | Felaktiga lösningar godkändes i minst 23 övningar, till exempel `alder > 18` för "minst 18" | #277 |
| #272 | Några rätta svar underkändes, och en del besked från rättningen vilseledde | #278 |
| #273 | Felrutor gav fel råd vid vanliga nybörjarfel, till exempel `=` i ett uppslag | #279 |
| #274 | Stegvisaren hoppade baklänges i satser som är skrivna över flera rader | #280 |
| #275 | "Kör koden och se" gick att trycka på före gissningen | #281 |
| #276 | Textfel och saknade förklaringar, och ledtrådar som skrev ihop flera rader kod till en | #282 |

## Det som nu testas automatiskt

- 36 felaktiga lösningar ska underkännas (`web/test/fel-losningar.test.ts`).
- Vanliga nybörjarfel ska ge rätt råd, med riktig kod (`web/test/fel-rad.test.ts`).
- Stegvisaren får bara gå bakåt i loopar, i kursens alla exempel och facit (`web/test/facit.test.ts`).
- Kod på flera rader i ledtrådar ska vara giltig Python (`web/test/facit.test.ts`).

## Det som fungerar och ska behållas

- Rättningen som provar andra värden och visar exakt vad som skilde.
- Rättningen som godtar många olika rätta lösningar.
- Felrutorna för fel namn i SQL och "Menade du …?".

## Begränsningar

- Ingen riktig nybörjare har provat kursen än (#27). En AI märker inte säkert var en människa tröttnar eller fastnar.
- Agenterna körde kursens kod och rättning från kommandoraden, inte genom att klicka i webbläsaren. Klickandet täcks
  av webbläsartesterna och granskningen av utseendet.
- Modul 0–2 gicks inte igenom på nytt. De provades helt i oktober.
- Hela provkörningen gjordes inte om efter rättningarna. Varje rättning har testats för sig.

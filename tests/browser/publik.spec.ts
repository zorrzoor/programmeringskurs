import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./csp.ts";

// The public instance (KURS_LAGE=publik, scripts/browser-test.sh starts it): a code per name, warnings, no personal greeting.
const url = process.env.E2E_URL_PUBLIK;
test.skip(!url, "no public instance (E2E_URL_PUBLIK)");
test.use({ baseURL: url });

const namn = `Publik${Date.now().toString(36)}`;

test("a name with a code: shown once, remembered on the device, required elsewhere", async ({ page, browser }) => {
  await page.goto("/");
  await expect(page.getByText("Namnen syns för alla")).toBeVisible();
  await expect(page.getByText("Allt rensas varje kvartal")).toBeVisible();

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.locator("#nytt-namn").fill(namn);
  await page.getByRole("button", { name: "Skapa" }).click();
  const kod = (await page.locator("#din-kod").textContent()) ?? "";
  expect(kod).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  await expect(page.getByText("går inte att återställa")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Jag har sparat koden" }).click();

  await expect(page.getByRole("heading", { name: "Programmeringskurs", level: 1 })).toBeVisible();
  await expect(page.getByText(`Välkommen, ${namn}.`)).toBeVisible();
  await expect(page.getByText("Älskar dig!")).toHaveCount(0);

  // The same browser remembers the code.
  await page.reload();
  await expect(page.getByText(`Du är ${namn}`)).toBeVisible();

  // On a shared computer: "Glöm mig" removes the code from this device, and opening the name needs it again (#198).
  await page.getByRole("button", { name: "Glöm mig på den här enheten" }).click();
  await expect(page.getByText(`${namn} är glömt på den här enheten.`)).toBeVisible();
  await page.locator("#sok-namn").fill(namn.slice(0, 8));
  await page.getByRole("button", { name: namn, exact: true }).click();
  await expect(page.locator("#kod")).toBeVisible();
  await page.locator("#kod").fill(kod);
  await page.getByRole("button", { name: "Öppna" }).click();
  await expect(page.getByText(`Du är ${namn}`)).toBeVisible();

  // Another device sees the name in the list but needs the code.
  const other = await browser.newContext({ baseURL: url });
  const p2 = await other.newPage();
  await p2.goto("/");
  await p2.locator("#sok-namn").fill(namn.slice(0, 8));
  await p2.getByRole("button", { name: namn, exact: true }).click();
  await p2.locator("#kod").fill("AAAA-AAAA-AAAA");
  await p2.getByRole("button", { name: "Öppna" }).click();
  await expect(p2.getByText("Koden stämmer inte.")).toBeVisible();
  await p2.locator("#kod").fill(kod.toLowerCase());
  await p2.getByRole("button", { name: "Öppna" }).click();
  await expect(p2.getByText(`Välkommen tillbaka, ${namn}.`).or(p2.getByText(`Välkommen, ${namn}.`))).toBeVisible();

  // Removing needs the code too.
  await p2.getByRole("button", { name: "Byt namn" }).click();
  await p2.getByRole("button", { name: "Ta bort ett namn" }).click();
  await p2.locator("#ta-bort-val").fill(namn);
  await p2.locator("#ta-bort-kod").fill("BBBB-BBBB-BBBB");
  await p2.getByRole("button", { name: "Radera" }).click();
  await expect(p2.getByText("Koden stämmer inte, så inget har raderats.")).toBeVisible();
  await p2.locator("#ta-bort-kod").fill(kod);
  await p2.getByRole("button", { name: "Radera" }).click();
  await expect(p2.getByRole("heading", { name: "Vem är du?" })).toBeVisible();
  await other.close();
});

test("the privacy text is reachable before and after choosing a name, and has no accessibility violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Integritet och personuppgifter" }).click();
  await expect(page.getByRole("heading", { name: "Integritet och personuppgifter", level: 1 })).toBeVisible();
  await expect(page.getByText("Cloudflare", { exact: false }).first()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "← Tillbaka" }).click();

  await page.locator("#nytt-namn").fill(`Integ${Date.now().toString(36)}`);
  await page.getByRole("button", { name: "Skapa" }).click();
  await page.getByRole("button", { name: "Jag har sparat koden" }).click();
  await page.getByRole("link", { name: "Integritet" }).click();
  await expect(page.getByRole("heading", { name: "Integritet och personuppgifter", level: 1 })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("the warning in the last week before a reset is shown on every page without accessibility violations", async ({ page }) => {
  // The server's own date decides when the warning appears; set it here, so that the test does not depend on today.
  const d = new Date();
  d.setDate(d.getDate() + 3);
  const nastaRensning = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  await page.route("**/api/config", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), nastaRensning } });
  });
  await page.goto("/");
  await page.locator("#nytt-namn").fill(`Varn${Date.now().toString(36)}`);
  await page.getByRole("button", { name: "Skapa" }).click();
  await page.getByRole("button", { name: "Jag har sparat koden" }).click();
  await expect(page.getByRole("region", { name: "Viktigt" })).toContainText("tas bort om 3 dagar");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

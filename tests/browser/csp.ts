import { expect, test as base } from "@playwright/test";

// Every browser test fails on a Content-Security-Policy violation (#250), e.g. an inline style that comes back: the server
// sends no 'unsafe-inline'. Chromium reports a violation as a console error. Covers the test's own context; contexts a test
// opens itself (another device) are not watched.
export const test = base.extend<{ csp: void }>({
  csp: [
    async ({ context }, use) => {
      const overtradelser: string[] = [];
      context.on("console", (m) => {
        if (/Content Security Policy/i.test(m.text())) overtradelser.push(m.text());
      });
      await use();
      expect(overtradelser, "CSP violations").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

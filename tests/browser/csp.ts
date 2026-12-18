import { expect, test as base } from "@playwright/test";

// Every browser test fails on a Content-Security-Policy violation caused by the site itself (#250), e.g. an inline style
// that comes back: the server sends no 'unsafe-inline'. Violations from the test's own tools (axe-core is injected
// through Playwright, without a source file of the site) are listed but not counted. Covers the test's own context;
// contexts a test opens itself (another device) are not watched.
const MARK = "csp-violation:";

export const test = base.extend<{ csp: void }>({
  csp: [
    async ({ context, baseURL }, use) => {
      await context.addInitScript((mark) => {
        document.addEventListener("securitypolicyviolation", (e) => {
          console.warn(mark + JSON.stringify({ directive: e.effectiveDirective, source: `${e.sourceFile}:${e.lineNumber}`, sample: e.sample }));
        });
      }, MARK);
      const own: string[] = [];
      context.on("console", (m) => {
        if (!m.text().startsWith(MARK)) return;
        const violation = m.text().slice(MARK.length);
        console.log("CSP violation:", violation);
        const { source } = JSON.parse(violation) as { source: string };
        if (baseURL && source.startsWith(new URL(baseURL).origin)) own.push(violation);
      });
      await use();
      expect(own, "CSP violations caused by the site").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

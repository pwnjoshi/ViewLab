// Captures the README screenshots into docs/screenshots/: node scripts/screenshots.mjs [baseURL]
// Needs a running server (node web/serve.mjs) and Playwright's Chromium (npx playwright install chromium).
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const base = process.argv[2] ?? "http://localhost:8080";
const out = new URL("../docs/screenshots/", import.meta.url);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: "dark" });
const shot = async (name, url, prep) => {
  await page.goto(base + url);
  await page.waitForLoadState("networkidle");
  if (prep) await prep();
  await page.waitForTimeout(700);
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, out)) });
  console.log("saved", name);
};

await shot("landing", "/");
await shot("learn", "/studio#/learn");
await shot("live-preview", "/studio#/learn/s0/layout", async () => {
  await page.locator(".lr-pv").filter({ hasText: "OrderDemo" }).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 120));
});
await shot("live-navigation", "/studio#/learn/s0/nav", async () => {
  const fig = page.locator(".lr-pv").filter({ hasText: "CitiesView" });
  await fig.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 120));
  await fig.locator(".lr-pv-phone").getByRole("button", { name: "Delhi" }).click();
});
await shot("studio", "/studio#/demo/tabs");
await shot("playground", "/studio#/playground", async () => {
  const run = page.getByRole("button", { name: /^Run/ }).first();
  if (await run.count()) await run.click();
});
await browser.close();

// The 1200×630 social-share image (og:image) used by the landing page and lesson pages.
{
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, colorScheme: "dark" });
  await p.goto(base + "/");
  await p.waitForLoadState("networkidle");
  await p.waitForTimeout(1500);
  await p.screenshot({ path: fileURLToPath(new URL("../web/og-image.png", import.meta.url)) });
  await b.close();
  console.log("saved web/og-image.png");
}

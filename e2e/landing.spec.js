import { test, expect } from "@playwright/test";
import { watchErrors } from "./helpers.js";

test("landing page loads, shows real counts and runs Swift", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Build iPhone apps.");
  await page.locator("#stats").scrollIntoViewIfNeeded();
  await expect(page.locator('[data-count="views"]')).not.toHaveText("0");
  await page.locator("#try-run").scrollIntoViewIfNeeded();
  await page.locator("#try-run").click();
  await expect(page.locator("#try-out")).toContainText("Finished", { timeout: 10_000 });
  const width = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(width, "no sideways scrolling").toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test("clean URLs: /studio works and old /studio.html links redirect to it", async ({ page }) => {
  await page.goto("/studio#/learn");
  await expect(page).toHaveTitle(/Learn/);
  await page.goto("/studio.html#/learn/s0");
  await expect(page).toHaveURL(/\/studio#\/learn\/s0$/);
  await expect(page.locator(".lr-sec").first()).toBeVisible();
  await page.goto("/");
  for (const href of await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")))) expect(href).not.toMatch(/\.html/);
});

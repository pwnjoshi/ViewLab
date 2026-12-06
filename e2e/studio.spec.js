import { test, expect } from "@playwright/test";
import { watchErrors } from "./helpers.js";

test("a template opens in the editor, shows code and accepts a new component", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/demo/settings");
  await expect(page).toHaveURL(/\/studio\/p\//);
  // the editor opens on Code (the default); the library is in Design
  await expect(page.getByRole("button", { name: "Code", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Design", exact: true }).click();
  const items = page.locator(".lib-item:not([disabled])");
  await expect(items.first()).toBeVisible();
  await items.first().click();
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await expect(page.getByText("import SwiftUI").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("every library component can be added without errors", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/demo/settings");
  await expect(page).toHaveURL(/\/studio\/p\//);
  const n = await page.locator(".lib-item").count();
  expect(n).toBeGreaterThan(50);
  for (let i = 0; i < n; i++) {
    const item = page.locator(".lib-item").nth(i);
    await item.evaluate((b) => { if (!b.disabled) b.click(); });
  }
  expect(errors).toEqual([]);
});

test("the Playground runs Swift", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/playground/new");
  const input = page.locator(".ce-input").first();
  await input.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type('let xs = [3, 1, 2]\nprint(xs.sorted())\n');
  await page.locator(".run-btn").click();
  await expect(page.locator(".pg-out")).toContainText("[1, 2, 3]", { timeout: 10_000 });
  expect(errors).toEqual([]);
});

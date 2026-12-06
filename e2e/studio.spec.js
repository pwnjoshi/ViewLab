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

test("code: App and ContentView are editable, new files can be added, and the export includes them", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/demo/settings");
  await expect(page).toHaveURL(/\/studio\/p\//);
  const nav = page.locator(".code-files");
  await nav.getByRole("button", { name: "ContentView.swift" }).click();
  const ta = page.locator(".ce-input").first();
  await expect(ta).not.toHaveAttribute("readonly", "");
  await ta.click();
  await ta.press("Control+End");
  await ta.pressSequentially("\n// my note");
  await expect(nav.locator(".code-file", { hasText: "ContentView.swift" }).locator(".code-edited")).toBeVisible();
  // new model file
  await page.getByRole("button", { name: "New file" }).click();
  await page.getByRole("menuitem", { name: "Model (struct)" }).click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Expense");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(nav.getByRole("button", { name: "Models" })).toBeVisible();
  await expect(nav.locator(".code-file", { hasText: "Expense.swift" })).toHaveAttribute("aria-pressed", "true");
  await expect(ta).toHaveValue(/struct Expense: Identifiable/);
  // survives a reload
  await page.reload();
  await page.locator(".code-files").getByRole("button", { name: "ContentView.swift" }).click();
  await expect(page.locator(".ce-input").first()).toHaveValue(/\/\/ my note/);
  await expect(page.locator(".code-files .code-file", { hasText: "Expense.swift" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("code IDE: tabs, jump bar symbols, find in project and the filter", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/demo/settings");
  await expect(page).toHaveURL(/\/studio\/p\//);
  const nav = page.locator(".code-files");
  await nav.getByRole("button", { name: "ContentView.swift" }).click();
  await nav.getByRole("button", { name: "SettingsView.swift" }).click();
  const tabs = page.getByRole("tablist", { name: "Open files" });
  await expect(tabs.getByRole("tab")).toHaveCount(2);
  await tabs.getByRole("button", { name: "Close ContentView.swift" }).click();
  await expect(tabs.getByRole("tab")).toHaveCount(1);
  // jump bar lists declarations
  await page.locator(".jb-sym").click();
  await expect(page.getByRole("menuitem", { name: /SettingsView/ })).toBeVisible();
  await page.keyboard.press("Escape");
  // find in project
  await page.getByRole("tab", { name: "Find navigator" }).click();
  await page.getByRole("searchbox", { name: "Find in project" }).fill("Airplane");
  await expect(page.locator(".find-hit").first()).toBeVisible();
  // filter files
  await page.getByRole("tab", { name: "Project navigator" }).click();
  await page.getByRole("searchbox", { name: "Filter files" }).fill("about");
  await expect(nav.locator(".code-file")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("code IDE: build console, assets catalog, source control commit and diff, folding", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/demo/settings");
  await expect(page).toHaveURL(/\/studio\/p\//);
  // Build logs to the console
  await page.getByRole("button", { name: /^Build/ }).click();
  await expect(page.getByRole("log", { name: "Console" })).toContainText(/Build succeeded|Build failed/);
  // Assets
  await page.locator(".code-files").getByRole("button", { name: "Assets.xcassets" }).click();
  await expect(page.getByRole("heading", { name: "AccentColor" })).toBeVisible();
  await page.getByRole("button", { name: "AppIcon" }).click();
  await expect(page.getByRole("heading", { name: "AppIcon" })).toBeVisible();
  // Source control: commit, change, diff
  await page.getByRole("tab", { name: "Source Control navigator" }).click();
  await page.getByRole("textbox", { name: "Commit message" }).fill("First version");
  await page.getByRole("button", { name: "Commit" }).click();
  await expect(page.getByText("No changes since the last commit.")).toBeVisible();
  await page.getByRole("tab", { name: "Project navigator" }).click();
  await page.locator(".code-files").getByRole("button", { name: "ContentView.swift" }).click();
  const ta = page.locator(".ce-input").first();
  await ta.click(); await ta.press("Control+End"); await ta.pressSequentially("\n// changed");
  await page.getByRole("tab", { name: "Source Control navigator" }).click();
  await page.locator(".vcs-change", { hasText: "ContentView.swift" }).click();
  await expect(page.locator(".diff-row.add", { hasText: "// changed" })).toBeVisible();
  // Folding: fold a block from the gutter, then unfold; the saved text is unchanged
  await page.getByRole("button", { name: "Open file" }).click();
  const before = await ta.inputValue();
  await page.locator(".ce-fold:not(.folded)").first().click({ force: true });
  await expect(page.locator(".ce-fold.folded")).toHaveCount(1);
  await page.locator(".ce-fold.folded").first().click({ force: true });
  await expect(ta).toHaveValue(before);
  expect(errors).toEqual([]);
});

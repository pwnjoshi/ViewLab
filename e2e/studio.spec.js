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
  await page.getByRole("button", { name: "Design", exact: true }).click();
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

test("live app: edits to ContentView and the App file run in the preview, and print() goes to the console", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/demo/settings");
  await expect(page).toHaveURL(/\/studio\/p\//);
  await page.locator(".code-files").getByRole("button", { name: "ContentView.swift" }).click();
  const ta = page.locator(".ce-input").first();
  await ta.evaluate((el) => {
    el.value = 'import SwiftUI\n\nstruct ContentView: View {\n    @State private var n = 0\n    var body: some View {\n        VStack {\n            Text("Edited ContentView \\(n)")\n            Button("Add") { n += 1; print("tapped \\(n)") }\n        }\n    }\n}\n';
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const phone = page.locator(".code-stage");
  await expect(phone.getByText("Edited ContentView 0")).toBeVisible();
  await expect(page.locator(".code-status")).toContainText("Running app");
  await phone.getByRole("button", { name: "Add" }).click();
  await expect(phone.getByText("Edited ContentView 1")).toBeVisible();
  await expect(page.getByRole("log", { name: "Console" })).toContainText("tapped 1");
  // the App file: wrap ContentView in a NavigationStack with a title
  await page.locator(".code-files").getByRole("button", { name: "SettingsApp.swift" }).click();
  await ta.evaluate((el) => {
    el.value = el.value.replace(/ContentView\(\)/, 'NavigationStack { ContentView().navigationTitle("From App") }');
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(phone.getByText("From App").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("new App project: only the app file and ContentView, Interact first, and ContentView edits run", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/demo/app");
  await expect(page).toHaveURL(/\/studio\/p\//);
  const nav = page.locator(".code-files");
  await expect(nav.locator(".code-file")).toHaveText([/App\.swift/, "ContentView.swift", "Assets.xcassets"]);
  await expect(page.getByRole("button", { name: "Design", exact: true })).toBeHidden();
  const seg = page.locator(".code-canvas-bar .segmented button");
  await expect(seg.first()).toHaveText("Interact");
  await expect(seg.first()).toHaveAttribute("aria-pressed", "true");
  const phone = page.locator(".code-stage");
  await expect(phone.getByText("Hello, world!")).toBeVisible();
  const ta = page.locator(".ce-input").first();
  await ta.evaluate((el) => { el.value = el.value.replace("Hello, world!", "Hi from ContentView"); el.dispatchEvent(new Event("input", { bubbles: true })); });
  await expect(phone.getByText("Hi from ContentView")).toBeVisible();
  expect(errors).toEqual([]);
});

test("live engine: fonts, materials, chart domain and annotations render like iOS", async ({ page }) => {
  await page.goto("/studio/demo/app");
  await expect(page).toHaveURL(/\/studio\/p\//);
  const ta = page.locator(".ce-input").first();
  await ta.evaluate((el) => {
    el.value = `import SwiftUI
import Charts
struct ContentView: View {
    @State private var on = true
    var body: some View {
        VStack {
            Text("Big").font(.title2.bold())
            Text("Head").font(.headline)
            Chart {
                LineMark(x: .value("D", "Mon"), y: .value("P", 190))
                LineMark(x: .value("D", "Tue"), y: .value("P", 196))
                RuleMark(y: .value("T", 195)).annotation(position: .top) { Text("Target") }
            }
            .chartYScale(domain: 185...200)
            Toggle("Show Data Points", isOn: $on)
        }
        .padding()
        .background(.thinMaterial)
    }
}
`;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const phone = page.locator(".code-stage");
  await expect(phone.getByText("Big")).toHaveCSS("font-size", "22px");
  await expect(phone.getByText("Big")).toHaveCSS("font-weight", "700");
  await expect(phone.getByText("Head")).toHaveCSS("font-weight", "600");
  await expect(phone.locator("svg text", { hasText: "185" })).toHaveCount(1);
  await expect(phone.locator("svg text", { hasText: "Target" })).toHaveCount(1);
  const label = await phone.getByText("Show Data Points").boundingBox();
  expect(label?.height ?? 99).toBeLessThan(30); // one line, not squeezed
});

test("import: an Xcode project as a .zip becomes a project that runs, with its folders, images, accent and settings", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  await page.getByRole("button", { name: "Import" }).first().click();
  await expect(page.getByRole("dialog", { name: "Import" })).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose Files…" }).click();
  await (await chooser).setFiles("e2e/fixtures/RecipeBox.zip");
  await expect(page).toHaveURL(/\/studio\/p\//);
  // the app runs from its own @main file: the list from the @Observable store, through the environment
  const phone = page.locator(".code-stage, .canvas-stage").first();
  await expect(phone.getByText("Pancakes")).toBeVisible({ timeout: 10000 });
  await expect(phone.getByText("35 min")).toBeVisible();
  // nested folders are kept; the test target is not
  const nav = page.locator(".code-files");
  for (const f of ["RecipeBoxApp.swift", "ContentView.swift", "Features", "Recipe.swift", "RecipeRow.swift", "RecipeDetail.swift"]) await expect(nav.getByText(f, { exact: true })).toBeVisible();
  await expect(nav.getByText("RecipeBoxTests.swift")).toHaveCount(0);
  const p = await page.evaluate(() => { const id = location.pathname.split("/").pop(); return JSON.parse(localStorage.getItem(`webui.studio.project.${id}`) ?? "{}"); });
  expect(p.codeOnly).toBe(true);
  expect(Object.keys(p.files).sort()).toEqual(["@app", "@content", "Features/Recipes/Views/RecipeDetail.swift", "Features/Recipes/Views/RecipeRow.swift", "Models/Recipe.swift"]);
  expect(Object.keys(p.images ?? {})).toEqual(["Pancake"]);
  expect(p.accent).toBe("#ff6633");
  expect(p.bundleId).toBe("edu.geu.RecipeBox");
  expect(p.deploymentTarget).toBe("17.4");
  // the detail page pushes and shows the imported image
  await phone.getByText("Pancakes").click();
  await expect(phone.locator("img").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("import: a 35-file Xcode project (tabs, an @Observable store, async loading, sheets, search, extensions) runs end to end", async ({ page }) => {
  test.setTimeout(60000);
  const errors = watchErrors(page);
  await page.goto("/studio");
  await page.getByRole("button", { name: "Import" }).first().click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose Files…" }).click();
  await (await chooser).setFiles("e2e/fixtures/StudyPlanner.zip");
  await expect(page).toHaveURL(/\/studio\/p\//);
  const p = await page.evaluate(() => { const id = location.pathname.split("/").pop(); return JSON.parse(localStorage.getItem(`webui.studio.project.${id}`) ?? "{}"); });
  const files = Object.keys(p.files);
  expect(files.length).toBe(35);
  for (const f of ["@app", "@content", "Features/Today/TodayView.swift", "Extensions/Color+Hex.swift", "Preview Content/PreviewData.swift", "Stores/PlannerStore.swift"]) expect(files).toContain(f);
  expect(files.some((f) => /Tests/.test(f))).toBe(false);
  expect(Object.keys(p.images ?? {})).toEqual(["Logo"]);
  expect(p.accent).toBe("#336699");
  expect(p.bundleId).toBe("edu.geu.StudyPlanner");
  expect(p.deploymentTarget).toBe("17.0");

  const phone = page.locator(".code-stage, .canvas-stage").first();
  const visible = (t) => phone.getByText(t, { exact: true }).locator("visible=true");
  // Today: news from an async service after a Task.sleep, assignments sorted by due date from the store
  await expect(phone.getByText("Mid-sem exams")).toBeVisible({ timeout: 10000 });
  await expect(phone.getByText("Due today")).toBeVisible();
  // a tag tinted by Color(hex:), an extension on Color that uses Scanner
  await expect(visible("CS201").first()).toHaveCSS("color", "rgb(51, 102, 204)");
  // push a detail, change it through the store, and come back
  await phone.getByText("Linked list lab").click();
  await phone.getByText("Mark as done").click();
  await expect(phone.getByText("Mark as not done")).toBeVisible();
  await phone.locator(".nav-back, [aria-label=Back]").first().click();
  await expect(visible("Linked list lab")).toHaveCount(0);
  // the add sheet with a form model; the new item lands in the list
  await phone.getByLabel("Add assignment").click();
  await phone.getByPlaceholder("Title").fill("Essay draft");
  await visible("Add").click();
  await expect(phone.getByText("Essay draft")).toBeVisible();
  // delete through a confirmation dialog, then dismiss() pops the page
  await phone.getByText("Matrix worksheet").click();
  await visible("Delete").first().click();
  await visible("Delete").last().click();
  await expect(phone.getByText("Matrix worksheet")).toHaveCount(0);
  // Courses: a searchable list; tapping the selected tab again goes back to its first page
  await visible("Courses").last().click();
  await phone.getByText("Physics I").click();
  await expect(phone.getByText("Lab report: pendulum")).toBeVisible();
  await visible("Courses").last().click();
  await expect(phone.getByText("Lab report: pendulum")).toHaveCount(0);
  await phone.getByPlaceholder("Search courses").fill("alg");
  await expect(phone.getByText("Linear Algebra")).toBeVisible();
  await expect(phone.getByText("Data Structures")).toHaveCount(0);
  // Stats: a view model loaded onAppear, a grid of cards and percent formatting
  await visible("Stats").last().click();
  await expect(phone.getByText("Average")).toBeVisible();
  await expect(phone.getByText("81%")).toBeVisible();
  await expect(phone.getByText("CS201 A")).toBeVisible();
  // Settings: @AppStorage, a pushed About page with constants from another file, and an alert
  await visible("Settings").last().click();
  await phone.getByText("About", { exact: true }).click();
  await expect(phone.getByText("Version 1.2")).toBeVisible();
  await phone.locator(".nav-back, [aria-label=Back]").first().click();
  await phone.getByText("Reset settings").click();
  await expect(phone.getByText("Your name and goals go back to their defaults.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("import: a project folder and loose .swift files", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio");
  await page.getByRole("button", { name: "Import" }).first().click();
  let chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose Folder…" }).click();
  await (await chooser).setFiles("e2e/fixtures/RecipeBox");
  await expect(page).toHaveURL(/\/studio\/p\//);
  await expect(page.locator(".code-stage, .canvas-stage").first().getByText("Dal")).toBeVisible({ timeout: 10000 });
  // two loose view files with no App: ViewLab adds one that shows ContentView
  await page.goto("/studio");
  await page.getByRole("button", { name: "Import" }).first().click();
  chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose Files…" }).click();
  await (await chooser).setFiles([
    { name: "ContentView.swift", mimeType: "text/plain", buffer: Buffer.from('import SwiftUI\nstruct ContentView: View {\n    var body: some View { Greeting(name: "Asha") }\n}\n') },
    { name: "Greeting.swift", mimeType: "text/plain", buffer: Buffer.from('import SwiftUI\nstruct Greeting: View {\n    let name: String\n    var body: some View { Text("Hello, " + name) }\n}\n') },
  ]);
  await expect(page).toHaveURL(/\/studio\/p\//);
  await expect(page.locator(".code-stage, .canvas-stage").first().getByText("Hello, Asha")).toBeVisible({ timeout: 10000 });
  // a folder with no Swift in it says so instead of making an empty project
  await page.goto("/studio");
  await page.getByRole("button", { name: "Import" }).first().click();
  chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose Files…" }).click();
  await (await chooser).setFiles([{ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") }]);
  await expect(page.locator(".import-status.error")).toContainText("No Swift files found");
  expect(errors).toEqual([]);
});

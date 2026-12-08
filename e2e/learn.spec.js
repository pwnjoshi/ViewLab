import { test, expect } from "@playwright/test";
import { watchErrors } from "./helpers.js";

test("a lesson renders and its first example runs", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/learn/s1");
  const cell = page.locator(".lr-run").first();
  await cell.getByRole("button", { name: "Run" }).click();
  await expect(cell.locator(".lr-out")).toBeVisible({ timeout: 10_000 });
  await expect(cell.locator(".lr-out-err")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("all sessions, the cram plan, labs, traps and viva pages render", async ({ page }) => {
  const errors = watchErrors(page);
  for (const id of ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"]) {
    await page.goto(`/studio/learn/${id}`);
    await expect(page.locator(".lr-sec").first()).toBeVisible();
  }
  await page.goto("/studio/learn/cram");
  await expect(page.locator(".lr-cram-step").first()).toBeVisible();
  await page.goto("/studio/learn/labs");
  await expect(page.locator(".lr-unit")).toHaveCount(8);
  await page.locator(".lr-unit").first().click();
  await expect(page.locator(".lr-project").first()).toBeVisible();
  await page.goto("/studio/learn/traps");
  await page.goto("/studio/learn/viva");
  expect(errors).toEqual([]);
});

test("the mock exam starts, submits and scores", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/learn/exam");
  await page.getByRole("button", { name: "Start exam" }).click();
  await expect(page.locator(".lr-q")).toHaveCount(30);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.locator(".lr-score")).toContainText("/30");
  expect(errors).toEqual([]);
});

test("the practical exam draws a task, marks it and saves the attempt", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/learn/practical");
  await page.getByRole("button", { name: "Draw a task" }).click();
  await expect(page.locator(".lr-clock")).toContainText("left");
  await expect(page.locator(".lr-slip li").first()).toBeVisible();
  await page.getByRole("button", { name: /I'm done/ }).click();
  await page.getByRole("button", { name: "Runs cleanly" }).click();
  await page.locator(".lr-checklist input").first().check();
  await expect(page.locator(".lr-score")).not.toContainText("0/");
  await page.getByRole("button", { name: "Save and finish" }).click();
  await expect(page.getByText("Recent attempts")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the live SwiftUI preview runs button actions and follows code edits", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/learn/s0/state");
  const fig = page.locator(".lr-pv").filter({ hasText: "WaterCounter" });
  const phone = fig.locator(".lr-pv-phone");
  await expect(phone).toContainText("0 glasses today");
  await phone.getByText("Drink a glass").click();
  await phone.getByText("Drink a glass").click();
  await expect(phone).toContainText("2 glasses today");
  await fig.locator("textarea").evaluate((ta) => { ta.value = ta.value.replace("glasses today", "cups of chai"); ta.dispatchEvent(new Event("input", { bubbles: true })); });
  await expect(phone).toContainText("2 cups of chai"); // @State survives an edit, like a hot reload
  await fig.locator(".lr-fig-head").getByRole("button", { name: "Reset" }).click();
  await expect(phone).toContainText("0 glasses today");
  expect(errors).toEqual([]);
});

test("the live preview pushes NavigationLinks and shows sheets and alerts", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/learn/s0/nav");
  const nav = page.locator(".lr-pv").filter({ hasText: "CitiesView" }).locator(".lr-pv-phone");
  await nav.getByRole("button", { name: "Delhi" }).click();
  await expect(nav).toContainText("Welcome to Delhi");
  await nav.getByRole("button", { name: "Back" }).click();
  await expect(nav).not.toContainText("Welcome to Delhi");

  const acc = page.locator(".lr-pv").filter({ hasText: "AccountView" }).locator(".lr-pv-phone");
  await acc.getByRole("button", { name: "Edit profile" }).click();
  await expect(acc.locator(".sui-sheet")).toContainText("Edit your profile");
  await acc.locator(".sui-sheet").getByRole("button", { name: "Done" }).click();
  await expect(acc.locator(".sui-sheet")).toHaveCount(0);
  await acc.getByRole("button", { name: "Delete account" }).click();
  await expect(acc.getByRole("alertdialog")).toContainText("Are you sure?");
  await acc.getByRole("button", { name: "Cancel" }).click();
  await expect(acc.getByRole("alertdialog")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the live preview runs if, functions, @Binding and objects, and draws modifiers in order", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/studio/learn/s0/layout");
  const order = page.locator(".lr-pv").filter({ hasText: "OrderDemo" }).locator(".sui-app");
  const bgs = await order.evaluate((app) => [...app.querySelectorAll("*")].map((e) => getComputedStyle(e).backgroundColor).filter((c) => c === "rgb(255, 204, 0)").length);
  expect(bgs).toBe(2);
  const fig = page.locator(".lr-pv").first();
  await fig.locator("textarea").evaluate((ta) => {
    ta.value = `import SwiftUI
@Observable class Store { var items: [String] = ["A"]; func add() { items.append("Item \\(items.count + 1)") } }
struct Child: View {
    @Binding var on: Bool
    var store: Store
    var body: some View { Toggle("On", isOn: $on); Button("Add") { store.add() } }
}
struct ContentView: View {
    @State private var on = false
    @State private var store = Store()
    func label(_ n: Int) -> String { guard n > 1 else { return "one" }; return "\\(n) items" }
    var body: some View {
        VStack {
            if on { Text("Switched ON") } else { Text("Switched OFF") }
            Text(label(store.items.count))
            Child(on: $on, store: store)
        }
    }
}`;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const phone = fig.locator(".lr-pv-phone");
  await expect(phone).toContainText("Switched OFF");
  await phone.getByRole("button", { name: "Add" }).click();
  await expect(phone).toContainText("2 items");
  await phone.getByRole("switch").click();
  await expect(phone).toContainText("Switched ON");
  expect(errors).toEqual([]);
});

test("matching brackets: hovering a bracket in lesson code lights its partner; the editor boxes the pair at the caret", async ({ page }) => {
  await page.goto("/studio/learn/s1");
  const pre = page.locator("pre.lr-code").filter({ has: page.locator(".br[data-mate]") }).first();
  await pre.scrollIntoViewIfNeeded();
  const open = pre.locator(".br[data-mate]").first();
  await open.hover();
  await expect(pre.locator(".br.br-on")).toHaveCount(2);
  const mate = await open.getAttribute("data-mate");
  await expect(pre.locator(`.br[data-br="${mate}"]`)).toHaveClass(/br-on/);

  await page.goto("/studio/playground/new");
  const ta = page.locator(".ce-input").first();
  await ta.click();
  await ta.press("Control+a");
  await ta.press("Delete");
  await ta.pressSequentially("let a = [1, (2 + 3)]");
  await expect(page.locator(".ce-brmatch")).toHaveCount(2); // caret after the final ]
  await ta.press("Home");
  await expect(page.locator(".ce-brmatch")).toHaveCount(0);
});

test("editor shortcuts: duplicate, move and re-indent lines; other uses of a name are marked", async ({ page }) => {
  await page.goto("/studio/playground/new");
  const ta = page.locator(".ce-input").first();
  await ta.click();
  await ta.press("Control+a");
  await ta.press("Delete");
  await ta.evaluate((el) => { el.value = "let total = 1\nlet b = 2\nprint(total)"; el.dispatchEvent(new Event("input")); el.setSelectionRange(5, 5); });
  await ta.focus();
  await ta.press("ArrowRight"); // caret inside "total"
  await expect(page.locator(".ce-occ")).toHaveCount(2);
  await ta.press("Control+d");
  await expect(ta).toHaveValue("let total = 1\nlet total = 1\nlet b = 2\nprint(total)");
  await ta.press("Alt+ArrowDown");
  await expect(ta).toHaveValue("let total = 1\nlet b = 2\nlet total = 1\nprint(total)");
  await ta.evaluate((el) => { el.value = "struct A {\nvar x = 1\nfunc f() {\nprint(x)\n}\n}"; el.dispatchEvent(new Event("input")); el.setSelectionRange(0, 0); });
  await ta.focus();
  await ta.press("Control+i");
  await expect(ta).toHaveValue("struct A {\n    var x = 1\n    func f() {\n        print(x)\n    }\n}");
});

test("editor: find and replace (Ctrl+F, Enter, replace one, replace all, undo) and folded code is unfolded in its value", async ({ page }) => {
  await page.goto("/studio/playground/new");
  const ta = page.locator(".ce-input").first();
  await ta.click();
  await ta.evaluate((el) => { el.value = "let total = 1\nlet Total = 2\nprint(total + total)"; el.dispatchEvent(new Event("input")); el.setSelectionRange(0, 0); });
  await ta.focus();
  await ta.press("Control+f");
  const q = page.locator(".ce-find-q");
  await expect(q).toBeFocused();
  await q.fill("total");
  await expect(page.locator(".ce-find-count")).toHaveText("1 of 4");
  await expect(page.locator(".ce-findhit")).toHaveCount(4);
  await page.getByRole("button", { name: "Match case" }).click();
  await expect(page.locator(".ce-find-count")).toHaveText(/of 3/);
  await q.press("Enter");
  await expect(page.locator(".ce-find-count")).toHaveText(/2 of 3/);
  await page.getByRole("button", { name: "Show replace" }).click();
  await page.locator(".ce-find-r").fill("sum");
  await page.getByRole("button", { name: "Replace all matches" }).click();
  await expect(ta).toHaveValue("let sum = 1\nlet Total = 2\nprint(sum + sum)");
  await ta.focus();
  await ta.press("Control+z");
  await expect(ta).toHaveValue("let total = 1\nlet Total = 2\nprint(total + total)");
  await page.locator(".ce-find-q").press("Escape");
  await expect(page.locator(".ce-find")).toHaveCount(0);
  // fold a block: the textarea shows a placeholder, the editor's value is still the whole code
  await ta.evaluate((el) => { el.value = "func f() {\n    print(1)\n}\nf()"; el.dispatchEvent(new Event("input")); });
  await page.locator(".ce-fold[data-line='1']").click();
  await expect(ta).not.toHaveValue(/print\(1\)/);
  const full = await page.evaluate(() => document.querySelector(".ce-input").closest(".ce").__editor?.value ?? null);
  expect(full).toContain("print(1)");
});

test("editor: autocomplete after a dot lists only the members of that value's type", async ({ page }) => {
  await page.goto("/studio/playground/new");
  const ta = page.locator(".ce-input").first();
  await ta.click();
  const code = "enum Mood: CaseIterable { case happy, sad }\nstruct Task { var title: String; var done = false }\nvar name = \"Riya\"\nvar tasks: [Task] = []\n";
  const typeAfter = async (prefix) => {
    await ta.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("input")); el.setSelectionRange(v.length, v.length); }, code + prefix);
    await ta.focus();
    await ta.press("Control+Space");
    await expect(page.locator(".ce-pop")).toBeVisible();
    return (await page.locator(".ce-pop-label").allInnerTexts());
  };
  const s = await typeAfter("name.");
  expect(s).toContain("uppercased");
  expect(s).not.toContain("allCases");
  const e = await typeAfter("Mood.");
  expect(e).toEqual(expect.arrayContaining(["happy", "sad", "allCases"]));
  const t = await typeAfter("tasks.first?.");
  expect(t).toEqual(expect.arrayContaining(["title", "done"]));
  // camelCase abbreviation
  const u = await typeAfter("name.hP");
  expect(u[0]).toBe("hasPrefix");
});

test("editor: rename (F2) changes every use but not strings or comments; go to definition (F12) and go to line (Ctrl+L)", async ({ page }) => {
  await page.goto("/studio/playground/new");
  const ta = page.locator(".ce-input").first();
  await ta.click();
  const code = "struct Item { var count = 1 }\n// count is a comment\nvar item = Item()\nitem.count += 1\nprint(\"count: \\(item.count)\")";
  await ta.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("input")); el.setSelectionRange(v.indexOf("count +="), v.indexOf("count +=")); }, code);
  await ta.focus();
  await ta.press("F2");
  const box = page.locator(".ce-inline-in");
  await expect(box).toBeFocused();
  await expect(page.locator(".ce-inline-note")).toContainText("3 places");
  await box.fill("total");
  await box.press("Enter");
  await expect(ta).toHaveValue("struct Item { var total = 1 }\n// count is a comment\nvar item = Item()\nitem.total += 1\nprint(\"count: \\(item.total)\")");
  await ta.press("Control+z");
  await expect(ta).toHaveValue(code);
  // go to definition: from the use on line 4 to "var count" on line 1
  await ta.evaluate((el, v) => { el.setSelectionRange(v.indexOf("count +=") + 1, v.indexOf("count +=") + 1); }, code);
  await ta.focus();
  await ta.press("F12");
  expect(await ta.evaluate((el) => [el.selectionStart, el.selectionEnd])).toEqual([code.indexOf("count"), code.indexOf("count") + 5]);
  // go to line 3, column 5
  await ta.press("Control+l");
  await page.locator(".ce-gotoline input").fill("3:5");
  await page.locator(".ce-gotoline input").press("Enter");
  expect(await ta.evaluate((el) => el.selectionStart)).toBe(code.indexOf("var item") + 4);
});

test("editor: Format Document (Shift+Alt+F) tidies indentation and spacing, leaves strings alone, and is one undo step", async ({ page }) => {
  await page.goto("/studio/playground/new");
  const ta = page.locator(".ce-input").first();
  await ta.click();
  const code = "struct A:View{\n\n\n  var n:Int=0\nvar body:some View{\nText(\"a,b  c\")\n}\n}";
  await ta.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("input")); el.setSelectionRange(0, 0); }, code);
  await ta.focus();
  await ta.press("Shift+Alt+F");
  await expect(ta).toHaveValue("struct A: View {\n    var n: Int = 0\n    var body: some View {\n        Text(\"a,b  c\")\n    }\n}\n");
  await ta.press("Control+z");
  await expect(ta).toHaveValue(code);
});

test("editor: multiple cursors (next match, all matches, cursor below, Alt+click) type, delete and undo together", async ({ page }) => {
  await page.goto("/studio/playground/new");
  const ta = page.locator(".ce-input").first();
  await ta.click();
  const code = "let a = 1\nlet b = a + a\nprint(a)";
  const set = async () => {
    await ta.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("input")); const i = v.indexOf("a"); el.setSelectionRange(i, i); }, code);
    await ta.focus();
  };
  await set();
  // Ctrl+Shift+D: select the word, then add the next three matches
  for (let i = 0; i < 4; i++) await ta.press("Control+Shift+D");
  await expect(page.locator(".ce-mcaret")).toHaveCount(3);
  await ta.pressSequentially("xy");
  await expect(ta).toHaveValue("let xy = 1\nlet b = xy + xy\nprint(xy)");
  await ta.press("Backspace");
  await expect(ta).toHaveValue("let x = 1\nlet b = x + x\nprint(x)");
  await ta.press("Escape");
  await expect(page.locator(".ce-mcaret")).toHaveCount(0);
  // all matches at once, whole words only ("a" in "abc" would not count)
  await set();
  await ta.press("Control+Shift+L");
  await expect(page.locator(".ce-mcaret")).toHaveCount(3);
  await ta.pressSequentially("n");
  await expect(ta).toHaveValue("let n = 1\nlet b = n + n\nprint(n)");
  await ta.press("Control+z");
  await expect(ta).toHaveValue(code);
  // a cursor on each line with Ctrl+Alt+Down, then Home and type
  await ta.evaluate((el) => el.setSelectionRange(0, 0));
  await ta.press("Control+Alt+ArrowDown");
  await ta.press("Control+Alt+ArrowDown");
  await ta.pressSequentially("// ");
  await expect(ta).toHaveValue("// let a = 1\n// let b = a + a\n// print(a)");
  await ta.press("Escape");
  // Alt+click adds a cursor where you click
  await ta.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("input")); el.setSelectionRange(v.length, v.length); }, "aaa\nbbb");
  await ta.focus();
  await ta.click({ position: { x: 4, y: 4 }, modifiers: ["Alt"] });
  await expect(page.locator(".ce-mcaret")).toHaveCount(1);
  await ta.pressSequentially("!");
  await expect(ta).toHaveValue("!aaa\nbbb!");
});

// Runs the reference set (reference/cases.js) in the live preview and scores how much of it ViewLab gets right.
//
//   npm run compat                 all cases; writes reference/report.json and reference/COMPAT.md
//   npm run compat -- list-search  only the cases whose id contains the text (no files written)
//   npm run compat -- --selftest   checks the checker: wrong expectations must fail
//
// It starts its own copy of the dev server on a spare port and drives Chromium through Playwright.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { CASES } from "../reference/cases.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const PORT = 8111;
const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const selftest = process.argv.includes("--selftest");
// each of these expects something false, so every one must FAIL; a pass means the checker cannot see that mistake
const V = (body) => `import SwiftUI
struct ContentView: View {
${body}
}
`;
const WRONG = [
  { id: "wrong-see", area: "self", title: "", code: V(`    var body: some View { Text("A") }`), checks: [{ see: ["B"] }] },
  { id: "wrong-order", area: "self", title: "", code: V(`    var body: some View { VStack { Text("A"); Text("B") } }`), checks: [{ order: ["B", "A"] }] },
  { id: "wrong-row", area: "self", title: "", code: V(`    var body: some View { VStack { Text("A"); Text("B") } }`), checks: [{ row: ["A", "B"] }] },
  { id: "wrong-size", area: "self", title: "", code: V(`    var body: some View { Color.red.frame(width: 50, height: 50) }`), checks: [{ size: { of: "~Color", w: 60 } }] },
  { id: "wrong-gap", area: "self", title: "", code: V(`    var body: some View { VStack(spacing: 10) { Color.red.frame(width: 9, height: 9); Color.red.frame(width: 9, height: 9) } }`), checks: [{ gap: { a: "~Color", b: "~Color#1", axis: "y", value: 20 } }] },
  { id: "wrong-tap", area: "self", title: "", code: V(`    @State var n = 0\n    var body: some View { VStack { Text("N \\(n)"); Button("Tap") { } } }`), checks: [{ see: ["N 0"] }, { tap: "Tap" }, { see: ["N 1"] }] },
  { id: "wrong-drag", area: "self", title: "", code: V(`    @State var s = "idle"\n    var body: some View { VStack { Text(s); Color.red.frame(width: 50, height: 50).gesture(DragGesture().onEnded { s = "x \\(Int($0.translation.width))" }) } }`), checks: [{ drag: { of: "~Color", dx: 60 } }, { see: ["x 30"] }] },
  { id: "wrong-gesture-state", area: "self", title: "", code: V(`    @GestureState var d = CGSize.zero\n    var body: some View { VStack { Text("d \\(Int(d.width))"); Color.red.frame(width: 50, height: 50).gesture(DragGesture().updating($d) { v, s, _ in s = v.translation }) } }`), checks: [{ drag: { of: "~Color", dx: 40 } }, { see: ["d 40"] }] },
  { id: "wrong-disabled", area: "self", title: "", code: V(`    @State var n = 0
    var body: some View { VStack { Text("N \\(n)"); Button("Tap") { n += 1 }.disabled(true) } }`), checks: [{ see: ["N 0"] }, { tap: "Tap" }, { see: ["N 1"] }] },
  { id: "wrong-unsupported", area: "self", title: "", code: V(`    var body: some View { Text("A").hoverEffect(.lift) }`), checks: [{ unsupportedNone: true }] },
];
const cases = selftest ? WRONG : only.length ? CASES.filter((c) => only.some((o) => c.id.includes(o))) : CASES;

const server = spawn(process.execPath, ["web/serve.mjs", String(PORT)], { cwd: root, stdio: "ignore" });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on("exit", stop);
for (let i = 0; ; i++) {
  try { if ((await fetch(`http://localhost:${PORT}/studio/js/swiftui/live.js`)).ok) break; } catch { /* starting */ }
  if (i > 100) throw new Error("the dev server did not start");
  await new Promise((r) => setTimeout(r, 100));
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 500, height: 1000 } });
await page.goto(`http://localhost:${PORT}/studio`);

/** Runs one case in the page. Everything below runs in the browser. */
async function runCase(c) {
  const { LiveSwiftUI } = await import("/studio/js/swiftui/live.js");
  document.querySelectorAll(".__compat").forEach((n) => n.remove());
  const host = document.createElement("div");
  host.className = "__compat";
  host.style.cssText = "position:fixed;inset:0;z-index:99999;background:#fff";
  document.body.append(host);
  let status = /** @type {any} */ ({ ok: true, unsupported: [] });
  const live = new LiveSwiftUI(host, { maxScale: 1, onStatus: (s) => { status = s; } });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const res = live.load(c.code, { keepState: false });
  await wait(250);
  const app = /** @type {HTMLElement} */ (host.querySelector(".sui-app") ?? host);
  const scale = () => { const r = app.getBoundingClientRect(); return app.offsetWidth ? r.width / app.offsetWidth || 1 : 1; };
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (let e = el; e && e !== host; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false; } return true; };
  const norm = (t) => t.replace(/\s+/g, " ").trim();
  /** the text as shown (innerText applies text-transform; SVG text, as in charts, has only textContent) */
  const shown = (e) => (e instanceof HTMLElement ? e.innerText : e.textContent) ?? "";
  /** the smallest visible element whose shown text is exactly `t` */
  const byText = (t, anyCase = false) => {
    const eq = (a) => (anyCase ? norm(a).toLowerCase() === t.toLowerCase() : norm(a) === t);
    const all = [...host.querySelectorAll("*")].filter((e) => eq(shown(e)) && visible(e));
    return all.find((e) => ![...e.children].some((k) => eq(shown(k)))) ?? null;
  };
  /** "~Kind" or "~Kind#n": the n-th view of that kind on screen, with all its modifiers */
  const byKind = (spec) => {
    const [kind, n = "0"] = spec.slice(1).split("#");
    const seen = new Set(), found = [];
    for (const e of /** @type {NodeListOf<HTMLElement>} */ (host.querySelectorAll("[data-p]"))) {
      const key = (e.dataset.p ?? "").replace(/#\d+$/, "");
      if (seen.has(key) || key.slice(key.lastIndexOf("~") + 1) !== kind) continue;
      seen.add(key); found.push(e);
    }
    return found[Number(n)] ?? null;
  };
  const find = (spec) => (spec.startsWith("~") ? byKind(spec) : byText(spec));
  const box = (spec) => { const e = find(spec); if (!e) throw new Error(`not found: ${spec}`); const r = e.getBoundingClientRect(), s = scale(); return { e, x: r.left / s, y: r.top / s, w: r.width / s, h: r.height / s, cx: (r.left + r.width / 2) / s, cy: (r.top + r.height / 2) / s }; };
  let held = /** @type {null | (() => void)} */ (null);
  // a finger can't press a disabled control or one that ignores pointer events (a dispatched event would reach it)
  const pressable = (el) => !el.closest(":disabled") && getComputedStyle(el).pointerEvents !== "none";
  const click = (el) => { if (!pressable(el)) return; for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window })); };

  const failures = [];
  if (res?.error) return { id: c.id, error: `${res.error.line ? `line ${res.error.line}: ` : ""}${res.error.message}`, failures: ["the program did not run"], unsupported: [] };
  for (const ch of c.checks) {
    try {
      if (ch.see) for (const t of ch.see) { if (!byText(t)) failures.push(`does not show "${t}"`); }
      else if (ch.seeAnyCase) for (const t of ch.seeAnyCase) { if (!byText(t, true)) failures.push(`does not show "${t}" (any case)`); }
      else if (ch.notSee) for (const t of ch.notSee) { if (byText(t)) failures.push(`shows "${t}" but should not`); }
      else if (ch.order) { const ys = ch.order.map((t) => box(t).cy); for (let i = 1; i < ys.length; i++) if (!(ys[i] > ys[i - 1] + 1)) failures.push(`"${ch.order[i]}" is not below "${ch.order[i - 1]}"`); }
      else if (ch.row) { const bs = ch.row.map((t) => box(t)); for (let i = 1; i < bs.length; i++) { if (Math.abs(bs[i].cy - bs[0].cy) > Math.max(4, bs[0].h / 2)) failures.push(`"${ch.row[i]}" is not on the same row as "${ch.row[0]}"`); else if (!(bs[i].cx > bs[i - 1].cx)) failures.push(`"${ch.row[i]}" is not right of "${ch.row[i - 1]}"`); } }
      else if (ch.size) { const b = box(ch.size.of), tol = ch.size.tol ?? 1; if (ch.size.w !== undefined && Math.abs(b.w - ch.size.w) > tol) failures.push(`${ch.size.of} is ${b.w.toFixed(1)} wide, expected ${ch.size.w}`); if (ch.size.h !== undefined && Math.abs(b.h - ch.size.h) > tol) failures.push(`${ch.size.of} is ${b.h.toFixed(1)} tall, expected ${ch.size.h}`); }
      else if (ch.gap) { const a = box(ch.gap.a), b = box(ch.gap.b); const g = ch.gap.axis === "x" ? b.x - (a.x + a.w) : b.y - (a.y + a.h); if (ch.gap.min !== undefined ? g < ch.gap.min : Math.abs(g - ch.gap.value) > (ch.gap.tol ?? 1)) failures.push(`gap from ${ch.gap.a} to ${ch.gap.b} is ${g.toFixed(1)}, expected ${ch.gap.min !== undefined ? `at least ${ch.gap.min}` : ch.gap.value}`); }
      else if (ch.inside) { const a = box(ch.inside[0]), b = box(ch.inside[1]); if (a.x < b.x - 1 || a.y < b.y - 1 || a.x + a.w > b.x + b.w + 1 || a.y + a.h > b.y + b.h + 1) failures.push(`"${ch.inside[0]}" is not within ${ch.inside[1]}`); }
      else if (ch.centre) { const a = box(ch.centre.of), b = box(ch.centre.in), tol = ch.centre.tol ?? 2; const x = a.cx - b.x, y = a.cy - b.y; if (Math.abs(x - ch.centre.x) > tol || Math.abs(y - ch.centre.y) > tol) failures.push(`${ch.centre.of} centre is at ${x.toFixed(0)},${y.toFixed(0)}, expected ${ch.centre.x},${ch.centre.y}`); }
      else if (ch.bigger) { const [a, b, k] = ch.bigger; const ha = box(a).h, hb = box(b).h; if (ha < hb * k) failures.push(`"${a}" is only ${(ha / hb).toFixed(2)}× the height of "${b}", expected ≥ ${k}`); }
      else if (ch.unsupportedNone) { if (status.unsupported?.length) failures.push(`preview reports unsupported: ${status.unsupported.join(", ")}`); }
      else if (ch.drag) {
        // press in the middle, move by dx, dy points in small steps, release
        const e = /** @type {HTMLElement} */ (ch.drag.of.startsWith("~") ? byKind(ch.drag.of) : byText(ch.drag.of));
        if (!e) { failures.push(`cannot drag "${ch.drag.of}": not shown`); break; }
        const r = e.getBoundingClientRect(), sc = scale(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const fire = (t, el, f) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: x + (ch.drag.dx ?? 0) * sc * f, clientY: y + (ch.drag.dy ?? 0) * sc * f, button: 0, pointerId: 1 }));
        fire("pointerdown", e, 0);
        for (let i = 1; i <= 8; i++) { fire("pointermove", document, i / 8); await wait(16); }
        if (ch.drag.hold) held = () => fire("pointerup", document, 1); // released by a later { release: true }
        else fire("pointerup", document, 1);
        await wait(150);
      }
      else if (ch.release) { held?.(); held = null; await wait(150); }
      else if (ch.tapRegex || ch.tapLabel) {
        // a control found by a pattern of its text, or by its accessibility label (an icon-only button)
        const re = ch.tapRegex ? new RegExp(ch.tapRegex) : null;
        const e = re ? [...host.querySelectorAll("button, a, label, [role=button]")].find((x) => re.test(norm(shown(x))) && visible(x))
          : [...host.querySelectorAll("[aria-label]")].find((x) => x.getAttribute("aria-label") === ch.tapLabel && visible(x));
        if (!e) { failures.push(`cannot tap ${ch.tapRegex ?? ch.tapLabel}: not shown`); break; }
        click(/** @type {HTMLElement} */ (e.closest("button, a, label, summary, [role=button], [role=tab], .sui-tappable") ?? e)); await wait(150);
      }
      else if (ch.tapLast) {
        // the last control with this text: an alert's button when the screen has one of the same name
        const all = [...host.querySelectorAll("*")].filter((e) => norm(shown(e)) === ch.tapLast && visible(e) && ![...e.children].some((k) => norm(shown(k)) === ch.tapLast));
        const e = all[all.length - 1];
        if (!e) { failures.push(`cannot tap "${ch.tapLast}": not shown`); break; }
        click(/** @type {HTMLElement} */ (e.closest("button, a, label, summary, [role=button], [role=tab], .sui-tappable") ?? e)); await wait(150);
      }
      else if (ch.tap) { const e = byText(ch.tap); if (!e) { failures.push(`cannot tap "${ch.tap}": not shown`); break; } click(/** @type {HTMLElement} */ (e.closest("button, a, label, summary, [role=button], [role=tab], .sui-tappable") ?? e)); await wait(150); }
      else if (ch.toggle) {
        let e = byText(ch.toggle), target = null;
        for (; e && e !== host && !target; e = e.parentElement) target = e.querySelector("input[type=checkbox], [role=switch], .sui-toggle-switch, .sui-switch");
        if (!target) { failures.push(`no switch next to "${ch.toggle}"`); break; }
        click(/** @type {HTMLElement} */ (target)); await wait(150);
      }
      else if (ch.type) {
        const f = /** @type {HTMLInputElement | null} */ ([...host.querySelectorAll("input, textarea")].find((i) => /** @type {HTMLInputElement} */ (i).placeholder === ch.type.into) ?? null);
        if (!f) { failures.push(`no text field "${ch.type.into}"`); break; }
        f.focus(); f.value = ch.type.text; f.dispatchEvent(new InputEvent("input", { bubbles: true, data: ch.type.text, inputType: "insertText" })); f.dispatchEvent(new Event("change", { bubbles: true })); await wait(150);
      }
      else if (ch.swipe) {
        // a finger swipe right-to-left across the row holding this text
        const e = /** @type {HTMLElement} */ (byText(ch.swipe));
        if (!e) { failures.push(`cannot swipe "${ch.swipe}": not shown`); break; }
        const r = e.getBoundingClientRect(), sc = scale(), x = r.left + r.width / 2 + 60 * sc, y = r.top + r.height / 2;
        const fire = (t, el, dx) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: x + dx * sc, clientY: y, button: 0, pointerId: 1 }));
        fire("pointerdown", e, 0);
        // a finger that stays on the row: the moves and the lift reach it
        for (let i = 1; i <= 8; i++) { fire("pointermove", e, -15 * i); await wait(16); }
        fire("pointerup", e, -120); await wait(250);
      }
      else if (ch.step) {
        // the + or − of the Stepper whose label is this text
        let e = byText(ch.step.label), btn = null;
        const want = ch.step.dir === "+" ? /increment|\+|plus/i : /decrement|−|-|minus/i;
        for (; e && e !== host && !btn; e = e.parentElement) btn = [...e.querySelectorAll("button")].find((b) => want.test(b.getAttribute("aria-label") ?? b.textContent ?? "")) ?? null;
        if (!btn) { failures.push(`no ${ch.step.dir} next to "${ch.step.label}"`); break; }
        click(/** @type {HTMLElement} */ (btn)); await wait(150);
      }
      else if (ch.back) {
        const b = /** @type {HTMLElement | null} */ (host.querySelector(".sui-back, [aria-label=Back]"));
        if (!b) { failures.push("no back button"); break; }
        click(b); await wait(150);
      }
      else if (ch.color) { const e = find(ch.color.of); if (!e) failures.push(`not found: ${ch.color.of}`); else { const c = getComputedStyle(e).color; if (c !== ch.color.is) failures.push(`"${ch.color.of}" is ${c}, expected ${ch.color.is}`); } }
      else if (ch.wider) { const [t, w] = ch.wider; const b = box(t); if (b.w < w) failures.push(`"${t}" is ${b.w.toFixed(0)} wide, expected at least ${w}`); }
      else if (ch.wait) await wait(ch.wait);
    } catch (e) { failures.push(String(e?.message ?? e)); }
  }
  if (live.error) failures.push(`runtime error: ${live.error.message}`);
  return { id: c.id, error: null, failures, unsupported: status.unsupported ?? [], shown: failures.length ? norm(app.innerText).slice(0, 160) : "" };
}

const results = [];
for (const c of cases) {
  let r;
  try { r = await page.evaluate(runCase, c); } catch (e) { r = { id: c.id, error: String(e?.message ?? e).split("\n")[0], failures: ["the case crashed"], unsupported: [] }; }
  const pass = !r.failures.length;
  results.push({ ...r, area: c.area, title: c.title, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${c.id.padEnd(22)} ${pass ? "" : r.failures.join("; ")}${r.error ? ` [${r.error}]` : ""}${process.env.SHOW && r.shown ? `
      screen: ${r.shown}` : ""}`);
}
await browser.close();
stop();

// ---- score
const areas = [...new Set(CASES.map((c) => c.area))];
const by = (a) => results.filter((r) => r.area === a);
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} cases pass (${pct(passed, results.length)}%)`);
for (const a of areas) { const rs = by(a); if (rs.length) console.log(`  ${a.padEnd(16)} ${rs.filter((r) => r.pass).length}/${rs.length}`); }
if (selftest) { const bad = results.filter((r) => r.pass); if (bad.length) { console.error(`checker missed: ${bad.map((r) => r.id).join(", ")}`); process.exit(1); } console.log("self-test ok: every wrong expectation was caught"); process.exit(0); }
if (only.length) process.exit(0);

const unsupported = new Map();
for (const r of results) for (const u of r.unsupported) unsupported.set(u, [...(unsupported.get(u) ?? []), r.id]);
const date = new Date().toISOString().slice(0, 10);
writeFileSync(`${root}reference/report.json`, JSON.stringify({ date, passed, total: results.length, results }, null, 2) + "\n");
const md = [
  "# ViewLab compatibility",
  "",
  `Generated by \`npm run compat\` on ${date} from [cases.js](cases.js). Do not edit by hand.`,
  "",
  `**${passed} of ${results.length} reference programs (${pct(passed, results.length)}%) behave as SwiftUI does on an iPhone.**`,
  "",
  "Each case states documented SwiftUI behaviour: the text shown, its order, which views share a row, sizes set by `frame`, `padding` or `spacing`, and what a tap or typing changes. The expectations are not yet checked against simulator screenshots (see [README.md](README.md)), and a passing case can still differ in looks (fonts, colours, exact default spacing).",
  "",
  "| Area | Pass | Score |",
  "|---|---|---|",
  ...areas.map((a) => { const rs = by(a), p = rs.filter((r) => r.pass).length; return `| ${a} | ${p}/${rs.length} | ${pct(p, rs.length)}% |`; }),
  "",
  "## Not in the preview yet",
  "",
  unsupported.size ? "Views and modifiers the preview reports it cannot show (they are left out, and the learner is told):" : "None reported by any case.",
  "",
  ...[...unsupported].sort((a, b) => b[1].length - a[1].length).map(([u, ids]) => `- \`${u}\`: ${ids.join(", ")}`),
  "",
  "## Failing cases",
  "",
  ...(results.some((r) => !r.pass) ? results.filter((r) => !r.pass).map((r) => `- **${r.id}** (${r.area}): ${r.title}. ${r.error ? `Error: ${r.error}. ` : ""}${r.failures.join("; ")}`) : ["None."]),
  "",
];
writeFileSync(`${root}reference/COMPAT.md`, md.join("\n"));
console.log("wrote reference/COMPAT.md and reference/report.json");

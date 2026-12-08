// Learn: a fast-track Swift and SwiftUI course for exams, viva and interviews.
// Routes: #/learn (course), #/learn/<session>, #/learn/exam, #/learn/viva, #/learn/traps,
// #/learn/cram (the 4–5 hour exam plan), #/learn/labs[/<unit>] (the Lab workbook).
// Lessons live in learn/*.js as plain data (format: learn/README.md); this file only renders them.
// Plain-Swift samples run in the Playground interpreter (via swiftrun.js); SwiftUI samples are shown as code.
import { h, icon } from "./icons.js";
import { go } from "./nav.js";
import { CodeEditor, highlightSwift } from "./codeeditor.js";
import { SESSIONS } from "./learn/course.js";
import { LABS } from "./learn/labs.js";
import { CRAM } from "./learn/cram.js";
import { cramPage, labsPage, cramDone, practicalPage } from "./learn-tracks.js";
import { DEMOS } from "./learndemos.js";
import { LiveSwiftUI } from "./swiftui/live.js";
import { runSwiftAsync, outputText, errorLine } from "./swiftrun.js";
import { createPlayground } from "./playground.js";
import { cycleTheme, fullscreenButton, themeIcon, toast } from "./ui.js";
import { zip, download } from "./zip.js";

// ---------------------------------------------------------------- progress (localStorage)
const KEY = "webui.learn.v1";
const fresh = () => ({ done: {}, read: {}, quiz: {}, viva: {}, steps: {}, exams: [], cram: {}, practicals: [] });
const load = () => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return fresh(); } };
export let P = load();
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* storage full or blocked: progress just isn't kept */ } };
const live = () => SESSIONS.filter((s) => !s.draft);
export const sessionById = (id) => SESSIONS.find((s) => s.id === id);
function sessionProgress(s) {
  if (s.draft || !s.sections.length) return 0;
  const read = (P.read[s.id] ?? []).filter((id) => s.sections.some((x) => x.id === id)).length / s.sections.length;
  const quiz = P.quiz[s.id] ? P.quiz[s.id].best / P.quiz[s.id].total : 0;
  return P.done[s.id] ? 1 : Math.min(0.99, read * 0.7 + quiz * 0.3);
}
const vivaKey = (s, i) => `${s.id}:${i}`;

// ---------------------------------------------------------------- small helpers
export const clean = (s) => String(s).replace(/^\n/, "").replace(/\s+$/, "");
/** Inline `code` and **bold**; everything else is plain text (never HTML). */
export function rich(text) {
  const out = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*/g;
  let last = 0, m;
  const s = String(text);
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push(m[1] != null ? h("code", { class: "lr-ic", text: m[1] }) : h("strong", { text: m[2] }));
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
export function codeView(code, { cls = "" } = {}) {
  const pre = h("pre", { class: `lr-code ce-hl ${cls}` });
  highlightSwift(pre, clean(code));
  return pre;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { toast("Couldn't copy: select the code and copy it"); }
}
export function bar(title, { back = "/studio/learn", backLabel = "Learn", extra = [] } = {}) {
  const themeBtn = h("button", { class: "btn btn-icon btn-ghost", title: "Theme", "aria-label": "Change theme",
    onclick: () => { cycleTheme(); themeBtn.replaceChildren(icon(themeIcon())); } }, icon(themeIcon()));
  return h("header", { class: "bar glass lr-bar" },
    h("a", { class: "btn btn-ghost", href: back, title: `Back to ${backLabel}` }, icon("chevron.left"), h("span", { class: "hide-sm", text: backLabel })),
    h("div", { class: "lr-badge", "aria-hidden": "true" }, icon("graduationcap")),
    h("div", { class: "lr-bar-title", text: title }),
    h("div", { class: "grow" }),
    ...extra, themeBtn, fullscreenButton());
}

// ---------------------------------------------------------------- entry
export function openLearn(app, id, action) {
  P = load();
  let cleanup = [];
  const onCleanup = (fn) => cleanup.push(fn);
  app.replaceChildren();
  document.body.classList.add("learn-mode");
  if (!id) { document.title = "Learn · ViewLab"; hub(app); }
  else if (id === "exam") { document.title = "Mock exam · Learn"; exam(app, onCleanup); }
  else if (id === "viva") { document.title = "Viva drill · Learn"; vivaDrill(app); }
  else if (id === "traps") { document.title = "Exam traps · Learn"; trapsPage(app); }
  else if (id === "cram") { document.title = "Exam in 4–5 hours · Learn"; cramPage(app); }
  else if (id === "labs") { document.title = "Lab workbook · Learn"; labsPage(app, action); }
  else if (id === "practical") { document.title = "Practical exam · Learn"; practicalPage(app, onCleanup); }
  else {
    const s = sessionById(id);
    if (!s) { go("/studio/learn"); return () => {}; }
    document.title = `${s.n}. ${s.title} · Learn`;
    lesson(app, s, action, onCleanup);
  }
  return () => { cleanup.forEach((f) => f()); cleanup = []; document.body.classList.remove("learn-mode", "lr-focus"); };
}

// ---------------------------------------------------------------- course page
function hub(app) {
  const ready = live();
  const totalMin = SESSIONS.reduce((m, s) => m + s.minutes, 0);
  const overall = SESSIONS.reduce((m, s) => m + sessionProgress(s), 0) / SESSIONS.length;
  const next = ready.find((s) => !P.done[s.id]) ?? ready[0];
  const ring = (p, size = 44) => {
    const r = size / 2 - 4, c = 2 * Math.PI * r;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", String(size)); svg.setAttribute("height", String(size)); svg.setAttribute("class", "lr-ring");
    svg.innerHTML = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="track"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="fill" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/>`;
    return svg;
  };
  const cards = SESSIONS.map((s) => {
    const p = sessionProgress(s);
    const q = P.quiz[s.id];
    return h(s.draft ? "div" : "a", { class: `lr-card${s.draft ? " draft" : ""}${P.done[s.id] ? " done" : ""}`, href: s.draft ? null : `/studio/learn/${s.id}` },
      h("div", { class: "lr-card-top" },
        h("div", { class: "lr-num", text: String(s.n) }),
        h("div", { class: "lr-card-ring" }, ring(p), P.done[s.id] ? icon("checkmark", { size: 16 }) : h("span", { text: `${Math.round(p * 100)}%` }))),
      h("h3", { text: s.title }),
      h("p", { class: "lr-covers", text: s.covers }),
      h("div", { class: "lr-card-meta" },
        h("span", { class: "chip" }, icon("timer", { size: 12 }), ` ${s.minutes} min`),
        s.draft ? h("span", { class: "chip", text: "Being written" }) : null,
        q ? h("span", { class: "chip", text: `Quiz best ${q.best}/${q.total}` }) : null));
  });

  // study plan: pick a start time; sessions run back to back with a 10-minute break after sessions 4 and 7
  const startIn = h("input", { class: "input lr-time", type: "time", value: localStorage.getItem("webui.learn.start") ?? "08:30", "aria-label": "Start time" });
  const planList = h("ol", { class: "lr-plan" });
  const drawPlan = () => {
    localStorage.setItem("webui.learn.start", startIn.value);
    const [hh, mm] = (startIn.value || "08:30").split(":").map(Number);
    let t = hh * 60 + mm;
    const fmt = (m) => { const d = new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60); return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
    const rows = [];
    for (const s of SESSIONS) {
      rows.push(h("li", { class: P.done[s.id] ? "done" : "" }, h("span", { class: "when", text: `${fmt(t)} – ${fmt(t + s.minutes)}` }), h("span", { text: `${s.n}. ${s.title}` })));
      t += s.minutes;
      if (s.n === 4 || s.n === 7) { rows.push(h("li", { class: "break" }, h("span", { class: "when", text: `${fmt(t)} – ${fmt(t + 10)}` }), h("span", { text: "Break" }))); t += 10; }
    }
    rows.push(h("li", { class: "exam" }, h("span", { class: "when", text: `${fmt(t)} – ${fmt(t + 30)}` }), h("span", { text: "Mock exam (30 questions)" })));
    planList.replaceChildren(...rows);
  };
  startIn.addEventListener("change", drawPlan);
  drawPlan();

  const examsTaken = P.exams.length;
  const lastExam = P.exams[P.exams.length - 1];
  app.append(bar("Learn Swift & SwiftUI", { back: "/studio", backLabel: "Projects" }),
    h("main", { class: "lr-hub" },
      h("section", { class: "lr-hero" },
        h("div", {},
          h("div", { class: "lr-eyebrow", text: "Fast-track revision" }),
          h("h1", { text: "Swift & SwiftUI, exam-ready in 8 sessions" }),
          h("p", { text: `${SESSIONS.length} sessions, about ${Math.floor(totalMin / 60)} h ${totalMin % 60} min. Each concept comes as definition, syntax, a runnable example, the differences examiners ask about, exam traps and viva answers.` }),
          h("div", { class: "lr-hero-actions" },
            next ? h("a", { class: "btn btn-primary", href: `/studio/learn/${next.id}` }, icon("play.fill"), P.done[next.id] ? `Review session ${next.n}` : overall > 0 ? `Continue: session ${next.n}` : next.n === 0 ? "Start: Exam essentials" : `Start session ${next.n}`) : null,
            h("a", { class: "btn", href: "/studio/learn/cram" }, icon("bolt.fill"), "Exam in 4–5 hours"),
            h("a", { class: "btn", href: "/studio/learn/labs" }, icon("hammer"), "Lab workbook"),
            h("a", { class: "btn", href: "/studio/learn/exam" }, icon("timer"), "Mock exam"),
            h("a", { class: "btn", href: "/studio/learn/practical" }, icon("hammer"), "Practical exam"),
            h("a", { class: "btn", href: "/studio/learn/viva" }, icon("message"), "Viva drill"),
            h("a", { class: "btn", href: "/studio/learn/traps" }, icon("exclamationmark.triangle"), "Exam traps"))),
        h("div", { class: "lr-hero-stat" },
          ring(overall, 120),
          h("div", { class: "lr-hero-pct" }, h("strong", { text: `${Math.round(overall * 100)}%` }), h("span", { text: "complete" })),
          h("div", { class: "lr-hero-sub", text: examsTaken ? `Last mock exam: ${lastExam.score}/${lastExam.total}` : "No mock exam yet" }))),
      h("div", { class: "lr-hub-grid" },
        h("section", {},
          h("div", { class: "lr-tracks" },
            h("a", { class: "lr-track cram", href: "/studio/learn/cram" },
              h("div", { class: "lr-track-ic" }, icon("bolt.fill", { size: 20 })),
              h("div", {}, h("h3", { text: "Exam in 4–5 hours" }),
                h("p", { text: "A timed route through only the high-yield sections, with quizzes, a mock exam and a viva round." }),
                h("span", { class: "lr-track-meta", text: `${cramDone()}/${CRAM.steps.length} steps done` }))),
            h("a", { class: "lr-track labs", href: "/studio/learn/labs" },
              h("div", { class: "lr-track-ic" }, icon("hammer", { size: 20 })),
              h("div", {}, h("h3", { text: "Lab workbook" }),
                h("p", { text: "Practical builds with starter code, solutions, tests, bug hunts and 'why' questions, organised by topic." }),
                h("span", { class: "lr-track-meta", text: `${LABS.reduce((m, u) => m + u.projects.length, 0)} labs in ${LABS.length} units` })))),
          h("h2", { class: "lr-h2", text: "Sessions" }), h("div", { class: "lr-cards" }, cards)),
        h("aside", { class: "lr-side-card glass" },
          h("h2", { class: "lr-h2", text: "Today's plan" }),
          h("label", { class: "lr-plan-start" }, h("span", { text: "Start at" }), startIn),
          planList,
          h("p", { class: "lr-small", text: "Breaks after sessions 4 and 7. Your progress is saved in this browser." }),
          h("button", { class: "btn btn-ghost lr-reset", onclick: () => {
            if (!confirm("Reset all Learn progress, quiz scores and exam history?")) return;
            P = fresh(); save(); app.replaceChildren(); hub(app);
          } }, icon("arrow.clockwise"), "Reset progress")))));
}

// ---------------------------------------------------------------- lesson page
function lesson(app, s, focusId, onCleanup) {
  const idx = SESSIONS.indexOf(s);
  const prev = SESSIONS[idx - 1], next = SESSIONS[idx + 1];
  const read = new Set(P.read[s.id] ?? []);
  const toc = h("nav", { class: "lr-toc", "aria-label": "In this session" });
  const tocLinks = new Map();
  const tocItem = (id, label, extraCls = "") => {
    const a = h("a", { href: `/studio/learn/${s.id}/${id}`, class: `${extraCls}${read.has(id) ? " read" : ""}`,
      onclick: (e) => { e.preventDefault(); document.getElementById(`lr-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); history.replaceState(null, "", `/studio/learn/${s.id}/${id}`); } },
      h("span", { class: "dot" }), h("span", { text: label }));
    tocLinks.set(id, a);
    return a;
  };
  const extras = [];
  if (s.projects?.length) extras.push(["projects", `App projects (${s.projects.length})`]);
  if (s.traps?.length) extras.push(["traps", "Exam traps"]);
  if (s.quiz?.length) extras.push(["quiz", `Quiz (${s.quiz.length})`]);
  if (s.viva?.length) extras.push(["viva", `Viva (${s.viva.length})`]);
  toc.append(h("div", { class: "lr-toc-head", text: `Session ${s.n} of ${SESSIONS.length}` }),
    ...s.sections.map((sec, i) => tocItem(sec.id, `${i + 1}. ${sec.title}`)),
    extras.length ? h("div", { class: "lr-toc-sep" }) : null,
    ...extras.map(([id, label]) => tocItem(id, label, "extra")));

  const main = h("article", { class: "lr-article" });
  main.append(h("header", { class: "lr-head" },
    h("div", { class: "lr-eyebrow", text: `Session ${s.n} · ${s.minutes} min` }),
    h("h1", { text: s.title }),
    h("p", { class: "lr-lead", text: s.summary }),
    s.goals?.length ? h("div", { class: "lr-goals" }, h("div", { class: "lr-goals-title" }, icon("target", { size: 15 }), "By the end you can"),
      h("ul", {}, s.goals.map((g) => h("li", {}, rich(g))))) : null,
    s.draft ? h("div", { class: "lr-callout tip" }, icon("info.circle", { size: 16 }), h("div", { text: "This session is still being written. Its outline is on the course page." })) : null));

  for (const [i, sec] of s.sections.entries()) {
    main.append(h("section", { class: "lr-sec", id: `lr-${sec.id}`, "data-sec": sec.id },
      h("h2", { class: "lr-sec-title" }, h("span", { class: "lr-sec-n", text: String(i + 1) }), sec.title),
      ...sec.blocks.map((b) => block(b, s)),
      h("div", { class: "lr-sec-end", "data-end": sec.id })));
  }
  if (s.projects?.length) main.append(h("section", { class: "lr-sec", id: "lr-projects", "data-sec": "projects" },
    h("h2", { class: "lr-sec-title" }, icon("hammer", { size: 20 }), "App projects"),
    h("p", { class: "lr-muted", text: "Build these to make the session stick. Plain-Swift projects open in the Playground; SwiftUI projects download as files for Xcode." }),
    ...s.projects.map((p) => project(p, s))));
  const units = LABS.filter((u) => u.session === s.id);
  if (units.length) main.append(h("div", { class: "lr-callout studio" }, icon("hammer", { size: 16 }),
    h("div", {}, h("strong", { text: "More practice. " }), `The Lab workbook has ${units.reduce((m, u) => m + u.projects.length, 0)} builds for this session.`,
      h("div", { class: "lr-callout-actions" }, units.map((u) => h("a", { class: "btn btn-small", href: `/studio/learn/labs/${u.id}` }, icon("hammer", { size: 13 }), u.title))))));
  if (s.traps?.length) main.append(h("section", { class: "lr-sec", id: "lr-traps", "data-sec": "traps" },
    h("h2", { class: "lr-sec-title" }, icon("exclamationmark.triangle", { size: 20 }), "Exam traps: revise before the exam"),
    trapTable(s.traps)));
  if (s.quiz?.length) main.append(h("section", { class: "lr-sec", id: "lr-quiz", "data-sec": "quiz" },
    h("h2", { class: "lr-sec-title" }, icon("checklist", { size: 20 }), "Quiz"),
    quiz(s.quiz, { onScore: (score, total) => {
      const q = P.quiz[s.id];
      P.quiz[s.id] = { best: Math.max(q?.best ?? 0, score), total, last: score, at: Date.now() };
      save();
    } })));
  if (s.viva?.length) main.append(h("section", { class: "lr-sec", id: "lr-viva", "data-sec": "viva" },
    h("h2", { class: "lr-sec-title" }, icon("message", { size: 20 }), "Viva and interview questions"),
    h("p", { class: "lr-muted", text: "Say your answer out loud first, then reveal. Mark the ones to review; the Viva drill brings them back." }),
    h("div", { class: "lr-viva" }, s.viva.map(([q, a], i) => vivaCard(q, a, vivaKey(s, i))))));

  const doneBtn = h("button", { class: `btn ${P.done[s.id] ? "" : "btn-primary"}`, onclick: () => {
    P.done[s.id] = P.done[s.id] ? undefined : Date.now();
    if (!P.done[s.id]) delete P.done[s.id];
    save(); drawDone();
    if (P.done[s.id]) toast(`Session ${s.n} complete`);
  } });
  const drawDone = () => { doneBtn.className = `btn ${P.done[s.id] ? "" : "btn-primary"}`; doneBtn.replaceChildren(icon(P.done[s.id] ? "checkmark.circle" : "checkmark"), P.done[s.id] ? "Completed" : "Mark session complete"); };
  drawDone();
  main.append(h("footer", { class: "lr-foot" },
    prev ? h("a", { class: "btn", href: `/studio/learn/${prev.id}` }, icon("chevron.left"), `${prev.n}. ${prev.title}`) : h("span"),
    doneBtn,
    next ? h("a", { class: "btn btn-primary", href: `/studio/learn/${next.id}` }, `${next.n}. ${next.title}`, icon("chevron.right")) : h("a", { class: "btn btn-primary", href: "/studio/learn/exam" }, "Take the mock exam", icon("chevron.right"))));

  const focusBtn = h("button", { class: "btn btn-ghost", title: "Focus: hide the sidebar", onclick: () => {
    document.body.classList.toggle("lr-focus");
    focusBtn.setAttribute("aria-pressed", document.body.classList.contains("lr-focus"));
  } }, icon("sidebar.left"), h("span", { class: "hide-sm", text: "Focus" }));
  const progressBar = h("div", { class: "lr-progress" }, h("div", { class: "lr-progress-fill" }));
  const scroller = h("div", { class: "lr-scroll" }, h("div", { class: "lr-layout" }, h("aside", { class: "lr-aside" }, toc), main));
  app.append(bar(`${s.n}. ${s.title}`, { extra: [focusBtn] }), progressBar, scroller);

  // reading progress: a section counts as read once its end has scrolled into view
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const id = /** @type {HTMLElement} */ (e.target).dataset.end;
      if (!read.has(id)) {
        read.add(id); P.read[s.id] = [...read]; save();
        tocLinks.get(id)?.classList.add("read");
      }
    }
  }, { root: scroller });
  main.querySelectorAll("[data-end]").forEach((el) => io.observe(el));
  // current section highlight + top progress bar
  const onScroll = () => {
    const max = scroller.scrollHeight - scroller.clientHeight;
    progressBar.firstChild.style.width = `${max > 0 ? (scroller.scrollTop / max) * 100 : 100}%`;
    let cur = null;
    for (const el of main.querySelectorAll("[data-sec]")) if (el.getBoundingClientRect().top < 140) cur = el.dataset.sec;
    for (const [id, a] of tocLinks) a.classList.toggle("cur", id === cur);
  };
  scroller.addEventListener("scroll", onScroll, { passive: true });
  onCleanup(() => io.disconnect());
  requestAnimationFrame(() => {
    if (focusId) document.getElementById(`lr-${focusId}`)?.scrollIntoView({ block: "start" });
    onScroll();
  });
}

// ---------------------------------------------------------------- blocks
function block(b, s) {
  if (b.p != null) return h("p", {}, rich(b.p));
  if (b.h != null) return h("h3", { class: "lr-h3" }, rich(b.h));
  if (b.list) return h("ul", { class: "lr-list" }, b.list.map((x) => h("li", {}, rich(x))));
  if (b.table) return h("div", { class: "lr-table-wrap" }, h("table", { class: "lr-table" },
    h("thead", {}, h("tr", {}, b.table[0].map((c) => h("th", {}, rich(c))))),
    h("tbody", {}, b.table.slice(1).map((r) => h("tr", {}, r.map((c) => h("td", {}, rich(c))))))));
  if (b.tip != null) return h("div", { class: "lr-callout tip" }, icon("lightbulb", { size: 16 }), h("div", {}, h("strong", { text: "Tip. " }), rich(b.tip)));
  if (b.trap != null) return h("div", { class: "lr-callout trap" }, icon("exclamationmark.triangle", { size: 16 }), h("div", {}, h("strong", { text: "Exam trap. " }), rich(b.trap)));
  if (b.note != null) return h("div", { class: "lr-callout tip" }, icon("info.circle", { size: 16 }), h("div", {}, rich(b.note)));
  if (b.code != null) return (canGoLive(b) && appPreview({ ...b, preview: b.code }, { auto: true })) || staticCode(b);
  if (b.preview != null) return appPreview(b);
  if (b.run != null) return runCell(b, s);
  if (b.predict != null) return predictCell(b);
  if (b.fails != null) return failCell(b);
  if (b.bughunt != null) return bugHunt(b.bughunt, b.bugs, b.caption);
  if (b.reveal != null) return revealCard(b);
  if (b.demo) {
    const host = h("div", { class: "lr-demo" });
    const make = DEMOS[b.demo];
    if (make) make(host); else host.append(h("p", { class: "lr-muted", text: `Demo "${b.demo}" isn't available.` }));
    return host;
  }
  if (b.studio) return h("div", { class: "lr-callout studio" }, icon("square.grid.2x2", { size: 16 }),
    h("div", {}, rich(b.text ?? "Try it in the Studio's visual designer."),
      h("div", { class: "lr-callout-actions" }, h("a", { class: "btn btn-small", href: `/studio/demo/${b.studio}`, title: "Makes a new Studio project from this template" }, icon("arrow.up.right.square"), "Open in the Studio"))));
  return h("div");
}

// ---------------------------------------------------------------- live SwiftUI preview
// Editable SwiftUI code beside a phone. The code really runs: the Playground interpreter executes it and
// swiftui/live.js draws the views it builds, so `if`, functions, structs, @State, @Binding, objects,
// NavigationStack, sheets and alerts behave as in Swift. Every edit re-runs the code (state is kept while
// the names still fit); `print` output shows under the phone.
/** A lesson `code` block becomes a live preview when it is a whole SwiftUI view that runs on its own.
 * Blocks that show a compile error on purpose (an `// error` comment) or set `live: false` stay as code. */
function canGoLive(b) {
  if (b.live === false) return false;
  const c = b.code;
  return /struct\s+\w+\s*:\s*(?:\w+\s*,\s*)*View\b/.test(c) && /var\s+body\s*:\s*some\s+View/.test(c) && !/\/\/\s*(?:error|compile error|won't compile|does not compile)\b/i.test(c);
}

/** @param {any} b @param {{ auto?: boolean }} [options] auto: return null when the code doesn't run, so the caller shows it as code */
function appPreview(b, options = {}) {
  const auto = !!options.auto;
  const original = clean(b.preview);
  const phone = h("div", { class: "lr-pv-phone" });
  const status = h("small", { class: "lr-pv-status" });
  const log = h("pre", { class: "lr-pv-log", hidden: true });
  let logText = "";
  const live = new LiveSwiftUI(phone, {
    maxScale: 0.6,
    onStatus: (s) => {
      status.className = `lr-pv-status ${s.ok ? "ok" : "err"}`;
      const miss = s.ok ? (s.unsupported ?? []).join(", ") : "";
      status.textContent = !s.ok ? `${s.error.line ? `Line ${s.error.line}: ` : ""}${s.error.message}` : miss ? `Live, without ${miss} (not in the preview yet)` : "Live: tap, type and edit the code";
    },
    onLog: (t) => { logText = (logText + t).split("\n").slice(-40).join("\n"); log.textContent = logText; log.hidden = !logText.trim(); },
  });
  const holder = h("div", { class: "lr-pv-ed" });
  // on phones the editor is as tall as its code; beside the phone it fills the row (no empty band)
  const size = (text) => { holder.style.setProperty("--fit", `${Math.min(520, text.split("\n").length * 20 + 24)}px`); };
  const restart = (t, keepState = true) => { logText = ""; log.hidden = true; live.load(t, { keepState }); };
  let timer = 0;
  const ed = new CodeEditor({ value: original, label: "SwiftUI code", tailLines: 0, onChange: (t) => {
    size(t);
    clearTimeout(timer);
    timer = setTimeout(() => restart(t), 300);
  } });
  holder.append(ed.el);
  size(original);

  const fig = h("figure", { class: "lr-fig lr-pv" },
    h("div", { class: "lr-fig-head" }, h("span", { class: "lr-tag", text: "SwiftUI" }),
      b.caption ? h("span", { class: "lr-fig-cap" }, rich(b.caption)) : null, h("div", { class: "grow" }),
      h("button", { class: "btn btn-small btn-ghost", title: "Back to the lesson's code and starting values", onclick: () => { ed.setValue(original); size(original); restart(original, false); } },
        icon("arrow.uturn.backward", { size: 14 }), "Reset"),
      h("button", { class: "btn btn-small btn-ghost", onclick: () => copyText(ed.value) }, icon("doc.on.doc", { size: 14 }), "Copy")),
    h("div", { class: "lr-pv-body" }, holder, h("div", { class: "lr-pv-side" }, phone, status, log)));
  logText = "";
  const first = live.load(original, { keepState: false });
  if (auto && !first.ok) return null;
  return fig;
}

function staticCode(b) {
  const code = clean(b.code);
  return h("figure", { class: "lr-fig" },
    h("div", { class: "lr-fig-head" },
      h("span", { class: "lr-tag", text: /\bimport (SwiftUI|Charts|SwiftData)\b|\bsome View\b|@State|@Model|View\s*\{/.test(code) ? "SwiftUI" : "Swift" }),
      b.caption ? h("span", { class: "lr-fig-cap" }, rich(b.caption)) : null,
      h("div", { class: "grow" }),
      h("button", { class: "btn btn-ghost btn-small", onclick: () => copyText(code), title: "Copy code" }, icon("doc.on.doc", { size: 14 }), "Copy")),
    codeView(code));
}

function outputBox() {
  const box = h("div", { class: "lr-out", hidden: true });
  const show = (r) => {
    box.hidden = false;
    const text = outputText(r);
    const kids = [];
    if (text) kids.push(h("pre", { class: "lr-out-text", text }));
    if (r.error) kids.push(h("div", { class: "lr-out-err" }, icon("xmark.octagon", { size: 14 }), h("span", { text: errorLine(r) })));
    if (!text && !r.error) kids.push(h("div", { class: "lr-muted", text: "Ran without printing anything." }));
    box.replaceChildren(h("div", { class: "lr-out-label", text: r.error && !text ? "Result" : "Output" }), ...kids);
  };
  return { box, show };
}

function makeCellEditor(code, onRun) {
  const holder = h("div", { class: "lr-cell-ed" });
  const size = (text) => { holder.style.height = `${text.split("\n").length * 20 + 22}px`; };
  const ed = new CodeEditor({ value: code, label: "Swift code", tailLines: 0, onChange: (t) => size(t) });
  size(code);
  holder.append(ed.el);
  holder.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); onRun(); } });
  return { holder, ed };
}

function runCell(b, s) {
  const original = clean(b.run);
  const { box, show } = outputBox();
  const runBtn = h("button", { class: "btn btn-primary btn-small", title: "Run (Ctrl+Enter)" }, icon("play.fill", { size: 13 }), "Run");
  let ed;
  const run = async () => {
    runBtn.disabled = true;
    const r = await runSwiftAsync(ed.value);
    runBtn.disabled = false;
    show(r);
    const diags = (r.warnings ?? []).map((w) => ({ line: w.line, col: w.col, severity: "warning", message: w.message }));
    if (r.error?.line) diags.push({ line: r.error.line, col: r.error.col || 1, severity: "error", message: r.error.message });
    ed.setDiagnostics?.(diags);
  };
  const cell = makeCellEditor(original, run);
  ed = cell.ed;
  runBtn.addEventListener("click", run);
  return h("figure", { class: "lr-fig lr-run" },
    h("div", { class: "lr-fig-head" },
      h("span", { class: "lr-tag live", text: "Runnable" }),
      h("span", { class: "lr-fig-cap", text: "Edit it and run it again." }),
      h("div", { class: "grow" }),
      h("button", { class: "btn btn-ghost btn-small", title: "Back to the original code", onclick: () => { ed.setValue(original); cell.holder.style.height = `${original.split("\n").length * 20 + 22}px`; box.hidden = true; ed.setDiagnostics?.([]); } }, icon("arrow.uturn.backward", { size: 14 })),
      h("button", { class: "btn btn-ghost btn-small", title: "Open in the Playground", onclick: () => { const pg = createPlayground(`Session ${s.n} example`, ed.value); go(`/studio/playground/${pg.id}`); } }, icon("arrow.up.right.square", { size: 14 })),
      runBtn),
    cell.holder, box);
}

function predictCell(b) {
  const code = clean(b.predict);
  const { box, show } = outputBox();
  const status = h("div", { class: "lr-predict-status" });
  let answered = false;
  const reveal = async (correct) => {
    answered = true;
    status.replaceChildren(icon(correct ? "checkmark.circle" : "xmark.octagon", { size: 16 }), h("span", { text: correct ? "Correct." : "Not quite. Here's what it really prints:" }));
    status.className = `lr-predict-status ${correct ? "ok" : "bad"}`;
    show(await runSwiftAsync(code));
  };
  let choices;
  if (b.options?.length) {
    choices = h("div", { class: "lr-choices" }, b.options.map((o) => {
      const btn = h("button", { class: "lr-choice", onclick: () => {
        if (answered) return;
        const ok = o === b.out;
        btn.classList.add(ok ? "ok" : "bad");
        if (!ok) choices.querySelectorAll(".lr-choice").forEach((x) => { if (x.dataset.v === b.out) x.classList.add("ok"); });
        reveal(ok);
      } }, h("pre", { text: o }));
      btn.dataset.v = o;
      return btn;
    }));
  } else {
    const input = h("textarea", { class: "input lr-guess", rows: 2, placeholder: "Type what it prints", "aria-label": "Your prediction" });
    choices = h("div", { class: "lr-guess-row" }, input, h("button", { class: "btn btn-small", onclick: () => { if (!answered) reveal(input.value.trim() === clean(b.out)); } }, "Check"));
  }
  return h("figure", { class: "lr-fig lr-predict" },
    h("div", { class: "lr-fig-head" }, h("span", { class: "lr-tag predict", text: "Predict" }), h("span", { class: "lr-fig-cap", text: "What does this print? Decide before you look." })),
    codeView(code), choices, status, box);
}

function failCell(b) {
  const code = clean(b.fails);
  const { box, show } = outputBox();
  const why = h("div", { class: "lr-fail-why", hidden: true }, icon("lightbulb", { size: 14 }), h("span", {}, rich(b.why ?? "")));
  return h("figure", { class: "lr-fig lr-fails" },
    h("div", { class: "lr-fig-head" },
      h("span", { class: "lr-tag fails", text: "Doesn't compile" }),
      h("span", { class: "lr-fig-cap", text: "Spot the error, then check." }),
      h("div", { class: "grow" }),
      h("button", { class: "btn btn-small", onclick: async () => { why.hidden = false; show(await runSwiftAsync(code)); } }, icon("play.fill", { size: 13 }), "Check")),
    codeView(code), why, box);
}

// A listing with // [A] markers: the learner notes each defect, then reveals the key.
function bugTable(bugs) {
  return h("div", { class: "lr-table-wrap", hidden: true }, h("table", { class: "lr-table lr-bugs" },
    h("thead", {}, h("tr", {}, h("th", { text: "" }), h("th", { text: "What's wrong" }), h("th", { text: "Fix" }))),
    h("tbody", {}, bugs.map(([l, what, fix]) => h("tr", {}, h("td", {}, h("span", { class: "lr-bug-label", text: l })), h("td", {}, rich(what)), h("td", {}, rich(fix)))))));
}
function keyToggle(key) {
  const btn = h("button", { class: "btn btn-small", onclick: () => { key.hidden = !key.hidden; btn.lastChild.textContent = key.hidden ? "Show the key" : "Hide the key"; } }, icon("eye", { size: 13 }), h("span", { text: "Show the key" }));
  return btn;
}
function bugHunt(code, bugs, caption) {
  const key = bugTable(bugs);
  return h("figure", { class: "lr-fig lr-bughunt" },
    h("div", { class: "lr-fig-head" },
      h("span", { class: "lr-tag fails", text: `Bug hunt · ${bugs.length} bugs` }),
      h("span", { class: "lr-fig-cap" }, rich(caption ?? "Find each marked bug and write the fix before you reveal the key.")),
      h("div", { class: "grow" }),
      h("button", { class: "btn btn-ghost btn-small", onclick: () => copyText(clean(code)), title: "Copy code" }, icon("doc.on.doc", { size: 14 }), "Copy")),
    codeView(clean(code)),
    h("div", { class: "lr-bug-notes" }, bugs.map(([l]) => h("label", {}, h("span", { class: "lr-bug-label", text: l }),
      h("input", { class: "input", placeholder: `What's wrong at [${l}], and the fix?`, "aria-label": `Bug ${l}` })))),
    h("div", { class: "lr-bug-foot" }, keyToggle(key)), key);
}
function bugHuntKey(bugs) {
  const key = bugTable(bugs);
  return h("div", {}, h("p", { class: "lr-muted", text: `The starter file has ${bugs.length} marked bugs (// [A] …). Find and fix each one, then check the key.` }), h("div", { class: "lr-bug-foot" }, keyToggle(key)), key);
}

// Predict, then reveal: for SwiftUI behaviour the Playground can't run.
function revealCard(b) {
  const ans = h("div", { class: "lr-reveal-a", hidden: true }, icon("lightbulb", { size: 14 }), h("div", {}, rich(b.answer)));
  const btn = h("button", { class: "btn btn-small", onclick: () => { ans.hidden = false; btn.hidden = true; } }, icon("eye", { size: 13 }), "Reveal");
  return h("figure", { class: "lr-fig lr-reveal" },
    h("div", { class: "lr-fig-head" }, h("span", { class: "lr-tag", text: "Predict" }), h("span", { class: "lr-fig-cap" }, rich(b.reveal))),
    b.code ? codeView(clean(b.code)) : null,
    h("div", { class: "lr-bug-foot" }, btn), ans);
}

function trapTable(traps) {
  return h("div", { class: "lr-table-wrap" }, h("table", { class: "lr-table lr-traps" },
    h("thead", {}, h("tr", {}, h("th", { text: "Code or concept" }), h("th", { text: "Result" }))),
    h("tbody", {}, traps.map(([a, b]) => h("tr", {}, h("td", {}, rich(a)), h("td", {}, rich(b)))))));
}

// ---------------------------------------------------------------- projects
export function project(p, s) {
  const key = `${s.id}:${p.id}`;
  const done = new Set(P.steps[key] ?? []);
  const fileTabs = h("div", { class: "segmented lr-file-tabs", role: "tablist" });
  const fileView = h("div", { class: "lr-file-view" });
  let showingSolution = false;
  const curFiles = () => (showingSolution ? p.solution : p.files);
  const showFile = (i) => {
    [...fileTabs.children].forEach((b, j) => b.setAttribute("aria-pressed", i === j));
    const f = curFiles()[i];
    fileView.replaceChildren(codeView(f.code), f.out != null ? h("div", { class: "lr-out" }, h("div", { class: "lr-out-label", text: "Expected output" }), h("pre", { class: "lr-out-text", text: clean(f.out) })) : null);
  };
  const drawTabs = () => {
    fileTabs.replaceChildren(...curFiles().map((f, i) => h("button", { "aria-pressed": i === 0, onclick: () => showFile(i), text: f.name })));
    showFile(0);
  };
  drawTabs();
  const solBtn = p.solution?.length ? h("button", { class: "btn btn-small lr-sol-btn", onclick: () => {
    if (!showingSolution && !confirm("Show the solution? Try the build yourself first: you learn far more from a working attempt.")) return;
    showingSolution = !showingSolution;
    solBtn.replaceChildren(icon(showingSolution ? "chevron.left" : "eye", { size: 14 }), showingSolution ? "Back to starter" : "Show solution");
    filesBox.classList.toggle("solution", showingSolution);
    drawTabs();
  } }, icon("eye", { size: 14 }), "Show solution") : null;
  const checklist = (items, prefix) => h("ol", { class: "lr-checklist" }, items.map((t, i) => {
    const k = `${prefix}${i}`;
    const box = h("input", { type: "checkbox", checked: done.has(k), onchange: () => {
      if (box.checked) done.add(k); else done.delete(k);
      P.steps[key] = [...done]; save();
    } });
    return h("li", {}, h("label", {}, box, h("span", {}, rich(t))));
  }));
  const actions = [];
  if (p.playground) actions.push(h("button", { class: "btn btn-primary btn-small", onclick: () => {
    const pg = createPlayground(p.title, p.files.map((f) => clean(f.code)).join("\n\n"));
    go(`/studio/playground/${pg.id}`);
  } }, icon("swift", { size: 14 }), "Open in the Playground"));
  else actions.push(h("button", { class: "btn btn-primary btn-small", onclick: () => {
    const files = {};
    for (const f of curFiles()) files[`${p.title.replace(/[^\w]+/g, "")}/${f.name}`] = clean(f.code) + "\n";
    download(zip(files), `${p.title.replace(/[^\w]+/g, "")}${showingSolution ? "-solution" : ""}.zip`);
  } }, icon("square.and.arrow.down", { size: 14 }), "Download for Xcode"));
  actions.push(h("button", { class: "btn btn-small", onclick: () => copyText(curFiles().map((f) => `// ${f.name}\n${clean(f.code)}`).join("\n\n")) }, icon("doc.on.doc", { size: 14 }), "Copy all"));
  if (solBtn) actions.unshift(solBtn);
  if (p.studio) actions.push(h("a", { class: "btn btn-small", href: `/studio/demo/${p.studio}`, title: "A Studio template with a similar layout" }, icon("square.grid.2x2", { size: 14 }), "Start in the Studio"));
  const filesBox = h("div", { class: "lr-project-files" }, h("div", { class: "lr-fig-head" }, fileTabs, h("div", { class: "grow" }), ...actions), fileView);
  return h("div", { class: "lr-project", id: `lr-p-${p.id}` },
    h("div", { class: "lr-project-head" },
      h("span", { class: `lr-tag ${p.playground ? "live" : ""}`, text: p.level ?? "Project" }),
      h("h3", { text: p.title }),
      p.minutes ? h("span", { class: "chip" }, icon("timer", { size: 12 }), ` ${p.minutes} min`) : null),
    h("p", {}, rich(p.goal)),
    p.concepts?.length ? h("div", { class: "lr-chips" }, p.concepts.map((c) => h("span", { class: "chip" }, rich(c)))) : null,
    h("div", { class: "lr-project-cols" },
      h("div", {}, h("h4", { text: "Build it" }), checklist(p.steps ?? [], "s")),
      p.tests?.length ? h("div", {}, h("h4", { text: "Test it" }), checklist(p.tests, "t")) : null),
    p.bugs?.length ? h("div", {}, h("h4", { text: "Bugs to find" }), bugHuntKey(p.bugs)) : null,
    filesBox,
    p.why?.length ? h("div", { class: "lr-why-list" }, h("h4", { text: "Explain it (viva style)" }), h("div", { class: "lr-viva" }, p.why.map(([q, a], i) => vivaCard(q, a, `${key}:why${i}`)))) : null,
    p.playground ? null : h("p", { class: "lr-small", text: "SwiftUI projects need Xcode on a Mac (or Swift Playgrounds on iPad): create an iOS App project, then replace its files with these." }));
}

// ---------------------------------------------------------------- quiz
/** @param {any[]} questions @param {{ onScore?: (score: number, total: number) => void, timed?: number, onDone?: (...a: any[]) => void }} [options] */
function quiz(questions, { onScore, timed = 0, onDone } = {}) {
  const picks = new Array(questions.length).fill(-1);
  let submitted = false;
  const scoreBox = h("div", { class: "lr-score", hidden: true });
  const items = questions.map((q, qi) => {
    const opts = q.options.map((o, oi) => h("button", { class: "lr-opt", "data-i": oi, onclick: () => {
      if (submitted) return;
      picks[qi] = oi;
      [...optsBox.children].forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.i) === oi));
      counter();
    } }, h("span", { class: "lr-opt-key", text: "ABCDEFG"[oi] }), h("span", { class: "lr-opt-text" }, rich(o))));
    const optsBox = h("div", { class: "lr-opts" }, opts);
    const why = h("div", { class: "lr-why", hidden: true });
    const el = h("li", { class: "lr-q" },
      h("div", { class: "lr-q-text" }, q.session ? h("span", { class: "chip", text: `S${q.session}` }) : null, h("span", {}, rich(q.q))),
      q.code ? codeView(q.code, { cls: "small" }) : null, optsBox, why);
    el._why = why; el._opts = opts;
    return el;
  });
  const submitBtn = h("button", { class: "btn btn-primary", onclick: () => submit() }, "Submit answers");
  const counterEl = h("span", { class: "lr-muted" });
  const counter = () => { counterEl.textContent = `${picks.filter((p) => p >= 0).length}/${questions.length} answered`; };
  counter();
  const retryBtn = h("button", { class: "btn", hidden: true, onclick: () => {
    submitted = false; picks.fill(-1); scoreBox.hidden = true; retryBtn.hidden = true; submitBtn.hidden = false;
    items.forEach((el) => { el.classList.remove("ok", "bad"); el._why.hidden = true; el._opts.forEach((b) => { b.removeAttribute("aria-pressed"); b.classList.remove("ok", "bad"); }); });
    counter();
  } }, icon("arrow.clockwise"), "Try again");
  function submit(force = false) {
    if (submitted) return;
    const left = picks.filter((p) => p < 0).length;
    if (left && !force && !confirm(`${left} question${left === 1 ? " is" : "s are"} unanswered. Submit anyway?`)) return;
    submitted = true;
    let score = 0;
    questions.forEach((q, qi) => {
      const ok = picks[qi] === q.answer;
      if (ok) score++;
      const el = items[qi];
      el.classList.add(ok ? "ok" : "bad");
      el._opts[q.answer].classList.add("ok");
      if (!ok && picks[qi] >= 0) el._opts[picks[qi]].classList.add("bad");
      el._why.hidden = false;
      el._why.replaceChildren(icon(ok ? "checkmark.circle" : "xmark.octagon", { size: 14 }),
        h("span", {}, h("strong", { text: ok ? "Correct. " : `Answer: ${"ABCDEFG"[q.answer]}. ` }), q.why ? rich(q.why) : ""));
    });
    const pct = Math.round((score / questions.length) * 100);
    scoreBox.hidden = false;
    scoreBox.className = `lr-score ${pct >= 80 ? "great" : pct >= 50 ? "ok" : "low"}`;
    scoreBox.replaceChildren(h("strong", { text: `${score}/${questions.length}` }), h("span", { text: ` (${pct}%). ${pct >= 80 ? "Exam-ready on this topic." : pct >= 50 ? "Good. Revise the red ones and the traps table." : "Re-read the sections behind the red ones, then try again."}` }));
    submitBtn.hidden = true; retryBtn.hidden = !!onDone;
    onScore?.(score, questions.length);
    onDone?.(score, questions.length, picks.slice());
    scoreBox.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  const root = h("div", { class: "lr-quiz" }, h("ol", { class: "lr-qs" }, items), h("div", { class: "lr-quiz-foot" }, counterEl, h("div", { class: "grow" }), retryBtn, submitBtn), scoreBox);
  root.submit = submit;
  void timed;
  return root;
}

// ---------------------------------------------------------------- viva
export function vivaCard(q, a, key) {
  const ans = h("div", { class: "lr-viva-a", hidden: true }, rich(a));
  const mark = (v) => { P.viva[key] = v; save(); draw(); };
  const known = h("button", { class: "btn btn-small", onclick: () => mark("known") }, icon("checkmark", { size: 13 }), "I knew it");
  const review = h("button", { class: "btn btn-small", onclick: () => mark("review") }, icon("arrow.clockwise", { size: 13 }), "Review again");
  const showBtn = h("button", { class: "btn btn-small", onclick: () => { ans.hidden = false; showBtn.hidden = true; acts.hidden = false; } }, icon("eye", { size: 13 }), "Show answer");
  const acts = h("div", { class: "lr-viva-acts", hidden: true }, known, review);
  const card = h("div", { class: "lr-viva-card" }, h("div", { class: "lr-viva-q" }, rich(q)), ans, h("div", { class: "lr-viva-foot" }, showBtn, acts));
  const draw = () => { card.dataset.state = P.viva[key] ?? ""; };
  draw();
  return card;
}
function vivaDrill(app) {
  let onlyReview = false;
  const all = live().flatMap((s) => (s.viva ?? []).map(([q, a], i) => ({ s, q, a, key: vivaKey(s, i) })));
  const list = h("div", { class: "lr-viva" });
  const stats = h("span", { class: "lr-muted" });
  const draw = (shuffle = false) => {
    let items = all.filter((x) => !onlyReview || P.viva[x.key] === "review");
    if (shuffle) items = items.map((x) => ({ r: Math.random(), x })).sort((a, b) => a.r - b.r).map((o) => o.x);
    const known = all.filter((x) => P.viva[x.key] === "known").length;
    stats.textContent = `${all.length} questions · ${known} known · ${all.filter((x) => P.viva[x.key] === "review").length} to review`;
    list.replaceChildren(...(items.length ? items.map((x) => h("div", { class: "lr-viva-wrap" }, h("span", { class: "chip", text: `S${x.s.n}` }), vivaCard(x.q, x.a, x.key)))
      : [h("p", { class: "lr-muted", text: onlyReview ? "Nothing marked for review." : "No questions yet." })]));
  };
  const reviewBtn = h("button", { class: "btn", "aria-pressed": false, onclick: () => { onlyReview = !onlyReview; reviewBtn.setAttribute("aria-pressed", onlyReview); draw(); } }, icon("arrow.clockwise"), "Only 'review again'");
  app.append(bar("Viva drill"), h("main", { class: "lr-page" },
    h("h1", { text: "Viva and interview drill" }),
    h("p", { class: "lr-lead", text: "Questions from every session. Answer out loud in two or three sentences, then reveal and mark it." }),
    h("div", { class: "lr-toolbar" }, stats, h("div", { class: "grow" }), reviewBtn, h("button", { class: "btn", onclick: () => draw(true) }, icon("rotate.right"), "Shuffle")),
    list));
  draw();
}
function trapsPage(app) {
  const search = h("input", { class: "input", type: "search", placeholder: "Filter traps", "aria-label": "Filter traps" });
  const body = h("div");
  const draw = () => {
    const q = search.value.toLowerCase();
    body.replaceChildren(...live().filter((s) => s.traps?.length).map((s) => {
      const rows = s.traps.filter(([a, b]) => !q || (a + " " + b).toLowerCase().includes(q));
      return rows.length ? h("section", { class: "lr-sec" }, h("h2", { class: "lr-sec-title" }, h("span", { class: "lr-sec-n", text: String(s.n) }), h("a", { href: `/studio/learn/${s.id}`, text: s.title })), trapTable(rows)) : null;
    }).filter(Boolean));
  };
  search.addEventListener("input", draw);
  app.append(bar("Exam traps"), h("main", { class: "lr-page" },
    h("h1", { text: "Exam traps: the one-page revision" }),
    h("p", { class: "lr-lead", text: "The outputs, errors and crashes examiners ask about most, from every session." }),
    h("div", { class: "lr-toolbar" }, search, h("div", { class: "grow" }), h("button", { class: "btn", onclick: () => print() }, icon("doc.text"), "Print")),
    body));
  draw();
}

// ---------------------------------------------------------------- mock exam
function exam(app, onCleanup) {
  const ready = live().filter((s) => s.quiz?.length);
  const page = h("main", { class: "lr-page" });
  app.append(bar("Mock exam"), page);
  const picked = new Set(ready.map((s) => s.id));
  let count = 30, minutesPerQ = 1;
  const setup = () => {
    const pool = () => ready.filter((s) => picked.has(s.id)).reduce((m, s) => m + s.quiz.length, 0);
    const poolEl = h("span", { class: "lr-muted" });
    const updatePool = () => { poolEl.textContent = `${pool()} questions available`; };
    const history = P.exams.slice(-5).reverse();
    page.replaceChildren(
      h("h1", { text: "Mock exam" }),
      h("p", { class: "lr-lead", text: "Questions drawn at random from the sessions you pick, against the clock. You see the answers and explanations at the end." }),
      h("div", { class: "lr-exam-setup glass" },
        h("div", { class: "field" }, h("span", { text: "Sessions" }),
          h("div", { class: "lr-chips" }, ready.map((s) => {
            const b = h("button", { class: "chip lr-toggle", "aria-pressed": picked.has(s.id), onclick: () => {
              if (picked.has(s.id)) picked.delete(s.id); else picked.add(s.id);
              b.setAttribute("aria-pressed", picked.has(s.id)); updatePool();
            } }, `${s.n}. ${s.title}`);
            return b;
          }))),
        h("div", { class: "lr-exam-row" },
          h("label", { class: "field" }, h("span", { text: "Questions" }),
            h("select", { class: "select", onchange: (e) => { count = Number(e.target.value); } }, [15, 30, 50].map((n) => h("option", { value: n, selected: n === count, text: String(n) })))),
          h("label", { class: "field" }, h("span", { text: "Time" }),
            h("select", { class: "select", onchange: (e) => { minutesPerQ = Number(e.target.value); } },
              [[1, "1 min per question"], [0.75, "45 s per question"], [0, "No timer"]].map(([v, l]) => h("option", { value: v, selected: v === minutesPerQ, text: l }))))),
        h("div", { class: "lr-exam-row" }, poolEl, h("div", { class: "grow" }),
          h("button", { class: "btn btn-primary", onclick: () => { if (!pool()) { toast("Pick at least one session"); return; } start(); } }, icon("play.fill"), "Start exam"))),
      history.length ? h("section", {}, h("h2", { class: "lr-h2", text: "Recent attempts" }),
        h("ul", { class: "lr-history" }, history.map((x) => h("li", {}, h("strong", { text: `${x.score}/${x.total}` }), h("span", { class: "lr-muted", text: ` · ${Math.round((x.score / x.total) * 100)}% · ${new Date(x.at).toLocaleString()}` }))))) : null);
    updatePool();
  };
  let tick = null;
  onCleanup(() => clearInterval(tick));
  const start = () => {
    const pool = ready.filter((s) => picked.has(s.id)).flatMap((s) => s.quiz.map((q) => ({ ...q, session: s.n })));
    const qs = pool.map((q) => [Math.random(), q]).sort((a, b) => a[0] - b[0]).slice(0, count).map((x) => x[1]);
    const limit = Math.round(qs.length * minutesPerQ * 60);
    const t0 = Date.now();
    const clock = h("div", { class: "lr-clock" });
    const q = quiz(qs, { onDone: (score, total, picks) => {
      clearInterval(tick);
      P.exams.push({ score, total, at: Date.now(), ms: Date.now() - t0 });
      save();
      const bySession = {};
      qs.forEach((x, i) => { const b = (bySession[x.session] ??= { ok: 0, n: 0 }); b.n++; if (picks[i] === x.answer) b.ok++; });
      breakdown.replaceChildren(h("h2", { class: "lr-h2", text: "By session" }),
        h("div", { class: "lr-breakdown" }, Object.entries(bySession).sort((a, b) => Number(a[0]) - Number(b[0])).map(([n, b]) => {
          const s = SESSIONS.find((x) => x.n === Number(n));
          return h("a", { class: "lr-bd-row", href: `/studio/learn/${s.id}` }, h("span", { text: `${n}. ${s.title}` }), h("div", { class: "lr-bd-bar" }, h("div", { style: { width: `${(b.ok / b.n) * 100}%` } })), h("span", { text: `${b.ok}/${b.n}` }));
        })),
        h("div", { class: "lr-exam-row" }, h("button", { class: "btn", onclick: setup }, icon("arrow.clockwise"), "New exam"), h("a", { class: "btn", href: "/studio/learn" }, "Back to the course")));
      clock.textContent = "Finished";
    } });
    const breakdown = h("div", { class: "lr-breakdown-wrap" });
    page.replaceChildren(h("div", { class: "lr-exam-head" }, h("h1", { text: `Mock exam: ${qs.length} questions` }), clock), q, breakdown);
    if (limit > 0) {
      const draw = () => {
        const left = Math.max(0, limit - Math.floor((Date.now() - t0) / 1000));
        clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left`;
        clock.classList.toggle("low", left < 60);
        if (left === 0) { clearInterval(tick); toast("Time's up"); q.submit(true); }
      };
      draw(); tick = setInterval(draw, 1000);
    } else clock.textContent = "Untimed";
  };
  setup();
}

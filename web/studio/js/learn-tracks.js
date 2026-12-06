// Learn: the exam cram plan (#/learn/cram) and the Lab workbook (#/learn/labs[/<unit>]).
// Split out of learn.js; it shares learn.js's progress store and renderers.
import { h, icon } from "./icons.js";
import { LABS } from "./learn/labs.js";
import { CRAM } from "./learn/cram.js";
import { P, save, bar, rich, project, sessionById, clean, codeView, vivaCard } from "./learn.js";
import { zip, download } from "./zip.js";
import { toast } from "./ui.js";

// ---------------------------------------------------------------- exam cram plan
export const cramDone = () => CRAM.steps.filter((x) => P.cram?.[x.id]).length;
function sectionRef(ref) {
  const [sid, secId] = ref.split("#");
  const s = sessionById(sid);
  const sec = s?.sections.find((x) => x.id === secId);
  return s && sec ? { s, sec, read: (P.read[s.id] ?? []).includes(sec.id) } : null;
}
export function cramPage(app) {
  let mode = localStorage.getItem("webui.learn.cramMode") ?? "4";
  const startIn = h("input", { class: "input lr-time", type: "time", value: localStorage.getItem("webui.learn.cramStart") ?? "09:00", "aria-label": "Start time" });
  const list = h("ol", { class: "lr-cram" });
  const summary = h("div", { class: "lr-cram-sum" });
  const fmt = (m) => new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const steps = () => CRAM.steps.filter((x) => mode === "5" || !x.full);
  const draw = () => {
    localStorage.setItem("webui.learn.cramStart", startIn.value);
    localStorage.setItem("webui.learn.cramMode", mode);
    const [hh, mm] = (startIn.value || "09:00").split(":").map(Number);
    let t = hh * 60 + mm;
    const all = steps();
    const total = all.reduce((m, x) => m + x.minutes, 0);
    const done = all.filter((x) => P.cram[x.id]).length;
    summary.replaceChildren(
      h("div", {}, h("strong", { text: `${Math.floor(total / 60)} h ${total % 60} min` }), h("span", { text: "total" })),
      h("div", {}, h("strong", { text: `${done}/${all.length}` }), h("span", { text: "steps done" })),
      h("div", {}, h("strong", { text: fmt(hh * 60 + mm + total) }), h("span", { text: "finish" })));
    list.replaceChildren(...all.map((x, i) => {
      const from = t; t += x.minutes;
      const check = h("input", { type: "checkbox", checked: !!P.cram[x.id], "aria-label": `Mark "${x.title}" done`, onchange: () => {
        if (check.checked) P.cram[x.id] = Date.now(); else delete P.cram[x.id];
        save(); draw();
      } });
      const refs = (x.sections ?? []).map(sectionRef).filter(Boolean);
      const acts = [];
      if (refs.length) acts.push(h("a", { class: "btn btn-primary btn-small", href: `/studio/learn/${refs[0].s.id}/${refs[0].sec.id}` }, icon("play.fill", { size: 12 }), "Start"));
      if (x.quiz) acts.push(h("a", { class: "btn btn-small", href: `/studio/learn/${x.quiz}/quiz` }, icon("checklist", { size: 13 }), "Quiz"));
      if (x.kind === "exam") acts.push(h("a", { class: "btn btn-primary btn-small", href: "/studio/learn/exam" }, icon("timer", { size: 13 }), "Start the mock exam"));
      if (x.kind === "traps") acts.push(h("a", { class: "btn btn-primary btn-small", href: "/studio/learn/traps" }, icon("exclamationmark.triangle", { size: 13 }), "Open the traps"));
      if (x.kind === "viva") acts.push(h("a", { class: "btn btn-primary btn-small", href: "/studio/learn/viva" }, icon("message", { size: 13 }), "Open the viva drill"));
      if (x.kind === "lab") for (const uid of x.labs ?? []) { const u = LABS.find((l) => l.id === uid); if (u) acts.push(h("a", { class: "btn btn-small", href: `/studio/learn/labs/${u.id}` }, icon("hammer", { size: 13 }), u.title)); }
      if (x.kind === "lab") acts.unshift(h("a", { class: "btn btn-primary btn-small", href: "/studio/learn/practical" }, icon("timer", { size: 13 }), "Practical exam simulation"));
      if (x.kind === "lab" && !acts.length) acts.push(h("a", { class: "btn btn-small", href: "/studio/learn/labs" }, icon("hammer", { size: 13 }), "Open the Lab workbook"));
      return h("li", { class: `lr-cram-step ${x.kind}${P.cram[x.id] ? " done" : ""}` },
        h("div", { class: "lr-cram-time" }, h("span", { text: fmt(from) }), h("small", { text: `${x.minutes} min` })),
        h("div", { class: "lr-cram-dot" }, P.cram[x.id] ? icon("checkmark", { size: 12 }) : h("span", { text: String(i + 1) })),
        h("div", { class: "lr-cram-body" },
          h("div", { class: "lr-cram-top" }, h("h3", { text: x.title }), x.full ? h("span", { class: "chip", text: "5-hour plan" }) : null, h("div", { class: "grow" }),
            x.kind === "break" ? null : h("label", { class: "lr-cram-check" }, check, h("span", { text: "Done" }))),
          x.why ? h("p", { class: "lr-muted" }, rich(x.why)) : null,
          refs.length ? h("div", { class: "lr-cram-refs" }, refs.map((r) => h("a", { class: `chip${r.read ? " read" : ""}`, href: `/studio/learn/${r.s.id}/${r.sec.id}`, title: r.read ? "Read" : "Not read yet" },
            r.read ? icon("checkmark", { size: 11 }) : null, `S${r.s.n} · ${r.sec.title}`))) : null,
          acts.length ? h("div", { class: "lr-cram-acts" }, acts) : null));
    }));
  };
  const modeSeg = h("div", { class: "segmented", role: "group", "aria-label": "Plan length" });
  for (const [v, l] of [["4", "4 hours"], ["5", "5 hours"]]) {
    const b = h("button", { "aria-pressed": mode === v, onclick: () => { mode = v; [...modeSeg.children].forEach((c) => c.setAttribute("aria-pressed", c === b)); draw(); } }, l);
    modeSeg.append(b);
  }
  startIn.addEventListener("change", draw);
  draw();
  app.append(bar("Exam in 4–5 hours"), h("main", { class: "lr-page lr-cram-page" },
    h("div", { class: "lr-eyebrow", text: "Exam cram plan" }),
    h("h1", { text: "Exam soon? Do these steps in order." }),
    h("p", { class: "lr-lead", text: "Only the highest-yield sections of the 8 sessions, in order, with timed breaks. Each step opens the real lesson: read it, run the examples, take that session's quiz, then tick the step. The 5-hour plan adds a lab build and a second viva round." }),
    h("div", { class: "lr-toolbar" }, modeSeg, h("label", { class: "lr-plan-start" }, h("span", { text: "Start at" }), startIn), h("div", { class: "grow" }),
      h("button", { class: "btn btn-ghost", onclick: () => { if (!confirm("Untick every step of the plan?")) return; P.cram = {}; save(); draw(); } }, icon("arrow.clockwise"), "Reset plan")),
    summary, list,
    h("div", { class: "lr-callout tip" }, icon("lightbulb", { size: 16 }), h("div", {}, h("strong", { text: "Only one hour? " }), "Read the traps page (20 min), take a 15-question mock exam (15 min), then do the viva drill (25 min)."))));
}

// ---------------------------------------------------------------- lab workbook
export function labsPage(app, unitId) {
  const page = h("main", { class: "lr-page lr-labs-page" });
  app.append(bar("Lab workbook"), page);
  const total = LABS.reduce((m, u) => m + u.projects.length, 0);
  const started = (u) => u.projects.filter((p) => (P.steps[`${u.id}:${p.id}`] ?? []).length).length;
  if (!LABS.length) { page.append(h("h1", { text: "Lab workbook" }), h("p", { class: "lr-lead", text: "The labs are being written." })); return; }
  const unit = LABS.find((u) => u.id === unitId);
  if (!unit) {
    page.append(h("div", { class: "lr-eyebrow", text: "Practicals" }), h("h1", { text: "Lab workbook" }),
      h("p", { class: "lr-lead", text: `${total} original builds, each with a goal, starter code, build steps, tests you can check, a hidden solution and viva-style "why" questions. Each unit links back to the session that teaches it.` }),
      h("div", { class: "lr-units" }, LABS.map((u) => {
        const s = sessionById(u.session);
        return h("a", { class: "lr-unit", href: `/studio/learn/labs/${u.id}` },
          h("div", { class: "lr-unit-top" }, s ? h("span", { class: "chip", text: `Session ${s.n}` }) : null, h("span", { class: "chip", text: `${u.projects.length} labs` }), h("div", { class: "grow" }),
            h("span", { class: "lr-muted", text: `${started(u)} started` })),
          h("h3", { text: u.title }),
          u.intro ? h("p", {}, rich(u.intro)) : null,
          h("ul", { class: "lr-unit-list" }, u.projects.map((p) => h("li", {}, h("span", { text: p.title }), p.minutes ? h("small", { text: `${p.minutes} min` }) : null))));
      })));
    return;
  }
  const s = sessionById(unit.session);
  const idx = LABS.indexOf(unit);
  const prev = LABS[idx - 1], next = LABS[idx + 1];
  page.append(
    h("a", { class: "lr-backlink", href: "/studio/learn/labs" }, icon("chevron.left", { size: 13 }), "All units"),
    h("div", { class: "lr-eyebrow", text: s ? `Lab unit · practises session ${s.n}` : "Lab unit" }),
    h("h1", { text: unit.title }),
    unit.intro ? h("p", { class: "lr-lead" }, rich(unit.intro)) : null,
    s ? h("div", { class: "lr-callout tip" }, icon("graduationcap", { size: 16 }), h("div", {}, "Stuck? The theory is in ", h("a", { href: `/studio/learn/${s.id}`, text: `session ${s.n}: ${s.title}` }), ".")) : null,
    h("nav", { class: "lr-chips lr-unit-jump" }, unit.projects.map((p) => h("a", { class: "chip", href: `/studio/learn/labs/${unit.id}`,
      onclick: (e) => { e.preventDefault(); document.getElementById(`lr-p-${p.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); } }, p.title))),
    ...unit.projects.map((p) => project(p, { ...unit, n: s?.n ?? 0 })),
    h("footer", { class: "lr-foot" },
      prev ? h("a", { class: "btn", href: `/studio/learn/labs/${prev.id}` }, icon("chevron.left"), prev.title) : h("span"),
      next ? h("a", { class: "btn btn-primary", href: `/studio/learn/labs/${next.id}` }, next.title, icon("chevron.right")) : h("a", { class: "btn btn-primary", href: "/studio/learn/cram" }, "Exam plan", icon("chevron.right"))));
}


// ---------------------------------------------------------------- practical exam simulation
// A timed Xcode task drawn at random from the Lab workbook, then self-marking against an examiner-style
// checklist (it runs, each requirement, code quality) and a short viva about the build.
const MARKS = { runs: 4, quality: 2, requirements: 10, viva: 4 };
export function practicalPage(app, onCleanup) {
  const page = h("main", { class: "lr-page lr-practical" });
  app.append(bar("Practical exam"), page);
  const pool = (units) => LABS.filter((u) => units.has(u.id)).flatMap((u) => u.projects.filter((p) => !p.playground && p.solution?.length).map((p) => ({ p, u })));
  const units = new Set(LABS.map((u) => u.id));
  let minutes = 45, tick = null;
  onCleanup?.(() => clearInterval(tick));

  const setup = () => {
    clearInterval(tick);
    const history = (P.practicals ?? []).slice(-5).reverse();
    const poolEl = h("span", { class: "lr-muted" });
    const upd = () => { poolEl.textContent = `${pool(units).length} possible tasks`; };
    page.replaceChildren(
      h("div", { class: "lr-eyebrow", text: "Practical exam simulation" }),
      h("h1", { text: "Build an app in Xcode, against the clock" }),
      h("p", { class: "lr-lead", text: "You get one task at random, like an exam slip: the goal and the requirements, nothing else. Build it in Xcode, then mark yourself the way an examiner would and answer viva questions about your own code." }),
      h("div", { class: "lr-exam-setup glass" },
        h("div", { class: "field" }, h("span", { text: "Topics" }),
          h("div", { class: "lr-chips" }, LABS.map((u) => {
            const b = h("button", { class: "chip lr-toggle", "aria-pressed": units.has(u.id), onclick: () => {
              if (units.has(u.id)) units.delete(u.id); else units.add(u.id);
              b.setAttribute("aria-pressed", units.has(u.id)); upd();
            } }, u.title);
            return b;
          }))),
        h("div", { class: "lr-exam-row" },
          h("label", { class: "field" }, h("span", { text: "Time" }),
            h("select", { class: "select", onchange: (e) => { minutes = Number(e.target.value); } },
              [30, 45, 60].map((n) => h("option", { value: n, selected: n === minutes, text: `${n} minutes` })))),
          h("div", { class: "grow" }), poolEl,
          h("button", { class: "btn btn-primary", onclick: () => {
            const all = pool(units);
            if (!all.length) { toast("Pick at least one topic"); return; }
            task(all[Math.floor(Math.random() * all.length)]);
          } }, icon("play.fill"), "Draw a task"))),
      h("div", { class: "lr-callout tip" }, icon("lightbulb", { size: 16 }), h("div", {}, h("strong", { text: "Exam conditions. " }),
        "Close the lesson pages. Use only Xcode and the starter file. If it doesn't compile, read the error and fix that line: partial working code scores more than a perfect plan that doesn't run.")),
      history.length ? h("section", {}, h("h2", { class: "lr-h2", text: "Recent attempts" }),
        h("ul", { class: "lr-history" }, history.map((x) => h("li", {}, h("strong", { text: `${x.score}/${x.total}` }),
          h("span", { class: "lr-muted", text: ` · ${x.title} · ${Math.max(1, Math.round(x.ms / 60000))} min · ${new Date(x.at).toLocaleString()}` }))))) : null);
    upd();
  };

  const task = ({ p, u }) => {
    const t0 = Date.now(), limit = minutes * 60;
    const clock = h("div", { class: "lr-clock" });
    const draw = () => {
      const left = Math.max(0, limit - Math.floor((Date.now() - t0) / 1000));
      clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left`;
      clock.classList.toggle("low", left < 300);
      if (left === 0) { clearInterval(tick); toast("Time's up: stop coding and mark your work"); mark(p, u, Date.now() - t0); }
    };
    clearInterval(tick); draw(); tick = setInterval(draw, 1000);
    const hints = h("div", { class: "lr-chips", hidden: true }, (p.concepts ?? []).map((c) => h("span", { class: "chip" }, rich(c))));
    const hintBtn = h("button", { class: "btn btn-ghost btn-small", onclick: () => { hints.hidden = false; hintBtn.hidden = true; } }, icon("lightbulb", { size: 13 }), "Show hint: APIs to use");
    const name = p.title.replace(/[^\w]+/g, "");
    page.replaceChildren(
      h("div", { class: "lr-exam-head" }, h("h1", { text: p.title }), clock),
      h("div", { class: "lr-slip" },
        h("div", { class: "lr-eyebrow", text: `Task · ${u.title} · ${minutes} minutes` }),
        h("p", { class: "lr-slip-goal" }, rich(p.goal)),
        h("h3", { class: "lr-h3", text: "Requirements" }),
        h("ol", { class: "lr-list" }, (p.steps ?? []).map((s) => h("li", {}, rich(s)))),
        h("h3", { class: "lr-h3", text: "The examiner will check" }),
        h("ul", { class: "lr-list" }, (p.tests ?? []).map((s) => h("li", {}, rich(s)))),
        h("div", { class: "lr-cram-acts" }, hintBtn), hints),
      h("figure", { class: "lr-fig" },
        h("div", { class: "lr-fig-head" }, h("span", { class: "lr-tag", text: "Starter" }),
          h("span", { class: "lr-fig-cap", text: "Create an iOS App project in Xcode and replace its files with these." }), h("div", { class: "grow" }),
          h("button", { class: "btn btn-small", onclick: () => {
            const files = {}; for (const f of p.files) files[`${name}/${f.name}`] = clean(f.code) + "\n";
            download(zip(files), `${name}-starter.zip`);
          } }, icon("square.and.arrow.down", { size: 14 }), "Download")),
        codeView(clean(p.files.map((f) => `// ${f.name}\n${clean(f.code)}`).join("\n\n")))),
      h("div", { class: "lr-quiz-foot" },
        h("button", { class: "btn", onclick: () => { if (confirm("Give up this task and go back?")) setup(); } }, "Abandon"), h("div", { class: "grow" }),
        h("button", { class: "btn btn-primary", onclick: () => { clearInterval(tick); mark(p, u, Date.now() - t0); } }, icon("checkmark"), "I'm done: mark my work")));
    scrollTo(0, 0);
  };

  const mark = (p, u, ms) => {
    const tests = p.tests ?? [];
    const per = tests.length ? MARKS.requirements / tests.length : 0;
    const why = (p.why ?? []).slice(0, 4);
    const perViva = why.length ? MARKS.viva / why.length : 0;
    const total = MARKS.runs + MARKS.quality + (tests.length ? MARKS.requirements : 0) + (why.length ? MARKS.viva : 0);
    const state = { runs: 0, quality: 0, tests: new Set(), viva: new Set() };
    const scoreEl = h("div", { class: "lr-score ok" });
    const score = () => Math.round((state.runs + state.quality + state.tests.size * per + state.viva.size * perViva) * 2) / 2;
    const drawScore = () => {
      const s = score(), pct = Math.round((s / total) * 100);
      scoreEl.className = `lr-score ${pct >= 75 ? "great" : pct >= 50 ? "ok" : "low"}`;
      scoreEl.replaceChildren(h("strong", { text: `${s}/${total}` }),
        h("span", { text: ` (${pct}%). ${pct >= 75 ? "That would be a strong practical." : pct >= 50 ? "A pass, but drill the missed requirements." : "Rebuild this one tomorrow, then compare with the solution."}` }));
    };
    const radio = (key, opts) => {
      const seg = h("div", { class: "segmented", role: "group" });
      for (const [v, l] of opts) {
        const b = h("button", { "aria-pressed": false, onclick: () => { state[key] = v; [...seg.children].forEach((c) => c.setAttribute("aria-pressed", c === b)); drawScore(); } }, l);
        seg.append(b);
      }
      return seg;
    };
    const check = (set, k, label) => {
      const box = h("input", { type: "checkbox", onchange: () => { if (box.checked) set.add(k); else set.delete(k); drawScore(); } });
      return h("li", {}, h("label", {}, box, h("span", {}, rich(label))));
    };
    const solution = h("div", { hidden: true }, codeView(clean(p.solution.map((f) => `// ${f.name}\n${clean(f.code)}`).join("\n\n"))));
    const solBtn = h("button", { class: "btn btn-small", onclick: () => { solution.hidden = !solution.hidden; } }, icon("eye", { size: 13 }), "Show or hide the model solution");
    page.replaceChildren(
      h("div", { class: "lr-eyebrow", text: `Marking · ${p.title} · ${Math.max(1, Math.round(ms / 60000))} min used` }),
      h("h1", { text: "Mark your work like an examiner" }),
      h("p", { class: "lr-lead", text: "Be strict: tick a requirement only if you can show it working in the simulator or preview right now." }),
      h("section", { class: "lr-sec" }, h("h2", { class: "lr-h2", text: `1. Does it build and run? (${MARKS.runs} marks)` }),
        radio("runs", [[0, "Doesn't compile"], [2, "Compiles, partly works"], [4, "Runs cleanly"]])),
      tests.length ? h("section", { class: "lr-sec" }, h("h2", { class: "lr-h2", text: `2. Requirements (${MARKS.requirements} marks)` }),
        h("ol", { class: "lr-checklist" }, tests.map((t, i) => check(state.tests, i, t)))) : null,
      h("section", { class: "lr-sec" }, h("h2", { class: "lr-h2", text: `3. Code quality (${MARKS.quality} marks)` }),
        h("p", { class: "lr-muted", text: "Right property wrappers (@State private, @Binding in children), small views, sensible names, no warnings." }),
        radio("quality", [[0, "Messy"], [1, "OK"], [2, "Clean"]])),
      why.length ? h("section", { class: "lr-sec" }, h("h2", { class: "lr-h2", text: `4. Viva on your build (${MARKS.viva} marks)` }),
        h("p", { class: "lr-muted", text: "Answer each out loud in two or three sentences, then reveal. Tick only the ones you got right." }),
        h("div", { class: "lr-viva" }, why.map(([q, a], i) => h("div", {}, vivaCard(q, a, `practical:${p.id}:${i}`),
          h("ul", { class: "lr-checklist" }, check(state.viva, i, "I answered this correctly")))))) : null,
      h("section", { class: "lr-sec" }, h("h2", { class: "lr-h2", text: "Compare with the model solution" }), solBtn, solution),
      scoreEl,
      h("div", { class: "lr-quiz-foot" },
        h("a", { class: "btn", href: `/studio/learn/labs/${u.id}` }, icon("hammer"), "Open this lab"), h("div", { class: "grow" }),
        h("button", { class: "btn btn-primary", onclick: () => {
          (P.practicals ??= []).push({ id: p.id, title: p.title, score: score(), total, ms, at: Date.now() });
          save(); toast("Attempt saved"); setup();
        } }, icon("checkmark"), "Save and finish")));
    drawScore();
    scrollTo(0, 0);
  };
  setup();
}

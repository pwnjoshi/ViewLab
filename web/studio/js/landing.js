// Landing page: live phone preview, scroll reveals, parallax, typed code, real counters and a runnable Swift box.
// Every number shown is computed from the app's own data (the view catalog and the Learn course), never typed in.
import { h } from "./icons.js";
import { makeProject, CATALOG, TEMPLATES } from "./model.js";
import { Preview } from "./render.js";
import { runSwiftAsync, outputText, errorLine } from "./swiftrun.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (id) => document.getElementById(id);

// ---------- live phone ----------
const sample = makeProject({ name: "Daily", template: "tabs", accent: "#0a84ff" });
sample.appearance = "dark";
new Preview($("hero-phone"), sample, { mode: "interact", maxScale: 0.84 });

// ---------- nav ----------
const nav = $("topnav");
addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 20), { passive: true });

// ---------- headline word morph ----------
const words = ["browser tab.", "lecture break.", "single evening.", "browser tab."];
let wi = 0;
const morph = $("morph");
if (morph && !reduced) setInterval(() => {
  wi = (wi + 1) % words.length;
  morph.classList.add("out");
  setTimeout(() => { morph.textContent = words[wi]; morph.classList.remove("out"); }, 350);
}, 3200);

// ---------- typed SwiftUI in the floating editor ----------
const CODE = `struct ContentView: View {
    @State private var isOn = true

    var body: some View {
        List {
            Toggle("Focus mode", isOn: $isOn)
            Text("Hello, iPhone")
        }
        .navigationTitle("Daily")
    }
}`;
const KW = /\b(struct|var|some|private|let|func|return)\b/;
function highlight(text) {
  const frag = [];
  const re = /("[^"]*"?)|(@\w+)|\b(struct|var|some|private|let|func|return)\b|\b(View|List|Toggle|Text)\b|(\.\w+)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) frag.push(text.slice(last, m.index));
    const cls = m[1] ? "s" : m[2] ? "k" : m[3] ? "k" : m[4] ? "t" : "m";
    frag.push(h("span", { class: cls, text: m[0] }));
    last = re.lastIndex;
  }
  frag.push(text.slice(last));
  return frag;
}
void KW;
const typed = $("type-code");
if (reduced) typed.replaceChildren(...highlight(CODE));
else {
  let i = 0;
  const cursor = h("span", { class: "cursor" });
  const step = () => {
    i = Math.min(CODE.length, i + (CODE[i] === " " ? 3 : 1));
    typed.replaceChildren(...highlight(CODE.slice(0, i)), cursor);
    if (i < CODE.length) setTimeout(step, 28 + Math.random() * 40);
    else setTimeout(() => { i = 0; step(); }, 5200);
  };
  setTimeout(step, 900);
}

// ---------- parallax tilt ----------
const stage = $("stage"), wrap = $("phone-wrap");
const floats = [...document.querySelectorAll(".float")];
if (!reduced && matchMedia("(pointer: fine)").matches) {
  let raf = 0;
  addEventListener("pointermove", (e) => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const r = stage.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) / innerWidth;
      const y = (e.clientY - (r.top + r.height / 2)) / innerHeight;
      wrap.style.transform = `rotateY(${x * 5}deg) rotateX(${-y * 3}deg)`;
      for (const f of floats) { const d = Number(f.dataset.depth) / 3; f.style.transform = `translate(${x * d}px, ${y * d}px)`; }
    });
  }, { passive: true });
}

// ---------- stars ----------
const canvas = $("stars");
if (canvas.getContext && !reduced) {
  const ctx = canvas.getContext("2d");
  let stars = [];
  const resize = () => {
    canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio;
    stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 9000) }, () => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: (Math.random() * 1.1 + 0.2) * devicePixelRatio, p: Math.random() * Math.PI * 2, s: 0.4 + Math.random(),
    }));
  };
  resize(); addEventListener("resize", resize);
  const draw = (t) => {
    if (!document.hidden) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of stars) {
        ctx.globalAlpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(s.p + t / 1000 * s.s));
        ctx.fillStyle = "#cfd6ff";
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

// ---------- marquee of the real view catalog ----------
const names = [...new Set(Object.values(CATALOG).map((c) => c.name))];
const marquee = $("marquee");
const chips = () => names.map((n) => h("span", { text: n }));
marquee.append(...chips(), ...chips()); // two copies so the loop is seamless

// ---------- decorative QR (not a real code) ----------
const qr = $("qr");
for (let r = 0; r < 11; r++) for (let c = 0; c < 11; c++) {
  const finder = (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
  const on = finder ? !(r % 10 === 1 && c % 10 === 1) && !((r === 1 || r === 9) && (c === 1 || c === 9)) : ((r * 7 + c * 13 + r * c) % 3 === 0);
  qr.append(h("i", { class: on ? "" : "o" }));
}

// ---------- cursor spotlight on tiles ----------
for (const t of document.querySelectorAll(".spot")) {
  t.addEventListener("pointermove", (e) => {
    const r = t.getBoundingClientRect();
    t.style.setProperty("--mx", `${e.clientX - r.left}px`);
    t.style.setProperty("--my", `${e.clientY - r.top}px`);
  });
}

// ---------- reveal on scroll ----------
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
}, { rootMargin: "0px 0px -8% 0px" });
document.querySelectorAll(".reveal").forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 70}ms`; io.observe(el); });

// ---------- counters (real numbers) ----------
const counts = { views: names.length, templates: Object.keys(TEMPLATES).length };
function countUp(el, to) {
  if (reduced) { el.textContent = String(to); return; }
  const t0 = performance.now(), dur = 1400;
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / dur);
    el.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const statsIo = new IntersectionObserver((entries) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  statsIo.disconnect();
  for (const el of document.querySelectorAll("[data-count]")) if (counts[el.dataset.count] != null) countUp(el, counts[el.dataset.count]);
});
statsIo.observe($("stats"));

// The course is loaded after the page is up (it's the biggest module), then fills the stats, the Learn tile and the syllabus.
const loadCourse = () => import("./learn/course.js").then(({ SESSIONS }) => {
  const live = SESSIONS.filter((s) => !s.draft);
  counts.sessions = SESSIONS.length;
  counts.quiz = live.reduce((m, s) => m + (s.quiz?.length ?? 0), 0);
  counts.samples = live.reduce((m, s) => m + s.sections.reduce((k, sec) => k + sec.blocks.filter((b) => b.run != null || b.predict != null || b.fails != null).length, 0), 0);
  for (const el of document.querySelectorAll("[data-count]")) {
    const k = el.dataset.count;
    if (["sessions", "quiz", "samples"].includes(k)) {
      if (el.textContent !== "0" || el.getBoundingClientRect().top < innerHeight) countUp(el, counts[k]);
      else el.dataset.pending = "1";
    }
  }
  $("mini-sessions").replaceChildren(...SESSIONS.slice(0, 4).map((s) => h("div", {}, h("b", { text: String(s.n) }), h("span", { text: s.title }), h("span", { text: `${s.minutes} min` }))));
  $("syllabus").replaceChildren(...SESSIONS.map((s) => h("li", {}, h("a", { href: `studio#/learn/${s.id}` },
    h("span", { class: "num", text: String(s.n) }),
    h("span", {}, h("span", { class: "ttl", text: s.title }), h("span", { class: "cov", text: s.covers })),
    h("span", { class: "min", text: `${s.minutes} min` })))));
}).catch(() => {});
(window.requestIdleCallback ?? ((f) => setTimeout(f, 300)))(loadCourse);

// ---------- run Swift right here ----------
const EXAMPLES = [
  ["Marks report", `let marks = ["85", "35", "90", "Absent", "60"]

let valid = marks.compactMap { Int($0) }
let passed = valid.filter { $0 >= 40 }
let average = Double(passed.reduce(0, +)) / Double(passed.count)

print("Valid:", valid)
print("Passed:", passed)
print("Average:", average)`],
  ["FizzBuzz", `for i in 1...15 {
    switch (i % 3, i % 5) {
    case (0, 0): print("FizzBuzz")
    case (0, _): print("Fizz")
    case (_, 0): print("Buzz")
    default: print(i)
    }
}`],
  ["Structs vs classes", `struct Point { var x = 0 }
class Box { var x = 0 }

var a = Point(); var b = a
b.x = 99
let c = Box(); let d = c
d.x = 99

print("struct:", a.x, b.x)   // copied
print("class:", c.x, d.x)    // shared`],
  ["Enums & switch", `enum Shape {
    case circle(r: Double)
    case rect(w: Double, h: Double)

    var area: Double {
        switch self {
        case .circle(let r): return 3.14159 * r * r
        case let .rect(w, h): return w * h
        }
    }
}
let shapes: [Shape] = [.circle(r: 1), .rect(w: 2, h: 3)]
for s in shapes { print(s, "→", s.area) }`],
];
const pick = $("try-pick"), code = $("try-code"), out = $("try-out"), runBtn = $("try-run");
EXAMPLES.forEach(([t], i) => pick.append(h("option", { value: i, text: t })));
code.value = EXAMPLES[0][1];
pick.addEventListener("change", () => { code.value = EXAMPLES[pick.value][1]; out.className = ""; out.textContent = "Press Run."; });
async function run() {
  runBtn.disabled = true; out.className = ""; out.textContent = "Running…";
  const r = await runSwiftAsync(code.value);
  runBtn.disabled = false;
  const text = outputText(r);
  out.className = r.error ? "err" : "";
  out.textContent = [text, r.error ? errorLine(r) : r.ms != null ? `\n✓ Finished in ${Math.max(1, Math.round(r.ms))} ms` : ""].filter(Boolean).join("\n");
}
runBtn.addEventListener("click", run);
code.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); }
  if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); code.setRangeText("    ", code.selectionStart, code.selectionEnd, "end"); }
});

if ("serviceWorker" in navigator && !window.__WEBUI_DEV__) navigator.serviceWorker.register("sw.js").catch(() => {});

// ---------- install as an app ----------
let installEv = null;
const installBtn = document.getElementById("nav-install");
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEv = e; installBtn.hidden = false; });
installBtn?.addEventListener("click", async () => { if (!installEv) return; installEv.prompt(); await installEv.userChoice.catch(() => null); installEv = null; installBtn.hidden = true; });

// Search-engine pages for the deployed site (called by scripts/package.mjs).
// The app's lessons live behind #/learn/… routes, which search engines don't index (they ignore the part after #).
// This writes a real, readable HTML page per lesson from the same lesson data, plus a course index,
// sitemap.xml and robots.txt. Each page links into the interactive lesson.
//   SITE_URL=https://example.com npm run package   (defaults to the Netlify address)
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SITE = (process.env.SITE_URL ?? "https://viewlab.pawanjoshi.dev").replace(/\/$/, "");

/** Lesson modules are ES modules inside web/ (a CommonJS package), so load a copy marked as ESM. */
async function loadSessions() {
  const tmp = mkdtempSync(join(tmpdir(), "viewlab-seo-"));
  try {
    cpSync(join(root, "web", "studio", "js", "learn"), tmp, { recursive: true });
    writeFileSync(join(tmp, "package.json"), '{ "type": "module" }');
    return (await import(pathToFileURL(join(tmp, "course.js")).href)).SESSIONS.filter((s) => !s.draft);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Lesson text: `code`, **bold**, *italic*, [text](url). */
function rich(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
}
const plain = (s) => String(s ?? "").replace(/[`*]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
const clean = (code) => String(code).replace(/^\n+|\s+$/g, "");
const pre = (code, label) => `<pre aria-label="${esc(label)}"><code>${esc(clean(code))}</code></pre>`;
const clip = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(" ", n - 1)) + "…");

function block(b) {
  if (b.p != null) return `<p>${rich(b.p)}</p>`;
  if (b.h != null) return `<h3>${rich(b.h)}</h3>`;
  if (b.list) return `<ul>${b.list.map((x) => `<li>${rich(x)}</li>`).join("")}</ul>`;
  if (b.table) return `<div class="tw"><table><thead><tr>${b.table[0].map((c) => `<th>${rich(c)}</th>`).join("")}</tr></thead><tbody>${b.table.slice(1).map((r) => `<tr>${r.map((c) => `<td>${rich(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  if (b.tip != null) return `<aside class="tip"><strong>Tip.</strong> ${rich(b.tip)}</aside>`;
  if (b.trap != null) return `<aside class="trap"><strong>Exam trap.</strong> ${rich(b.trap)}</aside>`;
  if (b.note != null) return `<aside class="tip">${rich(b.note)}</aside>`;
  if (b.code != null || b.preview != null) return `<figure>${b.caption ? `<figcaption>${rich(b.caption)}</figcaption>` : ""}${pre(b.code ?? b.preview, "Swift code")}</figure>`;
  if (b.run != null) return `<figure>${pre(b.run, "Swift code")}${b.out != null ? `<p class="out-label">Output</p><pre class="out"><code>${esc(b.out)}</code></pre>` : ""}</figure>`;
  if (b.predict != null) return `<figure><figcaption>What does this print?</figcaption>${pre(b.predict, "Swift code")}<details><summary>Show the answer</summary><pre class="out"><code>${esc(b.out)}</code></pre></details></figure>`;
  if (b.fails != null) return `<figure><figcaption>This doesn't compile</figcaption>${pre(b.fails, "Swift code")}<p>${rich(b.why)}</p></figure>`;
  if (b.bughunt != null) return `<figure><figcaption>${rich(b.caption ?? "Find the bugs")}</figcaption>${pre(b.bughunt, "Swift code")}<details><summary>Show the bugs</summary><ul>${(b.bugs ?? []).map(([l, what, fix]) => `<li><strong>[${esc(l)}]</strong> ${rich(what)} Fix: ${rich(fix)}</li>`).join("")}</ul></details></figure>`;
  if (b.reveal != null) return `<figure><figcaption>${rich(b.reveal)}</figcaption>${b.code ? pre(b.code, "Swift code") : ""}<details><summary>Show the answer</summary><p>${rich(b.answer)}</p></details></figure>`;
  return "";
}

const CSS = `:root{color-scheme:dark light;--bg:#07080c;--fg:#e9ebf1;--mut:#a3a8b8;--card:#11131a;--line:#252a36;--acc:#3b82f6}
@media (prefers-color-scheme:light){:root{--bg:#f6f7fb;--fg:#14161c;--mut:#555b6b;--card:#fff;--line:#dfe3ec}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.65 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",sans-serif}
a{color:var(--acc)}header,main,footer{max-width:860px;margin:0 auto;padding:0 20px}
header{display:flex;align-items:center;gap:14px;padding-top:18px;padding-bottom:18px;border-bottom:1px solid var(--line)}
header .brand{font-weight:700;color:var(--fg);text-decoration:none;display:flex;gap:8px;align-items:center}
header nav{margin-left:auto;display:flex;gap:16px;font-size:15px}
h1{font-size:2.1rem;line-height:1.2;margin:28px 0 8px}h2{margin-top:44px;padding-top:12px;border-top:1px solid var(--line)}
.lead{color:var(--mut);font-size:1.1rem}.cta{display:inline-block;margin:14px 0;padding:11px 18px;border-radius:999px;background:var(--acc);color:#fff;text-decoration:none;font-weight:600}
code{font:0.88em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
pre{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;overflow:auto;line-height:1.5}
pre code{font-size:14px}figure{margin:18px 0}figcaption,.out-label{color:var(--mut);font-size:15px;margin-bottom:6px}
aside{border-left:3px solid var(--acc);background:var(--card);padding:10px 14px;border-radius:8px;margin:16px 0}aside.trap{border-color:#f59e0b}
.tw{overflow:auto}table{border-collapse:collapse;width:100%;font-size:15px}th,td{border:1px solid var(--line);padding:7px 10px;text-align:left;vertical-align:top}
details{margin:8px 0}summary{cursor:pointer;color:var(--acc)}ol.toc{columns:2;gap:28px}.crumbs{font-size:14px;color:var(--mut);margin-top:18px}
.cards{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));padding:0;list-style:none}
.cards li{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}.cards a{font-weight:600;text-decoration:none}
footer{margin-top:60px;padding-top:20px;padding-bottom:40px;border-top:1px solid var(--line);color:var(--mut);font-size:14px}`;

function page({ path, title, description, body, jsonld }) {
  const url = `${SITE}${path}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<link rel="icon" type="image/png" href="/icons/icon-192.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta name="theme-color" content="#07080c">
<meta property="og:type" content="article">
<meta property="og:site_name" content="ViewLab">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}/og-image.png">
<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>
<style>${CSS}</style>
</head>
<body>
<header><a class="brand" href="/"><img src="/icons/icon-192.png" alt="" width="26" height="26">ViewLab</a>
<nav><a href="/learn/">Lessons</a><a href="/studio/playground">Playground</a><a href="/studio">Open the app</a></nav></header>
<main>
${body}
</main>
<footer><p>ViewLab: build and learn iPhone apps in your browser. Free, no account, works offline.
<a href="https://github.com/pwnjoshi/ViewLab">Source on GitHub</a> (MIT).</p>
<p>Swift, SwiftUI and Xcode are trademarks of Apple Inc. ViewLab is independent and not affiliated with Apple.</p></footer>
</body>
</html>
`;
}

const crumbs = (items) => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE}${path}` })),
});
const provider = { "@type": "Organization", name: "ViewLab", url: `${SITE}/` };

function lessonPage(s, all) {
  const path = `/learn/${s.id}/`;
  const title = `${s.title}: Swift & SwiftUI lesson ${s.n} | ViewLab`;
  const description = clip(plain(s.summary ?? s.covers ?? s.title), 158);
  const idx = all.indexOf(s), prev = all[idx - 1], next = all[idx + 1];
  const sections = s.sections ?? [];
  const body = `
<p class="crumbs"><a href="/learn/">Swift & SwiftUI course</a> › Session ${s.n}</p>
<h1>${esc(s.title)}</h1>
<p class="lead">${rich(s.summary ?? "")}</p>
<p>About ${s.minutes ?? 30} minutes · covers ${rich(s.covers ?? "")}</p>
<a class="cta" href="/studio/learn/${s.id}">Open the interactive lesson (live previews, quizzes) →</a>
${s.goals?.length ? `<h2>What you'll learn</h2><ul>${s.goals.map((g) => `<li>${rich(g)}</li>`).join("")}</ul>` : ""}
<h2>Contents</h2><ol class="toc">${sections.map((sec) => `<li><a href="#${esc(sec.id)}">${esc(sec.title)}</a></li>`).join("")}</ol>
${sections.map((sec) => `<section id="${esc(sec.id)}"><h2>${esc(sec.title)}</h2>${(sec.blocks ?? []).map(block).join("\n")}
<p><a href="/studio/learn/${s.id}/${esc(sec.id)}">Try “${esc(sec.title)}” with live code →</a></p></section>`).join("\n")}
${s.traps?.length ? `<h2 id="traps">Exam traps</h2><div class="tw"><table><thead><tr><th>Code or claim</th><th>What really happens</th></tr></thead><tbody>${s.traps.map(([a, b]) => `<tr><td>${rich(a)}</td><td>${rich(b)}</td></tr>`).join("")}</tbody></table></div>` : ""}
${s.viva?.length ? `<h2 id="viva">Viva questions and answers</h2>${s.viva.map(([q, a]) => `<h3>${rich(q)}</h3><p>${rich(a)}</p>`).join("\n")}` : ""}
${s.quiz?.length ? `<h2 id="quiz">Quiz</h2><ol>${s.quiz.map((q) => `<li><p>${rich(q.q)}</p><details><summary>Show the answer</summary><p>${rich(q.options?.[q.answer] ?? "")}</p>${q.why ? `<p>${rich(q.why)}</p>` : ""}</details></li>`).join("")}</ol>` : ""}
<p>${prev ? `← <a href="/learn/${prev.id}/">${esc(prev.title)}</a>` : ""}${prev && next ? " · " : ""}${next ? `<a href="/learn/${next.id}/">${esc(next.title)}</a> →` : ""}</p>
<a class="cta" href="/studio/learn/${s.id}">Practise this lesson interactively →</a>`;
  const jsonld = [
    { "@context": "https://schema.org", "@type": "LearningResource", name: s.title, description, url: `${SITE}${path}`,
      learningResourceType: "Lesson", educationalLevel: "Beginner to intermediate", inLanguage: "en", isAccessibleForFree: true,
      timeRequired: `PT${s.minutes ?? 30}M`, teaches: plain(s.covers ?? s.title), provider,
      isPartOf: { "@type": "Course", name: "Swift and SwiftUI course", url: `${SITE}/learn/` } },
    crumbs([["Swift & SwiftUI course", "/learn/"], [s.title, path]]),
  ];
  return page({ path, title, description, body, jsonld });
}

function coursePage(all) {
  const path = "/learn/";
  const title = "Learn Swift and SwiftUI free: exam-ready course with live previews | ViewLab";
  const description = "A free Swift and SwiftUI course in your browser: 9 sessions with live SwiftUI previews, runnable Swift, quizzes, viva questions, exam traps and 38 practical labs. No Mac needed.";
  const body = `
<h1>Learn Swift and SwiftUI, free, in your browser</h1>
<p class="lead">Nine short sessions that take you from your first SwiftUI screen to navigation, data flow, lifecycle,
SwiftData and Charts. Every SwiftUI example runs live beside an iPhone preview, and plain Swift runs as you type,
so you can learn on Windows, Linux or a Chromebook.</p>
<a class="cta" href="/studio/learn">Start the interactive course →</a>
<ul class="cards">${all.map((s) => `<li><a href="/learn/${s.id}/">${s.n}. ${esc(s.title)}</a><p>${rich(clip(plain(s.summary ?? s.covers ?? ""), 170))}</p><small>About ${s.minutes ?? 30} min</small></li>`).join("")}</ul>
<h2>What's in the course</h2>
<ul><li>Live SwiftUI previews: edit the code and the phone updates. <code>@State</code>, <code>@Binding</code>, <code>@Observable</code>, NavigationStack, sheets and alerts really run.</li>
<li>Runnable Swift examples and "predict the output" questions.</li>
<li>Exam traps, viva questions with answers, quizzes and a timed mock exam.</li>
<li>A 4–5 hour cram plan and a 38-lab practical workbook.</li></ul>
<h2>Is this Apple's SwiftUI?</h2>
<p>No. ViewLab runs SwiftUI code in the browser with its own engine, which covers the parts you need to learn and
practise. To publish an app you still need Xcode on a Mac; ViewLab can export a starting project for it.</p>`;
  const jsonld = [
    { "@context": "https://schema.org", "@type": "Course", name: "Swift and SwiftUI course", description, url: `${SITE}${path}`,
      provider, inLanguage: "en", isAccessibleForFree: true, educationalLevel: "Beginner",
      hasCourseInstance: { "@type": "CourseInstance", courseMode: "online", courseWorkload: `PT${all.reduce((t, s) => t + (s.minutes ?? 30), 0)}M` },
      offers: { "@type": "Offer", price: 0, priceCurrency: "USD", category: "Free" },
      hasPart: all.map((s) => ({ "@type": "LearningResource", name: s.title, url: `${SITE}/learn/${s.id}/` })) },
    crumbs([["Swift & SwiftUI course", path]]),
  ];
  return page({ path, title, description, body, jsonld });
}

/** Writes learn pages, sitemap.xml and robots.txt into `out` (the deploy folder). */
export async function buildSeo(out) {
  const all = await loadSessions();
  mkdirSync(join(out, "learn"), { recursive: true });
  writeFileSync(join(out, "learn", "index.html"), coursePage(all));
  for (const s of all) {
    mkdirSync(join(out, "learn", s.id), { recursive: true });
    writeFileSync(join(out, "learn", s.id, "index.html"), lessonPage(s, all));
  }
  const today = new Date().toISOString().slice(0, 10);
  const urls = [["/", "1.0"], ["/learn/", "0.9"], ...all.map((s) => [`/learn/${s.id}/`, "0.8"]), ["/studio", "0.7"], ["/about", "0.5"], ["/privacy", "0.3"], ["/terms", "0.3"]];
  writeFileSync(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([p, pr]) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod><priority>${pr}</priority></url>`).join("\n")}
</urlset>
`);
  writeFileSync(join(out, "robots.txt"), `User-agent: *
Allow: /
Disallow: /run
Disallow: /demo

Sitemap: ${SITE}/sitemap.xml
`);
  return all.length;
}

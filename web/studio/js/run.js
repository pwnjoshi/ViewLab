// Runner: plays a project full screen. Sources, in order:
//   ?live=<id>   live session from the Studio via the dev server (polls for updates)
//   #p=<data>    share link (project compressed in the URL fragment)
//   ?id=<id>     a project saved in this browser
import { h } from "./icons.js";
import { makeProject, TEMPLATES, validateProject } from "./model.js";
import { Preview } from "./render.js";
import { inflate } from "./share.js";
import { loadProject } from "./store.js";

const host = document.getElementById("run");
const params = new URLSearchParams(location.search);
// On a phone the app fills the screen natively; on a computer it shows inside a device frame.
const native = matchMedia("(max-width: 600px)").matches || (navigator.maxTouchPoints > 1 && matchMedia("(pointer: coarse)").matches);
let preview = null;

function show(project) {
  document.title = project.name;
  if (!preview) {
    preview = new Preview(host, project, native ? { native: true, frame: false, fit: false } : { maxScale: 1, landscape: params.get("landscape") === "1" });
  } else preview.setProject(project);
}

function fail(title, text) {
  host.replaceChildren(h("div", { class: "msg" }, h("div", {}, h("h1", { text: title }), h("p", { text }))));
}

async function main() {
  try {
    const live = params.get("live");
    if (live) return liveLoop(live);
    const m = location.hash.match(/^#p=([\w-]+)$/);
    if (m) return show(validateProject(JSON.parse(await inflate(m[1]))));
    const tpl = params.get("template");
    if (tpl && TEMPLATES[tpl]) {
      const p = makeProject({ name: TEMPLATES[tpl].name, template: tpl });
      p.appearance = params.get("appearance") === "dark" ? "dark" : "light";
      if (params.get("device")) p.device = params.get("device");
      return show(validateProject(p));
    }
    const id = params.get("id");
    const p = id && loadProject(id);
    if (p) return show(validateProject(p));
    fail("Nothing to run", "Open this page from ViewLab with “Run on iPhone” or a share link.");
  } catch (e) {
    console.error(e);
    fail("Couldn't open this app", e.message || "The link may be incomplete.");
  }
}

async function liveLoop(id) {
  let version = 0;
  const badge = document.getElementById("live");
  for (;;) {
    try {
      const r = await fetch(`/__share/${encodeURIComponent(id)}?v=${version}`, { cache: "no-store" });
      if (r.status === 404) { fail("Session ended", "Restart “Run on iPhone” in the Studio to get a new code."); return; }
      if (r.status === 200) {
        const data = await r.json();
        const first = version === 0;
        version = data.version;
        show(validateProject(data.project));
        if (!first) { badge.classList.add("show"); setTimeout(() => badge.classList.remove("show"), 900); }
      }
    } catch { /* network blip: retry */ }
    await new Promise((res) => setTimeout(res, 800));
  }
}

addEventListener("resize", () => { if (native && preview) preview.build(); });
main();

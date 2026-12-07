// Import / export, share links and "Run on iPhone".
import { h, icon } from "./icons.js";
import { swiftTypeName, validateProject, imageExt } from "./model.js";
import { generate } from "./codegen.js";
import { zip, download } from "./zip.js";
import { sheet, toast } from "./ui.js";

const fileBase = (p) => swiftTypeName(p.name) || "MyApp";
const stripRuntime = (p) => JSON.stringify(p, null, 2);

export function exportProjectFile(p) {
  download(new Blob([stripRuntime(p)], { type: "application/json" }), `${fileBase(p)}.webui`);
  toast("Project exported");
}

export function exportSource(p) {
  /** @type {Record<string, string | Uint8Array>} */
  const files = /** @type {any} */ (generate(p));
  // the image file of each image set, next to the Contents.json that codegen wrote
  for (const [n, data] of Object.entries(p.images ?? {})) {
    const json = Object.keys(files).find((k) => k.endsWith(`Assets.xcassets/${n}.imageset/Contents.json`));
    if (json) files[json.replace(/Contents\.json$/, `${n}.${imageExt(data)}`)] = Uint8Array.from(atob(data.split(",")[1]), (c) => c.charCodeAt(0));
  }
  files[`${fileBase(p)}.webui`] = stripRuntime(p);
  download(zip(files), `${fileBase(p)}-SwiftUI.zip`);
  toast("SwiftUI source exported");
}

/** Lets the user pick .webui/.json files; resolves to validated projects. */
export function pickProjectFiles() {
  return new Promise((resolve) => {
    const input = h("input", { type: "file", accept: ".webui,.json,application/json", multiple: true, style: { display: "none" } });
    input.addEventListener("change", async () => {
      const out = [];
      for (const f of input.files) {
        try {
          if (f.size > 5 * 1024 * 1024) throw new Error("File is larger than 5 MB.");
          out.push(validateProject(JSON.parse(await f.text())));
        } catch (e) {
          toast(`${f.name}: ${e.message.replace(/^Unexpected.*/, "not valid JSON.")}`);
        }
      }
      input.remove();
      resolve(out);
    });
    document.body.append(input);
    input.click();
  });
}

// ---- share link: project compressed into the URL fragment (never sent to a server) ----
async function deflate(text) {
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(s).arrayBuffer());
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function inflate(b64) {
  const bin = atob(b64.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(s).text();
}
export async function shareLink(p) {
  const url = new URL("run", location.href);
  url.hash = "p=" + (await deflate(JSON.stringify(p)));
  return url.toString();
}

// ---- live session with the dev server (node web/serve.mjs --lan) ----
let live = null; // { id, version }
async function devInfo() {
  try {
    const r = await fetch("/__dev.json", { cache: "no-store" });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}
async function pushLive(p) {
  if (!live) return;
  live.version++;
  await fetch(`/__share/${live.id}`, { method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ version: live.version, project: p }) }).catch(() => {});
}
let pushTimer = null;
/** Called by the editor after every change: keeps the phone in sync. */
export function syncLive(p) {
  if (!live || live.projectId !== p.id) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => pushLive(p), 300);
}
export const isLive = (p) => live?.projectId === p.id;

export async function runOnPhone(p) {
  const info = await devInfo();
  const lanUrl = info?.urls?.[0];
  let phoneUrl = null;
  if (lanUrl) {
    try {
      if (!live || live.projectId !== p.id) {
        const r = await fetch("/__share", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: 1, project: p }) });
        const { id } = await r.json();
        live = { id, version: 1, projectId: p.id };
      } else await pushLive(p);
      phoneUrl = `${lanUrl}run?live=${live.id}`;
    } catch { phoneUrl = null; }
  }
  const link = await shareLink(p);

  sheet((close) => {
    const body = h("div", {});
    body.append(h("h2", { text: "Run on iPhone" }));
    if (phoneUrl) {
      body.append(
        h("p", { class: "sub" }, h("span", { class: "live-dot" }), "Live: edits appear on the phone within a second."),
        h("div", { class: "qr-box" },
          h("img", { src: `/__qr.svg?u=${encodeURIComponent(phoneUrl)}`, alt: "QR code to open the app on your phone" }),
          h("div", {},
            h("b", { text: "Scan with the iPhone Camera app" }),
            h("ol", { class: "steps-list" },
              h("li", { text: "Phone and computer on the same Wi-Fi." }),
              h("li", { text: "Point the Camera at the code and tap the link." }),
              h("li", { text: "To keep it: Share → Add to Home Screen." })),
            h("p", { class: "tiny muted" }, h("code", { text: phoneUrl })))));
    } else {
      body.append(
        h("p", { class: "sub", text: "To get a QR code with live updates, start the Studio with the phone server:" }),
        h("pre", { class: "mini-card", style: { font: "13px var(--mono)", margin: 0 }, text: "node web/serve.mjs --lan" }),
        h("p", { class: "muted", style: { marginTop: "14px" }, text: "Or open this project on any device with a share link. The whole design is inside the link; nothing is uploaded." }));
    }
    body.append(h("div", { class: "sheet-actions" },
      h("button", { class: "btn", onclick: async () => {
        try { await navigator.clipboard.writeText(link); toast("Share link copied"); } catch { toast("Couldn't copy: your browser blocked clipboard access"); }
      } }, icon("link"), "Copy share link"),
      h("a", { class: "btn", href: link, target: "_blank", rel: "noopener" }, icon("iphone"), "Open runner"),
      h("button", { class: "btn btn-primary", text: "Done", onclick: close })));
    return body;
  }, { label: "Run on iPhone" });
}

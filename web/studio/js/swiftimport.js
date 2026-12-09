// Importing a SwiftUI project made elsewhere (Xcode, Swift Playgrounds, a course's starter code) into ViewLab.
// Input: a project folder, a .zip of one, or loose .swift files. Output: a code-only ViewLab project whose files
// are the project's own Swift files, plus the images and accent colour from its asset catalog.
import { makeProject, validateProject, swiftTypeName, isImageName, MAX_FILES, MAX_IMAGES, MAX_IMAGE_BYTES, MAX_IMAGES_TOTAL } from "./model.js";
import { unzip } from "./zip.js";

const MAX_SWIFT_BYTES = 200_000;
const MAX_ZIP_BYTES = 60 * 1024 * 1024;
// folders that never hold the app's own source: build output, dependencies, version control, test targets
const SKIP_DIR = /(^|\/)(__MACOSX|\.git|\.build|\.swiftpm|DerivedData|Pods|Carthage|build|xcuserdata|node_modules|[^/]*\.xcodeproj|[^/]*\.xcworkspace)(\/|$)/i;
const TEST_DIR = /(^|\/)[^/]*(UITests|Tests)(\/|$)/;
const IMAGE_EXT = { png: "png", jpg: "jpeg", jpeg: "jpeg", gif: "gif", webp: "webp", svg: "svg+xml" };

/**
 * @typedef {{ path: string, size: number, read: () => Promise<Uint8Array> }} Entry
 * @typedef {{ swift: number, images: number, skipped: string[], notes: string[] }} Report
 */

/** Entries from picked files (a folder pick keeps each file's path inside the folder). */
export function entriesFromFiles(files) {
  return [...files].map((f) => ({ path: f.webkitRelativePath || f.name, size: f.size, read: async () => new Uint8Array(await f.arrayBuffer()) }));
}

/** Entries from a drop: files and whole folders (read through the File System entries API). */
export async function entriesFromDrop(dt) {
  const roots = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!roots.length) return entriesFromFiles(dt.files);
  /** @type {Entry[]} */ const out = [];
  const walk = async (e, pre) => {
    if (out.length > 5000) return;
    if (e.isFile) {
      const f = await new Promise((res, rej) => e.file(res, rej));
      out.push({ path: pre + e.name, size: f.size, read: async () => new Uint8Array(await f.arrayBuffer()) });
    } else if (e.isDirectory && !SKIP_DIR.test(pre + e.name)) {
      const r = e.createReader();
      for (;;) { const batch = await new Promise((res, rej) => r.readEntries(res, rej)); if (!batch.length) break; for (const c of batch) await walk(c, pre + e.name + "/"); }
    }
  };
  for (const e of roots) await walk(e, "");
  return out;
}

/** A .zip's entries (an Xcode project zipped by Finder or GitHub's "Download ZIP"). */
export async function entriesFromZip(file) {
  if (file.size > MAX_ZIP_BYTES) throw new Error(`${file.name} is larger than 60 MB.`);
  return unzip(await file.arrayBuffer());
}

const dirOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const baseOf = (p) => p.slice(p.lastIndexOf("/") + 1);
const commonDir = (paths) => {
  if (!paths.length) return "";
  let parts = dirOf(paths[0]).split("/").filter(Boolean);
  for (const p of paths.slice(1)) { const q = dirOf(p).split("/"); let i = 0; while (i < parts.length && parts[i] === q[i]) i++; parts = parts.slice(0, i); }
  return parts.join("/");
};
/** a folder or file name as project.files allows it */
const cleanDir = (s) => s.replace(/[^A-Za-z0-9 _+.-]/g, "_").replace(/^[^A-Za-z0-9]+/, "").slice(0, 40) || "Folder";
const cleanFile = (s) => { let n = s.replace(/\.swift$/i, "").replace(/[^A-Za-z0-9_+-]/g, "_").slice(0, 60); if (!/^[A-Za-z_]/.test(n)) n = "F" + n; return n + ".swift"; };
const toBase64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

/** AccentColor.colorset/Contents.json → #rrggbb (components are 0…1 floats, 0…255 integers or 0xFF hex). */
function colorsetHex(json) {
  try {
    const c = JSON.parse(json).colors?.find((x) => !x.appearances)?.color?.components ?? JSON.parse(json).colors?.[0]?.color?.components;
    if (!c) return null;
    const ch = (v) => { const s = String(v); const n = s.startsWith("0x") ? parseInt(s, 16) : s.includes(".") ? Math.round(parseFloat(s) * 255) : parseInt(s, 10); return Math.max(0, Math.min(255, n || 0)); };
    return "#" + [c.red, c.green, c.blue].map((x) => ch(x).toString(16).padStart(2, "0")).join("");
  } catch { return null; }
}

/**
 * Builds a ViewLab project from a SwiftUI project's files.
 * @param {Entry[]} entries
 * @param {string} fallbackName the folder or zip name, used when the code names no App
 * @returns {Promise<{ project: any, report: Report }>}
 */
export async function importSwiftProject(entries, fallbackName = "Imported App") {
  const dec = new TextDecoder();
  /** @type {Report} */ const report = { swift: 0, images: 0, skipped: [], notes: [] };
  const all = entries.map((e) => ({ ...e, path: e.path.replace(/\\/g, "/").replace(/^\/+/, "") }))
    .filter((e) => !/(^|\/)\.[^/]*$/.test(e.path) && !/(^|\/)__MACOSX\//.test(e.path));

  // ---- the Swift source: the app's own files, not tests, packages or build output
  const swiftEntries = all.filter((e) => /\.swift$/i.test(e.path) && !SKIP_DIR.test(e.path) && baseOf(e.path) !== "Package.swift");
  const tests = swiftEntries.filter((e) => TEST_DIR.test(e.path));
  if (tests.length) report.notes.push(`Left out ${tests.length} test file${tests.length > 1 ? "s" : ""} (unit and UI tests don't run in the preview).`);
  const sources = [];
  for (const e of swiftEntries.filter((x) => !TEST_DIR.test(x.path))) {
    if (e.size > MAX_SWIFT_BYTES) { report.skipped.push(`${e.path} (larger than 200 KB)`); continue; }
    sources.push({ path: e.path, text: dec.decode(await e.read()).replace(/\r\n?/g, "\n") });
  }
  if (!sources.length) throw new Error("No Swift files found. Choose the project folder (the one with your .swift files), a .zip of it, or the .swift files themselves.");

  // ---- the app file (@main … : App) and ContentView
  const isApp = (s) => /@main\b/.test(s.text) && /:\s*(SwiftUI\.)?App\b/.test(s.text);
  const app = sources.find(isApp) ?? sources.find((s) => /@main\b/.test(s.text)) ?? null;
  const root = app ? dirOf(app.path) : commonDir(sources.map((s) => s.path));
  const content = sources.filter((s) => baseOf(s.path) === "ContentView.swift").sort((a, b) => Number(dirOf(b.path) === root) - Number(dirOf(a.path) === root))[0] ?? null;

  // ---- the name: SomethingApp: App → "Something"; else the .xcodeproj, folder or zip name
  const appType = app && /struct\s+(\w+?)(App)?\s*:\s*(SwiftUI\.)?App\b/.exec(app.text)?.[1];
  const xcodeproj = all.map((e) => /([^/]+)\.xcodeproj\//.exec(e.path)?.[1]).find(Boolean);
  const name = (appType || xcodeproj || fallbackName.replace(/\.(zip|swift)$/i, "") || "Imported App").replace(/([a-z])([A-Z])/g, "$1 $2").trim().slice(0, 60);

  const project = makeProject({ name, template: "app", symbol: "swift" });
  const files = {};
  if (app) files["@app"] = app.text;
  else {
    // loose files with no App: run ContentView (or the first View) the way Xcode's template does
    const first = content ? "ContentView" : /struct\s+(\w+)\s*:\s*View\b/.exec(sources.map((s) => s.text).join("\n"))?.[1] ?? "ContentView";
    const t = swiftTypeName(name) || "MyApp";
    files["@app"] = `import SwiftUI\n\n@main\nstruct ${t}App: App {\n    var body: some Scene {\n        WindowGroup {\n            ${first}()\n        }\n    }\n}\n`;
    report.notes.push(`No @main App in the files: ViewLab added one that shows ${first}.`);
  }
  files["@content"] = content ? content.text
    : "// The imported project has no ContentView.swift: its views are in the other files.\n";

  // ---- every other file, keeping its folders under the app folder
  const keys = new Set();
  const rest = sources.filter((s) => s !== app && s !== content);
  const common = commonDir(sources.map((s) => s.path));
  for (const s of rest) {
    if (keys.size >= MAX_FILES - 2) { report.skipped.push(`${s.path} (more than ${MAX_FILES} files)`); continue; }
    const inRoot = root === "" || s.path.startsWith(root + "/");
    const rel = inRoot ? s.path.slice(root ? root.length + 1 : 0) : `Shared/${s.path.slice(common ? common.length + 1 : 0)}`;
    const dirs = dirOf(rel).split("/").filter(Boolean).slice(-5).map(cleanDir);
    let key = [...dirs, cleanFile(baseOf(rel))].join("/");
    for (let n = 2; keys.has(key); n++) key = key.replace(/(\d*)\.swift$/, `${n}.swift`);
    keys.add(key);
    files[key] = s.text;
  }
  report.swift = Object.keys(files).length - (app ? 0 : 1) - (content ? 0 : 1);

  // ---- the asset catalog: image sets and the accent colour
  const images = {};
  let total = 0;
  const sets = new Map();
  for (const e of all) {
    const m = /(?:^|\/)([^/]+)\.imageset\/([^/]+)\.(png|jpe?g|gif|webp|svg)$/i.exec(e.path);
    if (!m || SKIP_DIR.test(e.path)) continue;
    const prev = sets.get(m[1]);
    if (!prev || e.size > prev.size) sets.set(m[1], { ...e, ext: m[3].toLowerCase() }); // the largest scale (@3x) looks best
  }
  for (const [n, e] of sets) {
    if (Object.keys(images).length >= MAX_IMAGES) { report.skipped.push(`${n}.imageset (more than ${MAX_IMAGES} images)`); continue; }
    if (!isImageName(n)) { report.skipped.push(`${n}.imageset (name has characters Image("…") can't use)`); continue; }
    if (e.size > MAX_IMAGE_BYTES * 0.74) { report.skipped.push(`${n}.imageset (larger than 1.4 MB)`); continue; }
    const url = `data:image/${IMAGE_EXT[e.ext === "jpg" ? "jpg" : e.ext]};base64,${toBase64(await e.read())}`;
    if ((total += url.length) > MAX_IMAGES_TOTAL) { report.skipped.push(`${n}.imageset (the images add up to more than 8 MB)`); continue; }
    images[n] = url;
  }
  report.images = Object.keys(images).length;
  const accentSet = all.find((e) => /(^|\/)AccentColor\.colorset\/Contents\.json$/.test(e.path) && !SKIP_DIR.test(e.path));
  const accent = accentSet ? colorsetHex(dec.decode(await accentSet.read())) : null;

  // ---- build settings from project.pbxproj: bundle identifier and deployment target
  const pbx = all.find((e) => /\.xcodeproj\/project\.pbxproj$/.test(e.path));
  const settings = pbx ? dec.decode(await pbx.read()) : "";
  const bundle = /PRODUCT_BUNDLE_IDENTIFIER = "?([A-Za-z0-9.-]+)"?;/.exec(settings)?.[1];
  const target = /IPHONEOS_DEPLOYMENT_TARGET = "?(\d+(?:\.\d+)?)"?;/.exec(settings)?.[1];

  const raw = { ...project, files, images, ...(accent ? { accent, icon: { ...project.icon, color: accent } } : {}),
    ...(bundle ? { bundleId: bundle, organization: bundle.split(".").slice(0, -1).join(".") || project.organization } : {}),
    ...(target ? { deploymentTarget: target } : {}) };
  const out = validateProject(raw);
  out.codeOnly = true;
  if (Object.keys(out.files ?? {}).length < Object.keys(files).length) report.notes.push("Some files couldn't be kept (their names aren't valid Swift file names).");
  return { project: out, report };
}

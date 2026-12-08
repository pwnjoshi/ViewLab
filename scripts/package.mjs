// Packages web/ into deploy/: a self-contained folder for any static host
// (Netlify Drop, Cloudflare Pages, GitHub Pages). Usage: node scripts/package.mjs
//
//  - copies the WASI shim from node_modules into vendor/ and points the import map at it
//  - leaves out dev-only files (.br/.gz copies, TypeScript typings, Node platform code)
//  - writes sw.js (offline support) with a content-hash VERSION and the asset list
//  - writes _headers (Netlify/Cloudflare) so .wasm gets the right type and caching
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSeo, SITE } from "./seo.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const web = join(root, "web");
const out = join(root, "deploy");
const shim = join(web, "node_modules", "@bjorn3", "browser_wasi_shim");

if (!existsSync(join(web, "dist", "Demo.wasm"))) {
  console.error("web/dist/Demo.wasm is missing: run scripts/build.sh first");
  process.exit(1);
}
if (!existsSync(shim)) {
  console.error("WASI shim missing: run `npm ci` inside web/");
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out);

const copy = (from, to) => { mkdirSync(dirname(to), { recursive: true }); cpSync(from, to); };

// App files: every page and asset in web/, except dev-only ones.
const devOnly = new Set(["node_modules", "dist", "serve.mjs", "package.json", "package-lock.json"]);
for (const name of readdirSync(web)) {
  if (devOnly.has(name)) continue;
  cpSync(join(web, name), join(out, name), { recursive: true });
}
const skip = (name) => /\.(br|gz|d\.ts)$/.test(name) || name === "package.json" || name === "node.js";
cpSync(join(web, "dist"), join(out, "dist"), {
  recursive: true,
  filter: (src) => !skip(src.split(sep).pop()),
});

// --vite: replace the three app pages and their raw JS/CSS with Vite's bundled, minified build.
if (process.argv.includes("--vite")) {
  const { execSync } = await import("node:child_process");
  execSync("npx vite build --logLevel warn", { cwd: root, stdio: "inherit" });
  const built = join(root, "build-vite");
  // studio/css stays: the pages Vite doesn't bundle (404, about, privacy, terms) link those stylesheets directly.
  rmSync(join(out, "studio/js"), { recursive: true, force: true });
  for (const n of readdirSync(built)) cpSync(join(built, n), join(out, n), { recursive: true });
  // keep the web manifest at the root (its start_url and scope are relative to where it lives)
  for (const f of readdirSync(join(out, "assets"))) if (f.endsWith(".webmanifest")) rmSync(join(out, "assets", f));
  for (const page of ["index.html", "studio.html", "run.html"]) {
    const p = join(out, page);
    writeFileSync(p, readFileSync(p, "utf8").replace(/\.\/assets\/manifest-[\w-]+\.webmanifest/g, "./manifest.webmanifest"));
  }
  rmSync(built, { recursive: true, force: true });
  console.log("bundled index.html, studio.html and run.html with Vite");
}

// WASI shim (runtime JS + licences) into vendor/.
const vendor = join(out, "vendor", "browser_wasi_shim");
for (const f of readdirSync(join(shim, "dist"))) {
  if (f.endsWith(".js")) copy(join(shim, "dist", f), join(vendor, f));
}
for (const f of ["LICENSE-MIT", "LICENSE-APACHE"]) copy(join(shim, f), join(vendor, f));

// demo.html (the Swift → Wasm demo) with the import map pointing at vendor/.
const html = readFileSync(join(web, "demo.html"), "utf8");
const from = "./node_modules/@bjorn3/browser_wasi_shim/dist/index.js";
if (!html.includes(from)) throw new Error("demo.html import map changed; update scripts/package.mjs");
writeFileSync(join(out, "demo.html"), html.replace(from, "./vendor/browser_wasi_shim/index.js"));

// Search-engine pages (one per lesson), sitemap.xml and robots.txt; absolute URLs point at SITE_URL.
const lessonPages = await buildSeo(out);
for (const page of ["index.html", "studio.html"]) {
  const p = join(out, page);
  writeFileSync(p, readFileSync(p, "utf8").replaceAll("https://viewlab.pawanjoshi.dev", SITE));
}
console.log(`SEO: ${lessonPages} lesson pages, sitemap and robots.txt for ${SITE}`);

// Every file so far: precache list + content hash for the service worker version.
const files = [];
const walk = (d) => readdirSync(d).forEach((n) => {
  const p = join(d, n);
  statSync(p).isDirectory() ? walk(p) : files.push(p);
});
walk(out);
const assets = files
  .filter((p) => !/LICENSE/.test(p))
  .map((p) => "./" + relative(out, p).split(sep).join("/"))
  .filter((p) => !/^\.\/learn\/|^\.\/(sitemap\.xml|robots\.txt)$/.test(p)) // the SEO pages aren't needed offline
  .sort();
const hash = createHash("sha256");
for (const p of files.sort()) hash.update(relative(out, p)).update(readFileSync(p));
const version = hash.digest("hex").slice(0, 12);

const sw = readFileSync(join(root, "scripts", "sw.template.js"), "utf8")
  .replace("__VERSION__", version)
  .replace("__ASSETS__", JSON.stringify(["./", ...assets], null, 2));
writeFileSync(join(out, "sw.js"), sw);

writeFileSync(join(out, "_headers"), `/*.wasm
  Content-Type: application/wasm
/sw.js
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/*.html
  Cache-Control: no-cache
/manifest.webmanifest
  Content-Type: application/manifest+json
/studio
  Cache-Control: no-cache
/run
  Cache-Control: no-cache
/demo
  Cache-Control: no-cache
`);
// Clean URLs (/studio, not /studio.html). The build also has a studio/ folder (scripts and styles), so a host
// could answer /studio with that folder: say explicitly which file each clean URL is.
const pages = ["studio", "run", "demo", "privacy", "terms", "about"];
// Old /studio.html links still load; the page then shows /studio in the address bar itself (no redirect loops).
writeFileSync(join(out, "_redirects"), [...pages.map((p) => `/${p}  /${p}.html  200`), "/studio/*  /studio.html  200"].join("\n") + "\n"); // Netlify, Cloudflare Pages
writeFileSync(join(out, "vercel.json"), JSON.stringify({
  rewrites: [...pages.map((p) => ({ source: `/${p}`, destination: `/${p}.html` })), { source: "/studio/:path([^.]*)", destination: "/studio.html" }],
  headers: [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }],
}, null, 2) + "\n");

let total = 0;
for (const p of files) total += statSync(p).size;
console.log(`deploy/ ready: ${files.length + 2} files, ${(total / 1024 / 1024).toFixed(1)} MB, version ${version}`);
console.log("Upload the deploy folder to any static host, e.g. drag it onto https://app.netlify.com/drop");
console.log("Test locally first: node web/serve.mjs 8081 --root deploy");

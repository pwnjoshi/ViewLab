// Static server for ViewLab.
//
//   node web/serve.mjs [port]                 dev mode: serves web/, live reload, localhost only
//   node web/serve.mjs [port] --lan           also reachable from your phone on the same Wi-Fi;
//                                             prints a QR code to scan with the iPhone camera
//   node web/serve.mjs [port] --root deploy   serves a packaged build (scripts/package.mjs)
//                                             exactly as a static host would: no dev features
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { readdirSync, statSync, watch } from "node:fs";
import { networkInterfaces } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const webDir = resolve(fileURLToPath(new URL(".", import.meta.url)));
const rootArg = args.includes("--root") ? args[args.indexOf("--root") + 1] : null;
const root = rootArg ? resolve(process.cwd(), rootArg) : webDir;
const dev = root === webDir;           // live reload only when serving the source folder
const lan = args.includes("--lan");
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? 8080);

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".wasm": "application/wasm",
  ".map": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

// Addresses a phone on the same network can use (private IPv4 only).
function lanUrls() {
  const urls = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    // Skip virtual adapters (WSL, Hyper-V, VMs, Docker): a phone can't reach those.
    if (/vEthernet|WSL|Hyper-V|VirtualBox|VMware|docker|Loopback/i.test(name)) continue;
    for (const a of list ?? []) {
      if (a.family === "IPv4" && !a.internal) urls.push(`http://${a.address}:${port}/`);
    }
  }
  return urls;
}

// ---- live reload (dev only): Server-Sent Events, fired when files in web/ change ----
const clients = new Set();
if (dev) {
  // Windows reports a "change" when a file is merely read (last-access time), so only
  // reload when the modification time really moved.
  const mtimes = new Map();
  const seed = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules") continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) seed(p); else mtimes.set(p, statSync(p).mtimeMs);
    }
  };
  seed(webDir);
  let timer = null;
  watch(webDir, { recursive: true }, (_event, name) => {
    if (!name || name.startsWith("node_modules") || name.endsWith(".opt")) return;
    const p = join(webDir, name);
    let m = -1;
    try { m = statSync(p).mtimeMs; } catch {}
    if (mtimes.get(p) === m) return;
    mtimes.set(p, m);
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.log(`changed: ${name} → reloading ${clients.size} page(s)`);
      for (const res of clients) res.write("data: reload\n\n");
    }, 200);
  });
}

const devScript = `<script>
window.__WEBUI_DEV__ = true;
new EventSource("/__live").onmessage = () => location.reload();
${lan ? `fetch("/__dev.json").then(r => r.json()).then(({ urls }) => {
  // Only on the Wasm demo page; the Studio has its own "Run on iPhone" flow.
  if (!urls.length || !/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname) || !location.pathname.endsWith("demo.html")) return;
  const box = document.createElement("div");
  box.id = "webui-phone";
  box.innerHTML = '<img src="/__qr.svg" alt="QR code"><div><b>Open on iPhone</b><br>Scan with the Camera app<br><code>' + urls[0] + '</code></div><button aria-label="Close">×</button>';
  box.querySelector("button").onclick = () => box.remove();
  document.body.append(box);
});` : ""}
</script>`;

// ---- live "Run on iPhone" sessions (dev only): the Studio PUTs the project, the phone polls ----
// Kept in memory, capped in size and count; the phone validates whatever it receives.
const shares = new Map();
const MAX_SHARE_BYTES = 2 * 1024 * 1024;
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > MAX_SHARE_BYTES) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
async function share(req, res, path) {
  const json = (code, obj) => res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(obj ? JSON.stringify(obj) : undefined);
  const id = path.split("/")[2];
  try {
    if (req.method === "POST" && !id) {
      const data = JSON.parse(await readBody(req));
      const newId = Math.random().toString(36).slice(2, 10);
      shares.set(newId, { version: Number(data.version) || 1, project: data.project });
      if (shares.size > 20) shares.delete(shares.keys().next().value);
      return json(200, { id: newId });
    }
    const s = id && shares.get(id);
    if (!s) return json(404, { error: "no such session" });
    if (req.method === "PUT") {
      const data = JSON.parse(await readBody(req));
      s.version = Number(data.version) || s.version + 1;
      s.project = data.project;
      return json(200, { ok: true });
    }
    if (req.method === "GET") {
      const have = Number(new URL(req.url, "http://x").searchParams.get("v"));
      if (have === s.version) { res.writeHead(204).end(); return; }
      return json(200, s);
    }
    json(405, { error: "method" });
  } catch {
    json(400, { error: "bad request" });
  }
}

async function qrSvg(text) {
  const QR = (await import("qrcode")).default;
  return QR.toString(text, { type: "svg", margin: 1, width: 160 });
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);

  if (dev && path === "/__live") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
    res.write(": connected\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }
  if (dev && path === "/__dev.json") {
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ urls: lan ? lanUrls() : [] }));
    return;
  }
  if (dev && lan && path === "/__qr.svg") {
    // QR for the LAN address, or for a given URL on it (Studio "Run on iPhone"). Only our own LAN URLs.
    const u = new URL(req.url, "http://x").searchParams.get("u");
    const text = u && lanUrls().some((base) => u.startsWith(base)) ? u : (lanUrls()[0] ?? "");
    res.writeHead(200, { "Content-Type": "image/svg+xml", "Cache-Control": "no-store" }).end(await qrSvg(text));
    return;
  }
  if (dev && path.startsWith("/__share")) { await share(req, res, path); return; }

  // clean URLs: /studio serves studio.html, and /studio.html redirects to /studio (the #route is kept by the browser)
  if (/^\/[\w-]+\.html$/.test(path) && path !== "/index.html") {
    const q = new URL(req.url, "http://x").search;
    res.writeHead(301, { Location: path.slice(0, -5) + q }).end();
    return;
  }
  // /learn/<id>/ pages are generated by `npm run package` (scripts/seo.mjs); here they open the lesson in the app
  const lm = /^\/learn\/(?:([\w-]+)\/?)?$/.exec(path);
  if (lm) { try { await stat(join(root, path, "index.html")); } catch { res.writeHead(302, { Location: `/studio/learn${lm[1] ? "/" + lm[1] : ""}` }).end(); return; } }
  let file = normalize(join(root, path));
  if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  if (!extname(path) && path !== "/") { try { await stat(file + ".html"); file += ".html"; } catch {} }
  // Studio routes (/studio/learn/s3, /studio/p/<id>…) are all the one app page; real files under studio/ still win.
  if (/^\/studio\/[^.]*$/.test(path)) { try { if (!(await stat(file)).isFile()) throw 0; } catch { file = join(root, "studio.html"); } }
  let status = 200;
  try { await stat(file); } catch { file = join(root, "404.html"); status = 404; }
  try {
    const info = await stat(file);
    if (info.isDirectory()) file = join(file, "index.html");
    const headers = {
      "Content-Type": types[extname(file)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
      "Vary": "Accept-Encoding",
    };
    let body = null;
    // Serve precompressed .br/.gz (scripts/optimize.mjs) when the browser accepts it,
    // but only if it is at least as new as the file itself (never a stale copy).
    const accept = String(req.headers["accept-encoding"] ?? "");
    const srcTime = (await stat(file)).mtimeMs;
    for (const [enc, ext] of [["br", ".br"], ["gzip", ".gz"]]) {
      if (!accept.includes(enc)) continue;
      try {
        if ((await stat(file + ext)).mtimeMs < srcTime) continue;
        body = await readFile(file + ext);
        headers["Content-Encoding"] = enc;
        break;
      } catch {}
    }
    if (!body) {
      body = await readFile(file);
      if (dev && file.endsWith(".html")) {
        body = Buffer.from(body.toString("utf8").replace("</body>", devScript + "\n</body>"));
      }
    }
    res.writeHead(status, headers);
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
}).listen(port, lan ? "0.0.0.0" : "127.0.0.1", async () => {
  console.log(`ViewLab ${dev ? "dev" : "static"} server (${root})`);
  console.log(`  this computer: http://localhost:${port}/`);
  if (lan) {
    const urls = lanUrls();
    if (!urls.length) { console.log("  no Wi-Fi/LAN address found"); return; }
    for (const u of urls) console.log(`  phone (same Wi-Fi): ${u}`);
    const QR = (await import("qrcode")).default;
    console.log(await QR.toString(urls[0], { type: "terminal", small: true }));
    console.log("  Scan with the iPhone Camera app. If it doesn't load, allow Node.js through Windows Firewall (Private networks).");
  }
});

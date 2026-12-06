// Service worker for deployed builds (filled in by scripts/package.mjs): makes the
// installed iPhone/desktop app work offline. Each deploy gets a new VERSION, so the
// browser installs the new worker and old caches are deleted.
const VERSION = "__VERSION__";
const ASSETS = __ASSETS__;
const CACHE = `webui-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("webui-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  if (req.mode === "navigate") {
    // Page loads: network first so a new deploy shows up, cached page when offline.
    // Clean URLs: /studio is studio.html in the cache.
    const path = new URL(req.url).pathname;
    // Every /studio/… route is the Studio page.
    let page = /^\/studio(\/|$)/.test(path) ? "studio" : path.split("/").pop() || "index";
    if (!page.endsWith(".html")) page += ".html";
    event.respondWith(fetch(req).catch(() => caches.match(`./${page}`).then((hit) => hit ?? caches.match("./index.html"))));
    return;
  }
  // Versioned assets: cache first.
  event.respondWith(caches.match(req).then((hit) => hit ?? fetch(req)));
});

// Clean-path routing for the Studio: /studio, /studio/learn/s3, /studio/playground/<id>, /studio/p/<id>.
// The page listens for popstate; go() changes the address without a reload and then fires it.

/** Opens an app path, e.g. go("/studio/learn"). With replace, the current history entry is replaced. */
export function go(path, replace = false) {
  if (path === location.pathname + location.search) return;
  history[replace ? "replaceState" : "pushState"](null, "", path);
  // async, like the old hashchange event, so callers inside a route can finish first
  queueMicrotask(() => dispatchEvent(new PopStateEvent("popstate")));
}

/** Clicks on same-origin links to /studio… are handled in the page instead of loading it again. */
export function interceptLinks() {
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = /** @type {HTMLElement} */ (e.target)?.closest?.("a[href]");
    if (!(a instanceof HTMLAnchorElement) || a.target || a.hasAttribute("download")) return;
    const url = new URL(a.href);
    if (url.origin !== location.origin || !/^\/studio(\/|$)/.test(url.pathname)) return;
    e.preventDefault();
    go(url.pathname + url.search);
  });
}

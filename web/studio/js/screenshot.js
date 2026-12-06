// Simulator screenshots without a library: the screen's DOM is cloned into an SVG <foreignObject> with
// the page's CSS (and the Inter font inlined), drawn onto a canvas at the device's pixel scale, and
// saved as a PNG. Like Xcode's Simulator, the image is the screen only, without the device frame.

let fontCss = null;
async function inlineFonts(css) {
  if (fontCss == null) {
    try {
      const url = new URL("studio/fonts/InterVariable.woff2", location.href);
      const buf = await (await fetch(url)).arrayBuffer();
      let bin = "";
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      fontCss = `@font-face { font-family: "InterVariable"; font-weight: 100 900; src: url(data:font/woff2;base64,${btoa(bin)}) format("woff2"); }`;
    } catch { fontCss = ""; }
  }
  // drop @font-face rules that point at files (an SVG image can't load them) and use the inlined one
  return fontCss + css.replace(/@font-face\s*{[^}]*}/g, "") +
    // what <body> gives the live page
    "\n.shot-root { font: 15px/1.45 var(--font); color: var(--text); -webkit-font-smoothing: antialiased; letter-spacing: -0.01em; }";
}

function pageCss() {
  let css = "";
  for (const sheet of document.styleSheets) {
    try { for (const r of sheet.cssRules) css += r.cssText + "\n"; } catch { /* cross-origin sheet: skip */ }
  }
  // ":root" inside the SVG image would mean the <svg>; point those rules at our wrapper instead
  return css.replace(/:root/g, ".shot-root");
}

/** Copies live state the clone loses: form values and scroll positions. */
function copyState(src, dst) {
  const a = src.querySelectorAll("input, textarea, select, *");
  const b = dst.querySelectorAll("input, textarea, select, *");
  for (let i = 0; i < a.length; i++) {
    const s = a[i], d = b[i];
    if (!d) break;
    if (s instanceof HTMLInputElement) {
      if (s.type === "checkbox" || s.type === "radio") { if (s.checked) d.setAttribute("checked", ""); else d.removeAttribute("checked"); }
      else d.setAttribute("value", s.value);
    } else if (s instanceof HTMLTextAreaElement) d.textContent = s.value;
    if (s.scrollTop > 0 && d.firstElementChild) {
      d.style.overflow = "hidden";
      for (const c of d.children) c.style.transform = `translateY(${-s.scrollTop}px)`;
    }
  }
}

/**
 * @param {HTMLElement} screenEl  the .ios element
 * @returns {Promise<Blob>} a PNG (or an SVG when the browser won't export a canvas drawn from SVG)
 */
export async function captureScreen(screenEl, { scale = 3 } = {}) {
  const w = screenEl.offsetWidth, h = screenEl.offsetHeight;
  const clone = screenEl.cloneNode(true);
  copyState(screenEl, clone);
  clone.style.borderRadius = "0";
  clone.style.margin = "0";
  const root = document.createElement("div");
  root.className = "shot-root";
  for (const at of ["data-theme"]) if (document.documentElement.hasAttribute(at)) root.setAttribute(at, document.documentElement.getAttribute(at));
  root.style.cssText = `width:${w}px;height:${h}px;margin:0;background:none`;
  const style = document.createElement("style");
  style.textContent = await inlineFonts(pageCss());
  root.append(style, clone);
  const xhtml = new XMLSerializer().serializeToString(root);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="100%" height="100%">${xhtml}</foreignObject></svg>`;
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });

  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  // An SVG image loads its inlined font asynchronously and hides text until then: give it a moment,
  // drawing once to start the load and again for the result.
  const probe = document.createElement("canvas").getContext("2d");
  probe.drawImage(img, 0, 0);
  await new Promise((r) => setTimeout(r, 250));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, w, h);
  try {
    const png = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("empty"))), "image/png"));
    return png;
  } catch {
    return svgBlob; // Safari marks canvases drawn from foreignObject as tainted; the SVG still opens anywhere
  }
}

export function screenshotName(appName, ext = "png") {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `Simulator Screenshot - ${appName} - ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} at ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}.${ext}`;
}

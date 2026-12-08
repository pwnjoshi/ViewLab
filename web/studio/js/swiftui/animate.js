// Animations for the live preview.
//
// The preview rebuilds the screen's DOM on every state change, so SwiftUI's animations are
// recreated the "FLIP" way: before the new DOM goes in, every view element (tagged with its
// view path in data-p) is measured; afterwards each element that is still there is animated
// from where and how it was to where and how it is now. Views that appear or disappear play
// their .transition. Repeating animations (.repeatForever) are restarted after each redraw so
// they keep going while the state that started them holds.

/** @typedef {{ duration: number, easing: string, delay: number, iterations: number, direction: PlaybackDirection }} Timing */

/** Style properties that animate when they change. */
const PROPS = ["opacity", "backgroundColor", "color", "borderRadius", "transform", "filter", "boxShadow"];

/** Default curve: SwiftUI's default is a smooth spring. */
export const DEFAULT_TIMING = /** @type {Timing} */ ({ duration: 400, easing: "cubic-bezier(.2,.8,.2,1)", delay: 0, iterations: 1, direction: "normal" });

/**
 * The scale the phone is drawn at (rects are measured in screen pixels).
 * @param {HTMLElement} root
 */
function scaleOf(root) {
  const r = root.getBoundingClientRect();
  return root.offsetWidth ? r.width / root.offsetWidth || 1 : 1;
}

/**
 * Measures every tagged element under root.
 * @param {HTMLElement} root  the app element (its children are the screen)
 */
export function snapshot(root) {
  const s = scaleOf(root);
  const base = root.getBoundingClientRect();
  /** @type {Map<string, any>} */
  const map = new Map();
  /** @type {Map<string, any>} */
  const mg = new Map();
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll("[data-p]"))) {
    const key = el.dataset.p;
    if (!key || map.has(key)) continue;
    const r = el.getBoundingClientRect();
    const parent = /** @type {HTMLElement | null} */ (el.parentElement?.closest("[data-p]") ?? null);
    const pr = parent && root.contains(parent) ? parent.getBoundingClientRect() : base;
    const cs = getComputedStyle(el);
    const st = {};
    for (const p of PROPS) st[p] = cs[p];
    const snap = {
      el, parentKey: parent?.dataset.p ?? null,
      x: (r.left - pr.left) / s, y: (r.top - pr.top) / s, w: r.width / s, h: r.height / s,
      ax: (r.left - base.left) / s, ay: (r.top - base.top) / s,
      st, tr: el.dataset.tr ?? null, anim: el.dataset.anim ?? null, animv: el.dataset.animv ?? null,
      trim: el.dataset.trim ?? null, shape: /** @type {any} */ (el).__shape ?? null,
      text: el.childElementCount === 0 ? el.textContent : null,
    };
    map.set(key, snap);
    if (el.dataset.mg) mg.set(el.dataset.mg, snap);
  }
  return { map, mg, scale: s };
}

/**
 * Parses a transition spec stored in data-tr ("opacity", "scale", "slide", "move:bottom", "asym:in|out", "push:trailing").
 * Returns keyframes for an element appearing (in) or disappearing (out).
 * @param {string | null} spec
 * @param {boolean} insert
 * @param {{ w: number, h: number }} box
 * @returns {Keyframe[] | null}
 */
function transitionFrames(spec, insert, box) {
  let t = spec ?? "opacity";
  if (t.startsWith("asym:")) { const [i, o] = t.slice(5).split("|"); t = insert ? i : o; }
  if (t === "identity") return null;
  const parts = t.split("+");
  const from = /** @type {any} */ ({ opacity: 1 }), to = /** @type {any} */ ({ opacity: 1 });
  for (const p of parts) {
    const [kind, arg] = p.split(":");
    if (kind === "opacity") from.opacity = 0;
    else if (kind === "scale") { from.scale = arg ? `${arg}` : "0.01"; to.scale = "1"; from.opacity = 0; }
    else if (kind === "slide") from.translate = insert ? `${-box.w - 40}px 0` : `${box.w + 40}px 0`;
    else if (kind === "move" || kind === "push") {
      const d = { leading: [-1, 0], trailing: [1, 0], top: [0, -1], bottom: [0, 1] }[arg ?? "bottom"] ?? [0, 1];
      from.translate = `${d[0] * (box.w + 40)}px ${d[1] * (box.h + 40)}px`;
      if (kind === "push") from.opacity = 0;
    } else if (kind === "offset") { const [x, y] = (arg ?? "0,0").split(",").map(Number); from.translate = `${x}px ${y}px`; }
  }
  if (from.translate) to.translate = "0 0";
  return insert ? [from, to] : [to, from];
}

/**
 * Animates the new DOM under `scope` from the old snapshot.
 * @param {ReturnType<typeof snapshot>} old
 * @param {HTMLElement} root  the app element
 * @param {HTMLElement} scope  the subtree to animate (root for withAnimation)
 * @param {Timing} timing
 * @param {Set<Element>} done  elements already animated (an inner .animation wins)
 * @param {Map<string, any>} loops  repeating animations, kept across redraws
 * @param {(el: HTMLElement, sv: any) => void} redrawShape  draws a custom Shape for an interpolated value
 */
export function animate(old, root, scope, timing, done, loops, redrawShape) {
  const s = scaleOf(root);
  const base = root.getBoundingClientRect();
  const opts = /** @type {KeyframeAnimationOptions} */ ({ duration: timing.duration, easing: timing.easing, delay: timing.delay, iterations: timing.iterations, direction: timing.direction, fill: "backwards" });
  const repeating = timing.iterations === Infinity;
  const els = [scope, ...scope.querySelectorAll("[data-p]")].filter((e) => e instanceof HTMLElement && e.dataset.p);
  const present = new Set(els.map((e) => /** @type {HTMLElement} */ (e).dataset.p));
  const usedMg = new Set();
  const usedOld = new Set();
  const renamed = new Map(); // new key → the old key it was paired with when an if/else shifted it
  const kindOf = (k) => k.slice(k.lastIndexOf("~")).replace(/#\d+$/, "");
  for (const e of els) {
    const el = /** @type {HTMLElement} */ (e);
    if (done.has(el)) continue;
    const key = /** @type {string} */ (el.dataset.p);
    let was = old.map.get(key);
    const r = el.getBoundingClientRect();
    const parent = /** @type {HTMLElement | null} */ (el.parentElement?.closest("[data-p]") ?? null);
    const pr = parent && root.contains(parent) ? parent.getBoundingClientRect() : base;
    const now = { x: (r.left - pr.left) / s, y: (r.top - pr.top) / s, w: r.width / s, h: r.height / s, ax: (r.left - base.left) / s, ay: (r.top - base.top) / s };
    // matchedGeometryEffect: the same id elsewhere on the old screen
    let abs = false;
    const mgId = el.dataset.mg;
    if (mgId && old.mg.has(mgId) && (!was || was.el.dataset.mg !== mgId || old.mg.get(mgId) !== was)) { was = old.mg.get(mgId); abs = true; usedMg.add(mgId); }
    if (!was && !el.dataset.tr) {
      // an if/else shifted its siblings: the same kind of view with the same text under the same parent moved, it did not leave and come back
      const pk = parent?.dataset.p, opk = pk && (renamed.get(pk) ?? pk), txt = el.textContent ?? "";
      for (const [k, o] of old.map) {
        if (usedOld.has(k) || present.has(k) || o.parentKey !== opk || kindOf(k) !== kindOf(key) || (o.el.textContent ?? "") !== txt) continue;
        was = o; usedOld.add(k); renamed.set(key, k); break;
      }
    }
    if (!was) {
      // a view that appeared: play its transition, unless its parent is new too (the parent animates)
      const pk = parent?.dataset.p;
      if (el !== scope && pk && !old.map.has(pk)) continue;
      if (el === scope && !old.map.size) continue;
      const kf = transitionFrames(el.dataset.tr ?? null, true, now);
      if (kf) { el.animate(kf, opts); done.add(el); markDone(el, done); }
      continue;
    }
    const dx = abs ? was.ax - now.ax : was.x - now.x, dy = abs ? was.ay - now.ay : was.y - now.y;
    const from = /** @type {any} */ ({}), to = /** @type {any} */ ({});
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) { from.translate = `${dx}px ${dy}px`; to.translate = "0px 0px"; }
    const cs = getComputedStyle(el);
    // a size change: shapes and colours stretch from the old size; text keeps its glyphs
    const sizeChanged = Math.abs(was.w - now.w) > 0.5 || Math.abs(was.h - now.h) > 0.5;
    if (sizeChanged && now.w > 0 && now.h > 0 && (el.classList.contains("sui-shape") || !el.textContent?.trim() || abs)) {
      from.scale = `${was.w / now.w} ${was.h / now.h}`; to.scale = "1 1";
      el.style.transformOrigin = "0 0";
      if (from.translate) { /* translate is applied before scale: keep top-left anchored */ }
    }
    for (const p of PROPS) if (was.st[p] !== cs[p]) { from[p] = was.st[p]; to[p] = cs[p]; }
    if (Object.keys(from).length) {
      const a = el.animate([from, to], opts);
      done.add(el);
      if (repeating) loops.set(key, { from, to, opts, start: performance.now() - (a.currentTime ? Number(a.currentTime) : 0), sig: sigOf(el) });
    }
    // a trimmed circle (progress ring) sweeps to its new length
    if (was.trim && el.dataset.trim && was.trim !== el.dataset.trim) sweepTrim(el, was.trim, el.dataset.trim, opts, repeating ? loops : null, key);
    // a custom Shape whose numbers changed (Pie(end: 270) → 90) is redrawn in between
    const sv = /** @type {any} */ (el).__shape;
    if (was.shape && sv && was.shape !== sv && was.shape.def === sv.def) morphShape(el, was.shape, sv, opts, redrawShape);
  }
  // views that disappeared: their old element plays the transition out, over the new screen
  const find = (k) => root.querySelector(`[data-p="${CSS.escape(k)}"]`);
  for (const [key, was] of old.map) {
    if (present.has(key) || usedOld.has(key) || find(key)) continue;
    if (was.el.dataset.mg && usedMg.has(was.el.dataset.mg)) continue;
    const parentNow = was.parentKey ? find(was.parentKey) : root;
    if (!parentNow) continue; // its parent left too: the parent's own transition covers it
    if (scope !== root && !scope.contains(parentNow)) continue;
    const kf = transitionFrames(was.tr, false, was);
    if (!kf) continue;
    const ghost = was.el;
    Object.assign(ghost.style, { position: "absolute", left: `${was.ax}px`, top: `${was.ay}px`, width: `${was.w}px`, height: `${was.h}px`, margin: "0", pointerEvents: "none", zIndex: "5" });
    ghost.removeAttribute("data-p");
    ghost.classList.add("sui-ghost");
    for (const d of ghost.querySelectorAll("[data-p]")) d.removeAttribute("data-p");
    root.append(ghost);
    const a = ghost.animate(kf, { ...opts, iterations: 1, fill: "forwards" });
    a.onfinish = () => ghost.remove();
    a.oncancel = () => ghost.remove();
  }
}

function markDone(el, done) { for (const d of el.querySelectorAll("[data-p]")) done.add(d); }

/** A short signature of what an element looks like now (a loop stops when it changes). */
function sigOf(el) {
  const cs = getComputedStyle(el);
  return PROPS.map((p) => cs[p]).join("|") + `|${el.offsetLeft},${el.offsetTop},${el.offsetWidth},${el.offsetHeight}`;
}

/**
 * After a redraw, restarts the repeating animations whose views still look as they did when the loop began.
 * @param {HTMLElement} root
 * @param {Map<string, any>} loops
 */
export function resumeLoops(root, loops) {
  for (const [key, lp] of loops) {
    const el = /** @type {HTMLElement | null} */ (root.querySelector(`[data-p="${CSS.escape(key)}"]`));
    if (!el) { loops.delete(key); continue; }
    if (lp.trim) { if (el.dataset.trim !== lp.toTrim) { loops.delete(key); continue; } sweepTrim(el, lp.fromTrim, lp.toTrim, lp.opts, null, key, performance.now() - lp.start); continue; }
    if (sigOf(el) !== lp.sig) { loops.delete(key); continue; }
    if (lp.from.scale) el.style.transformOrigin = "0 0";
    const a = el.animate([lp.from, lp.to], lp.opts);
    a.currentTime = performance.now() - lp.start;
  }
}

/** conic mask for Circle().trim(from:to:), the same as the renderer draws */
export function trimMask(from, to) {
  return `conic-gradient(from 90deg, transparent ${from * 360}deg, #000 ${from * 360}deg, #000 ${to * 360}deg, transparent ${to * 360}deg)`;
}

/** Interpolates a Circle's trim with the animation's own easing. */
function sweepTrim(el, a, b, opts, loops, key, startAt = 0) {
  const [f0, t0] = a.split(",").map(Number), [f1, t1] = b.split(",").map(Number);
  const clock = el.animate([{}, {}], opts);
  if (startAt) clock.currentTime = startAt;
  if (loops) loops.set(key, { trim: true, fromTrim: a, toTrim: b, opts, start: performance.now() });
  const step = () => {
    while (/** @type {any} */ (el).__next) el = /** @type {any} */ (el).__next; // redrawn: follow the new element
    if (!el.isConnected) { clock.cancel(); return; }
    const p = clock.effect?.getComputedTiming().progress;
    if (p === null || p === undefined) { el.style.mask = el.style.webkitMask = trimMask(f1, t1); return; }
    el.style.mask = el.style.webkitMask = trimMask(f0 + (f1 - f0) * p, t0 + (t1 - t0) * p);
    requestAnimationFrame(step);
  };
  step();
}

/** Redraws a custom Shape with its numeric properties in between the old and new values. */
function morphShape(el, from, to, opts, redraw) {
  const nums = [];
  for (const [k, v] of to.fields) { const o = from.fields.get(k); if (typeof v === "number" && typeof o === "number" && o !== v) nums.push([k, o, v]); else if (typeof v === "bigint" && typeof o === "bigint" && o !== v) nums.push([k, Number(o), Number(v), true]); }
  if (!nums.length) return;
  const clock = el.animate([{}, {}], opts);
  const step = () => {
    while (/** @type {any} */ (el).__next) el = /** @type {any} */ (el).__next; // redrawn: follow the new element
    if (!el.isConnected) { clock.cancel(); return; }
    const p = clock.effect?.getComputedTiming().progress;
    const t = p === null || p === undefined ? 1 : p;
    const mid = { ...to, fields: new Map(to.fields) };
    Object.setPrototypeOf(mid, Object.getPrototypeOf(to));
    for (const [k, a, b, int] of nums) mid.fields.set(k, int ? BigInt(Math.round(a + (b - a) * t)) : a + (b - a) * t);
    redraw(el, mid);
    if (p !== null && p !== undefined) requestAnimationFrame(step);
  };
  step();
}

/**
 * Timing for a SwiftUI Animation value, given as a list of [name, args] from the outermost call in.
 * @param {[string, Map<string, number>][]} chain  e.g. [["easeInOut", {duration:1}], ["repeatForever", {autoreverses: 1}]]
 * @returns {Timing}
 */
/** SwiftUI's spring(response:dampingFraction:) as stiffness and damping, mass 1. */
function fromResponse(response, dampingFraction) {
  const w = (2 * Math.PI) / Math.max(response, 0.01);
  return [w * w, 2 * dampingFraction * w];
}
/** SwiftUI's spring(duration:bounce:): duration is the response; bounce > 0 is under-damped, < 0 over-damped. */
function fromDurationBounce(duration, bounce) {
  const b = Math.max(-1, Math.min(bounce, 0.99));
  return fromResponse(duration, b >= 0 ? 1 - b : 1 / (1 + b));
}

/** @type {Map<string, {easing: string, duration: number}>} */
const springCache = new Map();
/**
 * A damped spring moving from 0 to 1, solved step by step (so under-, critically and over-damped springs all
 * work), and sampled into a CSS linear() easing. Its values may pass 1: the view overshoots and settles back,
 * as on a phone. The duration is the time until it comes to rest.
 * @returns {{easing: string, duration: number}}
 */
export function springTiming(stiffness, damping, mass = 1, initialVelocity = 0) {
  const id = [stiffness, damping, mass, initialVelocity].map((n) => n.toFixed(4)).join();
  const hit = springCache.get(id);
  if (hit) return hit;
  const dt = 1 / 1000;
  let x = 0, v = initialVelocity, time = 0, still = 0, n = 0;
  const xs = [0];
  while (time < 10) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt; x += v * dt; time += dt; n++;
    if (n % 4 === 0) xs.push(x); // a sample every 4ms
    still = Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01 ? still + dt : 0;
    if (still > 0.05) break; // at rest for 50ms
  }
  xs[xs.length - 1] = 1;
  // keep the curve to about 100 stops: enough for a smooth bounce
  const step = Math.max(1, Math.ceil(xs.length / 100));
  const pts = xs.filter((_, i) => i % step === 0 || i === xs.length - 1);
  const out = { easing: `linear(${pts.map((p) => +p.toFixed(4)).join(", ")})`, duration: Math.max(1, time * 1000) };
  if (springCache.size > 100) springCache.clear();
  springCache.set(id, out);
  return out;
}

export function timingOf(chain) {
  const t = { ...DEFAULT_TIMING };
  let speed = 1;
  for (const [name, a] of chain) {
    const dur = a.get("duration");
    switch (name) {
      case "linear": t.easing = "linear"; t.duration = (dur ?? 0.35) * 1000; break;
      case "easeIn": t.easing = "cubic-bezier(.42,0,1,1)"; t.duration = (dur ?? 0.35) * 1000; break;
      case "easeOut": t.easing = "cubic-bezier(0,0,.58,1)"; t.duration = (dur ?? 0.35) * 1000; break;
      case "easeInOut": t.easing = "cubic-bezier(.42,0,.58,1)"; t.duration = (dur ?? 0.35) * 1000; break;
      // springs: SwiftUI's presets and parameters, solved as a real damped spring (see springTiming)
      case "default": case "smooth": case "snappy": case "bouncy": {
        const bounce = { default: 0, smooth: 0, snappy: 0.15, bouncy: 0.3 }[name] + (a.get("extraBounce") ?? 0);
        Object.assign(t, springTiming(...fromDurationBounce(dur ?? 0.5, bounce)));
        break;
      }
      case "spring": case "interactiveSpring": {
        const inter = name === "interactiveSpring";
        let k, c;
        if (a.has("response") || a.has("dampingFraction") || inter) [k, c] = fromResponse(a.get("response") ?? (inter ? 0.15 : 0.55), a.get("dampingFraction") ?? (inter ? 0.86 : 0.825));
        else [k, c] = fromDurationBounce(dur ?? 0.5, a.get("bounce") ?? 0);
        Object.assign(t, springTiming(k, c));
        break;
      }
      case "interpolatingSpring": {
        const m = a.get("mass") ?? 1;
        if (a.has("stiffness")) Object.assign(t, springTiming(a.get("stiffness") ?? 170, a.get("damping") ?? 15, m, a.get("initialVelocity") ?? 0));
        else Object.assign(t, springTiming(...fromDurationBounce(dur ?? 0.5, a.get("bounce") ?? 0)));
        break;
      }
      case "delay": t.delay = (a.get("_0") ?? 0) * 1000; break;
      case "speed": speed = a.get("_0") || 1; break;
      case "repeatForever": t.iterations = Infinity; t.direction = a.get("autoreverses") === 0 ? "normal" : "alternate"; break;
      case "repeatCount": t.iterations = a.get("_0") ?? 1; t.direction = a.get("autoreverses") === 0 ? "normal" : "alternate"; break;
    }
  }
  t.duration /= speed;
  return t;
}

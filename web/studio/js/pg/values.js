// Swift Playground values: the runtime representation of Swift values, control-flow signals and errors.
// Shared by runtime.js. Int is a JS bigint, Double a number, String a string, Bool a boolean.

export const NIL = Object.freeze({ nil: true });
export class SOpt { constructor(v) { this.v = v; } }
export class SArray { constructor(items = []) { this.items = items; /** Data: bytes as Ints */ this.isData = false; } }
export class SDict { constructor() { this.map = new Map(); } }
export class SSet { constructor() { this.map = new Map(); } }
export class STuple { constructor(items, labels = null) { this.items = items; this.labels = labels; } }
export class SRange { constructor(lo, hi, closed) { this.lo = lo; this.hi = hi; this.closed = closed; } }
export class SStruct { constructor(def, fields = new Map()) { this.def = def; this.fields = fields; } }
let objIds = 0;
export class SObject { constructor(def) { this.def = def; this.fields = new Map(); this.oid = ++objIds; } }
export class SEnum { constructor(def, name, vals = null) { this.def = def; this.name = name; this.vals = vals; } }
/** A Swift function or closure. Fields are set from `o`; the ones read outside the constructor are declared here. */
export class SFunc {
  constructor(o) {
    /** @type {string} */ this.name = "";
    /** @type {string | undefined} "closure" for closures */ this.kind = undefined;
    /** @type {any[]} */ this.params = [];
    /** @type {any} */ this.body = undefined;
    /** @type {any} */ this.ret = undefined;
    /** @type {any} */ this.env = undefined;
    /** @type {any} */ this.def = undefined;
    /** @type {any} */ this.node = undefined;
    /** @type {any} the instance a method was read from */ this.boundSelf = undefined;
    Object.assign(this, o);
  }
}
export class SBuiltin { constructor(name, fn) { this.name = name; this.fn = fn; } }
export class SBound { constructor(self, fn, name) { this.self = self; this.fn = fn; this.name = name; } }
export class SType { constructor(def, name) { this.def = def; this.name = name ?? def?.name; } }
export class SCaseCtor { constructor(def, c) { this.def = def; this.c = c; } }
export class SRef { constructor(get, set, node) { this.get = get; this.set = set; this.node = node; } }
export class SStrIndex { constructor(i) { this.i = i; } }
export class SCharSet { constructor(name) { this.name = name; } }
export class SLazy { constructor(e, env) { this.e = e; this.env = env; } }
export const UNINIT = Symbol("uninitialized");

// control flow signals
export const BREAK = { signal: "break" }, CONTINUE = { signal: "continue" }, FALLTHROUGH = { signal: "fallthrough" }, NILCHAIN = { signal: "nilchain" };
export class Return { constructor(v, node = undefined) { this.v = v; /** @type {any} */ this.node = node; } }
export class Thrown { constructor(v, node) { this.v = v; this.node = node; } }
export class SwiftError extends Error {
  constructor(message, node, kind = "compile") { super(message); this.line = node?.line ?? 0; this.col = node?.col ?? 0; this.kind = kind; }
}

export const INT_MAX = 2n ** 63n - 1n, INT_MIN = -(2n ** 63n);
export const segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter() : null;
export function chars(s) {
  if (/^[\x00-\x7f]*$/.test(s)) return s.includes("\r\n") ? s.replace(/\r\n/g, "\u0000").split("").map((c) => (c === "\u0000" ? "\r\n" : c)) : s.split("");
  return segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : Array.from(s);
}

// SwiftUI values (only made when the runtime runs with a `ui` host, see swiftui/host.js)
/** @State storage or a Binding: reads and writes go through get/set. */
export class SBox { constructor(get, set, tag = "") { this.get = get; this.set = set; this.tag = tag; } }
/** A view: Text("a"), VStack { … }, a user View struct is an SStruct. `mods` are the modifiers in order. */
export class SView { constructor(kind, args = [], mods = []) { this.kind = kind; this.args = args; this.mods = mods; /** @type {any[] | undefined} */ this.items = undefined; } }
/** A SwiftUI constant: .title, Color.blue, .system(size: 20), .degrees(45). */
export class SSym {
  constructor(path, args = null) {
    this.path = path; this.args = args;
    /** @type {SSym | undefined} the value a member was read from */ this.base = undefined;
    /** @type {number | undefined} a Date's time */ this.t = undefined;
    /** @type {number | undefined} */ this.w = undefined;
    /** @type {number | undefined} */ this.h = undefined;
    /** @type {number | undefined} a CGRect origin (with w and h) */ this.x = undefined;
    /** @type {number | undefined} */ this.y = undefined;
    /** @type {any[][] | undefined} a Path's drawing commands */ this.cmds = undefined;
    /** @type {any} a Canvas GraphicsContext's 2D context */ this.gx = undefined;
    /** @type {number | undefined} a GeometryProxy's top safe-area inset */ this.top = undefined;
  }
}
export const isUI = (v) => v instanceof SView || v instanceof SSym || v instanceof SBox;

// Swift Playground, part 2: a tree-walking interpreter for the subset parse.js reads.
//
// Values follow Swift's rules where a learner would notice: Int and Double are different types
// (integer literals adapt, variables don't), Int overflow and out-of-range indexes stop the program,
// arrays/dictionaries/structs are copied on assignment while class instances are shared, optionals must
// be unwrapped, and `let` can't change. Type errors that Swift reports before running are reported here
// when the line runs, with Swift's wording.
import { parse, SwiftSyntaxError } from "./parse.js";
import { NIL, SOpt, SArray, SDict, SSet, STuple, SRange, SStruct, SObject, SEnum, SFunc, SBuiltin, SBound, SType, SCaseCtor, SRef, SStrIndex, SCharSet, SLazy, UNINIT, BREAK, CONTINUE, FALLTHROUGH, NILCHAIN, Return, Thrown, SwiftError, INT_MAX, INT_MIN, segmenter, chars, SBox, SView, SSym, isUI } from "./values.js";
export { NIL, SwiftError } from "./values.js";

// ---------------------------------------------------------------- values


const PRELUDE = `
enum Result<Success, Failure> {
    case success(Success)
    case failure(Failure)
    func get() throws -> Success {
        switch self {
        case .success(let v): return v
        case .failure(let e): throw e
        }
    }
}
protocol EnvironmentKey {}
struct EnvironmentValues {}
enum OutputFormatting { case prettyPrinted, sortedKeys, withoutEscapingSlashes }
enum StringEncoding { case utf8, ascii, unicode }
enum FloatingPointRoundingRule { case up, down, toNearestOrAwayFromZero, toNearestOrEven, towardZero, awayFromZero }
enum ComparisonResult { case orderedAscending, orderedSame, orderedDescending }
`;
let preludeAst = null;

// ---------------------------------------------------------------- entry point

/**
 * Runs a Swift playground.
 * @returns {{ output: {line:number,text:string}[], results: [number, string, number][], error: null|{message,line,col,kind}, warnings: {message,line,col}[], ms: number }}
 */
export function runSwift(src, { maxSteps = 20_000_000, timeLimit = 4000, now = () => Date.now(), ui = null } = {}) {
  let t0 = now();
  const output = [];
  const results = new Map(); // line → { n, text }
  const warnings = [];
  let steps = 0, depth = 0;
  let foundation = false; // set by import Foundation: some String methods and the C math functions need it, as in Swift
  const FOUNDATION_MEMBERS = new Set(["components", "trimmingCharacters", "replacingOccurrences", "capitalized", "padding", "localizedCaseInsensitiveContains", "localizedStandardContains"]);
  const FOUNDATION_GLOBALS = new Set(["sqrt", "pow", "floor", "ceil", "round", "sin", "cos", "tan", "atan2", "log", "log10", "log2", "exp", "hypot", "fabs"]);
  const needFoundation = (what, node, kind) => { if (!foundation) fail(kind === "member" ? `Value of type 'String' has no member '${what}' (it's part of Foundation: add 'import Foundation' at the top)` : `Cannot find '${what}' in scope (it's part of Foundation: add 'import Foundation' at the top)`, node); };
  const varDecls = new Map(); // decl node → { mutated, name }

  const fail = (message, node, kind = "compile") => { throw new SwiftError(message, node, kind); };
  const fatal = (message, node) => fail(message, node, "runtime");

  function tick(node) {
    if (++steps % 4096 === 0) {
      if (now() - t0 > timeLimit) fatal(`Stopped after ${timeLimit / 1000} seconds. Is there an infinite loop?`, node);
      if (steps > maxSteps) fatal("Stopped: too many steps. Is there an infinite loop?", node);
    }
  }
  function record(line, v, text, sameRun = false) {
    if (!line) return;
    const r = results.get(line) ?? { n: 0, text: "" };
    if (sameRun && r.n) { r.text += ", " + (text ?? describe(v, true, 60)); results.set(line, r); return; }
    r.n++;
    r.text = text ?? describe(v, true, 120);
    results.set(line, r);
  }

  // ------------------------------------------------ environments

  class Env {
    constructor(parent, o = {}) {
      /** @type {Env | null} */ this.parent = parent;
      /** @type {Map<string, any>} */ this.vars = new Map();
      /** @type {any} the instance inside a method or init */ this.self = undefined;
      /** @type {boolean} */ this.selfMutable = false;
      /** @type {any} */ this.method = undefined;
      /** @type {boolean} */ this.inInit = false;
      /** @type {any} the function this scope belongs to */ this.fn = undefined;
      /** @type {any[] | undefined} views collected by a SwiftUI result builder */ this.builder = undefined;
      /** @type {any} */ this.onSelf = undefined;
      Object.assign(this, o);
    }
    define(name, b, node) {
      if (this.vars.has(name) && name !== "_") fail(`Invalid redeclaration of '${name}'`, node);
      this.vars.set(name, b);
      return b;
    }
  }
  const globalEnv = new Env(null);

  function selfEnv(env) { for (let e = env; e; e = e.parent) if (e.self !== undefined) return e; return null; }
  function typeEnvDef(env) { for (let e = env; e; e = e.parent) if (e.typeDef) return e.typeDef; return null; }

  function lookup(name, env, node) {
    if (ui && name[0] === "$" && !/^\$\d+$/.test(name)) return projected(name.slice(1), env, node);
    for (let e = env; e; e = e.parent) {
      const b = e.vars.get(name);
      if (b) return readBinding(b, name, node);
      if (e.self !== undefined && e.self !== null && hasMember(e.self, name)) return getMember(e.self, name, node);
    }
    if (name === "Self") { const d = typeEnvDef(env); if (d) return new SType(d); }
    if (!BUILTIN_TYPES.has(name) && !(name in GLOBALS)) {
      const se = selfEnv(env); // implicit self property of a built-in type in an extension: `count`, `isEmpty`
      if (se && ui && isUI(se.self) && /^[a-z]/.test(name)) return getMember(se.self, name, node); // opacity(0.5) in extension Color
      if (se && builtinKind(se.self)) { let v = NOT_FOUND; try { v = getMember(se.self, name, node); } catch { /* not a member */ } if (v !== NOT_FOUND) return v; }
    }
    if (BUILTIN_TYPES.has(name)) return new SType(null, name);
    if (name in GLOBALS) { if (FOUNDATION_GLOBALS.has(name)) needFoundation(name, node, "global"); return GLOBALS[name]; }
    if (name[0] === "$" && !/^\$\d+$/.test(name)) { const se = selfEnv(env); if (se && wrapperOf(se.self, "_" + name.slice(1))) return wrapperProjection(wrapperOf(se.self, "_" + name.slice(1)), name.slice(1), node); } // $points: a property wrapper's projectedValue
    if (/^\$\d+$/.test(name)) fail(`Anonymous closure argument '${name}' isn't available here`, node);
    if (ui) {
      for (let e = env; e; e = e.parent) { const pb = e.vars.get("$" + name); if (pb && pb.v instanceof SBox) return pb.v.get(); }
      const g = ui.global(name, node); if (g !== undefined) return g;
    }
    fail(`Cannot find '${name}' in scope`, node);
  }
  // `$name`: the Binding behind an @State / @Binding property (or an @Bindable object)
  function projected(name, env, node) {
    for (let e = env; e; e = e.parent) {
      const b = e.vars.get(name);
      const pb = e.vars.get("$" + name);
      if (pb && pb.v instanceof SBox) return pb.v;
      if (b) { const v = b.ref ? b.ref.get() : b.v; if (v instanceof SBox) return v; if (v instanceof SObject) return ui.objectBox(v); fail(`'$${name}' needs '${name}' to be @State, @Binding or @Bindable`, node); }
      const self = e.self;
      if ((self instanceof SStruct || self instanceof SObject) && self.fields.has(name)) {
        const raw = self.fields.get(name);
        if (raw instanceof SBox && /** @type {any} */ (raw).wrapper) return wrapperProjection(/** @type {any} */ (raw).wrapper, name, node);
        if (raw instanceof SBox) return raw;
        if (raw instanceof SObject) return ui.objectBox(raw);
        fail(`Cannot find '$${name}' in scope: mark '${name}' with @State (or @Binding) to get a binding`, node);
      }
    }
    fail(`Cannot find '$${name}' in scope`, node);
  }
  function findBinding(name, env) {
    for (let e = env; e; e = e.parent) {
      const b = e.vars.get(name);
      if (b) return { b, env: e };
      if (e.self !== undefined && e.self !== null && hasMember(e.self, name)) return { member: true, env: e };
    }
    return null;
  }
  function readBinding(b, name, node) {
    if (b.ref) return b.ref.get();
    if (b.computed) return callFunction(b.computed.get, [], node, undefined);
    if (b.lazyInit) { b.v = copyVal(evalExpr(b.lazyInit.e, b.lazyInit.env)); b.v = coerce(b.v, b.type, b.lazyInit.e); delete b.lazyInit; }
    if (b.v === UNINIT) fail(`${b.isLet ? "Constant" : "Variable"} '${name}' used before being initialized`, node);
    return b.v;
  }

  // ------------------------------------------------ copying, types, description

  function copyVal(v) {
    if (v === null || typeof v !== "object") return v;
    if (v instanceof SArray) { const c = new SArray(v.items.map(copyVal)); if (/** @type {any} */ (v).isData) /** @type {any} */ (c).isData = true; return c; }
    if (v instanceof SDict) { const d = new SDict(); for (const [k, e] of v.map) d.map.set(k, [e[0], copyVal(e[1])]); return d; }
    if (v instanceof SSet) { const d = new SSet(); for (const [k, e] of v.map) d.map.set(k, e); return d; }
    if (v instanceof SBox && /** @type {any} */ (v).wrapper) return /** @type {any} */ (v).mk(copyVal(/** @type {any} */ (v).wrapper));
    if (v instanceof SStruct) { const f = new Map(); for (const [k, x] of v.fields) f.set(k, copyVal(x)); return new SStruct(v.def, f); }
    if (v instanceof SEnum) return new SEnum(v.def, v.name, v.vals ? copyVal(v.vals) : null);
    if (v instanceof STuple) return new STuple(v.items.map(copyVal), v.labels);
    if (v instanceof SOpt) return new SOpt(copyVal(v.v));
    return v;
  }

  function typeDesc(v) {
    if (v === undefined) return "()";
    switch (typeof v) {
      case "bigint": return "Int";
      case "number": return "Double";
      case "string": return "String";
      case "boolean": return "Bool";
    }
    if (v === NIL) return "Optional<Any>";
    if (v instanceof SOpt) return typeDesc(v.v) + "?";
    if (v instanceof SArray && v.isData) return "Data";
    if (v instanceof SArray) return `[${v.items.length ? typeDesc(v.items[0]) : "Any"}]`;
    if (v instanceof SDict) { const e = v.map.values().next().value; return e ? `[${typeDesc(e[0])}: ${typeDesc(e[1])}]` : "[AnyHashable: Any]"; }
    if (v instanceof SSet) { const e = v.map.values().next().value; return `Set<${e !== undefined ? typeDesc(e) : "AnyHashable"}>`; }
    if (v instanceof STuple) return `(${v.items.map((x, i) => (v.labels?.[i] ? v.labels[i] + ": " : "") + typeDesc(x)).join(", ")})`;
    if (v instanceof SRange) return `${v.closed ? "ClosedRange" : "Range"}<${typeDesc(v.lo ?? v.hi)}>`;
    if ((v instanceof SStruct || v instanceof SObject) && v.def.generics?.length) {
      // Box<T>: read T from a stored property declared with that type (Box(v: 1) is Box<Int>)
      const args = v.def.generics.map((g) => {
        for (const s of v.def.stored) {
          if (s.type?.k === "name" && s.type.name === g && v.fields.has(s.name)) return typeDesc(v.fields.get(s.name));
          if (s.type?.k === "arr" && s.type.of?.name === g && v.fields.get(s.name)?.items?.length) return typeDesc(v.fields.get(s.name).items[0]);
        }
        return g;
      });
      return `${v.def.name}<${args.join(", ")}>`;
    }
    if (v instanceof SStruct || v instanceof SObject || v instanceof SEnum) return v.def.name;
    if (v instanceof SFunc || v instanceof SBuiltin || v instanceof SBound || v instanceof SCaseCtor) return "function";
    if (v instanceof SType) return `${v.name}.Type`;
    if (v instanceof SStrIndex) return "String.Index";
    return "Any";
  }
  function typeStr(t) {
    if (!t) return "Any";
    switch (t.k) {
      case "opt": return typeStr(t.of) + "?";
      case "arr": return `[${typeStr(t.of)}]`;
      case "dict": return `[${typeStr(t.key)}: ${typeStr(t.val)}]`;
      case "tuple": return `(${t.items.map(typeStr).join(", ")})`;
      case "fn": return `(${t.params.map(typeStr).join(", ")}) -> ${typeStr(t.ret)}`;
      case "name": return t.name + (t.args?.length ? `<${t.args.map(typeStr).join(", ")}>` : "");
    }
    return "Any";
  }

  function fmtDouble(x) {
    if (Number.isNaN(x)) return "nan";
    if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
    if (Object.is(x, -0)) return "-0.0";
    const a = Math.abs(x);
    if (a !== 0 && (a < 1e-4 || a >= 2 ** 53)) return x.toExponential().replace(/e([+-])(\d)$/, "e$10$2");
    const s = String(x);
    return /[.e]/.test(s) ? s : s + ".0";
  }
  function quote(s) { return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/\r/g, "\\r") + '"'; }

  function describe(v, debug = false, budget = 100000) {
    let out = "";
    const put = (s) => { out += s; return out.length < budget; };
    (function d(v, debug) {
      if (out.length >= budget) return;
      if (v === undefined) return put("()");
      if (v instanceof SView) return put(`${v.kind}(…)`);
      if (v instanceof SArray && v.isData) return put(`${v.items.length} bytes`);
      if (v instanceof SSym) return put("." + v.path.join("."));
      if (v instanceof SBox) return d(v.get(), debug);
      switch (typeof v) {
        case "bigint": return put(v.toString());
        case "number": return put(fmtDouble(v));
        case "string": return put(debug ? quote(v) : v);
        case "boolean": return put(String(v));
      }
      if (v === NIL) return put("nil");
      if (v === UNINIT) return put("<uninitialized>");
      if (v instanceof SLazy) return put("nil");
      if (v instanceof SOpt) { put("Optional("); d(v.v, true); return put(")"); }
      if (v instanceof SArray) { put("["); v.items.forEach((x, i) => { if (i) put(", "); d(x, true); }); return put("]"); }
      if (v instanceof SSet) { put("["); let i = 0; for (const x of v.map.values()) { if (i++) put(", "); d(x, true); } return put("]"); }
      if (v instanceof SDict) {
        if (!v.map.size) return put("[:]");
        put("["); let i = 0;
        for (const [k, x] of v.map.values()) { if (i++) put(", "); d(k, true); put(": "); d(x, true); }
        return put("]");
      }
      if (v instanceof STuple) { put("("); v.items.forEach((x, i) => { if (i) put(", "); if (v.labels?.[i]) put(v.labels[i] + ": "); d(x, true); }); return put(")"); }
      if (v instanceof SRange) { d(v.lo, false); put(v.closed ? "..." : "..<"); return d(v.hi, false); }
      if (v instanceof SStruct || v instanceof SObject || v instanceof SEnum) {
        const custom = findComputed(v.def, "description");
        if (custom && (!debug || !findComputed(v.def, "debugDescription"))) return put(String(callFunction(custom, [], null, v)));
        if (v instanceof SEnum) {
          put(v.name);
          if (v.vals) { put("("); v.vals.items.forEach((x, i) => { if (i) put(", "); if (v.vals.labels?.[i]) put(v.vals.labels[i] + ": "); d(x, true); }); put(")"); }
          return true;
        }
        if (v instanceof SObject) return put(v.def.name);
        put(v.def.name + "(");
        let i = 0;
        for (const [k, x] of v.fields) { if (i++) put(", "); put(k + ": "); d(x, true); }
        return put(")");
      }
      if (v instanceof SType) return put(v.name);
      if (v instanceof SStrIndex) return put(`Index(offset: ${v.i})`);
      if (v instanceof SCharSet) return put("CharacterSet");
      return put("(Function)");
    })(v, debug);
    return out.length > budget ? out.slice(0, budget) + "…" : out;
  }

  // ------------------------------------------------ type checking helpers

  const PRIM = { Int: "bigint", Int64: "bigint", Int32: "bigint", Int16: "bigint", Int8: "bigint", UInt: "bigint", UInt8: "bigint", UInt32: "bigint", UInt64: "bigint",
    Double: "number", Float: "number", CGFloat: "number", Float64: "number", Float32: "number", String: "string", Character: "string", Substring: "string", Bool: "boolean" };
  const isLit = (e) => !!e && ((e.k === "num" && e.int) || ((e.k === "un" || e.k === "paren") && isLit(e.e)) ||
    (e.k === "bin" && "+-*/%".includes(e.op) && isLit(e.l) && isLit(e.r)) || (e.k === "tern" && isLit(e.a) && isLit(e.b)));
  const isFloatLitExpr = (e) => !!e && (e.k === "num" || ((e.k === "un" || e.k === "paren") && isFloatLitExpr(e.e)) || (e.k === "bin" && isFloatLitExpr(e.l) && isFloatLitExpr(e.r)));

  function coerce(v, t, node, ctx = "specified type") {
    if (!t || v === undefined || v === UNINIT) return v;
    if (ui && (isUI(v) || (t.k === "name" && !PRIM[t.name] && !typeDefs.has(t.name) && !BUILTIN_TYPES.has(t.name)))) return v; // SwiftUI types aren't checked
    if (t.inout) t = { ...t, inout: false };
    switch (t.k) {
      case "opt":
        if (v === NIL) return NIL;
        if (v instanceof SOpt) return new SOpt(coerce(v.v, t.of, null, ctx));
        return new SOpt(coerce(v, t.of, node, ctx));
      case "arr":
        if (v instanceof SArray) {
          if (t.of.k === "name" && PRIM[t.of.name] || t.of.k === "opt" || t.of.k === "tuple") v.items = v.items.map((x, i) => coerce(x, t.of, node?.k === "arr" ? node.items[i] : null, ctx));
          return v;
        }
        break;
      case "dict":
        if (v instanceof SDict) { for (const e of v.map.values()) e[1] = coerce(e[1], t.val, null, ctx); return v; }
        break;
      case "tuple":
        if (v instanceof STuple && v.items.length === t.items.length) {
          const items = v.items.map((x, i) => coerce(x, t.items[i], node?.k === "tuple" ? node.items[i].e : null, ctx));
          return new STuple(items, t.labels?.some(Boolean) ? t.labels : v.labels);
        }
        break;
      case "name": {
        const want = PRIM[t.name];
        if (want) {
          if (v === NIL) fail(`'nil' cannot be ${ctx === "return type" ? "returned as" : "assigned to"} type '${t.name}'`, node);
          if (v instanceof SOpt) fail(`Value of optional type '${typeDesc(v)}' must be unwrapped to a value of type '${t.name}'`, node);
          if (typeof v === want) {
            if (t.name === "Character" && node?.k === "str" && chars(v).length !== 1) fail(`Cannot convert value of type 'String' to ${ctx} 'Character'`, node);
            return v;
          }
          if (want === "number" && typeof v === "bigint" && (!node || isLit(node))) return Number(v);
          break;
        }
        if (t.name === "Set") { if (v instanceof SArray) return setFrom(v.items); return v; }
        if (t.name === "Any" || t.name === "AnyObject") return v;
        const def = typeDefs.get(t.name);
        if (def && def.kind !== "protocol" && (v instanceof SOpt || v === NIL)) fail(v === NIL ? `'nil' cannot be assigned to type '${t.name}'` : `Value of optional type '${typeDesc(v)}' must be unwrapped to a value of type '${t.name}'`, node);
        return v;
      }
      default: return v;
    }
    fail(`Cannot convert value of type '${typeDesc(v)}' to ${ctx} '${typeStr(t)}'`, node);
  }

  function inferType(v) {
    if (typeof v === "bigint") return { k: "name", name: "Int" };
    if (typeof v === "number") return { k: "name", name: "Double" };
    if (typeof v === "string") return { k: "name", name: "String" };
    if (typeof v === "boolean") return { k: "name", name: "Bool" };
    if (v instanceof SOpt) return { k: "opt", of: inferType(v.v) };
    return null;
  }

  // ------------------------------------------------ user types

  const typeDefs = new Map(); // name → def (latest declared; nested types too)
  const uiExt = new Map(); // SwiftUI types extended by the app: "Color" | "Font" | … → def-like (statics, inits)
  const builtinExt = new Map(); // "Int" | "Double" | "String" | "Array" | ... → def-like

  function newDef(kind, name, env) {
    return { kind, name, env, stored: [], computed: new Map(), methods: new Map(), statics: new Map(), staticMethods: new Map(),
      inits: [], bodyInits: 0, cases: new Map(), caseList: [], rawType: null, superDef: null, protocols: [], requirements: [],
      access: new Map(), generics: [] };
  }
  function addMethod(map, f) { if (!map.has(f.name)) map.set(f.name, []); map.get(f.name).push(f); }

  function declareType(node, env) {
    const def = newDef(node.k, node.name, null);
    def.env = new Env(env, { typeDef: def });
    def.node = node;
    def.generics = node.generics ?? [];
    typeDefs.set(node.name, def);
    env.define(node.name, { v: new SType(def), isLet: true }, node);
    for (const name of node.inherits) {
      const sup = typeDefs.get(name);
      if (node.k === "class" && sup?.kind === "class" && !def.superDef) {
        if (sup.node?.mods?.includes("final")) fail(`Inheritance from a final class '${sup.name}'`, node);
        def.superDef = sup;
      }
      else if (node.k === "enum" && ["Int", "String", "Double", "Character", "Float", "UInt8"].includes(name)) def.rawType = name;
      else def.protocols.push(name);
    }
    if (node.k === "protocol") {
      for (const m of node.members) {
        if (m.k === "func") def.requirements.push({ name: m.name, kind: "method" });
        else if (m.k === "decl") def.requirements.push({ name: m.pattern.name, kind: "property" });
        else if (m.k === "init") def.requirements.push({ name: "init", kind: "init" });
      }
      def.protocols = node.inherits.slice();
      return def;
    }
    addMembers(def, node.members, false);
    if (node.k === "class") checkClass(def, node);
    if (node.k === "enum") {
      let next = 0n;
      const seenRaw = new Map();
      for (const c of def.caseList) {
        if (def.rawType) {
          if (c.rawNode) c.raw = evalExpr(c.rawNode, def.env);
          else if (def.rawType === "String") c.raw = c.name;
          else if (def.rawType === "Int") c.raw = next;
          else fail(`Enum case '${c.name}' needs an explicit raw value`, c.node);
          if (def.rawType === "Double" && typeof c.raw === "bigint") c.raw = Number(c.raw);
          if (typeof c.raw === "bigint") next = c.raw + 1n;
          const rk = typeof c.raw + ":" + String(c.raw);
          if (seenRaw.has(rk)) fail(`Raw value for enum case '${c.name}' is not unique (case '${seenRaw.get(rk)}' already uses ${describe(c.raw, true)})`, c.node);
          seenRaw.set(rk, c.name);
        }
      }
    }
    return def;
  }

  // Compile-time rules for classes that the interpreter would otherwise let through.
  function checkClass(def, node) {
    const sup = def.superDef;
    for (const m of node.members) {
      if (m.k !== "func" || m.static) continue;
      const over = m.mods?.includes("override");
      const inherited = sup && findMethods(sup, m.name);
      if (inherited && !over) fail(`Overriding declaration requires an 'override' keyword ('${m.name}' is already defined in '${sup.name}')`, m);
      if (!inherited && over) fail(`Method '${m.name}' does not override any method from its superclass`, m);
      if (inherited && inherited.some((f) => f.node?.mods?.includes("final"))) fail(`Instance method '${m.name}' overrides a 'final' instance method`, m);
    }
    for (const m of node.members) {
      if (m.k !== "decl" || m.static || m.get || m.init || m.lazy) continue;
      const optVar = !m.isLet && m.type?.k === "opt";
      if (!optVar && def.bodyInits === 0) fail(`Class '${def.name}' has no initializers: stored property '${m.pattern.name}' has no default value, so write an init`, node);
    }
  }

  function addMembers(def, members, fromExt) {
    for (const m of members) {
      if (m.mods && (m.k === "decl" || m.k === "func")) {
        const name = m.k === "func" ? m.name : m.pattern?.name;
        const priv = m.mods.includes("private") || m.mods.includes("fileprivate");
        const privSet = m.mods.includes("private(set)") || m.mods.includes("fileprivate(set)");
        if (name && (priv || privSet)) def.access.set(name, { priv, privSet, kind: m.mods.includes("fileprivate") ? "fileprivate" : "private" });
      }
      switch (m.k) {
        case "deinit": def.deinit = mkFunc({ name: "deinit", params: [], body: m.body }, def.env, def, { mutating: true }); break;
        case "decl": {
          const name = m.pattern.name;
          if (!name) fail("Tuple patterns aren't supported for properties", m);
          if (!fromExt && !m.static && (def.stored.some((s) => s.name === name) || def.computed.has(name))) fail(`Invalid redeclaration of '${name}'`, m);
          if (m.lazy && m.isLet) fail("'lazy' cannot be used on a let; use 'lazy var'", m);
          if (m.static) {
            if (m.get) def.statics.set(name, { computed: { get: mkFunc({ name, params: [], body: m.get, ret: m.type }, def.env, def, { isStatic: true }) }, isLet: true });
            else def.statics.set(name, { v: UNINIT, lazyInit: m.init ? { e: m.init, env: new Env(def.env, { self: new SType(def) }) } : null /* other statics are in scope, as in Swift */, isLet: m.isLet, type: m.type });
          } else if (m.get) {
            const getter = mkFunc({ name, params: [], body: m.get, ret: m.type }, def.env, def);
            const setter = m.set ? mkFunc({ name, params: [{ label: null, name: m.set.param, type: m.type }], body: m.set.body }, def.env, def, { mutating: true }) : null;
            def.computed.set(name, { get: getter, set: setter });
          } else {
            if (def.kind === "enum") fail("Enums must not contain stored properties", m);
            if (fromExt) fail("Extensions must not contain stored properties", m);
            def.stored.push({ name, isLet: m.isLet, type: m.type, init: m.init, lazy: m.lazy, node: m,
              willSet: m.willSet, didSet: m.didSet, optional: m.type?.k === "opt" });
          }
          break;
        }
        case "func": {
          const f = mkFunc(m, def.env, def, { mutating: m.mutating || def.kind === "class", isStatic: m.static, declMutating: m.mutating });
          addMethod(m.static ? def.staticMethods : def.methods, f);
          break;
        }
        case "init": {
          if (!m.body) break;
          def.inits.push(mkFunc({ ...m, name: "init" }, def.env, def, { mutating: true, isInit: true }));
          if (!fromExt) def.bodyInits++;
          break;
        }
        case "enumcase":
          for (const c of m.cases) {
            const info = { name: c.name, assoc: c.assoc, rawNode: c.raw, index: def.caseList.length, node: c };
            def.cases.set(c.name, info);
            def.caseList.push(info);
          }
          break;
        case "struct": case "class": case "enum": case "protocol": {
          const inner = declareType(m, def.env);
          def.statics.set(m.name, { v: new SType(inner), isLet: true });
          break;
        }
        case "typealias": break;
        case "extension": fail("Extensions must be declared at file scope", m);
        default: fail("This kind of statement isn't allowed in a type declaration", m);
      }
    }
  }

  function applyExtension(node, env) {
    const builtinName = { Int: "Int", Double: "Double", Float: "Double", CGFloat: "Double", String: "String", Character: "String", Substring: "String",
      Array: "Array", Collection: "Array", Sequence: "Array", Dictionary: "Dictionary", Set: "Set", Bool: "Bool",
      BinaryInteger: "Int", Numeric: "Int", BinaryFloatingPoint: "Double", FloatingPoint: "Double", StringProtocol: "String" }[node.name];
    let def = typeDefs.get(node.name);
    if (!def && builtinName) {
      def = builtinExt.get(builtinName);
      if (!def) { def = newDef("builtin", builtinName, null); def.env = new Env(env, { typeDef: def }); builtinExt.set(builtinName, def); }
    }
    // SwiftUI: `extension View { func card() -> some View { … } }` adds a modifier to every view
    if (!def && ui && (node.name === "View" || node.name === "Shape")) {
      def = builtinExt.get("View");
      if (!def) { def = newDef("builtin", "View", null); def.env = new Env(env, { typeDef: def }); builtinExt.set("View", def); }
    }
    // SwiftUI types: `extension Color { static let brand = …; init(hex:) { … } }` (ShapeStyle where Self == Color is Color)
    if (!def && ui && /^[A-Z]/.test(node.name) && ui.global(node.name, node) !== undefined) {
      const name = node.name === "ShapeStyle" ? "Color" : node.name;
      def = uiExt.get(name);
      if (!def) { def = newDef("builtin", name, null); def.env = new Env(env, { typeDef: def }); uiExt.set(name, def); }
    }
    if (!def) fail(`Cannot find type '${node.name}' in scope`, node);
    if (def.kind === "protocol") {
      // default implementations
      def.defaults ??= newDef("protocol-ext", def.name, null);
      def.defaults.env = new Env(env, { typeDef: def });
      addMembers(def.defaults, node.members, true);
      return;
    }
    // members written in the extension see the scope the extension is written in (an app type extending a prelude type like EnvironmentValues)
    const saved = def.env;
    def.env = new Env(env, { typeDef: def });
    addMembers(def, node.members, true);
    def.env = saved;
    for (const p of node.inherits) if (!def.protocols.includes(p)) def.protocols.push(p);
  }

  function checkConformance(def) {
    if (def.kind === "protocol" || def.kind === "builtin") return;
    const seen = new Set();
    const walk = (names) => {
      for (const p of names) {
        if (seen.has(p)) continue;
        seen.add(p);
        const pd = typeDefs.get(p);
        if (!pd || pd.kind !== "protocol") continue;
        for (const r of pd.requirements) {
          if (r.kind === "init") continue;
          const has = r.kind === "method" ? !!findMethods(def, r.name) : (hasStored(def, r.name) || !!findComputed(def, r.name));
          if (!has) fail(`Type '${def.name}' does not conform to protocol '${p}': missing '${r.name}'`, def.node);
        }
        walk(pd.protocols);
      }
    };
    walk(allProtocols(def));
  }
  function allProtocols(def) {
    const out = [];
    for (let d = def; d; d = d.superDef) out.push(...d.protocols);
    return out;
  }
  function conformsTo(def, name) {
    const seen = new Set();
    const walk = (names) => names.some((p) => {
      if (p === name) return true;
      if (seen.has(p)) return false;
      seen.add(p);
      return walk(typeDefs.get(p)?.protocols ?? []);
    });
    return walk(allProtocols(def));
  }
  function hasStored(def, name) { for (let d = def; d; d = d.superDef) if (d.stored.some((s) => s.name === name)) return true; return false; }
  function protocolRequires(pd, name, seen = new Set()) {
    if (seen.has(pd)) return false;
    seen.add(pd);
    if (pd.requirements.some((r) => r.name === name)) return true;
    return pd.protocols.some((p) => { const d = typeDefs.get(p); return d?.kind === "protocol" && protocolRequires(d, name, seen); });
  }
  function protocolDefaults(def) {
    const out = [];
    const seen = new Set();
    const walk = (names) => { for (const p of names) { if (seen.has(p)) continue; seen.add(p); const pd = typeDefs.get(p); if (pd?.defaults) out.push(pd.defaults); if (pd) walk(pd.protocols); } };
    walk(allProtocols(def));
    return out;
  }
  function findComputed(def, name) {
    for (let d = def; d; d = d.superDef) { const c = d.computed.get(name); if (c) return c.get ?? c; }
    for (const pd of protocolDefaults(def)) { const c = pd.computed.get(name); if (c) return c.get; }
    return null;
  }
  function findComputedEntry(def, name) {
    for (let d = def; d; d = d.superDef) { const c = d.computed.get(name); if (c) return c; }
    for (const pd of protocolDefaults(def)) { const c = pd.computed.get(name); if (c) return c; }
    return null;
  }
  function findMethods(def, name, isStatic = false) {
    for (let d = def; d; d = d.superDef) { const m = (isStatic ? d.staticMethods : d.methods).get(name); if (m) return m; }
    for (const pd of protocolDefaults(def)) { const m = (isStatic ? pd.staticMethods : pd.methods).get(name); if (m) return m; }
    return null;
  }
  function findStatic(def, name) {
    for (let d = def; d; d = d.superDef) { const s = d.statics.get(name); if (s) return s; }
    for (const pd of protocolDefaults(def)) { const s = pd.statics.get(name); if (s) return s; }
    return null;
  }

  function mkFunc(node, env, def = null, o = {}) {
    return new SFunc({ name: node.name, params: node.params ?? [], body: node.body, ret: node.ret, env, def, node, failable: node.failable, ...o });
  }

  // ------------------------------------------------ members

  /** `_name` on a value whose `name` is a wrapped property: the wrapper */
  function wrapperOf(v, name) {
    if (name[0] !== "_" || !(v instanceof SStruct || v instanceof SObject)) return null;
    /** @type {any} */ const b = v.fields.get(name.slice(1));
    return b instanceof SBox && /** @type {any} */ (b).wrapper ? /** @type {any} */ (b).wrapper : null;
  }
  /** `$name` on a wrapped property: the wrapper's projectedValue */
  function wrapperProjection(w, name, node) {
    if (!hasMember(w, "projectedValue")) fail(`Value of type '${typeDesc(w)}' has no projected value: give it a 'projectedValue' to use '${name}'`, node);
    return getMember(w, "projectedValue", node);
  }
  function hasMember(v, name) {
    if (wrapperOf(v, name)) return true;
    if (v instanceof SStruct || v instanceof SObject) return hasStored(v.def, name) || !!findComputed(v.def, name) || !!findMethods(v.def, name);
    if (v instanceof SEnum) return !!findComputed(v.def, name) || !!findMethods(v.def, name) || (name === "rawValue" && !!v.def.rawType);
    if (v instanceof SType && v.def) return !!findStatic(v.def, name) || !!findMethods(v.def, name, true) || v.def.cases.has(name);
    const ext = builtinExt.get(builtinKind(v));
    if (ext) return !!ext.computed.get(name) || !!ext.methods.get(name);
    return false;
  }

  /** the app's extension of a SwiftUI value's type: Color(…), Color.red, Font.title */
  function uiExtOf(v) {
    const t = v instanceof SView ? v.kind : v instanceof SSym && v.path.length > 1 && /^[A-Z]/.test(v.path[0]) ? v.path[0] : null;
    return t ? uiExt.get(t) ?? null : null;
  }
  function uiStatic(v, name, node) {
    const d = v instanceof SSym && v.path.length === 1 ? uiExt.get(v.path[0] === "ShapeStyle" ? "Color" : v.path[0]) : null;
    if (!d || !(findStatic(d, name) || findMethods(d, name, true))) return NOT_FOUND;
    return staticMember(new SType(d), name, node);
  }
  /** `.brand` where a colour or font is expected: a static the app added to a SwiftUI type */
  function uiImplicit(name, node) {
    for (const d of uiExt.values()) if (findStatic(d, name) || findMethods(d, name, true)) return staticMember(new SType(d), name, node);
    return NOT_FOUND;
  }
  function builtinKind(v) {
    switch (typeof v) { case "bigint": return "Int"; case "number": return "Double"; case "string": return "String"; case "boolean": return "Bool"; }
    if (v instanceof SArray) return "Array";
    if (v instanceof SDict) return "Dictionary";
    if (v instanceof SSet) return "Set";
    return null;
  }

  function getMember(v, name, node, opt = false) {
    if (ui && v instanceof SBuiltin && v.name === "Task" && name === "isCancelled") return false; // a preview task is never cancelled mid-wait
    if (v instanceof SBuiltin && name === "self" && /^[A-Z]/.test(v.name)) return new SType(null, v.name); // UUID.self, Date.self
    if (name === "self" && v instanceof SArray && v.items.length === 1 && v.items[0] instanceof SType) return v; // [Book].self
    if (ui && v instanceof SBuiltin && v.name === "Date" && name === "now") return v.fn([]); // Date.now is Date()
    if (v instanceof SBuiltin && v.name === "CharacterSet") return new SCharSet(name); // CharacterSet.whitespaces
    if (ui && isUI(v)) {
      const x = uiStatic(v, name, node);
      if (x !== NOT_FOUND) return x;
      const d = uiExtOf(v); // a computed property or method the app added: Color.red.lighter
      const c = d?.computed.get(name);
      if (c) return callFunction(c.get, [], node, v);
      const ms = d?.methods.get(name);
      if (ms) return new SBound(v, ms, name);
      return ui.member(v, name, node);
    }
    if (opt) { if (v === NIL) throw NILCHAIN; if (v instanceof SOpt) v = v.v; }
    else if (v instanceof SOpt || v === NIL) {
      if (v instanceof SOpt && (name === "map" || name === "flatMap")) return new SBound(v, (args) => callValue(args[0].v, [{ v: v.v }], node), name);
      fail(`Value of optional type '${typeDesc(v)}' must be unwrapped to refer to member '${name}' of wrapped base type '${v === NIL ? "Any" : typeDesc(v.v)}'`, node);
    }
    if (v instanceof STuple) {
      const i = /^\d+$/.test(name) ? Number(name) : (v.labels ?? []).indexOf(name);
      if (i < 0 || i >= v.items.length) fail(`Value of tuple type '${typeDesc(v)}' has no member '${name}'`, node);
      return v.items[i];
    }
    if (v instanceof SStruct || v instanceof SObject) {
      const wr = wrapperOf(v, name);
      if (wr) return wr; // _level: the property wrapper itself
      if (name[0] === "$" && /** @type {any} */ (v.fields.get(name.slice(1)))?.wrapper) return wrapperProjection(/** @type {any} */ (v.fields.get(name.slice(1))).wrapper, name.slice(1), node);
      if (v.fields.has(name)) {
        let x = v.fields.get(name);
        if (x instanceof SLazy) { x = coerce(copyVal(evalExpr(x.e, new Env(x.env, { self: v, selfMutable: true }))), findStoredProp(v.def, name)?.type, x.e); v.fields.set(name, x); }
        if (x instanceof SBox) return x.get();
        if (x === UNINIT) fail(`'self' used before all stored properties are initialized ('${name}')`, node); return x; }
      const c = findComputed(v.def, name);
      if (c) return callFunction(c, [], node, v);
      const ms = findMethods(v.def, name);
      if (ms) return new SBound(v, ms, name);
      if (ui && v instanceof SStruct && ui.isViewDef(v.def)) return ui.member(new SView("__user", [{ label: null, v }]), name, node);
      return builtinCommon(v, name, node);
    }
    if (v instanceof SEnum) {
      if (name === "rawValue" && v.def.rawType) return v.def.cases.get(v.name).raw;
      const c = findComputed(v.def, name);
      if (c) return callFunction(c, [], node, v);
      const ms = findMethods(v.def, name);
      if (ms) return new SBound(v, ms, name);
      return builtinCommon(v, name, node);
    }
    if (v instanceof SType) return staticMember(v, name, node);
    // builtin values
    const r = builtinMember(v, name, node);
    if (r !== NOT_FOUND) return r;
    const ext = builtinExt.get(builtinKind(v));
    if (ext) {
      const c = ext.computed.get(name);
      if (c) return callFunction(c.get, [], node, v);
      const ms = ext.methods.get(name);
      if (ms) return new SBound(v, ms, name);
    }
    if (BUILTIN_METHODS.has(name) && builtinKind(v)) return new SBound(v, null, name); // method used as a value
    fail(`Value of type '${typeDesc(v)}' has no member '${name}'${builtinKind(v) ? " (or the Playground doesn't support it yet)" : ""}`, node);
  }

  function builtinCommon(v, name, node) {
    if (name === "hashValue") return BigInt(hashString(keyOf(v)));
    if (name === "localizedDescription" && v?.def && findComputed(v.def, "errorDescription")) { const d = callFunction(findComputed(v.def, "errorDescription"), [], node, v); if (d !== NIL) return d instanceof SOpt ? d.v : d; } // LocalizedError
    if (name === "localizedDescription") return `The operation couldn’t be completed. (${v.def.name} error ${v instanceof SEnum ? v.def.cases.get(v.name).index : 1}.)`;
    if (name === "self") return v;
    fail(`Value of type '${v.def.name}' has no member '${name}'`, node);
  }

  function staticMember(t, name, node) {
    if (!t.def) return builtinStatic(t.name, name, node);
    const def = t.def;
    if (def.cases.has(name)) {
      const c = def.cases.get(name);
      return c.assoc ? new SCaseCtor(def, c) : new SEnum(def, name);
    }
    if (name === "allCases" && def.kind === "enum") return new SArray(def.caseList.map((c) => new SEnum(def, c.name)));
    const s = findStatic(def, name);
    if (s) return readBinding(s, name, node);
    const ms = findMethods(def, name, true);
    if (ms) return new SBound(t, ms, name);
    if (name === "self") return t;
    if (name === "init") return t;
    if (name === "none") return NIL; // Status?.none
    if (name === "some") return new SBuiltin("some", (args) => args[0]?.v); // Status?.some(.todo)
    fail(`Type '${def.name}' has no member '${name}'`, node);
  }

  function setMember(obj, name, value, node, env) {
    if (obj instanceof SBox && name === "wrappedValue") { obj.set(typeof value === "bigint" && typeof obj.get() === "number" ? Number(value) : value); return; } // binding.wrappedValue = x writes its source
    if (ui && obj instanceof SSym && ui.setMember?.(obj, name, value)) return;
    if (obj instanceof STuple) {
      const i = /^\d+$/.test(name) ? Number(name) : (obj.labels ?? []).indexOf(name);
      if (i < 0 || i >= obj.items.length) fail(`Value of tuple type '${typeDesc(obj)}' has no member '${name}'`, node);
      obj.items[i] = value;
      return;
    }
    if (obj instanceof SType) {
      const s = obj.def && findStatic(obj.def, name);
      if (!s) fail(`Type '${obj.name}' has no member '${name}'`, node);
      if (s.computed) fail(`Cannot assign to property: '${name}' is a get-only property`, node);
      if (s.isLet && s.v !== UNINIT && !s.lazyInit) fail(`Cannot assign to property: '${name}' is a 'let' constant`, node);
      delete s.lazyInit;
      s.v = coerce(value, s.type, node);
      return;
    }
    if (obj instanceof SStruct || obj instanceof SObject) {
      let prop = null;
      for (let d = obj.def; d && !prop; d = d.superDef) prop = d.stored.find((s) => s.name === name);
      if (prop && obj.fields.get(name) instanceof SBox) { const box = obj.fields.get(name), cur = box.get(); box.set(typeof cur === "number" && typeof value === "bigint" ? coerce(value, prop.type ?? inferType(cur), node) : value); return; } // @State / @Binding
      if (prop) {
        const se = selfEnv(env);
        const initializing = se && se.inInit && se.self === obj;
        if (prop.isLet && !(initializing && obj.fields.get(name) === UNINIT)) fail(`Cannot assign to property: '${name}' is a 'let' constant`, node);
        value = coerce(value, prop.type ?? inferType(obj.fields.get(name)), node);
        const old = obj.fields.get(name);
        if (!initializing && prop.willSet) runObserver(obj, prop.willSet, value, node);
        obj.fields.set(name, value);
        if (!initializing && prop.didSet) runObserver(obj, prop.didSet, old, node);
        return;
      }
      const c = findComputedEntry(obj.def, name);
      if (c) {
        if (!c.set) fail(`Cannot assign to property: '${name}' is a get-only property`, node);
        callFunction(c.set, [{ v: value }], node, obj);
        return;
      }
      fail(`Value of type '${obj.def.name}' has no member '${name}'`, node);
    }
    if (obj instanceof SEnum) {
      const c = findComputedEntry(obj.def, name);
      if (c?.set) { callFunction(c.set, [{ v: value }], node, obj); return; }
    }
    fail(`Cannot assign to property: '${name}' of '${typeDesc(obj)}' can't be changed`, node);
  }
  function runObserver(obj, obs, value, node) {
    const f = mkFunc({ name: "observer", params: [{ label: null, name: obs.param }], body: obs.body }, obj.def.env, obj.def, { mutating: true });
    callFunction(f, [{ v: value }], node, obj);
  }

  // ------------------------------------------------ functions

  function matchArgs(fn, args, node) {
    const params = fn.params;
    const out = [];
    let ai = 0;
    for (let pi = 0; pi < params.length; pi++) {
      const p = params[pi];
      const a = args[ai];
      if (p.variadic) {
        const vals = [];
        if (a && (a.label ?? null) === p.label) {
          vals.push(args[ai++]);
          while (ai < args.length && args[ai].label == null && !(params[pi + 1] && params[pi + 1].label == null)) vals.push(args[ai++]);
        }
        out.push({ p, variadic: vals });
        continue;
      }
      if (a && ((a.label ?? null) === p.label || (a.trailing && a.label == null && p.label != null && (!params[pi + 1] || params.slice(pi + 1).every((q) => q.def || args.slice(ai + 1).some((x) => x.label === q.label)))))) { out.push({ p, a }); ai++; continue; }
      if (a && fn.closureLike) { out.push({ p, a }); ai++; continue; }
      if (p.def) { out.push({ p, def: true }); continue; }
      if (!a) throw new SwiftError(`Missing argument for parameter ${p.label ? `'${p.label}'` : `#${pi + 1}`} in call`, node);
      if (a.label && p.label == null) throw new SwiftError(`Extraneous argument label '${a.label}:' in call`, node);
      if (!a.label) throw new SwiftError(`Missing argument label '${p.label}:' in call`, node);
      throw new SwiftError(`Incorrect argument label in call (have '${a.label}:', expected '${p.label ?? "_"}:')`, node);
    }
    if (ai < args.length) throw new SwiftError(`Extra argument${args[ai].label ? ` '${args[ai].label}'` : ""} in call`, node);
    return out;
  }

  function labelsFit(fn, args) { try { matchArgs(fn, args, null); return true; } catch (e) { if (e instanceof SwiftError) return false; throw e; } }
  function pickOverload(fns, args, node) {
    if (!Array.isArray(fns)) return [fns, matchArgs(fns, args, node)];
    let firstErr = null;
    // prefer an exact label match, then the first that accepts the arguments
    for (const f of fns) {
      try { return [f, matchArgs(f, args, node)]; } catch (e) { if (!(e instanceof SwiftError)) throw e; firstErr ??= e; }
    }
    throw firstErr;
  }

  // `try` must mark every call to a throwing function. tryDepth counts enclosing `try`s in the current function body.
  let tryDepth = 0;
  function callFunction(fnOrSet, args, node, self, extra = {}) {
    const cands = Array.isArray(fnOrSet) ? fnOrSet : [fnOrSet];
    if (tryDepth === 0 && cands.length && cands.every((f) => f.node?.throws && !f.node.rethrows) && fnOrSet.kind !== "closure")
      fail(`Call can throw but is not marked with 'try' ('${cands[0].name}' is declared 'throws')`, node);
    const savedTry = tryDepth;
    tryDepth = 0;
    const savedConts = conts;
    conts = []; // a wait inside this call resumes the call's own code; its caller goes on now, as before
    try { return callFunctionBody(fnOrSet, args, node, self, extra); } catch (x) { if (x === SUSPEND) return undefined; throw x; } finally { tryDepth = savedTry; conts = savedConts; }
  }
  function callFunctionBody(fnOrSet, args, node, self, extra) {
    let fn, matched;
    if (fnOrSet.params === undefined && !Array.isArray(fnOrSet)) throw new Error("not a function");
    if (fnOrSet instanceof SFunc && fnOrSet.kind === "closure") { fn = fnOrSet; matched = null; }
    else [fn, matched] = pickOverload(fnOrSet, args, node);
    if (++depth > 900) { depth = 0; fatal("Stack overflow: the recursion is too deep for the Playground", node); }
    const env = new Env(fn.env, {});
    if (self !== undefined) {
      env.self = self;
      env.selfMutable = fn.isInit || fn.mutating || self instanceof SObject || self instanceof SType;
      env.method = fn;
      if (fn.isInit) env.inInit = true;
    }
    env.fn = fn;
    // a SwiftUI result builder (`body`, a `some View` function, a container's closure) collects its views
    if (ui && (extra.builder || (fn.ret?.k === "name" && (fn.ret.name === "View" || fn.ret.name === "Scene")) || fn.node?.mods?.includes("@ViewBuilder") || fn.viewBuilder)) env.builder = [];
    if (extra.onSelf) env.onSelf = extra.onSelf;
    try {
      if (fn.kind === "closure") bindClosureParams(fn, args, env, node);
      else {
        for (const m of matched) {
          const p = m.p;
          if (m.variadic) { env.define(p.name, { v: new SArray(m.variadic.map((a) => coerce(copyVal(a.v), p.type, a.e, "argument type"))), isLet: true }); continue; }
          if (m.def) { env.define(p.name, { v: coerce(copyVal(evalExpr(p.def, fn.env)), p.type, p.def, "argument type"), isLet: true }); continue; }
          const a = m.a;
          if (p.inout) {
            if (!(a.v instanceof SRef)) fail(`Passing value of type '${typeDesc(a.v)}' to an inout parameter requires explicit '&'`, a.e ?? node);
            env.define(p.name, { ref: a.v, isLet: false });
            continue;
          }
          // a closure passed to an @ViewBuilder parameter builds views: { Text("A"); Text("B") }
          if (ui && p.attrs?.includes("@ViewBuilder") && a.v instanceof SFunc) { env.define(p.name, { v: Object.assign(Object.create(Object.getPrototypeOf(a.v)), a.v, { viewBuilder: true }), isLet: true, type: p.type }); continue; }
          if (a.v instanceof SRef) fail(`'&' used with non-inout argument of type '${typeStr(p.type)}'`, a.e ?? node);
          env.define(p.name, { v: coerce(copyVal(a.v), p.type, a.e, "expected argument type"), isLet: true, type: p.type });
        }
      }
      const v = runBody(fn, env);
      if (fn.isInit) return fn.failable && v === NIL ? NIL : self;
      return v;
    } finally { depth--; }
  }

  function bindClosureParams(fn, args, env, node) {
    let vals = args.map((a) => (a.v instanceof SRef ? a.v : copyVal(a.v)));
    if (fn.params === null) {
      if (vals.length === 1 && vals[0] instanceof STuple && maxDollar(fn.node) >= 1) vals = vals[0].items;
      vals.forEach((v, i) => env.vars.set("$" + i, v instanceof SRef ? { ref: v } : { v, isLet: true }));
      return;
    }
    if (fn.params.length > 1 && vals.length === 1 && vals[0] instanceof STuple && vals[0].items.length === fn.params.length) vals = vals[0].items;
    if (vals.length !== fn.params.length) fail(`Contextual closure type expects ${vals.length} argument${vals.length === 1 ? "" : "s"}, but ${fn.params.length} ${fn.params.length === 1 ? "was" : "were"} used in closure body`, fn.node);
    fn.params.forEach((p, i) => {
      if (p.name === "_") return;
      const v = vals[i];
      env.vars.set(p.name, v instanceof SRef ? { ref: v } : { v: coerce(v, p.type, null), isLet: true });
    });
  }

  /** The branches of an if / switch expression, each ending in `return <its value>`. */
  function asReturning(st) {
    const tail = (stmts) => {
      if (!stmts?.length) return stmts;
      const last = stmts[stmts.length - 1];
      const t = last.k === "expr" ? { k: "return", e: last.e, line: last.line, col: last.col } : (last.k === "if" || last.k === "switch") ? asReturning(last) : last;
      return [...stmts.slice(0, -1), t];
    };
    if (st.k === "if") return { ...st, then: tail(st.then), else: tail(st.else) };
    return { ...st, cases: st.cases.map((c) => ({ ...c, body: tail(c.body) })) };
  }

  function runBody(fn, env) {
    const body = fn.body;
    if (!body) fail(`'${fn.name}' has no body`, fn.node);
    // single-expression bodies return their value
    if (body.length === 1 && body[0].k === "expr" && !fn.isInit) {
      const v = evalExpr(body[0].e, env, fn.ret);
      recordStmt(body[0], v, env);
      if (fn.ret && !isVoidType(fn.ret)) return coerce(v, fn.ret, body[0].e, "return type");
      return fn.kind === "closure" ? v : undefined;
    }
    // Swift 5.9: an if or switch that is the whole body is the value (`var title: String { switch self { case .a: "A" … } }`)
    let run = body;
    if (body.length === 1 && (body[0].k === "if" || body[0].k === "switch") && fn.ret && !isVoidType(fn.ret) && !fn.isInit && !env.builder) {
      run = fn.exprBody ??= [asReturning(body[0])];
    }
    try {
      execBlock(run, env);
    } catch (s) {
      if (s instanceof Return) {
        if (fn.isInit) return s.v === NIL ? NIL : undefined;
        if (s.v === undefined) return undefined;
        return fn.ret ? coerce(s.v, fn.ret, s.node, "return type") : s.v;
      }
      if (s === BREAK || s === CONTINUE || s?.of) fail(`'${s.signal}' is only allowed inside a loop`, fn.node);
      throw s;
    }
    if (env.builder) return ui.group(env.builder);
    if (fn.isInit) {
      const self = env.self;
      if (self instanceof SStruct || self instanceof SObject) for (const [k, x] of self.fields) if (x === UNINIT) fail(`Return from initializer without initializing all stored properties ('${k}')`, fn.node);
      if (self instanceof SEnum && self.name === null) fail("'self' used before 'self.init' call or assignment to 'self'", fn.node);
      return undefined;
    }
    if (fn.ret && !isVoidType(fn.ret) && fn.kind !== "closure") fail(`Missing return in ${fn.def ? "instance method" : "global function"} expected to return '${typeStr(fn.ret)}'`, fn.node);
    return undefined;
  }
  function maxDollar(node) {
    if (node.maxDollar !== undefined) return node.maxDollar;
    let max = -1;
    const walk = (x) => {
      if (!x || typeof x !== "object") return;
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (x.k === "closure" && x !== node) return;
      if (x.k === "id" && /^\$\d+$/.test(x.name)) max = Math.max(max, Number(x.name.slice(1)));
      for (const k in x) if (k !== "maxDollar" && typeof x[k] === "object") walk(x[k]);
    };
    walk(node.body);
    node.maxDollar = max;
    return max;
  }
  const isVoidType = (t) => !t || (t.k === "name" && (t.name === "Void" || t.name === "()")) || (t.k === "tuple" && !t.items.length);

  function callValue(f, args, node, opts = {}) {
    if (f instanceof SFunc) return callFunction(f, args, node, f.boundSelf);
    if (Array.isArray(f)) return callFunction(f, args, node, undefined);
    if (f instanceof SBuiltin) return f.fn(args, node);
    if (f instanceof SBound) {
      if (f.fn === null) return callBuiltinMethod(f.self, f.name, args, node, opts.baseNode, opts.env);
      if (typeof f.fn === "function") return f.fn(args, node);
      if (f.self instanceof SType) return callFunction(f.fn, args, node, f.self);
      return callFunction(f.fn, args, node, f.self);
    }
    if (f instanceof SType) return construct(f, args, node);
    if (f instanceof SCaseCtor) {
      const c = f.c;
      const fakeFn = { params: c.assoc.map((a, i) => ({ label: a.label, name: a.label ?? "_" + i, type: a.type, def: a.def })) };
      const m = matchArgs(fakeFn, args, node);
      const items = m.map((x) => (x.def ? evalExpr(x.p.def, f.def.env) : coerce(copyVal(x.a.v), x.p.type, x.a.e, "expected argument type")));
      return new SEnum(f.def, c.name, new STuple(items, c.assoc.map((a) => a.label)));
    }
    if (ui && isUI(f)) {
      const sym = /** @type {any} */ (f), d = sym instanceof SSym && sym.path.length === 1 ? uiExt.get(sym.path[0]) : null;
      if (d?.inits.length && d.inits.some((fn) => labelsFit(fn, args))) {
        const marker = { uiInit: sym.path[0], result: undefined };
        callFunction(d.inits, args, node, marker);
        return marker.result ?? ui.call(f, [], node);
      }
      return ui.call(f, args, node);
    }
    fail(`Cannot call value of non-function type '${typeDesc(f)}'`, node);
  }

  // ------------------------------------------------ Codable: Data, JSONDecoder, JSONEncoder
  // Data is an array of byte Ints marked isData. Decoding follows each stored property's declared type, and a
  // nested `enum CodingKeys: String, CodingKey` renames keys. Strategies (snake case, dates) aren't modelled.
  function codableGlobals() {
    const toData = (bytes) => { const a = new SArray(Array.from(bytes, (b) => BigInt(b))); /** @type {any} */ (a).isData = true; return a; };
    const textOf = (d, node) => {
      if (!(d instanceof SArray)) fail(`Cannot convert value of type '${typeDesc(d)}' to expected argument type 'Data'`, node);
      return new TextDecoder().decode(Uint8Array.from(d.items, Number));
    };
    const err = (msg, node, kind = "dataCorrupted") => { throw new Thrown(new SEnum(null, kind, new STuple([msg])), node); };
    const keysOf = (def) => {
      const ck = def.env?.vars.get("CodingKeys")?.v?.def;
      const m = new Map();
      for (const c of ck?.caseList ?? []) m.set(c.name, typeof c.raw === "string" ? c.raw : c.name);
      return m;
    };
    const fromJSON = (j, t, node, path) => {
      if (!t) return j;
      if (t.k === "opt") return j === null || j === undefined ? NIL : new SOpt(fromJSON(j, t.of, node, path));
      if (j === null || j === undefined) err(`No value for '${path}'`, node);
      if (t.k === "arr") { if (!Array.isArray(j)) err(`Expected an array at '${path}'`, node); return new SArray(j.map((x, i) => fromJSON(x, t.of, node, `${path}[${i}]`))); }
      if (t.k === "dict") {
        if (typeof j !== "object" || Array.isArray(j)) err(`Expected a dictionary at '${path}'`, node);
        const d = new SDict();
        for (const [k, x] of Object.entries(j)) d.map.set(keyOf(k), [k, fromJSON(x, t.val, node, `${path}.${k}`)]);
        return d;
      }
      if (t.k !== "name") return j;
      switch (t.name) {
        case "String": if (typeof j !== "string") err(`Expected String at '${path}'`, node, "typeMismatch"); return j;
        case "Bool": if (typeof j !== "boolean") err(`Expected Bool at '${path}'`, node, "typeMismatch"); return j;
        case "Int": if (!Number.isInteger(j)) err(`Expected Int at '${path}'`, node, "typeMismatch"); return BigInt(j);
        case "Double": case "Float": case "CGFloat": if (typeof j !== "number") err(`Expected Double at '${path}'`, node, "typeMismatch"); return j;
      }
      const def = typeDefs.get(t.name);
      if (!def) return j;
      if (def.kind === "enum") {
        const c = def.caseList.find((c) => c.raw === j || (c.raw === undefined && c.name === j));
        if (!c) err(`Cannot initialize ${def.name} from '${j}' at '${path}'`, node);
        return new SEnum(def, c.name);
      }
      if (typeof j !== "object" || Array.isArray(j)) err(`Expected ${def.name} at '${path}'`, node);
      const keys = keysOf(def), args = [];
      for (const s of def.stored) {
        if (s.isLet && s.init) continue;
        const key = keys.get(s.name) ?? s.name;
        if (!(key in j) && (s.init || s.type?.k === "opt")) continue;
        if (!(key in j)) err(`No value for key '${key}' in ${def.name}`, node, "keyNotFound");
        args.push({ label: s.name, v: fromJSON(j[key], s.type ?? null, node, path ? `${path}.${key}` : key) });
      }
      return construct(new SType(def), args, node);
    };
    const toJSON = (v, node) => {
      if (typeof v === "bigint") return Number(v);
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
      if (v === NIL) return null;
      if (v instanceof SOpt) return toJSON(v.v, node);
      if (v instanceof SArray) return v.items.map((x) => toJSON(x, node));
      if (v instanceof SDict) { const o = {}; for (const [k, x] of v.map.values()) o[String(k)] = toJSON(x, node); return o; }
      if (v instanceof SEnum) return v.def?.caseList.find((c) => c.name === v.name)?.raw ?? v.name;
      if (v instanceof SStruct || v instanceof SObject) {
        const keys = keysOf(v.def), o = {};
        for (const s of v.def.stored) { const x = v.fields.get(s.name); if (x !== NIL) o[keys.get(s.name) ?? s.name] = toJSON(x instanceof SBox ? x.get() : x, node); }
        return o;
      }
      fail(`'${typeDesc(v)}' isn't Encodable in the Playground`, node);
    };
    const typeArg = (a, node) => {
      const t = a?.v;
      if (t instanceof SArray && t.items[0] instanceof SType) return { k: "arr", of: typeArg({ v: t.items[0] }, node) };
      if (t instanceof SType && t.def) return { k: "name", name: t.def.name };
      if (t instanceof SType) return { k: "name", name: t.name };
      fail("decode needs a type, like Book.self", node);
    };
    return {
      Data: new SBuiltin("Data", (args, node) => {
        const a = args[0]?.v;
        if (a === undefined) return toData([]);
        if (typeof a === "string") return toData(new TextEncoder().encode(a));
        if (a instanceof SArray) return toData(a.items.map(Number));
        fail(`Cannot convert value of type '${typeDesc(a)}' to expected argument type 'Data'`, node);
      }),
      JSONDecoder: new SBuiltin("JSONDecoder", () => new STuple([new SBuiltin("decode", (args, node) => {
        let j;
        try { j = JSON.parse(textOf(args.find((a) => a.label === "from")?.v, node)); } catch (e) { if (e instanceof Thrown || e instanceof SwiftError) throw e; err("The given data was not valid JSON", node); }
        const t = typeArg(args[0], node);
        return fromJSON(j, t, node, "");
      })], ["decode"])),
      // Scanner(string: hex).scanHexInt64(&value): the usual way to read a colour like "#3366CC"
      // CharacterSet(charactersIn: "#-"): a set of exactly those characters
      CharacterSet: new SBuiltin("CharacterSet", (args) => { const c = new SCharSet("custom"); /** @type {any} */ (c).chars = [...String(args[0]?.v ?? "")]; return c; }),
      Scanner: new SBuiltin("Scanner", (args) => {
        let text = String(args[0]?.v ?? ""), pos = 0;
        const scan = (re, conv) => new SBuiltin("scan", (as) => {
          const m = re.exec(text.slice(pos).replace(/^\s+/, (w) => { pos += w.length; return ""; }));
          const out = as[0]?.v;
          if (!m) return out instanceof SRef ? false : NIL;
          pos += m[0].length;
          const v = conv(m[0]);
          if (out instanceof SRef) { out.set(v); return true; }
          return as.length ? true : new SOpt(v);
        });
        const hex = scan(/^(?:0[xX])?[0-9a-fA-F]+/, (w) => BigInt("0x" + w.replace(/^0[xX]/, "")));
        const int = scan(/^[+-]?\d+/, (w) => BigInt(w));
        const dbl = scan(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/, (w) => Number(w));
        return new STuple([hex, hex, hex, int, int, dbl, dbl, text.length === 0], ["scanHexInt64", "scanHexInt32", "scanUInt64", "scanInt", "scanInt64", "scanDouble", "scanFloat", "isAtEnd"]);
      }),
      JSONEncoder: new SBuiltin("JSONEncoder", () => {
        // a class, so `let encoder = JSONEncoder()` can still set outputFormatting
        const def = newDef("class", "JSONEncoder", null);
        def.stored.push({ name: "outputFormatting", isLet: false, type: null });
        const enc = new SObject(def);
        enc.fields.set("outputFormatting", new SArray([]));
        enc.fields.set("encode", new SBuiltin("encode", (args, node) => {
          const f = enc.fields.get("outputFormatting"), opts = new Set((f instanceof SArray ? f.items : [f]).map((x) => x?.name));
          const sortKeys = (x) => Array.isArray(x) ? x.map(sortKeys) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortKeys(x[k])])) : x;
          let j = toJSON(args[0]?.v, node);
          if (opts.has("sortedKeys")) j = sortKeys(j);
          let text = JSON.stringify(j, null, opts.has("prettyPrinted") ? 2 : undefined);
          if (opts.has("prettyPrinted")) text = text.replace(/^(\s*"(?:[^"\\]|\\.)*"):/gm, "$1 :"); // Foundation writes "key" : value
          if (!opts.has("withoutEscapingSlashes")) text = text.replace(/\//g, "\\/");
          return toData(new TextEncoder().encode(text));
        }));
        return enc;
      }),
    };
  }

  function construct(t, args, node) {
    if (!t.def) return builtinConstruct(t.name, args, node);
    const def = t.def;
    if (def.kind === "protocol") fail(`'any ${def.name}' cannot be constructed because it has no accessible initializers`, node);
    if (def.kind === "enum") {
      if (args.length === 1 && args[0].label === "rawValue" && def.rawType) {
        const c = def.caseList.find((c) => equals(c.raw, args[0].v));
        return c ? new SOpt(new SEnum(def, c.name)) : NIL;
      }
      if (def.inits.length) {
        const self = new SEnum(def, null);
        const r = callFunction(def.inits, args, node, self);
        if (r === NIL) return NIL;
        return def.inits.some((i) => i.failable) ? new SOpt(self) : self;
      }
      fail(`'${def.name}' cannot be constructed because it has no accessible initializers`, node);
    }
    const obj = def.kind === "class" ? new SObject(def) : new SStruct(def);
    initStored(obj, def);
    // pick an initializer
    let inits = def.inits;
    if (def.kind === "class" && !inits.length) for (let d = def.superDef; d && !inits.length; d = d.superDef) inits = d.inits;
    if (inits.length) {
      let r;
      if (def.kind === "struct" && !def.bodyInits) {
        try { r = callFunction(inits, args, node, obj); }
        catch (e) { if (!(e instanceof SwiftError) || !/argument|label/.test(e.message)) throw e; return memberwise(obj, def, args, node); }
      } else r = callFunction(inits, args, node, obj);
      if (r === NIL) return NIL;
      return inits.some((i) => i.failable) ? new SOpt(obj) : obj;
    }
    if (def.kind === "struct") return memberwise(obj, def, args, node);
    for (let d = def; d; d = d.superDef) for (const s of d.stored) if (obj.fields.get(s.name) === UNINIT) fail(`Class '${def.name}' has no initializers: give '${s.name}' a default value or write an init`, node);
    if (args.length) fail("Argument passed to call that takes no arguments", node);
    return obj;
  }

  function initStored(obj, def) {
    if (def.superDef) initStored(obj, def.superDef);
    for (const s of def.stored) {
      let v = /** @type {any} */ (UNINIT);
      if (s.init && s.lazy) v = new SLazy(s.init, def.env);
      else if (s.init) v = coerce(copyVal(evalExpr(s.init, def.env, s.type)), s.type ?? null, s.init);
      else if (s.optional && !s.isLet) v = NIL;
      obj.fields.set(s.name, wrapProperty(s, v, def) ?? v);
    }
  }
  // @Clamped(0...10) var level = 5: a property wrapper the app wrote. The field holds a box that reads and writes the
  // wrapper's wrappedValue (as @State's does), and the wrapper itself is _level.
  function wrapProperty(s, v, def) {
    const mods = s.node?.mods;
    if (!mods) return null;
    for (const m of mods) {
      if (m[0] !== "@") continue;
      const wdef = typeDefs.get(m.slice(1));
      if (!wdef || !(wdef.node?.mods?.includes("@propertyWrapper") || findComputed(wdef, "wrappedValue") || wdef.stored.some((x) => x.name === "wrappedValue"))) continue;
      const args = v === UNINIT ? [] : [{ label: "wrappedValue", v, e: s.init }];
      const text = s.node.attrArgs?.[m];
      if (text) {
        const call = /** @type {any} */ (parse(`__pw(${text})`))[0]?.e;
        for (const a of call?.args ?? []) args.push({ label: a.label, v: evalExpr(a.e, def.env), e: a.e });
      }
      if (v === UNINIT && !args.length) return null;
      const mk = (w) => {
        const box = /** @type {any} */ (new SBox(() => getMember(w, "wrappedValue", s.node), (nv) => setMember(w, "wrappedValue", nv, s.node, def.env)));
        box.wrapper = w; box.mk = mk; // a copy of the struct gets its own wrapper (value semantics)
        return box;
      };
      return mk(construct(new SType(wdef), args, s.node));
    }
    return null;
  }

  function memberwise(obj, def, args, node) {
    const params = def.stored.filter((s) => !(s.isLet && s.init) && !(ui && ui.injected(s.node))).map((s) => ({ label: s.name, name: s.name, type: s.type ?? inferType(obj.fields.get(s.name)), def: s.init ?? (s.optional && !s.isLet ? { k: "nil" } : null) }));
    const m = matchArgs({ params }, args, node);
    for (const x of m) {
      if (x.def) continue;
      const cur = obj.fields.get(x.p.name);
      if (cur instanceof SBox && /** @type {any} */ (cur).wrapper) { cur.set(copyVal(x.a.v)); continue; } // a wrapped property: through its wrapper
      obj.fields.set(x.p.name, coerce(copyVal(x.a.v), x.p.type, x.a.e, "expected argument type"));
    }
    return obj;
  }

  // ------------------------------------------------ statements

  /** `try? await Task.sleep(for: .seconds(1))` in a SwiftUI preview: milliseconds to wait, else -1. */
  function sleepMs(s, env) {
    if (!ui?.later || s.k !== "expr") return -1;
    let e = s.e;
    while (e && (e.k === "try" || e.k === "await") && e.e) e = e.e;
    if (e?.k !== "call" || e.callee?.k !== "member" || e.callee.name !== "sleep" || e.callee.base?.k !== "id" || e.callee.base.name !== "Task") return -1;
    const a = e.args[0];
    if (!a) return 0;
    const v = evalExpr(a.e, env);
    if (a.label === "nanoseconds") return Number(v) / 1e6;
    if (typeof v === "bigint" || typeof v === "number") return Number(v) * 1000;
    return ui.durationMs?.(v) ?? 0;
  }

  /** a break or continue (`kind`) that this loop takes: an unlabelled one, or one naming its label */
  function jump(x, kind, s) { return x === kind || (x?.of === kind && x.label === s.label); }

  // Waits that resume: while a statement that contains a Task.sleep runs, what comes after it (the rest of the
  // block, the loop going round again) is pushed here; a sleep takes the whole stack with it and runs it later.
  let conts = [];
  const SUSPEND = { signal: "suspend" };
  function hasSleep(n) {
    if (!n || typeof n !== "object") return false;
    if (n.hasSleep !== undefined) return n.hasSleep;
    let r = false;
    if (Array.isArray(n)) r = n.some(hasSleep);
    else if (n.k === "closure" || n.k === "func") r = false;
    else if (n.k === "call" && n.callee?.k === "member" && n.callee.name === "sleep" && n.callee.base?.k === "id" && n.callee.base.name === "Task") r = true;
    else for (const k in n) { if (k !== "line" && k !== "col" && hasSleep(n[k])) { r = true; break; } }
    try { Object.defineProperty(n, "hasSleep", { value: r, enumerable: false }); } catch { /* frozen */ }
    return r;
  }
  function resume(stack) {
    while (stack.length) {
      const k = stack.pop();
      conts = stack.slice();
      try { k(); } catch (x) { if (x === SUSPEND) return; if (x instanceof Return) return; throw x; } finally { conts = []; }
    }
  }
  /** run body, with `then` pushed as what comes after it if a wait inside suspends it */
  function withCont(node, then, body) {
    if (!ui?.later || !hasSleep(node)) return body();
    conts.push(then);
    try { return body(); } finally { conts.pop(); }
  }
  function execBlock(stmts, env) {
    hoist(stmts, env);
    let defers = null;
    try {
      for (let i = 0; i < stmts.length; i++) {
        const s = stmts[i];
        if (s.k === "defer") { (defers ??= []).unshift(s.body); continue; }
        // a sleep in a task: the rest of this block runs later (the preview keeps drawing meanwhile)
        const ms = sleepMs(s, env);
        // …except in a function that returns a value (func load() async -> [Item]): its caller needs the value now,
        // so the wait is skipped and the function goes on to its return
        if (ms >= 0) { const r = selfFnRet(env); if (r && !(r.k === "name" && (r.name === "Void" || r.name === "()"))) continue; }
        // …and in a throwing function: an error after the wait must still reach the caller’s do/catch
        if (ms >= 0 && selfFnThrows(env)) continue;
        if (ms >= 0) {
          const rest = stmts.slice(i + 1), stack = [...conts, () => execBlock(rest, env)];
          ui.later(ms, () => resume(stack));
          throw SUSPEND;
        }
        withCont(s, () => execBlock(stmts.slice(i + 1), env), () => exec(s, env));
      }
    } finally {
      if (defers) for (const d of defers) execBlock(d, new Env(env));
    }
  }

  function hoist(stmts, env) {
    let any = false;
    for (const s of stmts) {
      if (s.k === "struct" || s.k === "class" || s.k === "enum" || s.k === "protocol") { if (!s.hoisted?.has(env)) { declareType(s, env); any = true; } }
    }
    for (const s of stmts) {
      if (s.k === "func") {
        const f = mkFunc(s, env);
        const existing = env.vars.get(s.name);
        if (existing && Array.isArray(existing.v)) existing.v.push(f);
        else if (existing && existing.v instanceof SFunc) existing.v = [existing.v, f];
        else env.define(s.name, { v: f, isLet: true }, s);
      }
    }
    for (const s of stmts) if (s.k === "extension") { applyExtension(s, env); any = true; }
    if (any) for (const s of stmts) if (s.k === "struct" || s.k === "class" || s.k === "enum") checkConformance(typeDefs.get(s.name));
  }

  /** the value of a branch of an if or switch expression, carried out of it */
  class Yield { constructor(v) { this.v = v; } }
  function exec(s, env) {
    tick(s);
    switch (s.k) {
      case "func": case "struct": case "class": case "enum": case "protocol": case "extension": case "typealias": return;
      case "import": {
        if (!ui && /^(SwiftUI|UIKit|AppKit|Combine|SwiftData|CoreData|MapKit|PlaygroundSupport)$/.test(s.name)) fail(`No such module '${s.name}' in the Playground. It runs plain Swift; build SwiftUI screens in the Studio's Design or Code view.`, s);
        if (/^(Foundation|Darwin|Glibc|ucrt|WinSDK|FoundationEssentials)$/.test(s.name) || (ui && /^(SwiftUI|UIKit|SwiftData|Observation)$/.test(s.name))) foundation = true; // SwiftUI re-exports Foundation
        return;
      }
      case "decl": return execDecl(s, env);
      case "expr": { const v = evalExpr(s.e, env); recordStmt(s, v, env); if (ui && v !== undefined) for (let x = env; x; x = x.parent) { if (x.builder) { x.builder.push(v); break; } if (x.fn) break; } return; }
      case "if": {
        const cenv = new Env(env);
        if (evalConds(s.conds, cenv)) execBlock(s.then, cenv);
        else if (s.else) execBlock(s.else, new Env(env));
        return;
      }
      case "guard": {
        if (evalConds(s.conds, env)) return;
        try { execBlock(s.else, new Env(env)); }
        catch (x) { throw x; }
        fail("'guard' body must not fall through; use 'return', 'break', 'continue' or 'throw' to exit the scope", s);
        return;
      }
      case "while": {
        for (;;) {
          tick(s);
          const cenv = new Env(env);
          if (!evalConds(s.conds, cenv)) break;
          try { withCont(s.body, () => exec(s, env), () => execBlock(s.body, cenv)); }
          catch (x) { if (jump(x, BREAK, s)) break; if (jump(x, CONTINUE, s)) continue; throw x; }
        }
        return;
      }
      case "repeat": {
        for (;;) {
          tick(s);
          try { withCont(s.body, () => { if (truthy(evalExpr(s.cond, env), s.cond)) exec(s, env); }, () => execBlock(s.body, new Env(env))); }
          catch (x) { if (jump(x, BREAK, s)) break; if (!jump(x, CONTINUE, s)) throw x; }
          if (!truthy(evalExpr(s.cond, env), s.cond)) break;
        }
        return;
      }
      case "for": {
        const seq = evalExpr(s.seq, env);
        // a loop that waits (Task.sleep in its body): after the wait it goes on from the next item
        if (ui?.later && hasSleep(s.body)) {
          const items = [...iterate(seq, s.seq)];
          const run = (from) => {
            for (let i = from; i < items.length; i++) {
              tick(s);
              const lenv = new Env(env);
              const binds = [];
              if (!matchPattern(s.pattern, items[i], lenv, binds)) continue;
              for (const [n, v, isLet] of binds) lenv.vars.set(n, { v: copyVal(v), isLet });
              if (s.where && !truthy(evalExpr(s.where, lenv), s.where)) continue;
              try { withCont(s.body, () => run(i + 1), () => execBlock(s.body, lenv)); }
              catch (x) { if (jump(x, BREAK, s)) break; if (jump(x, CONTINUE, s)) continue; throw x; }
            }
          };
          run(0);
          return;
        }
        for (const item of iterate(seq, s.seq)) {
          tick(s);
          const lenv = new Env(env);
          const binds = [];
          if (!matchPattern(s.pattern, item, lenv, binds)) continue;
          for (const [n, v, isLet] of binds) lenv.vars.set(n, { v: copyVal(v), isLet });
          if (s.where && !truthy(evalExpr(s.where, lenv), s.where)) continue;
          try { execBlock(s.body, lenv); }
          catch (x) { if (jump(x, BREAK, s)) break; if (jump(x, CONTINUE, s)) continue; throw x; }
        }
        return;
      }
      case "switch": return execSwitch(s, env);
      case "return": {
        const v = s.e ? evalExpr(s.e, env, selfFnRet(env)) : undefined;
        if (v !== undefined) record(s.line, v);
        throw Object.assign(new Return(v), { node: s.e ?? s });
      }
      case "yield": throw new Yield(evalExpr(s.e, env));
      case "break": throw s.label ? { signal: "break", label: s.label, of: BREAK } : BREAK;
      case "continue": throw s.label ? { signal: "continue", label: s.label, of: CONTINUE } : CONTINUE;
      case "fallthrough": throw FALLTHROUGH;
      case "throw": {
        const v = evalExpr(s.e, env);
        if (!isErrorValue(v)) fail(`Thrown expression type '${typeDesc(v)}' does not conform to 'Error'`, s.e);
        throw new Thrown(v, s);
      }
      case "do": {
        try { execBlock(s.body, new Env(env)); }
        catch (x) {
          if (!(x instanceof Thrown)) throw x;
          for (const c of s.catches) {
            const cenv = new Env(env);
            const binds = [];
            if (c.pattern) { if (!matchPattern(c.pattern, x.v, cenv, binds)) continue; }
            else binds.push(["error", x.v, true]);
            for (const [n, v, isLet] of binds) cenv.vars.set(n, { v, isLet });
            if (c.where && !truthy(evalExpr(c.where, cenv), c.where)) continue;
            execBlock(c.body, cenv);
            return;
          }
          throw x;
        }
        return;
      }
      default: fail(`Unsupported statement '${s.k}'`, s);
    }
  }
  function recordStmt(s, v, env) {
    const e = s.e;
    if (e.k === "assign") { if (e.target.k !== "id" || e.target.name !== "_") { const x = tryRead(e.target, env); if (x !== undefined) record(s.line, x); } return; }
    if (e.k === "call" && e.callee.k === "id" && /^(print|debugPrint|dump)$/.test(e.callee.name)) return;
    if (v !== undefined) { record(s.line, v); return; }
    // a mutating call like list.append(4): show the collection afterwards, as Xcode does
    if (e.k === "call" && e.callee.k === "member" && !e.callee.opt) {
      const after = tryRead(e.callee.base, env);
      if (after !== undefined && !(after instanceof SType)) record(s.line, after);
    }
  }
  function selfFnThrows(env) { for (let e = env; e; e = e.parent) if (e.fn) return !!e.fn.node?.throws; return false; }
  function selfFnRet(env) { for (let e = env; e; e = e.parent) if (e.fn) return e.fn.ret; return null; }
  function tryRead(target, env) { try { return evalExpr(target, env); } catch { return undefined; } }
  function isErrorValue(v) {
    return (v instanceof SEnum || v instanceof SStruct || v instanceof SObject) && (conformsTo(v.def, "Error") || conformsTo(v.def, "LocalizedError")) || typeof v === "string";
  }

  function execDecl(s, env) {
    if (s.get) {
      const getter = mkFunc({ name: s.pattern.name, params: [], body: s.get, ret: s.type }, env);
      const setter = s.set ? mkFunc({ name: s.pattern.name, params: [{ label: null, name: s.set.param, type: s.type }], body: s.set.body }, env) : null;
      env.define(s.pattern.name, { computed: { get: getter, set: setter }, isLet: !setter }, s);
      return;
    }
    if (s.lazy && s.isLet) fail("'lazy' cannot be used on a let; use 'lazy var'", s);
    if (s.lazy && s.init) { env.define(s.pattern.name, { v: UNINIT, lazyInit: { e: s.init, env }, isLet: false, type: s.type }, s); return; }
    if (!s.init) {
      const p = s.pattern;
      if (p.p !== "bind") fail("A tuple pattern needs a value", s);
      if (!s.type) fail(`Type annotation missing in pattern`, s);
      const b = env.define(p.name, { v: !s.isLet && s.type.k === "opt" ? NIL : UNINIT, isLet: s.isLet, type: s.type, decl: s }, s);
      if (s.didSet || s.willSet) Object.assign(b, { didSet: s.didSet, willSet: s.willSet, obsEnv: env });
      if (!s.isLet) trackVar(s, p.name, true);
      return;
    }
    let v = evalExpr(s.init, env, s.type);
    if (v === undefined && !s.type) warnOnce(s, `Constant '${s.pattern.name ?? "value"}' inferred to have type '()', which may be unexpected`);
    if (v === NIL && !s.type && s.init.k === "nil") fail("'nil' requires a contextual type", s.init);
    v = coerce(copyVal(v), s.type, s.init);
    if (s.pattern.p === "bind") {
      const b = env.define(s.pattern.name, { v, isLet: s.isLet, type: s.type ?? inferType(v), decl: s }, s);
      if (s.didSet || s.willSet) Object.assign(b, { didSet: s.didSet, willSet: s.willSet, obsEnv: env });
      if (!s.isLet) trackVar(s, s.pattern.name, false);
      record(s.line, v, undefined, s.cont);
    } else {
      const binds = [];
      if (!matchPattern(s.pattern, v, env, binds)) fail(`Cannot destructure '${typeDesc(v)}' with this pattern`, s);
      for (const [n, x, isLet] of binds) env.define(n, { v: copyVal(x), isLet: isLet ?? s.isLet, type: inferType(x) }, s);
      record(s.line, v);
    }
  }

  function trackVar(decl, name, uninit) {
    if (!varDecls.has(decl)) varDecls.set(decl, { name, mutated: false, uninit });
  }
  function markMutated(target, env) {
    // find the root variable of an lvalue and mark its declaration as mutated
    let t = target;
    while (t && (t.k === "member" || t.k === "index" || t.k === "force" || t.k === "chain" || t.k === "paren")) t = t.base ?? t.e;
    if (t?.k === "id") { const f = findBinding(t.name, env); if (f?.b?.decl) { const r = varDecls.get(f.b.decl); if (r) r.mutated = true; } }
  }
  const warned = new Set();
  function warnOnce(node, message) { const k = node.line + ":" + message; if (!warned.has(k)) { warned.add(k); warnings.push({ message, line: node.line, col: node.col }); } }

  function evalConds(conds, env) {
    for (const c of conds) {
      if (c.kind === "expr") { if (!truthy(evalExpr(c.e, env), c.e)) return false; continue; }
      if (c.kind === "let") {
        const v = evalExpr(c.e, env);
        if (v === NIL) return false;
        if (!(v instanceof SOpt)) fail(`Initializer for conditional binding must have Optional type, not '${typeDesc(v)}'`, c.e);
        env.vars.set(c.name, { v: coerce(copyVal(v.v), c.type, null), isLet: c.isLet, type: inferType(v.v) });
        continue;
      }
      if (c.kind === "case") {
        const v = evalExpr(c.e, env);
        const binds = [];
        if (!matchPattern(c.pattern, v, env, binds)) return false;
        for (const [n, x, isLet] of binds) env.vars.set(n, { v: copyVal(x), isLet });
      }
    }
    return true;
  }

  function execSwitch(s, env) {
    const v = evalExpr(s.e, env);
    checkExhaustive(s, v);
    let falling = false;
    for (const c of s.cases) {
      const cenv = new Env(env);
      let hit = falling || !c.patterns;
      if (!hit) {
        for (const { pat, where } of c.patterns) {
          const binds = [];
          if (!matchPattern(pat, v, cenv, binds)) continue;
          const tenv = new Env(env);
          for (const [n, x, isLet] of binds) tenv.vars.set(n, { v: copyVal(x), isLet });
          if (where && !truthy(evalExpr(where, tenv), where)) continue;
          for (const [n, x, isLet] of binds) cenv.vars.set(n, { v: copyVal(x), isLet });
          hit = true;
          break;
        }
      }
      if (!hit) continue;
      try { execBlock(c.body, cenv); return; }
      catch (x) {
        if (x === FALLTHROUGH) { falling = true; continue; }
        if (x === BREAK || (x?.of === BREAK && x.label === s.label)) return;
        throw x;
      }
    }
    if (!falling) fatal(`No case matched ${describe(v, true, 60)}`, s);
  }

  function checkExhaustive(s, v) {
    if (s.cases.some((c) => !c.patterns)) return;
    const simplePats = s.cases.flatMap((c) => c.patterns.filter((p) => !p.where).map((p) => p.pat));
    if (simplePats.some((p) => p.p === "any" || (p.p === "bind"))) return;
    const u = v instanceof SOpt ? v.v : v;
    if (u instanceof SEnum) {
      const covered = new Set(simplePats.filter((p) => p.p === "case" && (!p.sub || p.sub.every((x) => x.p === "any" || x.p === "bind"))).map((p) => p.name));
      const missing = u.def.caseList.filter((c) => !covered.has(c.name));
      if (missing.length) fail(`Switch must be exhaustive: add cases for ${missing.map((c) => "." + c.name).join(", ")} or a 'default' clause`, s);
      return;
    }
    if (typeof v === "boolean") {
      const lits = simplePats.filter((p) => p.p === "expr" && p.e.k === "bool").map((p) => p.e.v);
      if (lits.includes(true) && lits.includes(false)) return;
    }
    if (v instanceof STuple) return; // tuple coverage isn't analysed; a miss is reported when it happens
    if (typeof v === "bigint" || typeof v === "number" || typeof v === "string" || typeof v === "boolean") fail("Switch must be exhaustive; add a 'default' clause", s);
  }

  // ------------------------------------------------ patterns

  function matchPattern(pat, v, env, binds) {
    switch (pat.p) {
      case "any": return true;
      case "bind": binds.push([pat.name, v, pat.isLet]); return true;
      case "tuple": {
        if (!(v instanceof STuple) || v.items.length !== pat.items.length) return false;
        return pat.items.every((p, i) => matchPattern(p, v.items[i], env, binds));
      }
      case "opt":
        if (v === NIL) return false;
        return matchPattern(pat.pat, v instanceof SOpt ? v.v : v, env, binds);
      case "is": return typeMatches(v, pat.type);
      case "as": {
        const u = v instanceof SOpt ? v.v : v;
        if (!typeMatches(u, pat.type)) return false;
        return matchPattern(pat.pat, u, env, binds);
      }
      case "case": {
        let u = v;
        if (pat.name === "none" && !pat.qual) return v === NIL;
        if (pat.name === "some" && !pat.qual) return v !== NIL && v instanceof SOpt && (!pat.sub || matchPattern(pat.sub[0], v.v, env, binds));
        if (u instanceof SOpt) u = u.v;
        if (u instanceof SEnum) {
          if (pat.qual) {
            const qd = typeDefs.get(pat.qual);
            if (qd && qd !== u.def && qd.kind === "enum") return false;
            if (!qd) return equals(u, evalExpr(pat.e, env));
          }
          if (u.name !== pat.name) {
            if (!u.def.cases.has(pat.name)) fail(`Type '${u.def.name}' has no member '${pat.name}'`, pat);
            return false;
          }
          if (!pat.sub) return true;
          const vals = u.vals?.items ?? [];
          if (pat.sub.length === 1 && vals.length > 1) return matchPattern(pat.sub[0], u.vals, env, binds);
          if (pat.sub.length !== vals.length) fail(`Pattern has ${pat.sub.length} element${pat.sub.length === 1 ? "" : "s"} but '${pat.name}' has ${vals.length}`, pat);
          return pat.sub.every((p, i) => matchPattern(p, vals[i], env, binds));
        }
        // not an enum: compare with the static member (e.g. .zero) or the qualified expression
        const target = pat.e ? evalExpr(pat.e, env) : implicitMember(pat.name, u, pat);
        return equals(v, target);
      }
      case "expr": {
        const e = pat.e;
        let pv = e.k === "implicit" ? implicitMember(e.name, v, e) : evalExpr(e, env);
        if (pv instanceof SRange) return rangeContains(pv, v instanceof SOpt ? v.v : v);
        if (typeof pv === "bigint" && typeof v === "number" && isLit(e)) pv = Number(pv);
        if (pv === NIL) return v === NIL;
        if (v instanceof SOpt && !(pv instanceof SOpt)) return equals(v.v, pv);
        checkComparable(v, pv, "~=", e);
        return equals(v, pv);
      }
    }
    return false;
  }

  function typeMatches(v, t) {
    if (!t) return true;
    if (t.k === "opt") return v === NIL || typeMatches(v instanceof SOpt ? v.v : v, t.of);
    if (t.k === "arr") return v instanceof SArray && v.items.every((x) => typeMatches(x, t.of));
    if (t.k === "dict") return v instanceof SDict;
    if (t.k === "tuple") return v instanceof STuple && v.items.length === t.items.length;
    if (t.k === "fn") return v instanceof SFunc || v instanceof SBuiltin || v instanceof SBound;
    const n = t.name;
    if (n === "Any") return true;
    if (n === "AnyObject") return v instanceof SObject;
    if (PRIM[n]) return typeof v === PRIM[n] && (n !== "Character" || chars(v).length === 1);
    if (n === "Set") return v instanceof SSet;
    if (n === "Error") return isErrorValue(v);
    if (v instanceof SStruct || v instanceof SObject || v instanceof SEnum) {
      for (let d = v.def; d; d = d.superDef) if (d.name === n) return true;
      return conformsTo(v.def, n);
    }
    return false;
  }

  // ------------------------------------------------ expressions

  function truthy(v, node) {
    if (typeof v === "boolean") return v;
    if (v instanceof SOpt || v === NIL) fail(`Optional type '${typeDesc(v)}' cannot be used as a boolean; test for '!= nil' instead`, node);
    fail(`Type '${typeDesc(v)}' cannot be used as a boolean${typeof v === "bigint" ? "; test for '!= 0' instead" : ""}`, node);
  }

  function evalExpr(e, env, hint = null) {
    switch (e.k) {
      case "num": return e.v;
      case "bool": return e.v;
      case "nil": return NIL;
      case "stmtexpr": {
        try { exec(e.s, env); } catch (x) { if (x instanceof Yield) return x.v; throw x; }
        fail(`'${e.s.k}' used as an expression needs a value in every branch`, e);
        break;
      }
      case "str": {
        let s = "";
        for (const p of e.parts) s += typeof p === "string" ? p : describe(evalExpr(p, env));
        return s;
      }
      case "id": return lookup(e.name, env, e);
      case "self": {
        const se = selfEnv(env);
        if (!se) fail("Cannot find 'self' in scope; 'self' is only available in methods", e);
        return se.self;
      }
      case "super": fail("'super' must be followed by a member, like super.init()", e);
      case "implicit": if (ui) { try { return implicitMember(e.name, hint, e); } catch (x) { if (!(x instanceof SwiftError)) throw x; const u = uiImplicit(e.name, e); return u !== NOT_FOUND ? u : ui.sym(e.name); } } return implicitMember(e.name, hint, e);
      case "paren": return evalExpr(e.e, env, hint);
      case "arr": {
        const elHint = hint?.k === "arr" ? hint.of : null;
        const items = e.items.map((x) => copyVal(evalExpr(x, env, elHint)));
        const anyHint = elHint && !(elHint.k === "name" && PRIM[elHint.name] === "number");
        if (!anyHint && items.some((x) => typeof x === "number")) items.forEach((x, i) => { if (typeof x === "bigint" && isLit(e.items[i])) items[i] = Number(x); });
        return new SArray(items);
      }
      case "dict": {
        const d = new SDict();
        e.entries.forEach(([k, v]) => {
          const kv = evalExpr(k, env), vv = copyVal(evalExpr(v, env, hint?.k === "dict" ? hint.val : null));
          const key = keyOf(kv, k);
          if (d.map.has(key)) fatal(`Dictionary literal contains duplicate keys (${describe(kv, true)})`, k);
          d.map.set(key, [kv, vv]);
        });
        const vals = [...d.map.values()];
        if (vals.some((x) => typeof x[1] === "number")) e.entries.forEach(([, vn], i) => { if (typeof vals[i][1] === "bigint" && isLit(vn)) vals[i][1] = Number(vals[i][1]); });
        return d;
      }
      case "tuple": return new STuple(e.items.map((x) => copyVal(evalExpr(x.e, env))), e.items.some((x) => x.label) ? e.items.map((x) => x.label) : null);
      case "closure": {
        let cenv = env;
        if (e.captures) { // [n] in: the closure keeps the value n had when it was made
          cenv = new Env(env, {});
          for (const c of e.captures) cenv.define(c.name, { v: copyVal(c.e ? evalExpr(c.e, env) : lookup(c.name, env, e)), isLet: true });
        }
        return new SFunc({ kind: "closure", name: "closure", params: e.params, body: e.body, ret: e.ret, env: cenv, node: e, closureLike: true });
      }
      case "call": return evalCall(e, env, hint);
      case "keypath": return new SBuiltin(`\\${e.root ?? ""}.${e.path.join(".")}`, (args, node) => {
        if (args.length !== 1) fail("A key path used as a function takes one argument", node);
        let v = args[0].v;
        for (const n of e.path) { if (n === "self") continue; if (v instanceof SOpt) v = v.v; v = getMember(v, n, e); }
        return v;
      });
      case "member": {
        if (e.base.k === "super") return superMember(e, env);
        const base = evalExpr(e.base, env);
        if (base?.def) checkAccess(base, e.name, env, e, false);
        return getMember(base, e.name, e, e.opt);
      }
      case "index": {
        let base = evalExpr(e.base, env);
        if (e.opt) { if (base === NIL) throw NILCHAIN; if (base instanceof SOpt) base = base.v; }
        return getIndex(base, e.args.map((a) => ({ label: a.label, v: evalExpr(a.e, env), e: a.e })), e);
      }
      case "force": {
        const v = evalExpr(e.e, env);
        if (v === NIL) fatal("Unexpectedly found nil while unwrapping an Optional value", e);
        if (v instanceof SOpt) return v.v;
        if (ui && (v instanceof SSym || v instanceof SView)) return v; // URL(string: "…")! and other framework values
        fail(`Cannot force unwrap value of non-optional type '${typeDesc(v)}'`, e);
      }
      case "chain": {
        try {
          const v = evalExpr(e.e, env);
          if (v === undefined) return undefined;
          return v instanceof SOpt || v === NIL ? v : new SOpt(v);
        } catch (x) { if (x === NILCHAIN) return NIL; throw x; }
      }
      case "un": {
        const v = evalExpr(e.e, env, hint);
        if (e.op === "!") { if (typeof v !== "boolean") truthy(v, e.e); return !v; }
        if (e.op === "-") {
          if (typeof v === "bigint") { if (v === INT_MIN) fatal("Arithmetic overflow", e); return -v; }
          if (typeof v === "number") return -v;
          return userOperator("-", [v], e) ?? fail(`Unary operator '-' cannot be applied to an operand of type '${typeDesc(v)}'`, e);
        }
        if (e.op === "+") return v;
        if (e.op === "~") { if (typeof v === "bigint") return ~v; }
        fail(`Unary operator '${e.op}' cannot be applied to an operand of type '${typeDesc(v)}'`, e);
      }
      case "bin": return evalBinary(e, env);
      case "assign": return evalAssign(e, env);
      case "tern": return truthy(evalExpr(e.c, env), e.c) ? evalExpr(e.a, env, hint) : evalExpr(e.b, env, hint);
      case "cast": return evalCast(e, env);
      case "range": {
        let lo = e.lo ? evalExpr(e.lo, env) : null, hi = e.hi ? evalExpr(e.hi, env) : null;
        if (typeof lo === "bigint" && typeof hi === "number" && isLit(e.lo)) lo = Number(lo);
        if (typeof hi === "bigint" && typeof lo === "number" && isLit(e.hi)) hi = Number(hi);
        if (lo !== null && hi !== null) {
          if (typeof lo !== typeof hi && !(lo instanceof SStrIndex && hi instanceof SStrIndex)) fail(`Binary operator '${e.op}' cannot be applied to operands of type '${typeDesc(lo)}' and '${typeDesc(hi)}'`, e);
          if (compare(lo, hi, e) > 0) fatal(`Range requires lowerBound <= upperBound`, e);
        }
        return new SRange(lo, hi, e.op === "...");
      }
      case "try": {
        tryDepth++;
        try { return evalTry(e, env, hint); } finally { tryDepth--; }
      }
      case "inout": {
        markMutated(e.e, env);
        checkMutable(e.e, env, e, "pass as inout");
        return new SRef(() => evalExpr(e.e, env), (v) => assignTo(e.e, v, env, e), e);
      }
      case "opfn": return new SBuiltin(e.op, (args, node) => binaryOp(e.op, args[0].v, args[1].v, node, null, null));
    }
    fail(`Unsupported expression '${e.k}'`, e);
  }

  function implicitMember(name, hint, node) {
    // hint: a value of the expected type, a type descriptor, or null
    let def = null;
    if (hint instanceof SEnum || hint instanceof SStruct || hint instanceof SObject) def = hint.def;
    else if (hint instanceof SOpt && (hint.v instanceof SEnum || hint.v instanceof SStruct)) def = hint.v.def;
    else if (hint && hint.k) { let t = hint; while (t.k === "opt") t = t.of; if (t.k === "name") def = typeDefs.get(t.name) ?? null; if (!def && t.k === "name" && BUILTIN_TYPES.has(t.name)) return builtinStatic(t.name, name, node); }
    else if (typeof hint === "number") return builtinStatic("Double", name, node);
    else if (typeof hint === "bigint") return builtinStatic("Int", name, node);
    if (def) return staticMember(new SType(def), name, node);
    if (name === "none") return NIL;
    if (name === "some") return new SBuiltin("some", (args) => new SOpt(args[0].v));
    if (["whitespaces", "whitespacesAndNewlines", "newlines", "decimalDigits", "letters", "punctuationCharacters", "alphanumerics", "uppercaseLetters", "lowercaseLetters"].includes(name)) return new SCharSet(name);
    // find an enum with that case
    const found = [];
    for (const d of new Set(typeDefs.values())) if (d.kind === "enum" && d.cases.has(name)) found.push(d);
    if (found.length === 1) return staticMember(new SType(found[0]), name, node);
    if (found.length > 1) {
      const user = found.filter((d) => !["FloatingPointRoundingRule", "ComparisonResult", "Result", "OutputFormatting", "StringEncoding"].includes(d.name));
      if (user.length === 1) return staticMember(new SType(user[0]), name, node);
      fail(`Ambiguous reference to '.${name}': write the type name, like ${found[0].name}.${name}`, node);
    }
    fail(`Cannot infer contextual base in reference to member '${name}'`, node);
  }

  function superMember(e, env) {
    const se = selfEnv(env);
    const owner = se?.method?.def;
    if (!owner?.superDef) fail("'super' members can only be used in a class with a superclass", e);
    const sup = owner.superDef;
    const c = findComputed(sup, e.name);
    if (c) return callFunction(c, [], e, se.self);
    if (e.name === "init") return new SBound(se.self, sup.inits.length ? sup.inits : findInits(sup), "init");
    const ms = findMethods(sup, e.name);
    if (ms) return new SBound(se.self, ms, e.name);
    if (se.self.fields?.has(e.name)) return se.self.fields.get(e.name);
    fail(`Value of type '${sup.name}' has no member '${e.name}'`, e);
  }
  function findInits(def) { for (let d = def; d; d = d.superDef) if (d.inits.length) return d.inits; return []; }

  /** min / max: an integer literal next to a Double is a Double, as Swift infers (`max(36, height - 20.5)`). */
  function literalsAsDouble(args) {
    const vs = args.map((a) => a.v);
    if (!vs.some((v) => typeof v === "number")) return vs;
    return vs.map((v, i) => (typeof v === "bigint" && args[i].e?.k === "num" ? Number(v) : v));
  }

  function evalArgs(args, env, hints = null) {
    return args.map((a, i) => ({ label: a.label, e: a.e, trailing: a.trailing, v: evalExpr(a.e, env, hints?.[i] ?? null) }));
  }

  function evalCall(e, env, hint) {
    tick(e);
    const c = e.callee;
    // [Int](), [String: Int]()
    if ((c.k === "arr" && c.items.length === 1 && isTypeExpr(c.items[0])) || (c.k === "dict" && c.entries.length === 1 && isTypeExpr(c.entries[0][0]))) {
      const args = evalArgs(e.args, env);
      if (c.k === "dict") { if (args.length) return builtinConstruct("Dictionary", args, e); return new SDict(); }
      return builtinConstruct("Array", args, e);
    }
    if (c.k === "member") {
      if (c.base.k === "super") {
        const se = selfEnv(env);
        const sup = se?.method?.def?.superDef;
        if (!sup) fail("'super' can only be used in a class with a superclass", c);
        const fns = c.name === "init" ? findInits(sup) : findMethods(sup, c.name);
        if (!fns?.length) {
          if (c.name === "init" && !fns?.length) { return undefined; } // implicit NSObject-style init
          fail(`Value of type '${sup.name}' has no member '${c.name}'`, c);
        }
        return callFunction(fns, evalArgs(e.args, env), e, se.self, { superInit: c.name === "init" });
      }
      if (c.name === "init" && c.base.k === "self") {
        const se = selfEnv(env);
        const self = se.self;
        if (self?.uiInit) { self.result = ui.call(new SSym([self.uiInit]), evalArgs(e.args, env), e); return undefined; }
        const inits = self.def.inits;
        return callFunction(inits, evalArgs(e.args, env), e, self);
      }
      let base = evalExpr(c.base, env);
      if (c.opt) { if (base === NIL) throw NILCHAIN; if (base instanceof SOpt) base = base.v; }
      if (base instanceof SOpt || base === NIL) {
        if (base === NIL && (c.name === "map" || c.name === "flatMap")) return NIL; // Optional.map on nil gives nil
        if (base instanceof SOpt && (c.name === "map" || c.name === "flatMap")) {
          const r = callValue(evalArgs(e.args, env)[0].v, [{ v: base.v }], e);
          return c.name === "map" ? new SOpt(r) : r;
        }
        fail(`Value of optional type '${typeDesc(base)}' must be unwrapped to refer to member '${c.name}' of wrapped base type '${base === NIL ? "Any" : typeDesc(base.v)}'`, c);
      }
      if (base?.def) checkAccess(base, c.name, env, c, false);
      // Static dispatch: a method that is only in a protocol extension (not a requirement) is picked by the variable's
      // declared protocol type, not by the value's real type. `let p: P = S(); p.hi()` runs the extension's hi().
      if (c.base.k === "id" && base?.def) {
        const t = findBinding(c.base.name, env)?.b?.type;
        const pd = t?.k === "name" ? typeDefs.get(t.name) : null;
        if (pd?.kind === "protocol" && pd.defaults && !protocolRequires(pd, c.name)) {
          const fns = pd.defaults.methods.get(c.name);
          if (fns) return callFunction(fns, evalArgs(e.args, env), e, base);
        }
      }
      return callMethod(base, c.name, e, env, c.base);
    }
    if (c.k === "implicit") {
      let target;
      if (ui) { try { target = implicitMember(c.name, hint, c); } catch (x) { if (!(x instanceof SwiftError)) throw x; const u = uiImplicit(c.name, c); target = u !== NOT_FOUND ? u : ui.sym(c.name); } }
      else target = implicitMember(c.name, hint, c);
      return callValue(target, evalArgs(e.args, env), e);
    }
    if (e.opt) {
      let f = evalExpr(c, env);
      if (f === NIL) throw NILCHAIN;
      if (f instanceof SOpt) f = f.v;
      return callValue(f, evalArgs(e.args, env), e, { env });
    }
    let f;
    if (c.k === "id") {
      const found = findBinding(c.name, env);
      if (!found && c.name === "print") return builtinPrint(evalArgs(e.args, env), e, false);
      if (found?.member) {
        const self = found.env.self;
        return callMethod(self, c.name, e, env, { k: "self", line: c.line, col: c.col, implicit: true });
      }
      // implicit self inside `extension View`: `navigationDestination(…)` is a modifier on self
      if (!found && ui && !(c.name in GLOBALS) && !/^[A-Z]/.test(c.name) && builtinExt.has("View") && typeEnvDef(env) === builtinExt.get("View")) {
        const se = selfEnv(env);
        if (se) return callMethod(se.self, c.name, e, env, { k: "self", line: c.line, col: c.col, implicit: true });
      }
      // implicit self inside an extension of a built-in type: `extension String { func shout() -> String { uppercased() } }`
      if (!found && !(c.name in GLOBALS) && BUILTIN_METHODS.has(c.name)) {
        const se = selfEnv(env);
        if (se && builtinKind(se.self)) return callMethod(se.self, c.name, e, env, { k: "self", line: c.line, col: c.col, implicit: true });
      }
      f = lookup(c.name, env, c);
    } else f = evalExpr(c, env);
    const hints = f instanceof SFunc && f.kind !== "closure" ? null : null;
    const args = evalArgs(e.args, env, hints);
    if (f instanceof SFunc || Array.isArray(f)) {
      const fns = Array.isArray(f) ? f : [f];
      if (fns[0].kind !== "closure") {
        // re-evaluate implicit-member arguments with the parameter types as hints
        const [fn, matched] = pickOverload(fns.length === 1 ? fns[0] : fns, args, e);
        matched.forEach((m) => { if (m.a && m.a.e.k === "implicit") m.a.v = implicitMember(m.a.e.name, m.p.type, m.a.e); });
        return callFunction(fn, args, e, fn.boundSelf);
      }
    }
    return callValue(f, args, e, { env });
  }
  const isTypeExpr = (x) => x.k === "id" && /^[A-Z]/.test(x.name) || x.k === "arr" || x.k === "dict";

  function callMethod(base, name, e, env, baseNode) {
    // .modifier(MyModifier()): a ViewModifier's body(content:) wraps the view
    if (ui && name === "modifier" && e.args.length === 1 && (isUI(base) || base instanceof SStruct)) {
      const m = evalExpr(e.args[0].e, env);
      const body = (m instanceof SStruct || m instanceof SObject) ? findMethods(m.def, "body") : null;
      if (body) return callFunction(body, [{ label: "content", v: base }], e, m);
    }
    const viewExt = ui && builtinExt.get("View")?.methods.get(name);
    if (viewExt && (isUI(base) || ((base instanceof SStruct || base instanceof SObject) && !findMethods(base.def, name)))) return callFunction(viewExt, evalArgs(e.args, env), e, base);
    if (ui && isUI(base)) {
      const ms = uiExtOf(base)?.methods.get(name);
      if (ms) return callFunction(ms, evalArgs(e.args, env), e, base);
      return callValue(ui.member(base, name, e), evalArgs(e.args, env), e);
    }
    if (base instanceof SStruct || base instanceof SObject || base instanceof SEnum) {
      const ms = findMethods(base.def, name);
      if (ms) {
        const fns = ms;
        if (fns.some((f) => f.declMutating) && !(base instanceof SObject)) { checkMutable(baseNode, env, e, `use mutating member '${name}'`); markMutated(baseNode, env); }
        const args = evalArgs(e.args, env);
        const [fn, matched] = pickOverload(fns, args, e);
        matched.forEach((m) => { if (m.a && m.a.e.k === "implicit") m.a.v = implicitMember(m.a.e.name, m.p.type, m.a.e); });
        return callFunction(fn, args, e, base);
      }
      const member = getMember(base, name, e);
      return callValue(member, evalArgs(e.args, env), e);
    }
    if (base instanceof SType) {
      if (base.def) {
        if (name === "init") return construct(base, evalArgs(e.args, env), e);
        const ms = findMethods(base.def, name, true);
        if (ms) return callFunction(ms, evalArgs(e.args, env), e, base);
        return callValue(staticMember(base, name, e), evalArgs(e.args, env), e);
      }
      return builtinStaticCall(base.name, name, evalArgs(e.args, env), e);
    }
    if (base instanceof STuple || base instanceof SFunc) return callValue(getMember(base, name, e), evalArgs(e.args, env), e);
    // builtin types: user extensions first for names the builtin doesn't have
    const ext = builtinExt.get(builtinKind(base));
    const extFns = ext?.methods.get(name);
    if (extFns && !BUILTIN_METHODS.has(name)) {
      if (extFns.some((f) => f.declMutating)) { checkMutable(baseNode, env, e, `use mutating member '${name}'`); markMutated(baseNode, env); }
      const args = evalArgs(e.args, env);
      if (extFns.some((f) => f.declMutating) && typeof base !== "object") {
        let cur = base;
        const r = callFunction(extFns, args, e, base, { onSelf: (v) => { cur = v; } });
        if (cur !== base) assignTo(baseNode, cur, env, e);
        return r;
      }
      return callFunction(extFns, args, e, base);
    }
    const args = evalArgs(e.args, env);
    return callBuiltinMethod(base, name, args, e, baseNode, env);
  }

  function checkMutable(node, env, at, what) {
    if (!node) return;
    switch (node.k) {
      case "id": {
        const f = findBinding(node.name, env);
        if (!f) return;
        if (f.member) { const se = f.env; if (!se.selfMutable && !(se.self instanceof SObject) && !(se.self.fields?.get(node.name) instanceof SBox)) fail(`Cannot ${what} on immutable value: 'self' is immutable (mark the method 'mutating')`, at); return; }
        const b = f.b;
        if (b.ref || b.v instanceof SBox) return; // a Binding writes through to its source
        if (b.isLet && !(b.v instanceof SObject) && !(b.v instanceof SSym && b.v.gx)) fail(`Cannot ${what} on immutable value: '${node.name}' is a 'let' constant`, at);
        return;
      }
      case "self": {
        const se = selfEnv(env);
        if (se && !se.selfMutable && !(se.self instanceof SObject)) fail(`Cannot ${what} on immutable value: 'self' is immutable (mark the method 'mutating')`, at);
        return;
      }
      case "member": {
        const base = tryRead(node.base, env);
        if (base instanceof SBox) return; // $item.wrappedValue…: the binding writes through
        if (base instanceof SObject || base instanceof SType) {
          if (base instanceof SObject) { const prop = findStoredProp(base.def, node.name); if (prop?.isLet) fail(`Cannot ${what} on immutable value: '${node.name}' is a 'let' constant`, at); }
          return;
        }
        if (base instanceof SStruct) { const prop = findStoredProp(base.def, node.name); if (prop?.isLet) fail(`Cannot ${what} on immutable value: '${node.name}' is a 'let' constant`, at); }
        return checkMutable(node.base, env, at, what);
      }
      case "index": case "force": case "chain": case "paren": return checkMutable(node.base ?? node.e, env, at, what);
      case "call": fail(`Cannot ${what} on immutable value: function call returns immutable value`, at);
    }
  }
  function findStoredProp(def, name) { for (let d = def; d; d = d.superDef) { const p = d.stored.find((s) => s.name === name); if (p) return p; } return null; }

  // ------------------------------------------------ assignment

  function evalAssign(e, env) {
    if (e.op === "=") {
      if (e.target.k === "id" && e.target.name === "_") { evalExpr(e.value, env); return undefined; }
      const hint = e.value.k === "implicit" || e.value.k === "call" && e.value.callee.k === "implicit" ? tryRead(e.target, env) ?? targetType(e.target, env) : targetType(e.target, env);
      let v = copyVal(evalExpr(e.value, env, hint));
      if (e.target.k === "tuple") {
        if (!(v instanceof STuple) || v.items.length !== e.target.items.length) fail(`Cannot assign value of type '${typeDesc(v)}' to a tuple of ${e.target.items.length}`, e);
        e.target.items.forEach((t, i) => assignTo(t.e, v.items[i], env, e, e.value.k === "tuple" ? e.value.items[i].e : null));
        return undefined;
      }
      assignTo(e.target, v, env, e, e.value);
      return undefined;
    }
    const op = e.op.slice(0, -1);
    const cur = evalExpr(e.target, env);
    const rhs = evalExpr(e.value, env);
    let v;
    if (op === "+" && cur instanceof SArray) { if (!(rhs instanceof SArray)) fail(`Binary operator '+=' cannot be applied to operands of type '${typeDesc(cur)}' and '${typeDesc(rhs)}'`, e); v = new SArray([...cur.items, ...rhs.items.map(copyVal)]); }
    else v = binaryOp(op, cur, rhs, e, e.target, e.value, true);
    assignTo(e.target, v, env, e, null);
    return undefined;
  }

  function targetType(t, env) {
    if (t.k === "id") { const f = findBinding(t.name, env); return f?.b?.type ?? null; }
    return null;
  }

  function assignTo(t, v, env, node, valueNode = null) {
    switch (t.k) {
      case "id": {
        if (t.name === "_") return;
        // _name = State(initialValue: …) in an init: the property wrapper's storage, which is the property here
        if (ui && t.name[0] === "_" && t.name.length > 1 && !findBinding(t.name, env) && findBinding(t.name.slice(1), env)) return assignTo({ ...t, name: t.name.slice(1) }, v, env, node, valueNode);
        const f = findBinding(t.name, env);
        // ForEach($items) { $item in … item.done = true }: writing item writes through the binding $item
        if (!f && ui) for (let e = env; e; e = e.parent) { const pb = e.vars.get("$" + t.name); if (pb && pb.v instanceof SBox) { pb.v.set(v); return; } }
        if (!f) lookup(t.name, env, t);
        if (f.member) {
          const se = f.env;
          if (!se.selfMutable && !(se.self instanceof SObject) && !(se.self.fields?.get(t.name) instanceof SBox)) fail(`Cannot assign to property: 'self' is immutable (mark the method 'mutating')`, t);
          setMember(se.self, t.name, v, valueNode ?? t, env);
          return;
        }
        const b = f.b;
        if (b.ref) { b.ref.set(v); return; }
        if (b.computed) { if (!b.computed.set) fail(`Cannot assign to value: '${t.name}' is a get-only property`, t); callFunction(b.computed.set, [{ v }], t, undefined); return; }
        if (b.isLet && b.v !== UNINIT) fail(`Cannot assign to value: '${t.name}' is a 'let' constant`, t);
        if (b.v !== UNINIT && b.decl) { const r = varDecls.get(b.decl); if (r) r.mutated = true; }
        if (b.v === UNINIT && b.decl) { const r = varDecls.get(b.decl); if (r && r.uninit) { r.uninit = false; } else if (r) r.mutated = true; }
        let nv = coerce(v, b.type, valueNode, "type");
        if (b.type && !PRIM[b.type.name] && b.type.k !== "opt" && b.v !== UNINIT) {
          const want = typeof b.v, got = typeof nv;
          if (want !== got && (want !== "object" || got !== "object") && b.v !== undefined) fail(`Cannot assign value of type '${typeDesc(nv)}' to type '${typeDesc(b.v)}'`, valueNode ?? t);
        }
        if (!b.type && b.v !== UNINIT && typeof b.v !== typeof nv) fail(`Cannot assign value of type '${typeDesc(nv)}' to type '${typeDesc(b.v)}'`, valueNode ?? t);
        const old = b.v;
        if (b.willSet) runVarObserver(b, b.willSet, nv, t);
        b.v = nv;
        if (b.didSet) runVarObserver(b, b.didSet, old, t);
        return;
      }
      case "self": {
        const se = selfEnv(env);
        if (!se) fail("Cannot find 'self' in scope", t);
        if (!se.selfMutable) fail("Cannot assign to value: 'self' is immutable (mark the method 'mutating')", t);
        if (se.onSelf) { se.self = v; se.onSelf(v); return; }
        const self = se.self;
        if (self instanceof SStruct && v instanceof SStruct) { self.fields = new Map(v.fields); return; }
        if (self instanceof SEnum && v instanceof SEnum) { self.name = v.name; self.vals = v.vals; return; }
        fail("Cannot assign to 'self' here", t);
        return;
      }
      case "member": {
        let base;
        if (t.base.k === "self") { const se = selfEnv(env); base = se?.self; if (!(base instanceof SObject) && se && !se.selfMutable && !se.inInit && !(base?.fields?.get(t.name) instanceof SBox)) fail(`Cannot assign to property: 'self' is immutable (mark the method 'mutating')`, t); }
        else {
          base = evalExpr(t.base, env);
          if (t.opt) { if (base === NIL) throw NILCHAIN; if (base instanceof SOpt) base = base.v; }
          else if (base instanceof SOpt || base === NIL) fail(`Value of optional type '${typeDesc(base)}' must be unwrapped to refer to member '${t.name}'`, t);
          // binding.wrappedValue = x writes the binding’s source, even when the binding itself is a let or computed property
          if (base instanceof SBox && t.name === "wrappedValue") { base.set(typeof v === "bigint" && typeof base.get() === "number" ? Number(v) : v); return; } // 212 into a Binding<Double> is 212.0
          if (!(base instanceof SObject) && !(base instanceof SType)) checkMutable(t.base, env, t, "assign to property");
          markMutated(t.base, env);
          if (base?.def) checkAccess(base, t.name, env, t, true);
        }
        setMember(base, t.name, v, valueNode ?? t, env);
        // Writing a property of a struct writes the whole struct back, so the owner's didSet runs (o.inner.v = 5 fires inner's didSet).
        if (base instanceof SStruct && t.base.k !== "self" && ["member", "id", "index"].includes(t.base.k) && !t.opt) assignTo(t.base, base, env, node);
        return;
      }
      case "index": {
        let base = evalExpr(t.base, env);
        if (t.opt) { if (base === NIL) throw NILCHAIN; if (base instanceof SOpt) base = base.v; }
        checkMutable(t.base, env, t, "assign through subscript");
        markMutated(t.base, env);
        const args = t.args.map((a) => ({ label: a.label, v: evalExpr(a.e, env), e: a.e }));
        if (typeof base === "string") fail("Cannot assign through subscript: strings are immutable by index; build a new string instead", t);
        setIndex(base, args, v, t, valueNode);
        return;
      }
      case "force": {
        const cur = evalExpr(t.e, env);
        if (cur === NIL) fatal("Unexpectedly found nil while unwrapping an Optional value", t);
        assignTo(t.e, new SOpt(v), env, node);
        return;
      }
      case "chain": {
        try { assignTo(t.e, v, env, node, valueNode); } catch (x) { if (x !== NILCHAIN) throw x; }
        return;
      }
      case "paren": return assignTo(t.e, v, env, node, valueNode);
    }
    fail("Cannot assign to this expression", t);
  }
  // `private` members are visible only inside the type (its body, extensions and nested types). `fileprivate` is always
  // visible because a Playground is one file.
  function checkAccess(base, name, env, node, setting) {
    if (!(base instanceof SStruct || base instanceof SObject || base instanceof SEnum)) return;
    for (let d = base.def; d; d = d.superDef) {
      const a = d.access?.get(name);
      if (!a) continue;
      if (a.kind === "fileprivate") return;
      let inside = false;
      for (let x = env; x && !inside; x = x.parent) if (x.typeDef === d) inside = true;
      for (let x = env; x && !inside; x = x.parent) if (x.self !== undefined && x.self?.def === d) inside = true;
      if (inside) return;
      if (a.priv) fail(`'${name}' is inaccessible due to 'private' protection level`, node);
      if (setting && a.privSet) fail(`Cannot assign to property: '${name}' setter is inaccessible`, node);
      return;
    }
  }
  function evalTry(e, env, hint) {
    if (e.mode === "") return evalExpr(e.e, env, hint);
    try {
      const v = evalExpr(e.e, env, hint);
      if (e.mode === "?") return v instanceof SOpt || v === NIL ? v : new SOpt(v);
      return v;
    } catch (x) {
      if (!(x instanceof Thrown)) throw x;
      if (e.mode === "?") return NIL;
      fatal(`'try!' expression unexpectedly raised an error: ${describe(x.v, true)}`, e);
    }
  }
  function runVarObserver(b, obs, value, node) {
    const f = mkFunc({ name: "observer", params: [{ label: null, name: obs.param }], body: obs.body }, b.obsEnv);
    callFunction(f, [{ v: value }], node, undefined);
  }

  // ------------------------------------------------ operators

  function evalBinary(e, env) {
    const op = e.op;
    if (op === "&&" || op === "||") {
      const l = evalExpr(e.l, env);
      if (typeof l !== "boolean") truthy(l, e.l);
      if (op === "&&" ? !l : l) return l;
      const r = evalExpr(e.r, env);
      if (typeof r !== "boolean") truthy(r, e.r);
      return r;
    }
    if (op === "??") {
      const l = evalExpr(e.l, env);
      if (l === NIL) {
        const r = evalExpr(e.r, env);
        // `let o: Double? = nil; o ?? 0` — the literal takes the optional's wrapped type.
        if (typeof r === "bigint" && isLit(e.r) && e.l.k === "id") {
          const t = findBinding(e.l.name, env)?.b?.type;
          if (t?.k === "opt" && ["Double", "Float", "CGFloat"].includes(t.of?.name)) return Number(r);
        }
        // `Double(text) ?? 0` — a failed Double(...) conversion: the literal is a Double too.
        if (typeof r === "bigint" && isLit(e.r) && e.l.k === "call" && e.l.callee?.k === "id" && ["Double", "Float", "CGFloat"].includes(e.l.callee.name)) return Number(r);
        return r;
      }
      if (l instanceof SOpt) return l.v;
      return l;
    }
    if (e.l.k === "implicit" && e.r.k !== "implicit") { // .pi * r: the other side gives the type
      const r = evalExpr(e.r, env, null);
      return binaryOp(op, evalExpr(e.l, env, r), r, e, e.l, e.r);
    }
    const l = evalExpr(e.l, env, null);
    const r = evalExpr(e.r, env, e.r.k === "implicit" ? l : null);
    return binaryOp(op, l, r, e, e.l, e.r);
  }

  function userOperator(op, vals, node) {
    const v = vals.find((x) => x instanceof SStruct || x instanceof SObject || x instanceof SEnum);
    if (!v) return undefined;
    const fns = findMethods(v.def, op, true);
    if (!fns) return undefined;
    return callFunction(fns, vals.map((x) => ({ v: x })), node, new SType(v.def));
  }

  function checkComparable(l, r, op, node) {
    if (l === NIL || r === NIL || l instanceof SOpt || r instanceof SOpt) return;
    const tl = typeof l, tr = typeof r;
    if ((tl !== "object" || tr !== "object") && tl !== tr) fail(`Binary operator '${op}' cannot be applied to operands of type '${typeDesc(l)}' and '${typeDesc(r)}'`, node);
  }

  function binaryOp(op, l, r, node, ln, rn, compound = false) {
    // integer literals become Double next to a Double
    if (typeof l === "bigint" && typeof r === "number" && isLit(ln)) l = Number(l);
    // dict[key, default: 0] += 1.5: the literal default takes the Double type, as in Swift
    if (typeof l === "bigint" && typeof r === "number" && ln?.k === "index" && ln.args?.some((a) => a.label === "default" && isLit(a.e))) l = Number(l);
    if (typeof r === "bigint" && typeof l === "number" && isLit(rn)) r = Number(r);
    const opName = compound ? op + "=" : op;
    switch (op) {
      case "==": case "!=": {
        if ((l instanceof SStruct || l instanceof SObject || l instanceof SEnum) && findMethods(l.def, "==", true)) {
          const eq = truthy(userOperator("==", [l, r], node), node);
          return op === "==" ? eq : !eq;
        }
        if (l !== NIL && r !== NIL && !(l instanceof SOpt) && !(r instanceof SOpt)) checkComparable(l, r, op, node);
        if (typeof l === "bigint" && typeof r === "number" || typeof l === "number" && typeof r === "bigint") fail(`Binary operator '${op}' cannot be applied to operands of type '${typeDesc(l)}' and '${typeDesc(r)}'`, node);
        const eq = equals(l, r);
        return op === "==" ? eq : !eq;
      }
      case "===": case "!==": {
        const same = l === r || (l instanceof SOpt && r instanceof SOpt && l.v === r.v) || (l instanceof SOpt && l.v === r) || (r instanceof SOpt && r.v === l);
        return op === "===" ? same : !same;
      }
      case "<": case ">": case "<=": case ">=": {
        if (l instanceof SStruct || l instanceof SObject || (l instanceof SEnum && findMethods(l.def, "<", true))) {
          const direct = findMethods(l.def, op, true);
          if (direct) return truthy(userOperator(op, [l, r], node), node);
          if (!findMethods(l.def, "<", true)) fail(`Binary operator '${op}' cannot be applied to two '${l.def.name}' operands (add 'static func <' for Comparable)`, node);
          const lt = (a, b) => truthy(userOperator("<", [a, b], node), node);
          return op === "<" ? lt(l, r) : op === ">" ? lt(r, l) : op === "<=" ? !lt(r, l) : !lt(l, r);
        }
        if (l instanceof SOpt || r instanceof SOpt || l === NIL || r === NIL) fail(`Binary operator '${op}' cannot be applied to optional operands; unwrap them first`, node);
        checkComparable(l, r, op, node);
        const c = compare(l, r, node);
        return op === "<" ? c < 0 : op === ">" ? c > 0 : op === "<=" ? c <= 0 : c >= 0;
      }
    }
    if (typeof l === "bigint" && typeof r === "bigint") {
      let v;
      switch (op) {
        case "+": v = l + r; break;
        case "-": v = l - r; break;
        case "*": v = l * r; break;
        case "/": if (r === 0n) fatal("Division by zero", node); v = l / r; break;
        case "%": if (r === 0n) fatal("Division by zero in remainder operation", node); v = l % r; break;
        case "&": return l & r;
        case "|": return l | r;
        case "^": return l ^ r;
        case "&+": return BigInt.asIntN(64, l + r); // wrapping arithmetic: no overflow trap
        case "&-": return BigInt.asIntN(64, l - r);
        case "&*": return BigInt.asIntN(64, l * r);
        case "<<": return BigInt.asIntN(64, l << r);
        case ">>": return l >> r;
        default: fail(`Unsupported operator '${op}'`, node);
      }
      if (v > INT_MAX || v < INT_MIN) fatal("Arithmetic overflow", node);
      return v;
    }
    if (typeof l === "number" && typeof r === "number") {
      switch (op) {
        case "+": return l + r;
        case "-": return l - r;
        case "*": return l * r;
        case "/": return l / r;
        case "%": fail("'%' is unavailable: for floating point numbers use truncatingRemainder(dividingBy:) instead", node);
      }
    }
    if (op === "+" && typeof l === "string" && typeof r === "string") return l + r;
    if (op === "+" && l instanceof SArray && r instanceof SArray) return new SArray([...l.items.map(copyVal), ...r.items.map(copyVal)]);
    // Text("Hello ") + Text("World").bold(): one line of text in several styles
    const isText = (x) => x instanceof SView && (x.kind === "Text" || x.kind === "__textcat");
    if (op === "+" && isText(l) && isText(r)) return new SView("__textcat", [{ label: null, v: l }, { label: null, v: r }]);
    const u = userOperator(op, [l, r], node);
    if (u !== undefined) return u;
    if (l instanceof SOpt || r instanceof SOpt || l === NIL || r === NIL) fail(`Value of optional type '${typeDesc(l instanceof SOpt || l === NIL ? l : r)}' must be unwrapped to a value of type '${typeDesc(l instanceof SOpt ? l.v : r instanceof SOpt ? r.v : l)}'`, node);
    fail(`Binary operator '${opName}' cannot be applied to operands of type '${typeDesc(l)}' and '${typeDesc(r)}'`, node);
  }

  function equals(a, b) {
    if (a === b) return true;
    if (a instanceof SSym && b instanceof SSym) return a.path.join(".") === b.path.join(".");
    if (a === NIL || b === NIL) return false;
    if (a instanceof SOpt) return b instanceof SOpt ? equals(a.v, b.v) : equals(a.v, b);
    if (b instanceof SOpt) return equals(a, b.v);
    if (typeof a === "bigint" && typeof b === "number") return Number(a) === b;
    if (typeof a === "number" && typeof b === "bigint") return a === Number(b);
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
    if (a instanceof SArray && b instanceof SArray) return a.items.length === b.items.length && a.items.every((x, i) => equals(x, b.items[i]));
    if (a instanceof STuple && b instanceof STuple) return a.items.length === b.items.length && a.items.every((x, i) => equals(x, b.items[i]));
    if (a instanceof SDict && b instanceof SDict) return a.map.size === b.map.size && [...a.map].every(([k, e]) => b.map.has(k) && equals(e[1], b.map.get(k)[1]));
    if (a instanceof SSet && b instanceof SSet) return a.map.size === b.map.size && [...a.map.keys()].every((k) => b.map.has(k));
    if (a instanceof SRange && b instanceof SRange) return equals(a.lo, b.lo) && equals(a.hi, b.hi) && a.closed === b.closed;
    if (a instanceof SEnum && b instanceof SEnum) return a.def === b.def && a.name === b.name && (!a.vals || equals(a.vals, b.vals));
    if (a instanceof SStruct && b instanceof SStruct) {
      if (a.def !== b.def) return false;
      const eq = findMethods(a.def, "==", true);
      if (eq) return !!callFunction(eq, [{ v: a }, { v: b }], null, new SType(a.def));
      return [...a.fields].every(([k, x]) => equals(x, b.fields.get(k)));
    }
    if (a instanceof SObject && b instanceof SObject) {
      const eq = findMethods(a.def, "==", true);
      if (eq) return !!callFunction(eq, [{ v: a }, { v: b }], null, new SType(a.def));
      return false;
    }
    if (a instanceof SStrIndex && b instanceof SStrIndex) return a.i === b.i;
    if (a instanceof SType && b instanceof SType) return a.def === b.def && a.name === b.name;
    return false;
  }

  function compare(a, b, node) {
    if (typeof a === "bigint" && typeof b === "bigint") return a < b ? -1 : a > b ? 1 : 0;
    if ((typeof a === "number" || typeof a === "bigint") && (typeof b === "number" || typeof b === "bigint")) { const x = Number(a), y = Number(b); return x < y ? -1 : x > y ? 1 : 0; }
    if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
    if (typeof a === "boolean") fail("Binary operator '<' cannot be applied to two 'Bool' operands", node);
    if (a instanceof STuple && b instanceof STuple) {
      for (let i = 0; i < Math.min(a.items.length, b.items.length); i++) { const c = compare(a.items[i], b.items[i], node); if (c) return c; }
      return 0;
    }
    if (a instanceof SStrIndex && b instanceof SStrIndex) return a.i - b.i;
    if (a instanceof SEnum && b instanceof SEnum && a.def === b.def) {
      if (findMethods(a.def, "<", true)) return truthy(userOperator("<", [a, b], node)) ? -1 : truthy(userOperator("<", [b, a], node)) ? 1 : 0;
      if (!conformsTo(a.def, "Comparable")) fail(`Referencing operator function '<' requires that '${a.def.name}' conform to 'Comparable'`, node);
      return a.def.cases.get(a.name).index - b.def.cases.get(b.name).index;
    }
    if ((a instanceof SStruct || a instanceof SObject) && findMethods(a.def, "<", true)) {
      return truthy(userOperator("<", [a, b], node)) ? -1 : truthy(userOperator("<", [b, a], node)) ? 1 : 0;
    }
    fail(`Values of type '${typeDesc(a)}' can't be compared with '<' (add Comparable conformance)`, node);
  }

  function evalCast(e, env) {
    const v = evalExpr(e.e, env);
    const t = e.type;
    if (e.op === "is") return typeMatches(v instanceof SOpt ? v.v : v, t);
    if (e.op === "as") {
      if (t.k === "name" && PRIM[t.name] === "number" && typeof v === "bigint" && isLit(e.e)) return Number(v);
      if (t.k === "name" && t.name === "Set" && v instanceof SArray) return setFrom(v.items);
      return coerce(v, t, e.e, "type");
    }
    const u = v instanceof SOpt ? v.v : v;
    const ok = v !== NIL && typeMatches(u, t);
    if (e.op === "as?") return ok ? new SOpt(u) : NIL;
    if (!ok) fatal(`Could not cast value of type '${typeDesc(u)}' to '${typeStr(t)}'`, e);
    return u;
  }

  // ------------------------------------------------ collections

  function keyOf(v, node) {
    switch (typeof v) {
      case "bigint": return "i" + v;
      case "number": return "d" + v;
      case "string": return "s" + v;
      case "boolean": return "b" + v;
    }
    if (v === NIL) return "nil";
    if (v instanceof SOpt) return "?" + keyOf(v.v, node);
    if (v instanceof SEnum) return "e" + v.def.name + "." + v.name + (v.vals ? keyOf(v.vals, node) : "");
    if (v instanceof STuple) return "(" + v.items.map((x) => keyOf(x, node)).join(",") + ")";
    if (v instanceof SStruct) return "S" + v.def.name + "{" + [...v.fields].map(([k, x]) => k + ":" + keyOf(x, node)).join(",") + "}";
    if (v instanceof SObject) return "o" + v.oid;
    if (v instanceof SArray) return "[" + v.items.map((x) => keyOf(x, node)).join(",") + "]";
    if (v instanceof SStrIndex) return "x" + v.i;
    fail(`Type '${typeDesc(v)}' does not conform to protocol 'Hashable'`, node);
  }
  function hashString(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  function setFrom(items, node) { const s = new SSet(); for (const x of items) s.map.set(keyOf(x, node), x); return s; }
  function dictGet(d, k, node) { const e = d.map.get(keyOf(k, node)); return e ? e[1] : undefined; }
  function dictSet(d, k, v, node) { const key = keyOf(k, node); const e = d.map.get(key); if (e) e[1] = v; else d.map.set(key, [k, v]); }

  function rangeBounds(r, count, node) {
    const lo = r.lo === null ? 0 : Number(r.lo);
    let hi = r.hi === null ? count : Number(r.hi) + (r.closed ? 1 : 0);
    if (lo < 0 || hi > count || lo > hi) fatal("Index out of range", node);
    return [lo, hi];
  }
  function rangeContains(r, v) {
    if (r.lo !== null && compare(v, r.lo) < 0) return false;
    if (r.hi !== null) { const c = compare(v, r.hi); if (r.closed ? c > 0 : c >= 0) return false; }
    return true;
  }
  function rangeItems(r, node) {
    if (typeof r.lo !== "bigint" || typeof (r.hi ?? 0n) !== "bigint") {
      if (typeof r.lo === "string" && typeof r.hi === "string") {
        const a = r.lo.codePointAt(0), b = r.hi.codePointAt(0) - (r.closed ? 0 : 1);
        const out = []; for (let c = a; c <= b; c++) out.push(String.fromCodePoint(c)); return out;
      }
      fail(`Range of type '${typeDesc(r)}' can't be iterated; use stride(from:to:by:) for Doubles`, node);
    }
    if (r.hi === null) fail("A one-sided range can't be iterated here", node);
    const end = r.closed ? r.hi : r.hi - 1n;
    const n = Number(end - r.lo + 1n);
    if (n > 5_000_000) fatal("Range is too large for the Playground", node);
    const out = new Array(Math.max(0, n));
    for (let i = 0; i < n; i++) out[i] = r.lo + BigInt(i);
    return out;
  }

  function toList(v, node) {
    if (v instanceof SArray) return v.items;
    if (v instanceof SRange) return rangeItems(v, node);
    if (typeof v === "string") return chars(v);
    if (v instanceof SSet) return [...v.map.values()];
    if (v instanceof SDict) return [...v.map.values()].map(([k, x]) => new STuple([k, x], ["key", "value"]));
    if (v instanceof SOpt || v === NIL) fail(`For-in loop requires '${typeDesc(v)}' to conform to 'Sequence'; did you mean to unwrap the optional?`, node);
    fail(`For-in loop requires '${typeDesc(v)}' to conform to 'Sequence'`, node);
  }
  function iterate(v, node) { return toList(v, node).slice(); }

  /** A type's own subscript (subscript(row:col:) -> T), as the method "subscript" or its setter "subscript=". */
  function userSubscript(base, name) {
    if (base instanceof SStruct || base instanceof SObject || base instanceof SEnum) return base.def ? findMethods(base.def, name) : null;
    if (base instanceof SType && base.def) return findMethods(base.def, name, true);
    return null;
  }

  /** %.Nf as C's printf writes it: an exact tie rounds to the even digit (2.25 → "2.2"); JS toFixed rounds it up. */
  function printfFixed(x, p) {
    if (!Number.isFinite(x) || p > 60) return x.toFixed(Math.min(p, 100));
    const long = Math.abs(x).toFixed(Math.min(100, p + 40));
    const dot = long.indexOf(".");
    const tail = long.slice(dot + 1 + p);
    if (!/^50*$/.test(tail)) return x.toFixed(p);
    // a tie: keep the digits as they are when the last one is even, otherwise round up as toFixed does
    const kept = p ? long.slice(0, dot + 1 + p) : long.slice(0, dot);
    const last = kept.replace(".", "").slice(-1);
    const out = Number(last) % 2 === 0 ? kept : x < 0 ? (-Math.abs(x)).toFixed(p).slice(1) : x.toFixed(p);
    return (x < 0 || Object.is(x, -0) ? "-" : "") + out;
  }

  function getIndex(base, args, node) {
    // $flags[1], $dict["k"]: a binding to one element, which reads and writes the array through the binding
    if (base instanceof SBox) return new SBox(() => getIndex(base.get(), args, node), (nv) => { const c = copyVal(base.get()); setIndex(c, args, nv, node, null); base.set(c); });
    // value[keyPath: \\.name]: the key path read from this value
    if (args.length === 1 && args[0].label === "keyPath" && args[0].v instanceof SBuiltin) return args[0].v.fn([{ label: null, v: base }], node);
    const own = userSubscript(base, "subscript");
    if (own) return callFunction(own, args, node, base);
    const a = args[0];
    if (!a) fail("Subscript needs an index", node);
    // EnvironmentValues[Key.self]: a value set on it, else the key's defaultValue
    if (base instanceof SStruct && base.def.name === "EnvironmentValues" && a.v instanceof SType && a.v.def) {
      const k = `[${a.v.def.name}]`;
      return base.fields.has(k) ? base.fields.get(k) : getMember(a.v, "defaultValue", node);
    }
    if (base instanceof SArray) {
      if (a.v instanceof SRange) { const [lo, hi] = rangeBounds(a.v, base.items.length, node); return new SArray(base.items.slice(lo, hi)); }
      if (typeof a.v !== "bigint") fail(`Cannot subscript a value of type '${typeDesc(base)}' with an argument of type '${typeDesc(a.v)}'`, a.e);
      const i = Number(a.v);
      if (i < 0 || i >= base.items.length) fatal(`Index out of range (index ${i}, count ${base.items.length})`, node);
      return base.items[i];
    }
    if (base instanceof SDict) {
      const v = dictGet(base, a.v, a.e);
      if (args[1]?.label === "default") return v === undefined ? args[1].v : v;
      return v === undefined ? NIL : new SOpt(v);
    }
    if (typeof base === "string") {
      const cs = chars(base);
      if (a.v instanceof SStrIndex) { if (a.v.i < 0 || a.v.i >= cs.length) fatal("String index is out of bounds", node); return cs[a.v.i]; }
      if (a.v instanceof SRange && (a.v.lo instanceof SStrIndex || a.v.hi instanceof SStrIndex)) {
        const lo = a.v.lo ? a.v.lo.i : 0, hi = a.v.hi ? a.v.hi.i + (a.v.closed ? 1 : 0) : cs.length;
        if (lo < 0 || hi > cs.length || lo > hi) fatal("String index range is out of bounds", node);
        return cs.slice(lo, hi).join("");
      }
      fail("'subscript(_:)' is unavailable: cannot subscript String with an Int, use a String.Index instead (or Array(text)[i])", node);
    }
    if (base instanceof STuple) fail("Tuples are indexed with .0, .1, …, not [ ]", node);
    fail(`Value of type '${typeDesc(base)}' has no subscripts`, node);
  }

  function setIndex(base, args, v, node, valueNode) {
    const own = userSubscript(base, "subscript=");
    if (own) { callFunction(own, [...args, { label: null, v }], node, base); return; }
    if (userSubscript(base, "subscript")) fail("Cannot assign through subscript: subscript is get-only", node);
    const a = args[0];
    if (base instanceof SStruct && base.def.name === "EnvironmentValues" && a?.v instanceof SType && a.v.def) { base.fields.set(`[${a.v.def.name}]`, v); return; }
    if (base instanceof SArray) {
      if (a.v instanceof SRange) {
        const [lo, hi] = rangeBounds(a.v, base.items.length, node);
        if (!(v instanceof SArray)) fail(`Cannot assign value of type '${typeDesc(v)}' to a slice`, node);
        base.items.splice(lo, hi - lo, ...v.items.map(copyVal));
        return;
      }
      if (typeof a.v !== "bigint") fail(`Cannot subscript a value of type '${typeDesc(base)}' with an argument of type '${typeDesc(a.v)}'`, a.e);
      const i = Number(a.v);
      if (i < 0 || i >= base.items.length) fatal(`Index out of range (index ${i}, count ${base.items.length})`, node);
      const old = base.items[i];
      if (typeof old === "number" && typeof v === "bigint" && isLit(valueNode)) v = Number(v);
      if (old !== undefined && typeof old !== typeof v && typeof old !== "object") fail(`Cannot assign value of type '${typeDesc(v)}' to subscript of type '${typeDesc(old)}'`, valueNode ?? node);
      base.items[i] = copyVal(v);
      return;
    }
    if (base instanceof SDict) {
      if (v === NIL) { base.map.delete(keyOf(a.v, a.e)); return; }
      if (v instanceof SOpt) v = v.v;
      const sample = base.map.values().next().value?.[1];
      if (typeof sample === "number" && typeof v === "bigint" && isLit(valueNode)) v = Number(v);
      dictSet(base, a.v, copyVal(v), a.e);
      return;
    }
    fail(`Cannot assign through subscript of '${typeDesc(base)}'`, node);
  }

  // ------------------------------------------------ builtins

  const NOT_FOUND = Symbol("not found");
  const BUILTIN_TYPES = new Set(["Int", "Double", "Float", "CGFloat", "String", "Character", "Bool", "Array", "Dictionary", "Set", "Substring",
    "Int64", "Int32", "Int8", "UInt", "UInt8", "UInt32", "UInt64", "Int16", "Float32", "Float64"]);
  const BUILTIN_METHODS = new Set(("append insert remove removeAll removeFirst removeLast popLast contains map filter reduce sorted sort reversed reverse " +
    "forEach compactMap flatMap joined split first last min max enumerated firstIndex lastIndex allSatisfy shuffled shuffle randomElement prefix suffix " +
    "dropFirst dropLast uppercased lowercased hasPrefix hasSuffix components replacingOccurrences trimmingCharacters index isMultiple rounded squareRoot " +
    "truncatingRemainder toggle union intersection subtracting symmetricDifference isSubset isSuperset isDisjoint formUnion removeValue updateValue mapValues " +
    "compactMapValues swapAt distance count quotientAndRemainder signum advanced elementsEqual starts").split(" "));

  function intArg(a, node, name = "argument") {
    if (!a) fail(`Missing ${name}`, node);
    if (typeof a.v !== "bigint") fail(`Cannot convert value of type '${typeDesc(a.v)}' to expected argument type 'Int'`, a.e ?? node);
    return Number(a.v);
  }
  function fnArg(a, node) {
    if (!a) fail("Missing closure argument", node);
    return (...vals) => callValue(a.v, vals.map((v) => ({ v })), node);
  }
  const argNamed = (args, label) => args.find((a) => a.label === label);
  function wrapOpt(v) { return v === undefined ? NIL : new SOpt(v); }
  function sortList(list, args, node) {
    const by = argNamed(args, "by") ?? (args[0] && !args[0].label ? args[0] : null);
    if (by) { const f = fnArg(by, node); return list.slice().sort((a, b) => (truthy(f(a, b), node) ? -1 : truthy(f(b, a), node) ? 1 : 0)); }
    return list.slice().sort((a, b) => compare(a, b, node));
  }

  function builtinMember(v, name, node) {
    // properties (no call)
    if (typeof v === "bigint") {
      switch (name) {
        case "description": return v.toString();
        case "magnitude": return v < 0n ? -v : v;
        case "isZero": return v === 0n;
      }
      return NOT_FOUND;
    }
    if (typeof v === "number") {
      switch (name) {
        case "description": return fmtDouble(v);
        case "isNaN": return Number.isNaN(v);
        case "isInfinite": return !Number.isFinite(v) && !Number.isNaN(v);
        case "isFinite": return Number.isFinite(v);
        case "isZero": return v === 0;
        case "magnitude": return Math.abs(v);
        case "sign": return v < 0 ? "minus" : "plus";
      }
      return NOT_FOUND;
    }
    if (typeof v === "boolean") return name === "description" ? String(v) : NOT_FOUND;
    if (typeof v === "string") {
      const cs = () => chars(v);
      switch (name) {
        case "count": return BigInt(cs().length);
        case "isEmpty": return v.length === 0;
        case "description": return v;
        case "first": return wrapOpt(cs()[0]);
        case "last": { const c = cs(); return wrapOpt(c[c.length - 1]); }
        case "capitalized": needFoundation(name, node, "member"); return v.replace(/\b\p{L}/gu, (m) => m.toUpperCase());
        case "startIndex": return new SStrIndex(0);
        case "endIndex": return new SStrIndex(cs().length);
        case "utf8": return new SArray(Array.from(new TextEncoder().encode(v), (b) => BigInt(b)));
        case "unicodeScalars": return new SArray(Array.from(v));
        case "indices": return new SArray(cs().map((_, i) => new SStrIndex(i)));
        // Character properties
        case "isLetter": return /^\p{L}$/u.test(v);
        case "isNumber": return /^\p{N}$/u.test(v);
        case "isWholeNumber": return /^[0-9]$/.test(v);
        case "isUppercase": return /^\p{Lu}$/u.test(v);
        case "isLowercase": return /^\p{Ll}$/u.test(v);
        case "isWhitespace": return /^\s$/u.test(v);
        case "isPunctuation": return /^\p{P}$/u.test(v);
        case "isSymbol": return /^\p{S}$/u.test(v);
        case "isASCII": return /^[\x00-\x7f]*$/.test(v);
        case "isHexDigit": return /^[0-9a-fA-F]$/.test(v);
        case "asciiValue": return /^[\x00-\x7f]$/.test(v) ? new SOpt(BigInt(v.charCodeAt(0))) : NIL;
        case "wholeNumberValue": return /^[0-9]$/.test(v) ? new SOpt(BigInt(v)) : NIL;
        case "hexDigitValue": return /^[0-9a-fA-F]$/.test(v) ? new SOpt(BigInt(parseInt(v, 16))) : NIL;
        case "lines": return new SArray(v.split("\n"));
      }
      return NOT_FOUND;
    }
    if (v instanceof SArray) {
      switch (name) {
        case "count": return BigInt(v.items.length);
        case "isEmpty": return v.items.length === 0;
        case "first": return wrapOpt(v.items[0]);
        case "last": return wrapOpt(v.items[v.items.length - 1]);
        case "indices": return new SRange(0n, BigInt(v.items.length), false);
        case "startIndex": return 0n;
        case "endIndex": return BigInt(v.items.length);
        case "description": return describe(v);
        case "lazy": return v;
        case "capacity": return BigInt(v.items.length);
      }
      return NOT_FOUND;
    }
    if (v instanceof SDict) {
      switch (name) {
        case "count": return BigInt(v.map.size);
        case "isEmpty": return v.map.size === 0;
        case "keys": return new SArray([...v.map.values()].map((e) => e[0]));
        case "values": return new SArray([...v.map.values()].map((e) => e[1]));
        case "first": { const e = v.map.values().next().value; return e ? new SOpt(new STuple([e[0], e[1]], ["key", "value"])) : NIL; }
        case "description": return describe(v);
      }
      return NOT_FOUND;
    }
    if (v instanceof SSet) {
      switch (name) {
        case "count": return BigInt(v.map.size);
        case "isEmpty": return v.map.size === 0;
        case "first": return wrapOpt(v.map.values().next().value);
        case "description": return describe(v);
      }
      return NOT_FOUND;
    }
    if (v instanceof SRange) {
      switch (name) {
        case "lowerBound": return v.lo;
        case "upperBound": return v.hi;
        case "count": return typeof v.lo === "bigint" ? (v.hi - v.lo + (v.closed ? 1n : 0n)) : fail("count needs an integer range", node);
        case "isEmpty": return compare(v.lo, v.hi) >= (v.closed ? 1 : 0);
        case "first": return wrapOpt(rangeItems(v, node)[0]);
        case "last": { const it = rangeItems(v, node); return wrapOpt(it[it.length - 1]); }
      }
      return NOT_FOUND;
    }
    return NOT_FOUND;
  }

  function callBuiltinMethod(base, name, args, node, baseNode, env) {
    let writeBack = false;
    const r = builtinMethodBody(base, name, args, node, baseNode, env, () => { writeBack = true; });
    // dict[key, default: []].append(x) stores the changed default back into the dictionary
    if (writeBack && baseNode?.k === "index" && baseNode.args.some((a) => a.label === "default")) assignTo(baseNode, base, env, node);
    return r;
  }

  function builtinMethodBody(base, name, args, node, baseNode, env, onMutate) {
    const mutate = (newValue) => {
      checkMutable(baseNode, env, node, `use mutating member '${name}'`);
      markMutated(baseNode, env);
      if (newValue !== undefined) assignTo(baseNode, newValue, env, node);
      else onMutate();
    };
    const a0 = args[0];

    if (typeof base === "bigint") {
      switch (name) {
        case "isMultiple": { const n = BigInt(intArg(argNamed(args, "of"), node)); return n === 0n ? base === 0n : base % n === 0n; }
        case "quotientAndRemainder": { const d = BigInt(intArg(args[0], node)); if (d === 0n) fatal("Division by zero", node); return new STuple([base / d, base % d], ["quotient", "remainder"]); }
        case "signum": return base > 0n ? 1n : base < 0n ? -1n : 0n;
        case "advanced": return base + BigInt(intArg(args[0], node));
        case "distance": return BigInt(intArg(args[0], node)) - base;
        // 1234567.formatted() → "1,234,567"; .formatted(.percent), .currency(code:) go through the SwiftUI formatter
        case "formatted": return a0 && ui?.formatValue ? ui.formatValue(base, a0.v) : Number(base).toLocaleString("en-US");
      }
    }
    if (typeof base === "number") {
      switch (name) {
        case "rounded": {
          const rule = a0?.v instanceof SEnum ? a0.v.name : "toNearestOrAwayFromZero";
          const f = { up: Math.ceil, down: Math.floor, towardZero: Math.trunc, awayFromZero: (x) => (x < 0 ? Math.floor(x) : Math.ceil(x)),
            toNearestOrEven: (x) => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 ? r - 1 : r; },
            toNearestOrAwayFromZero: (x) => Math.sign(x) * Math.round(Math.abs(x)) }[rule];
          return f(base) + 0;
        }
        case "round": mutate(Math.sign(base) * Math.round(Math.abs(base)) + 0); return undefined;
        case "squareRoot": return Math.sqrt(base);
        case "truncatingRemainder": { const d = argNamed(args, "dividingBy")?.v; return base % Number(d); }
        case "remainder": { const d = Number(argNamed(args, "dividingBy")?.v); return base - d * Math.round(base / d); }
        case "formatted": return a0 && ui?.formatValue ? ui.formatValue(base, a0.v) : base.toLocaleString("en-US", { maximumFractionDigits: 3 });
      }
    }
    if (typeof base === "boolean" && name === "toggle") { mutate(!base); return undefined; }
    if (typeof base === "string") {
      const cs = chars(base);
      if (FOUNDATION_MEMBERS.has(name)) needFoundation(name, node, "member");
      switch (name) {
        case "uppercased": return base.toUpperCase();
        case "lowercased": return base.toLowerCase();
        case "hasPrefix": return base.startsWith(String(a0.v));
        case "hasSuffix": return base.endsWith(String(a0.v));
        case "contains":
          if (a0.label === "where" || a0.v instanceof SFunc) { const f = fnArg(a0, node); return cs.some((c) => truthy(f(c), node)); }
          return base.includes(String(a0.v));
        // search filters: case- and accent-insensitive
        case "localizedCaseInsensitiveContains": case "localizedStandardContains": {
          const fold = (x) => x.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
          return name === "localizedStandardContains" ? fold(base).includes(fold(String(a0.v))) : base.toLocaleLowerCase().includes(String(a0.v).toLocaleLowerCase());
        }
        case "append": {
          const add = a0.label === "contentsOf" ? (a0.v instanceof SArray ? a0.v.items.join("") : String(a0.v)) : a0.v;
          if (typeof add !== "string") fail(`No exact matches in call to instance method 'append' (expected String, got '${typeDesc(add)}')`, a0.e);
          mutate(base + add); return undefined;
        }
        case "removeLast": { if (!cs.length) fatal("Can't remove last element from an empty collection", node); const c = cs.pop(); mutate(cs.join("")); return c; }
        case "removeFirst": { if (!cs.length) fatal("Can't remove first element from an empty collection", node); const c = cs.shift(); mutate(cs.join("")); return c; }
        case "removeAll": {
          if (a0) { const f = fnArg(a0, node); mutate(cs.filter((c) => !truthy(f(c), node)).join("")); } else mutate("");
          return undefined;
        }
        case "insert": { const at = argNamed(args, "at").v; cs.splice(at.i, 0, a0.v); mutate(cs.join("")); return undefined; }
        case "remove": { const at = argNamed(args, "at").v; const c = cs.splice(at.i, 1)[0]; mutate(cs.join("")); return c; }
        case "reversed": return new SArray(cs.reverse());
        case "split": {
          const sepArg = argNamed(args, "separator");
          const max = argNamed(args, "maxSplits") ? intArg(argNamed(args, "maxSplits"), node) : Infinity;
          const omit = argNamed(args, "omittingEmptySubsequences")?.v ?? true;
          let pieces;
          if (sepArg) {
            const sep = String(sepArg.v);
            pieces = [];
            let rest = base;
            while (pieces.length < max) { const i = rest.indexOf(sep); if (i < 0) break; pieces.push(rest.slice(0, i)); rest = rest.slice(i + sep.length); }
            pieces.push(rest);
          } else {
            const f = fnArg(argNamed(args, "whereSeparator") ?? a0, node);
            pieces = [""];
            for (const c of cs) { if (truthy(f(c), node) && pieces.length <= max) pieces.push(""); else pieces[pieces.length - 1] += c; }
          }
          return new SArray(omit ? pieces.filter((p) => p !== "") : pieces);
        }
        case "components": {
          const sep = argNamed(args, "separatedBy")?.v;
          if (sep instanceof SCharSet) return new SArray(base.split(charSetRegex(sep, true)));
          return new SArray(base.split(String(sep)));
        }
        case "replacingOccurrences": return base.split(String(argNamed(args, "of").v)).join(String(argNamed(args, "with").v));
        case "trimmingCharacters": {
          const set = argNamed(args, "in")?.v;
          const re = set instanceof SCharSet ? charSetRegex(set) : /\s/;
          let s = base;
          while (s && re.test(s[0])) s = s.slice(1);
          while (s && re.test(s[s.length - 1])) s = s.slice(0, -1);
          return s;
        }
        case "index": {
          const from = args[0].v, by = argNamed(args, "offsetBy");
          if (by) { const i = from.i + intArg(by, node); if (i < 0 || i > cs.length) fatal("String index is out of bounds", node); return new SStrIndex(i); }
          return from;
        }
        case "firstIndex": {
          if (a0.label === "where") { const f = fnArg(a0, node); const i = cs.findIndex((c) => truthy(f(c), node)); return i < 0 ? NIL : new SOpt(new SStrIndex(i)); }
          const i = cs.indexOf(a0.v); return i < 0 ? NIL : new SOpt(new SStrIndex(i));
        }
        case "lastIndex": { const i = cs.lastIndexOf(a0.v); return i < 0 ? NIL : new SOpt(new SStrIndex(i)); }
        case "distance": return BigInt(argNamed(args, "to").v.i - argNamed(args, "from").v.i);
        case "filter": { const f = fnArg(a0, node); return cs.filter((c) => truthy(f(c), node)).join(""); }
        case "dropFirst": return cs.slice(a0 ? intArg(a0, node) : 1).join("");
        case "dropLast": return cs.slice(0, Math.max(0, cs.length - (a0 ? intArg(a0, node) : 1))).join("");
        case "prefix": return a0.label === "while" ? takeWhile(cs, fnArg(a0, node), node).join("") : cs.slice(0, intArg(a0, node)).join("");
        case "suffix": return cs.slice(Math.max(0, cs.length - intArg(a0, node))).join("");
        case "uppercasedFirst": break;
        case "isNumber": break;
        case "count": if (a0?.label === "where") break; break;
        case "padding": break;
      }
      if (name === "index" && argNamed(args, "after")) return new SStrIndex(argNamed(args, "after").v.i + 1);
      const r = sequenceMethod(cs, name, args, node, "String");
      if (r !== NOT_FOUND) return r;
    }
    if (base instanceof SArray) {
      const items = base.items;
      switch (name) {
        case "append":
          if (a0?.label === "contentsOf") { mutate(); base.items.push(...toList(a0.v, node).map(copyVal)); return undefined; }
          if (args.length !== 1) fail("append takes one element (use append(contentsOf:) for many)", node);
          checkElementType(items, a0, node);
          mutate(); items.push(copyVal(coerceElem(items, a0))); return undefined;
        case "insert": {
          const at = intArg(argNamed(args, "at"), node, "'at:'");
          if (at < 0 || at > items.length) fatal("Array index is out of range", node);
          if (a0?.label === "contentsOf") { mutate(); items.splice(at, 0, ...toList(a0.v, node).map(copyVal)); return undefined; }
          checkElementType(items, a0, node);
          mutate(); items.splice(at, 0, copyVal(coerceElem(items, a0))); return undefined;
        }
        case "remove": {
          if (a0?.label === "atOffsets") { // SwiftUI's onDelete gives an IndexSet: here a list of indices
            const offs = toList(a0.v, node).map(Number).sort((x, y) => y - x);
            mutate(); for (const i of offs) if (i >= 0 && i < items.length) items.splice(i, 1);
            return undefined;
          }
          const at = intArg(argNamed(args, "at"), node, "'at:'");
          if (at < 0 || at >= items.length) fatal(`Index out of range (index ${at}, count ${items.length})`, node);
          mutate(); return items.splice(at, 1)[0];
        }
        case "removeFirst": case "removeLast": {
          const n = a0 ? intArg(a0, node) : null;
          if ((n ?? 1) > items.length) fatal(`Can't remove ${name === "removeFirst" ? "first" : "last"} element from an empty collection`, node);
          mutate();
          if (n !== null) { name === "removeFirst" ? items.splice(0, n) : items.splice(items.length - n, n); return undefined; }
          return name === "removeFirst" ? items.shift() : items.pop();
        }
        case "popLast": mutate(); return wrapOpt(items.pop());
        case "move": { // move(fromOffsets:toOffset:), as SwiftUI's onMove gives them
          const from = toList(argNamed(args, "fromOffsets").v, node).map(Number).sort((x, y) => x - y);
          let to = Number(argNamed(args, "toOffset").v);
          const moving = from.map((i) => items[i]);
          mutate();
          for (const i of [...from].reverse()) { items.splice(i, 1); if (i < to) to--; }
          items.splice(to, 0, ...moving);
          return undefined;
        }
        case "removeSubrange": {
          if (!(a0?.v instanceof SRange)) fail("removeSubrange needs a range, like a.removeSubrange(1...2)", node);
          const [lo, hi] = rangeBounds(a0.v, items.length, node);
          mutate(); items.splice(lo, hi - lo); return undefined;
        }
        case "replaceSubrange": {
          if (!(a0?.v instanceof SRange)) fail("replaceSubrange needs a range", node);
          const [lo, hi] = rangeBounds(a0.v, items.length, node);
          mutate(); items.splice(lo, hi - lo, ...toList(argNamed(args, "with").v, node).map(copyVal)); return undefined;
        }
        case "removeAll":
          mutate();
          if (a0 && a0.label !== "keepingCapacity") { const f = fnArg(a0, node); base.items = items.filter((x) => !truthy(f(x), node)); }
          else items.length = 0;
          return undefined;
        case "sort": { const s = sortList(items, args, node); mutate(); base.items = s; return undefined; }
        case "reverse": mutate(); items.reverse(); return undefined;
        case "shuffle": mutate(); shuffleInPlace(items); return undefined;
        case "swapAt": {
          const i = intArg(args[0], node), j = intArg(args[1], node);
          if (i < 0 || j < 0 || i >= items.length || j >= items.length) fatal("Index out of range", node);
          mutate(); [items[i], items[j]] = [items[j], items[i]]; return undefined;
        }
        case "formatted": {
          // ["Ann", "Bo"].formatted(.list(type: .and)) → "Ann and Bo"; three or more get the serial comma, as Foundation writes them
          if (!items.every((x) => typeof x === "string")) break;
          const t = a0?.v?.args?.find((x) => x.label === "type")?.v, or = t?.path?.[t.path.length - 1] === "or";
          return new Intl.ListFormat("en-US", { type: or ? "disjunction" : "conjunction" }).format(items);
        }
        case "joined": {
          const sep = argNamed(args, "separator")?.v ?? "";
          if (items.every((x) => typeof x === "string")) return items.join(sep);
          if (items.every((x) => x instanceof SArray)) return new SArray(items.flatMap((x) => x.items));
          fail(`'joined(separator:)' needs an array of strings, not '${typeDesc(base)}'`, node);
        }
        case "firstIndex": case "lastIndex": {
          const f = a0.label === "where" ? fnArg(a0, node) : (x) => equals(x, a0.v);
          const idxs = items.map((x, i) => i);
          const i = name === "firstIndex" ? idxs.find((i) => truthy(f(items[i]), node)) : idxs.reverse().find((i) => truthy(f(items[i]), node));
          return i === undefined ? NIL : new SOpt(BigInt(i));
        }
        case "contains":
          if (a0.label === "where" || a0.v instanceof SFunc) { const f = fnArg(a0, node); return items.some((x) => truthy(f(x), node)); }
          if (items.length) checkComparable(items[0], a0.v, "contains", a0.e);
          return items.some((x) => equals(x, a0.v));
      }
      const r = sequenceMethod(items, name, args, node, "Array");
      if (r !== NOT_FOUND) return r;
    }
    if (base instanceof SDict) {
      const entries = () => [...base.map.values()].map(([k, x]) => new STuple([k, x], ["key", "value"]));
      switch (name) {
        case "removeValue": { const k = argNamed(args, "forKey"); const old = dictGet(base, k.v, k.e); mutate(); base.map.delete(keyOf(k.v, k.e)); return wrapOpt(old); }
        case "updateValue": { const k = argNamed(args, "forKey"); const old = dictGet(base, k.v, k.e); mutate(); dictSet(base, k.v, copyVal(a0.v), k.e); return wrapOpt(old); }
        case "removeAll": mutate(); base.map.clear(); return undefined;
        case "mapValues": { const f = fnArg(a0, node); const d = new SDict(); for (const [k, [kk, x]] of base.map) d.map.set(k, [kk, f(x)]); return d; }
        case "compactMapValues": { const f = fnArg(a0, node); const d = new SDict(); for (const [k, [kk, x]] of base.map) { const r = f(x); if (r !== NIL) d.map.set(k, [kk, r instanceof SOpt ? r.v : r]); } return d; }
        case "filter": { const f = fnArg(a0, node); const d = new SDict(); for (const [k, [kk, x]] of base.map) if (truthy(f(new STuple([kk, x], ["key", "value"])), node)) d.map.set(k, [kk, x]); return d; }
        case "merge": {
          const other = a0.v; const f = fnArg(args[1], node); mutate();
          for (const t of toList(other, node)) { const [k, x] = t.items; const cur = dictGet(base, k, node); dictSet(base, k, cur === undefined ? x : f(cur, x), node); }
          return undefined;
        }
        case "index": break;
      }
      const r = sequenceMethod(entries(), name, args, node, "Dictionary");
      if (r !== NOT_FOUND) return r;
    }
    if (base instanceof SSet) {
      const vals = [...base.map.values()];
      const other = () => setFrom(toList(a0.v, node), node);
      switch (name) {
        case "insert": { const k = keyOf(a0.v, a0.e); const had = base.map.has(k); mutate(); if (!had) base.map.set(k, copyVal(a0.v)); return new STuple([!had, had ? base.map.get(k) : a0.v], ["inserted", "memberAfterInsert"]); }
        case "remove": { const k = keyOf(a0.v, a0.e); const old = base.map.get(k); mutate(); base.map.delete(k); return wrapOpt(old); }
        case "removeAll": mutate(); base.map.clear(); return undefined;
        case "contains":
          if (a0.label === "where" || a0.v instanceof SFunc) break;
          return base.map.has(keyOf(a0.v, a0.e));
        case "union": { const s = setFrom(vals, node); for (const [k, x] of other().map) s.map.set(k, x); return s; }
        case "formUnion": { const o = other(); mutate(); for (const [k, x] of o.map) base.map.set(k, x); return undefined; }
        case "intersection": { const o = other(); return setFrom(vals.filter((x) => o.map.has(keyOf(x))), node); }
        case "subtracting": { const o = other(); return setFrom(vals.filter((x) => !o.map.has(keyOf(x))), node); }
        case "subtract": { const o = other(); mutate(); for (const k of o.map.keys()) base.map.delete(k); return undefined; }
        case "symmetricDifference": { const o = other(); return setFrom([...vals.filter((x) => !o.map.has(keyOf(x))), ...[...o.map.values()].filter((x) => !base.map.has(keyOf(x)))], node); }
        case "isSubset": { const o = other(); return [...base.map.keys()].every((k) => o.map.has(k)); }
        case "isSuperset": { const o = other(); return [...o.map.keys()].every((k) => base.map.has(k)); }
        case "isDisjoint": { const o = other(); return [...o.map.keys()].every((k) => !base.map.has(k)); }
        case "filter": { const f = fnArg(a0, node); return setFrom(vals.filter((x) => truthy(f(x), node)), node); }
      }
      const r = sequenceMethod(vals, name, args, node, "Set");
      if (r !== NOT_FOUND) return r;
    }
    if (base instanceof SRange) {
      if (name === "contains" && a0.label !== "where" && !(a0.v instanceof SFunc)) return rangeContains(base, a0.v);
      if (name === "clamped") return base;
      const r = sequenceMethod(rangeItems(base, node), name, args, node, "Range");
      if (r !== NOT_FOUND) return r;
    }
    if (base instanceof SOpt || base === NIL) fail(`Value of optional type '${typeDesc(base)}' must be unwrapped to refer to member '${name}'`, node);
    fail(`Value of type '${typeDesc(base)}' has no member '${name}'${builtinKind(base) || base instanceof SRange ? " (or the Playground doesn't support it yet)" : ""}`, node);
  }

  function coerceElem(items, a) {
    if (items.length && typeof items[0] === "number" && typeof a.v === "bigint" && isLit(a.e)) return Number(a.v);
    return a.v;
  }
  function checkElementType(items, a, node) {
    if (!items.length) return;
    const x = items[0], v = coerceElem(items, a);
    const prim = (y) => typeof y !== "object" || y === NIL;
    if ((prim(x) || prim(v)) && typeof x !== typeof v && !(x instanceof SOpt || x === NIL)) fail(`Cannot convert value of type '${typeDesc(v)}' to expected argument type '${typeDesc(x)}'`, a.e ?? node);
  }
  function takeWhile(list, f, node) { const out = []; for (const x of list) { if (!truthy(f(x), node)) break; out.push(x); } return out; }
  function shuffleInPlace(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function charSetRegex(set, many = false) {
    if (set.chars) return new RegExp("[" + set.chars.map((c) => c.replace(/[\\\]^-]/g, (m) => "\\" + m)).join("") + "]", "u" + (many ? "g" : ""));
    const src = { whitespaces: "[ \\t]", whitespacesAndNewlines: "\\s", newlines: "[\\n\\r]", decimalDigits: "[0-9]", letters: "\\p{L}", punctuationCharacters: "\\p{P}",
      alphanumerics: "[\\p{L}\\p{N}]", uppercaseLetters: "\\p{Lu}", lowercaseLetters: "\\p{Ll}" }[set.name] ?? "\\s";
    return new RegExp(src, "u" + (many ? "g" : ""));
  }

  function sequenceMethod(list, name, args, node, kind) {
    const a0 = args[0];
    const f = () => fnArg(a0, node);
    switch (name) {
      case "map": { const g = f(); return new SArray(list.map((x) => copyVal(g(x)))); }
      case "compactMap": { const g = f(); const out = []; for (const x of list) { const r = g(x); if (r !== NIL) out.push(r instanceof SOpt ? r.v : r); } return new SArray(out); }
      case "flatMap": { const g = f(); return new SArray(list.flatMap((x) => { const r = g(x); return r instanceof SArray ? r.items : r === NIL ? [] : r instanceof SOpt ? [r.v] : toList(r, node); })); }
      case "filter": { const g = f(); return new SArray(list.filter((x) => truthy(g(x), node))); }
      case "forEach": { const g = f(); for (const x of list) g(x); return undefined; }
      case "reduce": {
        if (a0.label === "into") {
          let acc = copyVal(a0.v);
          const g = args[1].v;
          for (const x of list) {
            const ref = new SRef(() => acc, (v) => { acc = v; }, node);
            callValue(g, [{ v: ref }, { v: x }], node);
          }
          return acc;
        }
        let acc = a0.v;
        const g = fnArg(args[1], node);
        // reduce(0, ...) over Doubles: Swift infers the literal 0 as Double from the closure's type
        const litInit = typeof acc === "bigint" && isLit(a0.e);
        if (litInit && typeof list[0] === "number") acc = Number(acc);
        for (const [i, x] of list.entries()) {
          tick(node);
          if (i === 0 && litInit && typeof acc === "bigint") {
            try { acc = g(acc, x); } catch (err) {
              if (!(err instanceof SwiftError) || !/Int.*Double|Double.*Int/.test(err.message)) throw err;
              acc = g(Number(a0.v), x);
            }
          } else acc = g(acc, x);
        }
        return acc;
      }
      case "sorted": return new SArray(sortList(list, args, node));
      case "reversed": return new SArray(list.slice().reverse());
      case "enumerated": return new SArray(list.map((x, i) => new STuple([BigInt(i), x], ["offset", "element"])));
      case "min": case "max": {
        if (!list.length) return NIL;
        const by = argNamed(args, "by") ?? (args[0] && !args[0].label && args[0].v instanceof SFunc ? args[0] : null);
        const lt = by ? (a, b) => truthy(fnArg(by, node)(a, b), node) : (a, b) => compare(a, b, node) < 0;
        let best = list[0];
        for (const x of list.slice(1)) if (name === "min" ? lt(x, best) : lt(best, x)) best = x;
        return new SOpt(best);
      }
      case "contains": {
        if (a0.label === "where" || a0.v instanceof SFunc) { const g = f(); return list.some((x) => truthy(g(x), node)); }
        return list.some((x) => equals(x, a0.v));
      }
      case "allSatisfy": { const g = f(); return list.every((x) => truthy(g(x), node)); }
      case "first": if (a0?.label === "where" || (a0 && !a0.label && a0.v instanceof SFunc)) { const g = f(); return wrapOpt(list.find((x) => truthy(g(x), node))); } break;
      case "last": if (a0?.label === "where" || (a0 && !a0.label && a0.v instanceof SFunc)) { const g = f(); return wrapOpt(list.slice().reverse().find((x) => truthy(g(x), node))); } break;
      case "count": if (a0?.label === "where" || (a0 && !a0.label && a0.v instanceof SFunc)) { const g = f(); return BigInt(list.filter((x) => truthy(g(x), node)).length); } break;
      case "randomElement": return wrapOpt(list[Math.floor(Math.random() * list.length)]);
      case "shuffled": return new SArray(shuffleInPlace(list.slice()));
      case "prefix": return new SArray(a0.label === "while" ? takeWhile(list, f(), node) : list.slice(0, intArg(a0, node)));
      case "suffix": return new SArray(list.slice(Math.max(0, list.length - intArg(a0, node))));
      case "dropFirst": return new SArray(list.slice(a0 ? intArg(a0, node) : 1));
      case "dropLast": return new SArray(list.slice(0, Math.max(0, list.length - (a0 ? intArg(a0, node) : 1))));
      case "drop": if (a0?.label === "while") { const g = f(); let i = 0; while (i < list.length && truthy(g(list[i]), node)) i++; return new SArray(list.slice(i)); } break;
      case "elementsEqual": { const o = toList(a0.v, node); return o.length === list.length && o.every((x, i) => equals(x, list[i])); }
      case "starts": { const o = toList(argNamed(args, "with").v, node); return o.every((x, i) => equals(x, list[i])); }
      case "joined": if (list.every((x) => typeof x === "string")) return list.join(argNamed(args, "separator")?.v ?? ""); break;
      case "split": break;
      case "firstIndex": { const g = a0.label === "where" ? f() : (x) => equals(x, a0.v); const i = list.findIndex((x) => truthy(g(x), node)); return i < 0 ? NIL : new SOpt(BigInt(i)); }
      case "sum": fail("Arrays have no 'sum'; use reduce(0, +)", node);
    }
    return NOT_FOUND;
  }

  function builtinStatic(typeName, name, node) {
    const t = PRIM[typeName] ?? typeName;
    if (t === "bigint") {
      if (name === "max") return INT_MAX;
      if (name === "min") return INT_MIN;
      if (name === "zero") return 0n;
    }
    if (t === "number") {
      switch (name) {
        case "pi": return Math.PI;
        case "infinity": return Infinity;
        case "nan": return NaN;
        case "greatestFiniteMagnitude": return Number.MAX_VALUE;
        case "leastNonzeroMagnitude": return Number.MIN_VALUE;
        case "ulpOfOne": return Number.EPSILON;
        case "zero": return 0;
      }
    }
    if (t === "string" && name === "init") return new SType(null, typeName);
    if (name === "self") return new SType(null, typeName); // Int.self, String.self
    if (["random", "init"].includes(name)) return new SBound(new SType(null, typeName), (args) => builtinStaticCall(typeName, name, args, node), name);
    fail(`Type '${typeName}' has no member '${name}'${" (or the Playground doesn't support it yet)"}`, node);
  }

  function builtinStaticCall(typeName, name, args, node) {
    const t = PRIM[typeName] ?? typeName;
    if (name === "random") {
      const r = argNamed(args, "in")?.v;
      if (t === "boolean") return Math.random() < 0.5;
      if (!(r instanceof SRange)) fail("random(in:) needs a range, like 1...6", node);
      if (t === "bigint") {
        const lo = r.lo, hi = r.closed ? r.hi : r.hi - 1n;
        if (hi < lo) fatal("Can't get random value with an empty range", node);
        return lo + BigInt(Math.floor(Math.random() * Number(hi - lo + 1n)));
      }
      if (t === "number") return Number(r.lo) + Math.random() * (Number(r.hi) - Number(r.lo));
    }
    if (name === "init") return builtinConstruct(typeName, args, node);
    return callValue(builtinStatic(typeName, name, node), args, node);
  }

  function builtinConstruct(typeName, args, node) {
    const a0 = args[0];
    const t = PRIM[typeName] ?? typeName;
    switch (t) {
      case "bigint": {
        if (!a0) return 0n;
        const v = a0.v;
        if (typeof v === "bigint") return v;
        if (typeof v === "number") {
          if (!Number.isFinite(v)) fatal(`Double value cannot be converted to Int because it is either infinite or NaN`, node);
          const r = BigInt(Math.trunc(v));
          if (r > INT_MAX || r < INT_MIN) fatal("Double value cannot be converted to Int because the result would be greater than Int.max", node);
          return r;
        }
        if (typeof v === "string") {
          const radix = argNamed(args, "radix") ? intArg(argNamed(args, "radix"), node) : 10;
          const ok = radix === 10 ? /^[+-]?\d+$/.test(v) : new RegExp(`^[+-]?[0-9a-z]+$`, "i").test(v);
          if (!ok) return NIL;
          const n = radix === 10 ? BigInt(v) : BigInt(parseInt(v, radix));
          return n > INT_MAX || n < INT_MIN ? NIL : new SOpt(n);
        }
        if (typeof v === "boolean") fail("No exact matches in call to initializer: Int(Bool) isn't available; use b ? 1 : 0", node);
        if (v instanceof SOpt || v === NIL) fail(`Value of optional type '${typeDesc(v)}' must be unwrapped to a value of type '${typeDesc(v instanceof SOpt ? v.v : 0n)}'`, a0.e);
        break;
      }
      case "number": {
        if (!a0) return 0;
        const v = a0.v;
        if (typeof v === "number") return v;
        if (typeof v === "bigint") return Number(v);
        if (typeof v === "string") { const s = v.trim(); return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) || /^[+-]?(inf|infinity|nan)$/i.test(s) ? new SOpt(Number(s.replace(/^([+-]?)inf(inity)?$/i, "$1Infinity"))) : NIL; }
        if (v instanceof SOpt || v === NIL) fail(`Value of optional type '${typeDesc(v)}' must be unwrapped to a value of type '${typeDesc(v instanceof SOpt ? v.v : 0)}'`, a0.e);
        break;
      }
      case "string": {
        if (!a0) return "";
        if (a0.label === "repeating") { const n = intArg(argNamed(args, "count"), node); if (n < 0) fatal("Negative count not allowed", node); return String(a0.v).repeat(n); }
        if (a0.label === "format") needFoundation("String(format:)", node, "global");
        if (a0.label === "format") return formatString(String(a0.v), args.slice(1).map((a) => a.v), node);
        if (a0.label === "data") return a0.v instanceof SArray ? new SOpt(new TextDecoder().decode(Uint8Array.from(a0.v.items, Number))) : NIL;
        if (a0.label === "describing" || a0.label === "reflecting") return describe(a0.v, a0.label === "reflecting");
        const radix = argNamed(args, "radix");
        if (radix) return a0.v.toString(intArg(radix, node));
        if (typeName === "Character") { if (typeof a0.v !== "string" || chars(a0.v).length !== 1) fatal("Can't form a Character from a String containing more than one extended grapheme cluster", node); return a0.v; }
        if (a0.v instanceof SArray && a0.v.items.every((x) => typeof x === "string")) return a0.v.items.join("");
        return describe(a0.v);
      }
      case "boolean": {
        if (!a0) return false;
        if (typeof a0.v === "string") return a0.v === "true" ? new SOpt(true) : a0.v === "false" ? new SOpt(false) : NIL;
        return a0.v;
      }
      case "Array": {
        if (!a0) return new SArray();
        if (a0.label === "repeating") { const n = intArg(argNamed(args, "count"), node); if (n < 0) fatal("Can't construct Array with count < 0", node); return new SArray(Array.from({ length: n }, () => copyVal(a0.v))); }
        return new SArray(toList(a0.v, node).map(copyVal));
      }
      case "Set": return a0 ? setFrom(toList(a0.v, node), node) : new SSet();
      case "Dictionary": {
        const d = new SDict();
        if (!a0) return d;
        if (a0.label === "uniqueKeysWithValues") {
          for (const t of toList(a0.v, node)) { const k = keyOf(t.items[0], node); if (d.map.has(k)) fatal(`Duplicate values for key: '${describe(t.items[0])}'`, node); d.map.set(k, [t.items[0], t.items[1]]); }
          return d;
        }
        if (a0.label === "grouping") {
          const by = fnArg(argNamed(args, "by"), node);
          for (const x of toList(a0.v, node)) { const k = by(x); const cur = dictGet(d, k, node); if (cur) cur.items.push(x); else dictSet(d, k, new SArray([x]), node); }
          return d;
        }
        break;
      }
    }
    fail(`No exact matches in call to initializer of '${typeName}' with ${a0 ? `'${typeDesc(a0.v)}'` : "no arguments"}`, node);
  }

  function formatString(fmt, vals, node) {
    let i = 0;
    return fmt.replace(/%(-?)(0?)(\d*)(?:\.(\d+))?(l{0,2})([dfisx@%eEgGcuX])/g, (m, left, zero, width, prec, _l, conv) => {
      if (conv === "%") return "%";
      const v = vals[i++];
      if (v === undefined) fail("Not enough arguments for String(format:)", node);
      let s;
      switch (conv) {
        case "d": case "i": case "u": s = typeof v === "number" ? String(Math.trunc(v)) : String(v); break;
        case "f": s = printfFixed(Number(v), prec !== undefined ? Number(prec) : 6); break;
        case "e": case "E": s = Number(v).toExponential(prec !== undefined ? Number(prec) : 6); if (conv === "E") s = s.toUpperCase(); break;
        case "g": case "G": s = String(Number(Number(v).toPrecision(prec ? Number(prec) : 6))); break;
        case "x": case "X": s = BigInt(v).toString(16); if (conv === "X") s = s.toUpperCase(); break;
        case "c": s = String(v); break;
        default: s = describe(v);
      }
      if (width) s = left ? s.padEnd(Number(width)) : s.padStart(Number(width), zero && conv !== "@" && conv !== "s" ? "0" : " ");
      return s;
    });
  }

  function builtinPrint(args, node, debug) {
    const sep = argNamed(args, "separator")?.v ?? " ";
    const term = argNamed(args, "terminator")?.v ?? "\n";
    const items = args.filter((a) => a.label !== "separator" && a.label !== "terminator");
    const text = items.map((a) => describe(a.v, debug)).join(sep);
    output.push({ line: node.line, text: text + term });
    if (output.length > 5000) fatal("Too much output (over 5000 prints)", node);
    record(node.line, undefined, text);
    return undefined;
  }

  const num = (a, node) => (typeof a.v === "number" ? a.v : typeof a.v === "bigint" ? Number(a.v) : fail(`Cannot convert value of type '${typeDesc(a.v)}' to expected argument type 'Double'`, a.e ?? node));
  const mathFn = (name, f) => new SBuiltin(name, (args, node) => {
    if (args.length && typeof args[0].v === "bigint" && !isLit(args[0].e)) fail(`Cannot convert value of type 'Int' to expected argument type 'Double'`, args[0].e);
    return f(...args.map((a) => num(a, node)));
  });
  const GLOBALS = {
    ...codableGlobals(),
    print: new SBuiltin("print", (args, node) => builtinPrint(args, node, false)),
    debugPrint: new SBuiltin("debugPrint", (args, node) => builtinPrint(args, node, true)),
    dump: new SBuiltin("dump", (args, node) => builtinPrint(args.slice(0, 1).map((a) => ({ v: "▿ " + describe(a.v, true) })), node, false)),
    min: new SBuiltin("min", (args, node) => { if (args.length < 2) fail("min needs at least two values (or use array.min())", node); return literalsAsDouble(args).reduce((m, x) => { checkComparable(m, x, "min", node); return compare(x, m, node) < 0 ? x : m; }); }),
    max: new SBuiltin("max", (args, node) => { if (args.length < 2) fail("max needs at least two values (or use array.max())", node); return literalsAsDouble(args).reduce((m, x) => { checkComparable(m, x, "max", node); return compare(x, m, node) > 0 ? x : m; }); }),
    // "\(x, specifier: "%.2f")" and "\(x, format: .number)" in a string (the parser turns them into this call)
    __interp: new SBuiltin("__interp", (args, node) => {
      const v = args[0]?.v, spec = argNamed(args, "specifier"), fmt = argNamed(args, "format");
      if (spec) return formatString(String(spec.v), [v], node);
      if (fmt && ui?.formatValue) return ui.formatValue(v, fmt.v);
      return describe(v);
    }),
    abs: new SBuiltin("abs", (args, node) => { const v = args[0].v; if (typeof v === "bigint") { if (v === INT_MIN) fatal("Arithmetic overflow", node); return v < 0n ? -v : v; } return Math.abs(num(args[0], node)); }),
    sqrt: mathFn("sqrt", Math.sqrt), pow: mathFn("pow", Math.pow), floor: mathFn("floor", Math.floor), ceil: mathFn("ceil", Math.ceil),
    round: mathFn("round", (x) => Math.sign(x) * Math.round(Math.abs(x))), sin: mathFn("sin", Math.sin), cos: mathFn("cos", Math.cos), tan: mathFn("tan", Math.tan),
    atan2: mathFn("atan2", Math.atan2), log: mathFn("log", Math.log), log10: mathFn("log10", Math.log10), log2: mathFn("log2", Math.log2), exp: mathFn("exp", Math.exp),
    hypot: mathFn("hypot", Math.hypot), fabs: mathFn("fabs", Math.abs),
    swap: new SBuiltin("swap", (args, node) => {
      const [a, b] = args;
      if (!(a.v instanceof SRef) || !(b.v instanceof SRef)) fail("swap needs '&' before both arguments", node);
      const x = a.v.get(), y = b.v.get(); a.v.set(y); b.v.set(x);
      return undefined;
    }),
    stride: new SBuiltin("stride", (args, node) => {
      const from = argNamed(args, "from").v, by = argNamed(args, "by").v;
      const toA = argNamed(args, "to"), thrA = argNamed(args, "through");
      const end = (toA ?? thrA).v;
      const isInt = typeof from === "bigint" && typeof end === "bigint" && typeof by === "bigint";
      const F = (x) => (isInt ? x : Number(x));
      const s = F(from), e = F(end), st = F(by);
      if (st == 0) fatal("Stride size must not be zero", node);
      const out = [];
      for (let x = s; st > 0 ? (thrA ? x <= e : x < e) : (thrA ? x >= e : x > e); x += st) { out.push(x); if (out.length > 5_000_000) fatal("Stride is too long for the Playground", node); }
      return new SArray(out);
    }),
    zip: new SBuiltin("zip", (args, node) => { const a = toList(args[0].v, node), b = toList(args[1].v, node); return new SArray(a.slice(0, Math.min(a.length, b.length)).map((x, i) => new STuple([x, b[i]]))); }),
    repeatElement: new SBuiltin("repeatElement", (args, node) => new SArray(Array.from({ length: intArg(argNamed(args, "count"), node) }, () => copyVal(args[0].v)))),
    type: new SBuiltin("type", (args) => { const v = args[0].v; return new SType(v?.def ?? null, typeDesc(v)); }),
    assert: new SBuiltin("assert", (args, node) => { if (!truthy(args[0].v, node)) fatal(`Assertion failed${args[1] ? ": " + args[1].v : ""}`, node); return undefined; }),
    precondition: new SBuiltin("precondition", (args, node) => { if (!truthy(args[0].v, node)) fatal(`Precondition failed${args[1] ? ": " + args[1].v : ""}`, node); return undefined; }),
    assertionFailure: new SBuiltin("assertionFailure", (args, node) => fatal(`Fatal error${args[0] ? ": " + args[0].v : ""}`, node)),
    fatalError: new SBuiltin("fatalError", (args, node) => fatal(`Fatal error${args[0] ? ": " + args[0].v : ""}`, node)),
    readLine: new SBuiltin("readLine", () => NIL),
    numericCast: new SBuiltin("numericCast", (args) => args[0].v),
  };

  // ------------------------------------------------ run

  const result = { output, results: [], error: null, warnings, ms: 0 };
  let userEnv = null;
  try {
    preludeAst ??= parse(PRELUDE);
    execBlock(preludeAst, globalEnv);
    userEnv = new Env(globalEnv);
    let ast;
    try { ast = parse(src); }
    catch (e) {
      if (e instanceof SwiftSyntaxError) { result.error = { message: e.message, line: e.line, col: e.col, kind: "syntax" }; return finish(); }
      throw e;
    }
    execBlock(ast, userEnv);
    for (const [decl, r] of varDecls) if (!r.mutated && !r.uninit) warnOnce(decl, `Variable '${r.name}' was never mutated; consider changing to 'let' constant`);
  } catch (e) {
    result.error = toError(e);
  }
  if (ui && !result.error) result.ui = hostApi();
  return finish();

  function toError(e) {
    if (e instanceof SwiftError) return { message: e.message, line: e.line, col: e.col, kind: e.kind };
    if (e instanceof Thrown) return { message: `An error was thrown and was not caught: ${describe(e.v, true)}`, line: e.node?.line ?? 0, col: e.node?.col ?? 0, kind: "runtime" };
    if (e === BREAK || e === CONTINUE || e?.of === BREAK || e?.of === CONTINUE) return { message: `'${e.signal}' is only allowed inside a loop`, line: 0, col: 0, kind: "compile" };
    if (e instanceof Return) return { message: "'return' outside a function: top-level code can't return", line: e.node?.line ?? 0, col: e.node?.col ?? 0, kind: "compile" };
    if (e instanceof RangeError) return { message: "Stack overflow: the recursion is too deep for the Playground", line: 0, col: 0, kind: "runtime" };
    if (e === NILCHAIN) return { message: "Optional chaining used outside an expression", line: 0, col: 0, kind: "compile" };
    return { message: "Internal Playground error: " + (e?.message ?? e), line: 0, col: 0, kind: "internal" };
  }

  // The SwiftUI host keeps the program alive after the top-level code ran: it reads views, runs button actions
  // and calls `body` again. Every entry point is guarded by `run`, which restarts the time limit.
  function hostApi() {
    const wrap = (vs) => vs.map((v) => ({ v }));
    return {
      run(f) {
        t0 = now(); steps = 0; depth = 0; tryDepth = 0;
        try { return { v: f() }; } catch (e) { return { error: toError(e) }; }
      },
      call: (f, args = []) => callValue(f, wrap(args), null),
      callBuilder: (f, args = []) => (f instanceof SFunc ? callFunction(f, wrap(args), null, f.boundSelf, { builder: true }) : callValue(f, wrap(args), null)),
      construct: (t, args = []) => callValue(t, args, null),
      getMember: (v, name) => getMember(v, name, null),
      setMember: (o, name, v) => setMember(o, name, v, null, null),
      hasMember: (v, name) => hasMember(v, name),
      lookup: (name) => lookup(name, userEnv, null),
      invoke: (obj, name, args) => callFunction(findMethods(obj.def, name), args, null, obj),
      typeDefs, describe, equals, copyVal, typeDesc,
      output,
    };
  }

  function finish() {
    result.results = [...results].map(([line, r]) => [line, r.text, r.n]);
    result.ms = now() - t0;
    return result;
  }
}

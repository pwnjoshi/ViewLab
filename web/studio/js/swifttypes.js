// Type-aware member completion: works out the type of the expression before a "." from the code
// around it (declarations, literals, initialisers, the user's own structs, classes and enums) and
// lists only the members that type really has. Pure text analysis, no compiler; when it can't tell,
// it returns null and the editor falls back to its general list.


const f = (label, sig, ret, detail) => ({ label, kind: "value", type: ret, detail: detail ?? `${label}${sig} → ${ret}`, insert: sig === "()" ? `${label}()` : `${label}(${sig.slice(1, -1).split(", ").map((p) => `<#${p}#>`).join(", ")})` });
const p = (label, type, detail) => ({ label, kind: "value", type, detail: detail ?? `${label}: ${type}`, insert: label });

const COLLECTION = [
  p("count", "Int", "The number of elements"), p("isEmpty", "Bool", "True when there are no elements"),
  p("first", "Element?", "The first element, or nil"), p("last", "Element?", "The last element, or nil"),
  f("contains", "(element)", "Bool"), f("map", "(transform)", "[T]"), f("filter", "(isIncluded)", "[Element]"),
  f("compactMap", "(transform)", "[T]"), f("reduce", "(initial, combine)", "Result"), f("forEach", "(body)", "Void"),
  f("sorted", "()", "[Element]"), f("sorted", "(by)", "[Element]", "sorted(by:) → [Element]"),
  f("first", "(where)", "Element?", "first(where:) → Element?"), f("firstIndex", "(of)", "Int?"),
  f("min", "()", "Element?"), f("max", "()", "Element?"), f("reversed", "()", "[Element]"),
  f("enumerated", "()", "[(offset, element)]"), f("prefix", "(maxLength)", "[Element]"), f("suffix", "(maxLength)", "[Element]"),
  f("dropFirst", "()", "[Element]"), f("dropLast", "()", "[Element]"), f("allSatisfy", "(predicate)", "Bool"), p("indices", "Range<Int>"),
  f("shuffled", "()", "[Element]"), f("randomElement", "()", "Element?"),
];
const ARRAY = [...COLLECTION, f("append", "(newElement)", "Void"), f("append", "(contentsOf)", "Void", "append(contentsOf:)"),
  f("insert", "(newElement, at)", "Void"), f("remove", "(at)", "Element"), f("removeAll", "()", "Void"),
  f("removeAll", "(where)", "Void", "removeAll(where:)"), f("removeFirst", "()", "Element"), f("removeLast", "()", "Element"),
  f("sort", "()", "Void"), f("reverse", "()", "Void"), f("swapAt", "(i, j)", "Void"), f("joined", "(separator)", "String")];
const STRING = [...COLLECTION.filter((x) => !["sort"].includes(x.label)),
  f("uppercased", "()", "String"), f("lowercased", "()", "String"), f("capitalized", "()", "String"), f("hasPrefix", "(prefix)", "Bool"), f("hasSuffix", "(suffix)", "Bool"),
  f("split", "(separator)", "[Substring]"), f("components", "(separatedBy)", "[String]", "components(separatedBy:) — needs Foundation"),
  f("replacingOccurrences", "(of, with)", "String", "replacingOccurrences(of:with:) — needs Foundation"),
  f("trimmingCharacters", "(in)", "String", "trimmingCharacters(in: .whitespaces) — needs Foundation"),
  f("append", "(other)", "Void"), f("contains", "(other)", "Bool"), p("utf8", "String.UTF8View"), p("unicodeScalars", "String.UnicodeScalarView")];
const NUMBER = [f("formatted", "()", "String"), p("description", "String"), f("isMultiple", "(of)", "Bool", "isMultiple(of:) → Bool"),
  p("magnitude", "Self"), f("distance", "(to)", "Self"), f("advanced", "(by)", "Self")];
const INT = [...NUMBER, f("quotientAndRemainder", "(dividingBy)", "(quotient, remainder)"), p("signum", "Int"), p("bitWidth", "Int")];
const DOUBLE = [...NUMBER, f("rounded", "()", "Double"), f("rounded", "(rule)", "Double", "rounded(.up / .down / .toNearestOrEven)"),
  p("isNaN", "Bool"), p("isFinite", "Bool"), f("squareRoot", "()", "Double"), f("truncatingRemainder", "(dividingBy)", "Double"), p("sign", "FloatingPointSign")];
const BOOL = [f("toggle", "()", "Void"), p("description", "String")];
const DICT = [p("count", "Int"), p("isEmpty", "Bool"), p("keys", "Keys"), p("values", "Values"), f("removeValue", "(forKey)", "Value?"),
  f("updateValue", "(value, forKey)", "Value?"), f("mapValues", "(transform)", "[Key: T]"), f("filter", "(isIncluded)", "[Key: Value]"),
  f("forEach", "(body)", "Void"), f("sorted", "(by)", "[(key, value)]"), f("merge", "(other, uniquingKeysWith)", "Void"), f("removeAll", "()", "Void")];
const SET = [...COLLECTION.filter((x) => !["first", "last", "firstIndex", "prefix", "suffix", "dropFirst", "dropLast", "reversed", "indices"].includes(x.label) || x.label === "first"),
  f("insert", "(newMember)", "(inserted, memberAfterInsert)"), f("remove", "(member)", "Element?"), f("union", "(other)", "Set"),
  f("intersection", "(other)", "Set"), f("subtracting", "(other)", "Set"), f("isSubset", "(of)", "Bool"), f("formUnion", "(other)", "Void")];
const OPTIONAL = [f("map", "(transform)", "T?"), f("flatMap", "(transform)", "T?")];
const DATE = [f("formatted", "()", "String"), f("formatted", "(date, time)", "String", "formatted(date: .abbreviated, time: .shortened)"),
  f("addingTimeInterval", "(interval)", "Date"), f("timeIntervalSince", "(date)", "TimeInterval"), p("timeIntervalSince1970", "TimeInterval")];

const BUILTIN = { String: STRING, Substring: STRING, Character: [p("isLetter", "Bool"), p("isNumber", "Bool"), p("isUppercase", "Bool"), f("uppercased", "()", "String"), p("asciiValue", "UInt8?")],
  Int: INT, Double: DOUBLE, Float: DOUBLE, CGFloat: DOUBLE, Bool: BOOL, Array: ARRAY, Dictionary: DICT, Set: SET, Optional: OPTIONAL, Date: DATE };
// Static members typed after the type name: Int.max, Double.pi, String(…) has none worth listing
const STATIC = { Int: [p("max", "Int"), p("min", "Int"), f("random", "(in)", "Int", "Int.random(in: 1...6)")],
  Double: [p("pi", "Double"), p("infinity", "Double"), f("random", "(in)", "Double", "Double.random(in: 0..<1)")],
  Bool: [f("random", "()", "Bool")], Date: [p("now", "Date")] };

/** The user's own types: struct / class / enum / protocol / extension bodies, with their members. */
export function userTypes(code) {
  const types = new Map();
  const re = /\b(struct|class|enum|actor|extension)\s+([A-Z]\w*)([^{]*)\{/g;
  for (const hit of code.matchAll(re)) {
    const [, what, name, head] = hit;
    let depth = 1, i = hit.index + hit[0].length;
    const start = i;
    for (; i < code.length && depth; i++) { const c = code[i]; if (c === "{") depth++; else if (c === "}") depth--; }
    const body = code.slice(start, i - 1);
    // only members at the body's own level (not those inside nested functions)
    let top = "", d = 0;
    for (const c of body) { if (c === "{") d++; if (d === 0) top += c === ";" ? "\n" : c; if (c === "}") d--; }
    const t = types.get(name) ?? { kind: what === "extension" ? "struct" : what, name, props: [], funcs: [], cases: [], statics: [], conforms: "" };
    if (what !== "extension") t.kind = what;
    t.conforms += head;
    for (const mm of top.matchAll(/(?:^|\n)\s*((?:@\w+(?:\([^)]*\))?\s+)*)(?:(?:private|fileprivate|public|internal|open)(?:\(set\))?\s+)*(static\s+|class\s+)?(var|let)\s+(\w+)\s*(?::\s*([^={\n]+))?(?:=\s*([^\n]+))?/g)) {
      const [, attrs, isStatic, , pname, ptype, init] = mm;
      const type = (ptype?.trim()) || inferLiteral(init?.trim() ?? "") || "";
      const item = p(pname, type || "property", `${isStatic ? "static " : ""}${attrs.trim() ? attrs.trim() + " " : ""}${pname}${type ? ": " + type : ""}`);
      item.kind = attrs.includes("@State") || attrs.includes("@Binding") ? "state" : "value";
      item.valueType = type;
      (isStatic ? t.statics : t.props).push(item);
    }
    for (const mm of top.matchAll(/(?:^|\n)\s*(?:(?:private|fileprivate|public|internal|open|mutating|@\w+)\s+)*(static\s+)?func\s+(\w+)\s*\(([^)]*)\)\s*(?:async\s+)?(?:throws\s+)?(?:->\s*([^{\n]+))?/g)) {
      const [, isStatic, fname, params, ret] = mm;
      const labels = params.split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const [a, b] = s.split(":")[0].trim().split(/\s+/); return { label: a === "_" ? null : a, name: b ?? a }; });
      const insert = `${fname}(${labels.map((l) => (l.label ? `${l.label}: ` : "") + `<#${l.name}#>`).join(", ")})`;
      const item = { label: fname, kind: "value", type: ret?.trim() ?? "Void", detail: `func ${fname}(${params.trim()})${ret ? " -> " + ret.trim() : ""}`, insert, valueType: ret?.trim() };
      (isStatic ? t.statics : t.funcs).push(item);
    }
    if (what === "enum") for (const mm of top.matchAll(/\bcase\s+([^\n]+)/g)) {
      for (const c of mm[1].split(/,(?![^(]*\))/)) {
        const cname = c.trim().match(/^(\w+)(\([^)]*\))?/);
        if (cname) t.cases.push({ label: cname[1], kind: "value", type: name, detail: `case ${cname[0]}`, insert: cname[2] ? `${cname[1]}(<#value#>)` : cname[1], valueType: name });
      }
    }
    types.set(name, t);
  }
  return types;
}

function inferLiteral(init) {
  if (!init) return "";
  if (/^"/.test(init)) return "String";
  if (/^-?\d+\.\d+/.test(init)) return "Double";
  if (/^-?\d+\b/.test(init)) return "Int";
  if (/^(true|false)\b/.test(init)) return "Bool";
  if (/^\[\s*\]/.test(init)) return "";
  if (/^\[\s*"/.test(init)) return "[String]";
  if (/^\[\s*-?\d+\.\d/.test(init)) return "[Double]";
  if (/^\[\s*-?\d/.test(init)) return "[Int]";
  if (/^\[\s*[^:\]]+:/.test(init)) return "Dictionary";
  if (/^\[\s*[A-Z]\w*\(/.test(init)) return `[${init.match(/^\[\s*([A-Z]\w*)/)[1]}]`;
  if (/^Date\(\)/.test(init)) return "Date";
  if (/^Set\b/.test(init)) return "Set";
  const ctor = init.match(/^([A-Z]\w*)(?:\.\w+)?\s*[({]/);
  if (ctor) return ctor[1];
  const stat = init.match(/^([A-Z]\w*)\.(\w+)$/);
  if (stat) return stat[1];
  return "";
}

/** Normalises a written type: "[Int]" → Array, "String?" → String (optional chaining), "[String: Int]" → Dictionary. */
function baseType(t) {
  if (!t) return null;
  t = t.trim().replace(/!$/, "");
  if (/^\[[^\]:]+:[^\]]+\]\??$/.test(t)) return { name: "Dictionary" };
  if (/^\[.+\]\??$/.test(t)) return { name: "Array", of: t.replace(/\??$/, "").slice(1, -1).trim() };
  if (/^Set<(.+)>/.test(t)) return { name: "Set", of: t.match(/^Set<(.+)>/)[1] };
  if (/^Array<(.+)>/.test(t)) return { name: "Array", of: t.match(/^Array<(.+)>/)[1] };
  if (/\?$/.test(t)) return { ...baseType(t.slice(0, -1)), optional: true };
  return { name: t.replace(/<.*$/, "") };
}

/** The declared or inferred type of `name` in `code` (the nearest declaration before `at`), or "". */
function typeOfName(code, name, at, types) {
  if (name === "self") {
    // the type whose body contains the caret
    let best = "";
    for (const hit of code.slice(0, at).matchAll(/\b(?:struct|class|enum|actor|extension)\s+([A-Z]\w*)[^{]*\{/g)) best = hit[1];
    return best;
  }
  const before = code.slice(0, at);
  const decl = [...before.matchAll(new RegExp(String.raw`\b(?:var|let)\s+${name}\s*(?::\s*([^={\n]+?))?\s*(?:=\s*([^\n]+))?(?:\n|$|\{)`, "g"))].pop();
  if (decl) return (decl[1]?.trim()) || inferLiteral(decl[2]?.trim() ?? "") || "";
  // a function or closure parameter: (name: Type)
  const param = [...before.matchAll(new RegExp(String.raw`[(,]\s*(?:\w+\s+)?${name}\s*:\s*([^,)=]+)`, "g"))].pop();
  if (param) return param[1].trim();
  // for x in items → the element type of items
  const loop = [...before.matchAll(new RegExp(String.raw`\bfor\s+${name}\s+in\s+(\w+)`, "g"))].pop();
  if (loop) { const t = baseType(typeOfName(code, loop[1], loop.index, types)); return t?.of ?? (t?.name === "String" ? "Character" : ""); }
  // ForEach(items) { item in … } / items.map { item in … }
  const closure = [...before.matchAll(new RegExp(String.raw`(\w+)\s*\)?\s*\{\s*${name}\s+in\b`, "g"))].pop();
  if (closure) { const t = baseType(typeOfName(code, closure[1], closure.index, types)); return t?.of ?? ""; }
  // a property of the enclosing type
  const self = typeOfName(code, "self", at, types);
  const owner = types.get(self);
  const prop = owner?.props.find((x) => x.label === name);
  if (prop) return prop.valueType ?? "";
  return "";
}

/** Resolves an expression like `a`, `a.b`, `self.items`, `items.first`, `Type` to a type description. */
function resolve(expr, code, at, types) {
  const parts = expr.split(".");
  let t;
  const head = parts[0];
  if (/^[A-Z]/.test(head) && (types.has(head) || BUILTIN[head] || STATIC[head])) t = { name: head, isType: true };
  else if (/^".*"$/.test(head)) t = { name: "String" };
  else if (/^\d+$/.test(head)) t = { name: "Int" };
  else t = baseType(typeOfName(code, head, at, types));
  for (const part of parts.slice(1)) {
    if (!t) return null;
    if (t.isType) {
      const u = types.get(t.name);
      const s = u?.statics.find((x) => x.label === part) ?? u?.cases.find((x) => x.label === part) ?? STATIC[t.name]?.find((x) => x.label === part);
      t = s ? baseType(s.valueType ?? s.type) : null;
      continue;
    }
    const u = types.get(t.name);
    const member = u?.props.find((x) => x.label === part) ?? u?.funcs.find((x) => x.label === part);
    if (member) { t = baseType(member.valueType ?? member.type); continue; }
    if (t.name === "Array" && (part === "first" || part === "last")) { t = { ...baseType(t.of), optional: true }; continue; }
    if (part === "count") { t = { name: "Int" }; continue; }
    if (part === "isEmpty") { t = { name: "Bool" }; continue; }
    if (t.name === "Dictionary" && (part === "keys" || part === "values")) { t = { name: "Array" }; continue; }
    return null;
  }
  return t;
}

/**
 * Members for the expression before the dot at offset `at` in `code` (the dot is at `at - 1 - word.length`).
 * Returns null when the type can't be worked out.
 */
export function membersAt(code, at, word = "") {
  const dot = at - word.length - 1;
  if (code[dot] !== ".") return null;
  // the receiver: identifiers joined by dots, optionally ending in ?/! (optional chaining)
  const left = code.slice(Math.max(0, dot - 200), dot);
  const rx = left.match(/([A-Za-z_]\w*(?:[?!]?\.[A-Za-z_]\w*)*)[?!]?$/);
  if (!rx) return null;
  const expr = rx[1].replace(/[?!]/g, "");
  const types = userTypes(code);
  const t = resolve(expr, code, dot, types);
  if (!t) return null;
  if (t.isType) {
    const u = types.get(t.name);
    if (u) {
      const out = [...u.cases, ...u.statics];
      if (u.kind === "enum" && /CaseIterable/.test(u.conforms)) out.push(p("allCases", `[${t.name}]`, "Every case, in order (CaseIterable)"));
      if (u.kind !== "enum") out.push({ label: "init", kind: "value", type: t.name, detail: `${t.name}(…)`, insert: "init(<#…#>)" });
      return { type: t.name, items: out };
    }
    return STATIC[t.name] ? { type: t.name, items: STATIC[t.name] } : null;
  }
  const u = types.get(t.name);
  if (u) {
    const out = [...u.props, ...u.funcs];
    if (u.kind === "enum") out.push(p("rawValue", "RawValue", "The raw value (for enums with a raw type)"));
    return { type: t.name + (t.optional ? "?" : ""), items: out };
  }
  const list = BUILTIN[t.name];
  return list ? { type: t.name + (t.optional ? "?" : ""), items: list } : null;
}

// SwiftUI source → Studio screen model.
//
// Parses the SwiftUI subset the Studio understands (the same subset codegen.js writes, plus common
// alternative spellings) so a screen can be edited as code and previewed live, like Xcode's canvas.
// It is a parser for a *subset* of Swift: anything it doesn't understand is reported as a warning and
// left out of the preview; real compilation still happens in Xcode (or the WebUI runtime later).
import { CATALOG, makeComponent, swiftVarName, minOSOf, versionLess, splitList, treeText, SHAPE_COLORS, UNIT_POINTS } from "./model.js";
import { iconNames } from "./icons.js";

// ---------------- lexer ----------------
const PUNCT = ["...", "..<", "->", "==", "!=", "&&", "||", "+=", "-=", "{", "}", "(", ")", "[", "]", ".", ",", ":", "=", "$", "@", "#", "!", "?", "<", ">", "+", "-", "*", "/", "%", "&", "|", ";"];

export function lex(src) {
  const toks = [];
  const diags = [];
  let i = 0, line = 1, col = 1;
  const adv = (n = 1) => { for (let k = 0; k < n; k++) { if (src[i] === "\n") { line++; col = 1; } else col++; i++; } };
  let nl = false; // a newline came before this token
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") { nl = true; adv(); continue; }
    if (c === " " || c === "\t" || c === "\r") { adv(); continue; }
    if (src.startsWith("//", i)) { while (i < src.length && src[i] !== "\n") adv(); continue; }
    if (src.startsWith("/*", i)) {
      const sl = line, sc = col;
      adv(2);
      while (i < src.length && !src.startsWith("*/", i)) adv();
      if (i >= src.length) diags.push({ line: sl, col: sc, severity: "error", message: "Unterminated comment" });
      adv(2);
      continue;
    }
    const start = { line, col, nl, at: i }; // at/to: source offsets (Custom SwiftUI keeps code verbatim)
    nl = false;
    if (c === '"') {
      // string literal; keep interpolations as "\(…)" text and remember their expressions
      adv();
      let value = "", interps = [];
      let ok = false;
      while (i < src.length) {
        const d = src[i];
        if (d === "\n") break;
        if (d === '"') { adv(); ok = true; break; }
        if (d === "\\") {
          const e = src[i + 1];
          if (e === "(") {
            let depth = 0, j = i + 1, expr = "";
            for (; j < src.length; j++) {
              if (src[j] === "(") depth++;
              else if (src[j] === ")") { depth--; if (depth === 0) break; }
              if (j > i + 1) expr += src[j];
            }
            expr = expr.slice(0); // without the outer "("
            interps.push(expr.replace(/^\(/, "").trim());
            value += `\\(${expr.replace(/^\(/, "").trim()})`;
            adv(j - i + 1);
            continue;
          }
          const map = { n: "\n", t: "\t", '"': '"', "\\": "\\", "'": "'", "0": "\0" };
          value += map[e] ?? e;
          adv(2);
          continue;
        }
        value += d; adv();
      }
      if (!ok) diags.push({ line: start.line, col: start.col, severity: "error", message: "Unterminated string literal" });
      toks.push({ t: "str", v: value, interps, ...start, to: i });
      continue;
    }
    if (/[0-9]/.test(c)) {
      let s = "";
      while (i < src.length && /[0-9_.]/.test(src[i]) && !(src[i] === "." && (src[i + 1] === "." || !/[0-9]/.test(src[i + 1] ?? "")))) { s += src[i]; adv(); }
      toks.push({ t: "num", v: Number(s.replace(/_/g, "")), ...start, to: i });
      continue;
    }
    if (/[A-Za-z_]/.test(c) || c === "`") {
      let s = "";
      if (c === "`") { adv(); while (i < src.length && src[i] !== "`") { s += src[i]; adv(); } adv(); }
      else while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) { s += src[i]; adv(); }
      toks.push({ t: "id", v: s, ...start, to: i });
      continue;
    }
    if (src.startsWith("<#", i)) { // Xcode-style editor placeholder from a completion snippet
      const end = src.indexOf("#>", i);
      const stop = end < 0 || src.slice(i, end).includes("\n") ? i + 2 : end + 2;
      diags.push({ line, col, severity: "error", message: `Editor placeholder in source file: replace “${src.slice(i, stop)}” (press Tab to jump to it)` });
      adv(stop - i);
      continue;
    }
    if (c === "\\") { // key path such as \.self or \.name (kept whole; the preview only passes it along)
      const m = /^\\(?:[A-Za-z_]\w*)?(?:\.[A-Za-z_]\w*(?:\[\d+\])?)+/.exec(src.slice(i, i + 200)); // also \.values[0]
      if (m) { toks.push({ t: "id", v: m[0], ...start, to: i + m[0].length }); adv(m[0].length); continue; }
    }
    const p = PUNCT.find((x) => src.startsWith(x, i));
    if (p) { toks.push({ t: "p", v: p, ...start, to: i + p.length }); adv(p.length); continue; }
    diags.push({ line, col, severity: "error", message: `Unexpected character “${c}”` });
    adv();
  }
  toks.push({ t: "eof", v: "", line, col, nl: true, at: i, to: i });
  return { toks, diags };
}

// ---------------- parser (expressions, closures, declarations) ----------------
class ParseError extends Error { constructor(msg, tok) { super(msg); this.tok = tok; } }

class Parser {
  constructor(toks) { this.toks = toks; this.i = 0; }
  get cur() { return this.toks[this.i]; }
  peek(n = 1) { return this.toks[this.i + n]; }
  is(v, t) { const k = this.cur; return k.v === v && (!t || k.t === t); }
  eat(v) { if (this.cur.v === v && this.cur.t !== "str") { return this.toks[this.i++]; } return null; }
  expect(v, what) {
    const k = this.eat(v);
    if (!k) throw new ParseError(`Expected “${v}”${what ? ` ${what}` : ""} but found ${describe(this.cur)}`, this.cur);
    return k;
  }
  ident(what = "a name") {
    if (this.cur.t !== "id") throw new ParseError(`Expected ${what} but found ${describe(this.cur)}`, this.cur);
    return this.toks[this.i++];
  }

  // file := (import | attribute* decl | #Preview {...})*
  file() {
    const decls = [];
    while (this.cur.t !== "eof") {
      if (this.eat("import")) { (this.imports ??= []).push(this.ident("a module name").v); continue; }
      if (this.is("#")) {
        const at = this.cur; this.i++;
        this.ident("a macro name");
        if (this.is("(")) this.skipBalanced("(", ")");
        if (this.is("{")) this.skipBalanced("{", "}");
        decls.push({ kind: "macro", tok: at });
        continue;
      }
      const attrs = this.attributes();
      this.modifiers();
      if (this.is("struct") || this.is("class") || this.is("enum") || this.is("extension")) { decls.push(this.typeDecl(attrs)); continue; }
      if (this.is("func") || this.is("let") || this.is("var")) { const t = this.cur; this.skipMember(); decls.push({ kind: "other", tok: t }); continue; }
      throw new ParseError(`Expected a declaration (struct, import…) but found ${describe(this.cur)}`, this.cur);
    }
    return decls;
  }
  attributes() {
    const out = [];
    while (this.is("@")) {
      this.i++;
      const name = this.ident("an attribute name");
      if (this.is("(") && !this.cur.nl) this.skipBalanced("(", ")");
      out.push(name.v);
    }
    return out;
  }
  modifiers() {
    while (["private", "fileprivate", "public", "internal", "open", "static", "final", "nonisolated", "mutating", "lazy", "weak", "override"].includes(this.cur.v) && this.cur.t === "id") this.i++;
  }
  typeDecl() {
    const kw = this.toks[this.i++];
    const name = this.ident("a type name");
    const conforms = [];
    if (this.eat(":")) {
      do { conforms.push(this.ident("a protocol name").v); } while (this.eat(","));
    }
    if (this.is("where")) while (!this.is("{") && this.cur.t !== "eof") this.i++;
    this.expect("{", `to start ${name.v}`);
    const members = [];
    while (!this.is("}")) {
      if (this.cur.t === "eof") throw new ParseError(`Missing “}” to close ${name.v}`, kw);
      const startTok = this.cur;
      const attrs = this.attributes();
      this.modifiers();
      if (this.is("var") || this.is("let")) {
        const isLet = this.cur.v === "let"; this.i++;
        const n = this.ident("a property name");
        let type = null, init = null, body = null;
        if (this.eat(":")) type = this.typeExpr();
        if (this.eat("=")) init = this.expr();
        else if (this.is("{")) body = this.block();
        members.push({ kind: "prop", attrs, isLet, name: n.v, type, init, body, tok: startTok });
      } else if (this.is("func") || this.is("init") || this.is("struct") || this.is("enum") || this.is("case") || this.is("typealias")) {
        this.skipMember();
        members.push({ kind: "other", tok: startTok });
      } else if (this.eat(";")) {
        // ignore
      } else {
        throw new ParseError(`Unexpected ${describe(this.cur)} inside ${name.v}`, this.cur);
      }
    }
    this.expect("}");
    return { kind: kw.v, name: name.v, conforms, members, tok: kw };
  }
  typeExpr() {
    let s = "";
    if (this.eat("some")) s += "some ";
    s += this.ident("a type").v;
    while (this.is(".") || this.is("<") || this.is("?") || this.is("[")) {
      if (this.eat(".")) s += "." + this.ident("a type").v;
      else if (this.is("<")) { const a = this.i; this.skipBalanced("<", ">"); s += this.toks.slice(a, this.i).map((t) => t.v).join(""); }
      else if (this.eat("?")) s += "?";
      else { this.skipBalanced("[", "]"); s += "[]"; }
    }
    return s;
  }
  skipBalanced(open, close) {
    this.expect(open);
    let depth = 1;
    while (depth > 0) {
      if (this.cur.t === "eof") throw new ParseError(`Missing “${close}”`, this.cur);
      if (this.cur.v === open && this.cur.t === "p") depth++;
      else if (this.cur.v === close && this.cur.t === "p") depth--;
      this.i++;
    }
  }
  skipMember() {
    // skip to the end of a declaration: through its { body } if it has one, else to end of line
    const startLine = this.cur.line;
    this.i++;
    while (this.cur.t !== "eof") {
      if (this.is("{")) { this.skipBalanced("{", "}"); return; }
      if (this.is("}")) return;
      if (this.cur.nl && this.cur.line !== startLine) return;
      this.i++;
    }
  }

  block() {
    const open = this.expect("{");
    // closure parameters: `{ x in` / `{ (a, b) in`
    let params = null;
    const save = this.i;
    if (this.cur.t === "id" || this.is("(") || this.is("_")) {
      let j = this.i, depth = 0;
      while (j < this.toks.length && j < this.i + 12) {
        const t = this.toks[j];
        if (t.v === "(") depth++;
        if (t.v === ")") depth--;
        if (t.v === "in" && t.t === "id" && depth === 0) { params = this.toks.slice(this.i, j).filter((x) => x.t === "id").map((x) => x.v); this.i = j + 1; break; }
        if (t.v === "{" || t.v === "}" || (t.nl && j > this.i)) break;
        j++;
      }
      if (!params) this.i = save;
    }
    const stmts = [];
    while (!this.is("}")) {
      if (this.cur.t === "eof") throw new ParseError("Missing “}” to close this block", open);
      if (this.eat(";")) continue;
      stmts.push(this.statement());
    }
    this.expect("}");
    return { kind: "block", stmts, params, tok: open };
  }

  statement() {
    const st = this.statement0();
    st.end = this.toks[this.i - 1]?.line ?? st.tok?.line;
    st.endTok = this.toks[this.i - 1];
    return st;
  }
  statement0() {
    const tok = this.cur;
    if (this.is("if")) {
      this.i++;
      const condStart = this.i;
      while (!this.is("{") && this.cur.t !== "eof") this.i++;
      const condToks = this.toks.slice(condStart, this.i);
      const cond = condToks.map((t) => (t.t === "str" ? JSON.stringify(t.v) : t.v)).join(" ");
      // also as an expression, so the preview can evaluate simple conditions (not `if let …`)
      let condExpr = null;
      try {
        const sub = new Parser([...condToks, { t: "eof", v: "", line: tok.line, col: tok.col, nl: true }]);
        condExpr = sub.expr();
        if (sub.cur.t !== "eof") condExpr = null;
      } catch { condExpr = null; }
      const then = this.block();
      let otherwise = null;
      if (this.eat("else")) otherwise = this.is("if") ? { kind: "block", stmts: [this.statement()] } : this.block();
      return { kind: "if", cond, condExpr, then, otherwise, tok };
    }
    if (this.is("let") || this.is("var")) {
      this.i++;
      this.ident();
      if (this.eat(":")) this.typeExpr();
      if (this.eat("=")) this.expr();
      return { kind: "decl", tok };
    }
    if (this.is("return")) { this.i++; if (!this.is("}")) return { kind: "expr", expr: this.expr(), tok }; return { kind: "return", tok }; }
    const e = this.expr();
    // assignment: a = b / a += b / a.toggle()
    if (["=", "+=", "-="].includes(this.cur.v) && this.cur.t === "p") {
      const op = this.toks[this.i++].v;
      const rhs = this.expr();
      return { kind: "assign", target: e, op, value: rhs, tok };
    }
    return { kind: "expr", expr: e, tok };
  }

  // expr := unary (binary unary)*   (binary operators are kept only as text)
  expr() {
    let left = this.postfix();
    while (this.cur.t === "p" && ["...", "..<", "==", "!=", "&&", "||", "+", "-", "*", "/", "%", "<", ">"].includes(this.cur.v) && !this.cur.nl) {
      const op = this.toks[this.i++].v;
      const right = this.postfix();
      left = { kind: "binary", op, left, right, tok: left.tok };
    }
    // ternary
    if (this.is("?") && !this.cur.nl) {
      this.i++;
      const a = this.expr(); this.expect(":"); const b = this.expr();
      left = { kind: "ternary", cond: left, a, b, tok: left.tok };
    }
    return left;
  }

  postfix() {
    let e = this.primary();
    for (;;) {
      const k = this.cur;
      if (k.v === "." && k.t === "p" && this.peek().t === "id") {
        this.i++;
        const name = this.toks[this.i++];
        e = { kind: "member", base: e, name: name.v, tok: name };
      } else if (k.v === "(" && k.t === "p" && !k.nl) {
        const args = this.args();
        e = { kind: "call", callee: e, args, closures: [], tok: e.tok };
      } else if (k.v === "{" && k.t === "p") {
        // trailing closure(s)
        if (e.kind !== "call") e = { kind: "call", callee: e, args: [], closures: [], tok: e.tok };
        e.closures.push({ label: null, body: this.block() });
        while (this.cur.t === "id" && this.peek().v === ":" && this.peek(2).v === "{" && !this.isNewStatementLabel()) {
          const label = this.toks[this.i++].v; this.i++;
          e.closures.push({ label, body: this.block() });
        }
      } else if (k.v === "!" && k.t === "p" && !k.nl) { this.i++; }
      else break;
    }
    return e;
  }
  isNewStatementLabel() { return false; }

  args() {
    this.expect("(");
    const out = [];
    while (!this.is(")")) {
      if (this.cur.t === "eof") throw new ParseError("Missing “)”", this.cur);
      let label = null;
      if (this.cur.t === "id" && this.peek().v === ":" && this.peek().t === "p") { label = this.toks[this.i].v; this.i += 2; }
      out.push({ label, value: this.expr() });
      if (!this.eat(",")) break;
    }
    this.expect(")", "to close the argument list");
    return out;
  }

  primary() {
    const k = this.cur;
    if (k.t === "str") { this.i++; return { kind: "str", v: k.v, interps: k.interps, tok: k }; }
    if (k.t === "num") { this.i++; return { kind: "num", v: k.v, tok: k }; }
    if (k.t === "id") {
      this.i++;
      if (k.v === "true" || k.v === "false") return { kind: "bool", v: k.v === "true", tok: k };
      if (k.v === "nil") return { kind: "nil", tok: k };
      return { kind: "id", name: k.v, tok: k };
    }
    if (k.v === "." && k.t === "p" && this.peek().t === "id") { // implicit member: .title
      this.i++;
      const n = this.toks[this.i++];
      return { kind: "implicit", name: n.v, tok: k };
    }
    if (k.v === "$" && k.t === "p" && this.peek().t === "num") { this.i += 2; return { kind: "id", name: "$" + this.toks[this.i - 1].v, tok: k }; } // closure shorthand $0
    if (k.v === "$" && k.t === "p") { this.i++; const n = this.ident("a @State name after $"); return { kind: "binding", name: n.v, tok: k }; }
    if (k.v === "-" && k.t === "p") { this.i++; const e = this.primary(); if (e.kind === "num") return { ...e, v: -e.v }; return { kind: "neg", e, tok: k }; }
    if (k.v === "!" && k.t === "p") { this.i++; return { kind: "not", e: this.primary(), tok: k }; }
    if (k.v === "(" && k.t === "p") { this.i++; const e = this.expr(); while (this.eat(",")) this.expr(); this.expect(")"); return e; }
    if (k.v === "[" && k.t === "p") {
      this.i++;
      const items = [];
      while (!this.is("]")) { if (this.cur.t === "eof") throw new ParseError("Missing “]”", k); items.push(this.expr()); if (this.eat(":")) this.expr(); if (!this.eat(",")) break; }
      this.expect("]");
      return { kind: "array", items, tok: k };
    }
    if (k.v === "{" && k.t === "p") return { kind: "closure", body: this.block(), tok: k };
    throw new ParseError(`Expected a value but found ${describe(k)}`, k);
  }
}

function describe(t) {
  if (!t || t.t === "eof") return "the end of the file";
  if (t.t === "str") return "a string";
  if (t.t === "num") return `the number ${t.v}`;
  return `“${t.v}”`;
}

// ---------------- AST → screen model ----------------
const STYLES = ["largeTitle", "title", "title2", "title3", "headline", "body", "callout", "subheadline", "footnote", "caption", "caption2"];
const COLOR_NAMES = ["primary", "secondary", "red", "orange", "yellow", "green", "mint", "teal", "cyan", "blue", "indigo", "purple", "pink", "brown", "white", "gray", "black"];
const SUPPORTED_VIEWS = ["Text", "Label", "Image", "Button", "NavigationLink", "TextField", "SecureField", "Toggle", "Slider", "Stepper", "Picker",
  "ProgressView", "VStack", "HStack", "LazyVStack", "LazyHStack", "List", "Form", "Section", "ScrollView", "Spacer", "Divider", "GroupBox", "RowLabel", "Group"];

/** Unwraps `view.mod1().mod2()` into { base: call, mods: [{name, args, closures, tok}] } */
function unchain(e) {
  const mods = [];
  while (e.kind === "call" && e.callee.kind === "member") {
    mods.unshift({ name: e.callee.name, args: e.args, closures: e.closures, tok: e.callee.tok });
    e = e.callee.base;
  }
  while (e.kind === "member") { mods.unshift({ name: e.name, args: [], closures: [], tok: e.tok }); e = e.base; } // e.g. Text("x").bold without ()
  return { base: e, mods };
}
const calleeName = (call) => (call.kind === "call" && call.callee.kind === "id" ? call.callee.name : call.kind === "id" ? call.name : null);
const arg = (call, label) => call.args?.find((a) => a.label === label)?.value;
const firstUnlabeled = (call) => call.args?.find((a) => a.label === null)?.value;
const closure = (call, label = null) => call.closures?.find((c) => c.label === label)?.body ?? (label === null ? call.args?.find((a) => a.label === null && a.value.kind === "closure")?.value.body : null);

export function parseScreen(src, { screen, project }) {
  const { toks, diags } = lex(src);
  const out = { diags: [...diags], screen: null, typeName: null };
  if (diags.some((d) => d.severity === "error")) return out;
  // Brackets must balance across the whole file (code after the view, like #Preview, isn't otherwise
  // parsed, but Xcode would still refuse to build it).
  const open = [];
  const pairs = { ")": "(", "]": "[", "}": "{" };
  for (const t of toks) {
    if (t.t !== "p") continue;
    if (t.v === "(" || t.v === "[" || t.v === "{") open.push(t);
    else if (pairs[t.v]) {
      const o = open.pop();
      if (!o || o.v !== pairs[t.v]) {
        out.diags.push({ line: t.line, col: t.col, severity: "error", message: o ? `“${t.v}” doesn't match “${o.v}” on line ${o.line}.` : `Unexpected “${t.v}”: nothing to close.` });
        return out;
      }
    }
  }
  if (open.length) {
    const o = open[open.length - 1];
    out.diags.push({ line: o.line, col: o.col, severity: "error", message: `“${o.v}” is never closed.` });
    return out;
  }
  let decls, imports = [];
  try {
    const parser = new Parser(toks);
    decls = parser.file();
    imports = parser.imports ?? [];
  } catch (e) {
    if (!(e instanceof ParseError)) throw e;
    out.diags.push({ line: e.tok.line, col: e.tok.col, severity: "error", message: e.message });
    return out;
  }
  const warn = (tok, message) => out.diags.push({ line: tok?.line ?? 1, col: tok?.col ?? 1, severity: "warning", message });
  const err = (tok, message) => out.diags.push({ line: tok?.line ?? 1, col: tok?.col ?? 1, severity: "error", message });
  const info = (tok, message) => out.diags.push({ line: tok?.line ?? 1, col: tok?.col ?? 1, severity: "info", message });
  // a view newer than the deployment target (flagged so the editor knows no code is lost)
  const availability = (tok, message) => out.diags.push({ line: tok?.line ?? 1, col: tok?.col ?? 1, severity: "warning", message, availability: true });

  const views = decls.filter((d) => d.kind === "struct" && d.conforms.includes("View"));
  if (!views.length) { err(decls[0]?.tok, "No “struct …: View” found in this file."); return out; }
  const main = views[0];
  for (const extra of views.slice(1)) warn(extra.tok, `Only the first View in a file is previewed; “${extra.name}” is ignored.`);
  out.typeName = main.name;

  // @State properties → initial values for bound controls
  const states = new Map();
  const stateExprs = new Map(); // the raw initial value (e.g. Color(red:…) for a ColorPicker)
  let body = null;
  for (const m of main.members) {
    if (m.kind === "prop" && m.name === "body") { body = m.body; if (!body) err(m.tok, "“body” needs a { … } block."); continue; }
    if (m.kind === "prop" && m.attrs.includes("State")) { states.set(m.name, literal(m.init)); stateExprs.set(m.name, m.init); continue; }
    if (m.kind === "prop" && (m.attrs.includes("Binding") || m.attrs.includes("Environment") || m.attrs.includes("Observable") || m.attrs.includes("StateObject") || m.attrs.includes("ObservedObject")))
      warn(m.tok, `@${m.attrs[0]} isn't supported in the preview yet.`);
    else if (m.kind === "other") warn(m.tok, "Functions and nested types are ignored by the preview.");
  }
  if (!body) { if (!out.diags.some((d) => d.severity === "error")) err(main.tok, `${main.name} has no “var body: some View”.`); return out; }

  // screen-level structure
  const typeToScreen = new Map();
  if (project) {
    // map Swift type names (as generated) to screen ids
    for (const s of project.screens) {
      typeToScreen.set(s.name, s.id);
      typeToScreen.set(/View$/.test(s.name) ? s.name : s.name + "View", s.id);
    }
  }
  // Modules a Custom SwiftUI component may need (the ones known components need are re-added by codegen).
  const implied = new Set(["SwiftUI", ...Object.values(CATALOG).map((d) => d.import).filter(Boolean)]);
  const ctx = { states, stateExprs, warn, info, err, availability, typeToScreen, alerts: new Map(), project, lines: new Map(),
    src, toks, extraImports: imports.filter((m) => !implied.has(m)), target: project?.deploymentTarget || "17.0" };
  out.lines = ctx.lines;
  const result = {
    id: screen?.id, name: main.name, title: "", titleDisplay: "large", layout: "scroll", toolbar: [], children: [],
  };

  const rootStmts = body.stmts.filter((s) => s.kind === "expr" || s.kind === "if");
  if (rootStmts.length !== 1) {
    if (!rootStmts.length) { err(body.tok, "body is empty: return one view, e.g. List { … } or VStack { … }."); return out; }
    warn(rootStmts[1].tok, "body has several top-level views; they're stacked vertically.");
  }
  let first = rootStmts[0].kind === "expr" ? unchain(rootStmts[0].expr) : null;
  let firstStmt = rootStmts[0];
  // NavigationStack { … } at the root: the Studio already wraps screens in one, so look inside it.
  while (first && ["NavigationStack", "NavigationView"].includes(calleeName(first.base))) {
    const inner = (closure(first.base)?.stmts ?? []).filter((s) => s.kind === "expr");
    if (!inner.length) break;
    const outerMods = first.mods;
    first = unchain(inner[0].expr);
    firstStmt = inner[0];
    first.mods = [...first.mods, ...outerMods];
  }
  if (!first) { warn(rootStmts[0].tok, "An “if” at the top of body isn't previewed."); return finish(); }

  // screen modifiers live on the root view
  const viewMods = [];
  for (const m of first.mods) {
    if (m.name === "navigationTitle") result.title = strOf(m.args[0]?.value, ctx) ?? "";
    else if (m.name === "navigationBarTitleDisplayMode") result.titleDisplay = m.args[0]?.value.name === "inline" ? "inline" : "large";
    else if (m.name === "toolbar") result.toolbar = toolbar(m, ctx);
    else viewMods.push(m);
  }
  for (const m of viewMods) {
    // these match how the preview already lays out a screen (inset-grouped lists, padded full-width pages)
    if (["listStyle", "scrollContentBackground", "padding", "frame"].includes(m.name)) continue;
    warn(m.tok, `“.${m.name}” on the screen's root view isn't previewed.`);
  }
  const rootName = calleeName(first.base);
  if (rootName === "List" || rootName === "Form") {
    result.layout = "list";
    result.children = listChildren(closure(first.base)?.stmts ?? [], ctx);
  } else if (rootName === "ScrollView") {
    const inner = (closure(first.base)?.stmts ?? []).filter((s) => s.kind === "expr");
    const only = inner.length === 1 ? unchain(inner[0].expr) : null;
    if (only && ["VStack", "LazyVStack"].includes(calleeName(only.base))) result.children = viewChildren(closure(only.base)?.stmts ?? [], ctx, "block");
    else result.children = viewChildren(closure(first.base)?.stmts ?? [], ctx, "block");
  } else if (rootName === "VStack" || rootName === "LazyVStack") {
    result.children = viewChildren(closure(first.base)?.stmts ?? [], ctx, "block");
  } else {
    // Any other root view becomes the screen's content. If it ends up as Custom SwiftUI, its verbatim
    // code must stop before the screen modifiers (navigationTitle, toolbar…), which the screen keeps.
    const screenMods = first.mods.filter((m) => ["navigationTitle", "navigationBarTitleDisplayMode", "toolbar"].includes(m.name));
    const at = first.mods.findIndex((m) => screenMods.includes(m));
    if (at >= 0 && first.mods.slice(at).every((m) => screenMods.includes(m))) {
      const dot = toks[toks.indexOf(first.mods[at].tok) - 1];
      if (dot?.v === ".") ctx.cutAt = dot.at;
    }
    result.children = viewChildren([firstStmt], ctx, "block");
    ctx.cutAt = null;
  }
  for (const s of rootStmts.slice(1)) if (s.kind === "expr") result.children.push(...viewChildren([s], ctx, "block"));
  return finish();

  function finish() {
    out.screen = result;
    return out;
  }
}

function literal(e) {
  if (!e) return undefined;
  if (e.kind === "str") return e.v;
  if (e.kind === "num") return e.v;
  if (e.kind === "bool") return e.v;
  if (e.kind === "array") { const v = e.items.map(literal); return v.every((x) => x !== undefined) ? v : undefined; }
  return undefined;
}

/**
 * Evaluates a simple expression with the starting @State values and ForEach loop variables.
 * Returns undefined when it can't (function calls, models, anything dynamic).
 */
function evalExpr(e, ctx) {
  if (!e) return undefined;
  switch (e.kind) {
    case "num": case "bool": return e.v;
    case "str": return interpolate(e.v, ctx, true);
    case "id": return ctx.vars?.has(e.name) ? ctx.vars.get(e.name) : ctx.states?.get(e.name);
    case "not": { const v = evalExpr(e.e, ctx); return typeof v === "boolean" ? !v : undefined; }
    case "neg": { const v = evalExpr(e.e, ctx); return typeof v === "number" ? -v : undefined; }
    case "array": { const v = e.items.map((x) => evalExpr(x, ctx)); return v; }
    case "ternary": { const c = evalExpr(e.cond, ctx); return typeof c === "boolean" ? evalExpr(c ? e.a : e.b, ctx) : undefined; }
    case "member": {
      const b = evalExpr(e.base, ctx);
      if (b === undefined) return undefined;
      if (e.name === "count" && (Array.isArray(b) || typeof b === "string")) return b.length;
      if (e.name === "isEmpty" && (Array.isArray(b) || typeof b === "string")) return b.length === 0;
      return undefined;
    }
    case "binary": {
      const a = evalExpr(e.left, ctx), b = evalExpr(e.right, ctx);
      if (a === undefined || b === undefined) return undefined;
      switch (e.op) {
        case "==": return a === b; case "!=": return a !== b;
        case "<": return a < b; case ">": return a > b;
        case "&&": return typeof a === "boolean" && typeof b === "boolean" ? a && b : undefined;
        case "||": return typeof a === "boolean" && typeof b === "boolean" ? a || b : undefined;
        case "+": return typeof a === typeof b ? a + b : undefined;
        case "-": return typeof a === "number" && typeof b === "number" ? a - b : undefined;
        case "*": return typeof a === "number" && typeof b === "number" ? a * b : undefined;
        case "/": return typeof a === "number" && typeof b === "number" && b !== 0 ? Math.trunc(a / b) : undefined;
        case "%": return typeof a === "number" && typeof b === "number" && b !== 0 ? a % b : undefined;
        case "..<": case "...": return undefined;
      }
      return undefined;
    }
  }
  return undefined;
}

/** Fills "\(name)" in a string with ForEach loop values (strict: undefined if any part is unknown). */
function interpolate(s, ctx, strict = false) {
  let unknown = false;
  const out = s.replace(/\\\(([^)]*)\)/g, (m, src) => {
    const name = src.trim();
    if (/^[A-Za-z_]\w*$/.test(name) && ctx.vars?.has(name) && ctx.vars.get(name) !== undefined) return String(ctx.vars.get(name));
    unknown = true;
    return m;
  });
  return strict && unknown ? undefined : out;
}

/** The values a ForEach walks over, or null when they can't be known before running the app. */
function forEachData(e, ctx) {
  if (e?.kind === "binary" && (e.op === "..<" || e.op === "...")) {
    const a = evalExpr(e.left, ctx), b = evalExpr(e.right, ctx);
    if (typeof a !== "number" || typeof b !== "number") return null;
    const end = e.op === "..<" ? b - 1 : b;
    const out = [];
    for (let i = a; i <= end && out.length < 200; i++) out.push(i);
    return out;
  }
  const v = evalExpr(e, ctx);
  return Array.isArray(v) ? v : null;
}

/** ForEach(data) { item in … } → the body's views once per item (at most 50). */
function forEachChildren(call, ctx, kids) {
  const data = forEachData(firstUnlabeled(call) ?? arg(call, "data"), ctx);
  const body = call.closures[0]?.body;
  if (!data || !body) {
    ctx.warn(call.tok, "This ForEach isn't previewed: its data isn't a range or an array of literals/@State. Xcode will run it.");
    return [];
  }
  const param = body.params?.[0];
  const out = [];
  for (const v of data.slice(0, 50)) {
    const prev = ctx.vars;
    ctx.vars = new Map(prev ?? []);
    if (param && param !== "_") ctx.vars.set(param, v);
    out.push(...kids(body.stmts));
    ctx.vars = prev;
  }
  ctx.info(call.tok, `ForEach is previewed as ${Math.min(data.length, 50)} item${data.length === 1 ? "" : "s"} from its starting data${data.length > 50 ? " (first 50)" : ""}. A design edit writes the items out.`);
  return out;
}

/** if / else: the branch the starting @State values pick. */
function ifChildren(s, ctx, kids) {
  const v = evalExpr(s.condExpr, ctx);
  if (typeof v !== "boolean") {
    ctx.warn(s.tok, "This “if” depends on something the preview can't evaluate; the first branch is shown.");
    return kids(s.then.stmts);
  }
  ctx.info(s.tok, `“if” is previewed with the starting @State values (${v ? "true" : "false"} branch). A design edit keeps only that branch.`);
  return v ? kids(s.then.stmts) : s.otherwise ? kids(s.otherwise.stmts) : [];
}

function strOf(e, ctx) {
  if (!e) return null;
  if (e.kind === "str") return ctx.vars ? interpolate(e.v, ctx) : e.v;
  if (ctx.vars) { const v = evalExpr(e, ctx); if (typeof v === "string" || typeof v === "number") return String(v); }
  if (e.kind === "call" && calleeName(e) === "Text") return strOf(firstUnlabeled(e), ctx);
  ctx.warn(e.tok, "Expected a string literal here.");
  return null;
}
function numOf(e, d) {
  if (!e) return d;
  if (e.kind === "num") return e.v;
  return d;
}
function rangeOf(e) {
  if (e?.kind === "binary" && (e.op === "..." || e.op === "..<")) return [numOf(e.left, 0), numOf(e.right, 1) - (e.op === "..<" ? 1 : 0)];
  return null;
}
function colorOf(e) {
  if (!e) return null;
  if (e.kind === "implicit") {
    if (e.name === "tint" || e.name === "accentColor") return "accent";
    if (e.name === "cyan") return "teal";
    if (e.name === "gray" || e.name === "black" || e.name === "brown") return "secondary";
    return COLOR_NAMES.includes(e.name) ? e.name : null;
  }
  if (e.kind === "member" && e.base.kind === "id" && e.base.name === "Color") return colorOf({ kind: "implicit", name: e.name });
  return null;
}
function hexOf(e) {
  // Color(red:green:blue:) → #rrggbb ; .red etc → system colour
  const sys = { red: "#ff3b30", orange: "#ff9500", yellow: "#ffcc00", green: "#34c759", mint: "#00c7be", teal: "#30b0c7", cyan: "#32ade6",
    blue: "#007aff", indigo: "#5856d6", purple: "#af52de", pink: "#ff2d55", brown: "#a2845e", gray: "#8e8e93" };
  if (!e) return null;
  if (e.kind === "call" && calleeName(e) === "Color") {
    const r = numOf(arg(e, "red"), null), g = numOf(arg(e, "green"), null), b = numOf(arg(e, "blue"), null);
    if (r === null || g === null || b === null) return null;
    const h = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
    return `#${h(r)}${h(g)}${h(b)}`;
  }
  if (e.kind === "implicit") return sys[e.name] ?? null;
  if (e.kind === "member" && e.base.kind === "id" && e.base.name === "Color") return sys[e.name] ?? null;
  return null;
}
function symbolOf(e, ctx) {
  const s = e?.kind === "str" ? e.v : null;
  if (s === null) return null;
  if (!iconNames.includes(s)) {
    const base = s.replace(/\.(fill|circle|square|slash|badge\.[a-z]+)$/, "").replace(/\.(fill|circle)$/, "");
    if (iconNames.includes(base)) return s;
    ctx.warn(e.tok, `“${s}” has no preview icon yet; a placeholder is shown (Xcode will show the real SF Symbol).`);
  }
  return s;
}

/** Children of a List: Sections stay sections; other rows are kept as-is. */
function listChildren(stmts, ctx) {
  const out = [];
  for (const s of stmts) {
    if (isAvailability(s)) { out.push(...availabilityChildren(s, ctx, (st) => listChildren(st, ctx))); continue; }
    if (s.kind === "if") { out.push(...ifChildren(s, ctx, (st) => listChildren(st, ctx))); continue; }
    if (s.kind !== "expr") { if (s.kind !== "decl") ctx.warn(s.tok, "Only views are allowed here."); continue; }
    const { base, mods } = unchain(s.expr);
    const name = calleeName(base);
    if (name === "Section") { const sc = section(base, ctx); ctx.lines.set(sc, [s.tok.line, s.end]); out.push(sc); continue; }
    const c = view(base, mods, ctx, "row", s);
    if (c) { ctx.lines.set(c, [s.tok.line, s.end]); checkAvailability(c, s.tok, ctx); out.push(c); }
  }
  return out;
}

/** `if #available(iOS X, *) { … }` (codegen writes it around views newer than the target). */
const isAvailability = (s) => s.kind === "if" && /^#\s*available\b/.test(s.cond);
function availabilityChildren(s, ctx, kids) {
  // with an else branch the code can't be modelled without losing that branch: keep it verbatim
  if (s.otherwise) { const c = customView(s, "if #available … else", ctx); ctx.lines.set(c, [s.tok.line, s.end]); return [c]; }
  return kids(s.then.stmts);
}
function checkAvailability(c, tok, ctx) {
  const need = minOSOf(c);
  if (!versionLess(ctx.target, need)) return;
  ctx.availability(tok, `${CATALOG[c.type].swift} needs iOS ${need}, but the project targets iOS ${ctx.target}. ` +
    `The exported code wraps it in “if #available(iOS ${need}, *)”, so it's left out on older iOS. Raise the iOS target in App settings to use it everywhere.`);
}

/** The exact source of a statement, without the indentation of its first line (for Custom SwiftUI). */
function sourceOf(s, ctx) {
  const from = s.tok.at;
  let to = s.endTok?.to ?? from;
  if (ctx.cutAt != null && ctx.cutAt > from && ctx.cutAt < to) to = ctx.cutAt;
  const lineStart = ctx.src.lastIndexOf("\n", from - 1) + 1;
  const indent = /^[ \t]*/.exec(ctx.src.slice(lineStart, from))[0].length;
  const strip = new RegExp(`^[ \\t]{0,${indent}}`);
  return ctx.src.slice(from, to).replace(/\r/g, "").replace(/\s+$/, "")
    .split("\n").map((l, i) => (i === 0 ? l : l.replace(strip, ""))).join("\n");
}
/** A view the Studio can't model: kept as Custom SwiftUI, exported exactly as written. */
function customView(s, name, ctx, why) {
  const c = makeComponent("custom", { code: sourceOf(s, ctx), imports: ctx.extraImports.join(", ") });
  ctx.info(s.tok, why ?? `“${name}” is kept as Custom SwiftUI: it's exported exactly as written and shown as a placeholder in the preview.`);
  return c;
}

function section(call, ctx) {
  const c = makeComponent("section");
  const title = firstUnlabeled(call);
  c.props.header = title?.kind === "str" ? title.v : "";
  if (arg(call, "header")) c.props.header = strOf(arg(call, "header"), ctx) ?? "";
  if (arg(call, "footer")) c.props.footer = strOf(arg(call, "footer"), ctx) ?? "";
  const header = closure(call, "header");
  const footer = closure(call, "footer");
  if (header) c.props.header = textInside(header, ctx) ?? c.props.header;
  if (footer) c.props.footer = textInside(footer, ctx) ?? "";
  const body = closure(call) ?? (call.closures[0]?.label === null ? call.closures[0].body : null);
  c.children = (body ? listChildren(body.stmts, ctx) : []).filter((k) => {
    if (k.type === "section") { ctx.warn(call.tok, "Sections can't be nested."); return false; }
    return true;
  });
  return c;
}
function textInside(block, ctx) {
  const e = block.stmts.find((s) => s.kind === "expr")?.expr;
  if (!e) return null;
  const { base, mods } = unchain(e);
  if (mods.length) ctx.warn(mods[0].tok, `“.${mods[0].name}” on a section header or footer isn't previewed; the iOS default style is shown.`);
  if (calleeName(base) === "Text") return strOf(firstUnlabeled(base), ctx);
  ctx.warn(base.tok, "Section headers and footers are previewed only when they contain a Text.");
  return null;
}

function viewChildren(stmts, ctx, where) {
  const out = [];
  for (const s of stmts) {
    if (isAvailability(s)) { out.push(...availabilityChildren(s, ctx, (st) => viewChildren(st, ctx, where))); continue; }
    if (s.kind === "if") { out.push(...ifChildren(s, ctx, (st) => viewChildren(st, ctx, where))); continue; }
    if (s.kind !== "expr") { if (s.kind !== "decl") ctx.warn(s.tok, "Only views are allowed here."); continue; }
    const { base, mods } = unchain(s.expr);
    const c = view(base, mods, ctx, where, s);
    if (c) { ctx.lines.set(c, [s.tok.line, s.end]); checkAvailability(c, s.tok, ctx); out.push(c); }
  }
  return out;
}

/** One view call + its modifiers → component (or null). `stmt` is the whole statement (for Custom SwiftUI). */
function view(call, mods, ctx, where, stmt) {
  const name = calleeName(call);
  // anything the Studio can't model is kept verbatim as Custom SwiftUI (never dropped)
  const keep = (why) => (stmt ? customView(stmt, name ?? "this view", ctx, why) : (ctx.warn(call.tok, `“${name}” isn't supported by the preview yet.`), null));
  if (!name) return stmt ? keep() : (ctx.warn(call.tok, "Expected a view like Text(…) or VStack { … }."), null);
  const modMap = new Map(mods.map((m) => [m.name, m]));
  const known = new Set();
  const useMod = (n) => { known.add(n); return modMap.get(n); };
  let c = null;

  switch (name) {
    case "Text": {
      c = makeComponent("text");
      const t = firstUnlabeled(call);
      if (t?.kind === "str") c.props.text = ctx.vars ? interpolate(t.v, ctx) : t.v;
      else {
        const v = ctx.vars ? evalExpr(t, ctx) : undefined; // Text(item) inside a ForEach
        c.props.text = typeof v === "string" || typeof v === "number" ? String(v) : (ctx.warn(call.tok, "Text needs a string literal."), "");
      }
      textMods(c, useMod, ctx);
      break;
    }
    case "Label": {
      c = makeComponent("label");
      c.props.title = strOf(firstUnlabeled(call), ctx) ?? "";
      c.props.symbol = symbolOf(arg(call, "systemImage"), ctx) ?? "";
      break;
    }
    case "RowLabel": {
      c = makeComponent("label");
      c.props.title = strOf(arg(call, "title"), ctx) ?? "";
      c.props.symbol = symbolOf(arg(call, "systemImage"), ctx) ?? "";
      c.props.tint = hexOf(arg(call, "tint")) ?? "#0a84ff";
      c.props.detail = strOf(arg(call, "detail"), ctx) ?? "";
      break;
    }
    case "Image": {
      c = makeComponent("image");
      const s = arg(call, "systemName");
      if (!s) { ctx.warn(call.tok, "Only Image(systemName:) is previewed; image assets aren't supported yet."); }
      c.props.symbol = symbolOf(s, ctx) ?? "photo";
      const font = useMod("font");
      const size = font?.args[0]?.value;
      if (size?.kind === "call" && size.callee.kind === "implicit" && size.callee.name === "system") c.props.size = numOf(arg(size, "size"), 48);
      else if (size?.kind === "implicit") c.props.size = { largeTitle: 34, title: 28, title2: 22, title3: 20, headline: 17, body: 17, caption: 12 }[size.name] ?? 24;
      const fg = useMod("foregroundStyle") ?? useMod("foregroundColor");
      c.props.color = colorOf(fg?.args[0]?.value) ?? "primary";
      if (!fg) c.props.color = "primary";
      known.add("imageScale"); known.add("symbolRenderingMode");
      break;
    }
    case "Button": {
      c = makeComponent("button");
      const title = firstUnlabeled(call);
      if (title?.kind === "str") c.props.label = title.v;
      const sym = arg(call, "systemImage");
      if (sym) c.props.symbol = symbolOf(sym, ctx) ?? "";
      const actionArg = arg(call, "action");
      const label = closure(call, "label") ?? (actionArg ? closure(call) : null);
      if (label) Object.assign(c.props, labelContent(label, ctx));
      else if (!title) ctx.warn(call.tok, "Button needs a title or a label: { … } closure.");
      // action: `flag = true` with a matching .alert(isPresented: $flag) → alert
      const action = actionArg?.body ?? call.closures.find((k) => k.label === null)?.body;
      const assign = action?.stmts.find((s) => s.kind === "assign" && s.value.kind === "bool" && s.value.v === true && s.target.kind === "id");
      const alertMod = useMod("alert");
      c.props.action = "none";
      if (alertMod) {
        c.props.action = "alert";
        c.props.message = strOf(alertMod.args[0]?.value, ctx) ?? "";
        const bound = arg({ args: alertMod.args }, "isPresented");
        if (assign && bound?.kind === "binding" && bound.name !== assign.target.name) ctx.warn(alertMod.tok, `The button sets “${assign.target.name}” but the alert reads “${bound.name}”.`);
      }
      buttonStyle(c, useMod, ctx, where);
      break;
    }
    case "NavigationLink": {
      const dest = closure(call) ?? null;
      const destArg = arg(call, "destination");
      let target = "";
      const destExpr = destArg ?? dest?.stmts.find((s) => s.kind === "expr")?.expr;
      if (destExpr) {
        const dn = calleeName(unchain(destExpr).base);
        target = ctx.typeToScreen.get(dn) ?? "";
        if (!target && dn !== "Text") ctx.warn(destExpr.tok, `No screen named “${dn}” in this project. Add one, or use an existing view name.`);
      }
      const label = closure(call, "label") ?? (destArg ? closure(call) : null);
      const title = firstUnlabeled(call);
      const style = modMap.get("buttonStyle")?.args[0]?.value?.name;
      if (style && style !== "bordered") {
        c = makeComponent("button");
        if (title?.kind === "str") c.props.label = title.v;
        if (label) Object.assign(c.props, labelContent(label, ctx));
        c.props.action = "navigate";
        c.props.target = target;
        buttonStyle(c, useMod, ctx, where);
      } else {
        c = makeComponent("navlink");
        c.props.target = target;
        if (title?.kind === "str") c.props.title = title.v;
        if (label) {
          const lc = labelContent(label, ctx, true);
          c.props.title = lc.label ?? c.props.title;
          c.props.symbol = lc.symbol ?? "";
          if (lc.tint) c.props.tint = lc.tint;
          if (lc.detail) c.props.detail = lc.detail;
        }
        known.add("buttonStyle");
      }
      break;
    }
    case "TextField":
    case "SecureField": {
      c = makeComponent("textfield");
      c.props.placeholder = strOf(firstUnlabeled(call), ctx) ?? "";
      c.props.secure = name === "SecureField";
      bind(c, arg(call, "text"), ctx, "text");
      known.add("textFieldStyle"); known.add("padding"); known.add("background"); known.add("textInputAutocapitalization"); known.add("keyboardType"); known.add("autocorrectionDisabled");
      break;
    }
    case "Toggle": {
      c = makeComponent("toggle");
      c.props.label = strOf(firstUnlabeled(call), ctx) ?? "";
      bind(c, arg(call, "isOn"), ctx, "isOn");
      break;
    }
    case "Slider": {
      c = makeComponent("slider");
      bind(c, arg(call, "value"), ctx, "value");
      const r = rangeOf(arg(call, "in"));
      if (r) { c.props.min = r[0]; c.props.max = r[1]; }
      break;
    }
    case "Stepper": {
      c = makeComponent("stepper");
      const t = firstUnlabeled(call);
      if (t?.kind === "str") c.props.label = t.v.replace(/:?\s*\\\([^)]*\)\s*$/, "").trim();
      bind(c, arg(call, "value"), ctx, "value");
      const r = rangeOf(arg(call, "in"));
      if (r) { c.props.min = r[0]; c.props.max = r[1]; }
      break;
    }
    case "Picker": {
      c = makeComponent("picker");
      bind(c, arg(call, "selection"), ctx, "selection");
      const t = firstUnlabeled(call);
      c.props.label = t?.kind === "str" && t.v !== c.props.binding ? t.v : "";
      const body = closure(call);
      const opts = [];
      for (const s of body?.stmts ?? []) {
        if (s.kind !== "expr") continue;
        const { base, mods: m } = unchain(s.expr);
        if (calleeName(base) === "Text") {
          const tag = m.find((x) => x.name === "tag")?.args[0]?.value;
          opts.push(tag?.kind === "str" ? tag.v : strOf(firstUnlabeled(base), ctx) ?? "");
        } else if (calleeName(base) === "ForEach") ctx.warn(base.tok, "ForEach inside Picker isn't previewed yet; list the options as Text(…).tag(…).");
      }
      c.props.options = opts.join(", ");
      if (!opts.includes(c.props.initial)) c.props.initial = opts[0] ?? "";
      const ps = useMod("pickerStyle")?.args[0]?.value?.name;
      // no .pickerStyle: iOS uses .menu (the automatic style)
      c.props.style = PICKER_STYLES.includes(ps) ? ps : "menu";
      if (ps && !PICKER_STYLES.includes(ps)) ctx.warn(call.tok, `Picker style .${ps} is previewed as a menu.`);
      break;
    }
    case "ProgressView": {
      if (arg(call, "total")) return keep();
      c = makeComponent("progress");
      const t = firstUnlabeled(call);
      c.props.label = t?.kind === "str" ? t.v : "";
      const val = arg(call, "value");
      const st = nameOf(useMod("progressViewStyle")?.args[0]?.value);
      if (!val) c.props.style = "spinner";
      else {
        c.props.value = numOf(val, 0.5);
        c.props.style = st === "circular" ? "circular" : "linear";
      }
      break;
    }
    case "VStack": case "LazyVStack": case "HStack": case "LazyHStack": case "ZStack": {
      c = makeComponent({ VStack: "vstack", LazyVStack: "lazyvstack", HStack: "hstack", LazyHStack: "lazyhstack", ZStack: "zstack" }[name]);
      const al = arg(call, "alignment");
      if (al?.kind === "implicit") c.props.alignment = al.name;
      else c.props.alignment = "center";
      if (name !== "ZStack") c.props.spacing = numOf(arg(call, "spacing"), 8);
      const pad = useMod("padding");
      if (pad) c.props.padding = numOf(pad.args.find((a) => a.value.kind === "num")?.value, 16);
      const bg = useMod("background")?.args[0]?.value;
      if (bg) c.props.background = bg.kind === "implicit" && bg.name === "tint" ? "accent"
        : bg.kind === "implicit" && /Material$/.test(bg.name) ? "glass"
        : "card";
      if (c.props.background === "accent") known.add("foregroundStyle");
      c.children = viewChildren(closure(call)?.stmts ?? [], ctx, "inner");
      break;
    }
    case "Group":
      if (call.args?.length) return keep();
      c = makeComponent("group");
      c.children = viewChildren(closure(call)?.stmts ?? [], ctx, where);
      break;
    case "GroupBox": {
      if (closure(call, "label") || arg(call, "label")) return keep();
      c = makeComponent("groupbox");
      const t = firstUnlabeled(call);
      c.props.title = t?.kind === "str" ? t.v : "";
      c.children = viewChildren(closure(call)?.stmts ?? [], ctx, "inner");
      break;
    }
    case "ControlGroup":
      if (call.args?.length || call.closures.length !== 1) return keep();
      c = makeComponent("controlgroup");
      c.children = viewChildren(closure(call)?.stmts ?? [], ctx, "inner");
      break;
    case "LabeledContent": {
      const t = strLit(firstUnlabeled(call));
      let v = strLit(arg(call, "value"));
      if (v === null && call.closures.length === 1) v = onlyText(closure(call));
      if (t === null || v === null) return keep();
      c = makeComponent("labeledcontent", { title: t, value: v });
      break;
    }
    case "ViewThatFits": {
      const ax = arg(call, "in");
      c = makeComponent("viewthatfits", { axes: !ax || ax.kind === "array" ? "both" : nameOf(ax) === "vertical" ? "vertical" : "horizontal" });
      c.children = viewChildren(closure(call)?.stmts ?? [], ctx, "inner");
      break;
    }
    case "ContentUnavailableView": {
      const t = strLit(firstUnlabeled(call)), sym = strLit(arg(call, "systemImage"));
      const d = arg(call, "description");
      const desc = d ? (calleeName(d) === "Text" ? strLit(firstUnlabeled(d)) : null) : "";
      if (t === null || sym === null || desc === null || call.closures.length) return keep();
      c = makeComponent("unavailable", { title: t, symbol: symbolOf(arg(call, "systemImage"), ctx) ?? sym, description: desc });
      break;
    }
    case "EmptyView": c = makeComponent("emptyview"); break;
    case "Section":
      if (where === "row") { ctx.warn(call.tok, "Sections belong directly inside a List."); return null; }
      return section(call, ctx);
    case "Spacer": c = makeComponent("spacer"); known.add("frame"); break;
    case "Divider": c = makeComponent("divider"); break;
    // ---- lists & grids ----
    case "List": case "Form": {
      if (call.args?.length) return keep(); // List(data) { … } and List(selection:) aren't modelled
      c = makeComponent("list", { kind: name });
      const st = nameOf(useMod("listStyle")?.args[0]?.value);
      if (name === "List") c.props.style = LIST_STYLES.includes(st) ? st : "insetGrouped";
      c.props.height = frameOf(modMap).height;
      c.children = listChildren(closure(call)?.stmts ?? [], ctx);
      break;
    }
    case "ScrollView": {
      const ax = firstUnlabeled(call);
      if (ax && ax.kind !== "implicit") return keep();
      c = makeComponent("scrollview", { axis: nameOf(ax) === "horizontal" ? "horizontal" : "vertical" });
      const si = arg(call, "showsIndicators");
      if (si?.kind === "bool") c.props.indicators = si.v;
      const ind = nameOf(useMod("scrollIndicators")?.args[0]?.value);
      if (ind) c.props.indicators = ind !== "hidden" && ind !== "never";
      const inner = (closure(call)?.stmts ?? []).filter((s) => s.kind === "expr");
      const only = inner.length === 1 ? unchain(inner[0].expr) : null;
      if (only && !only.mods.length && calleeName(only.base) === (c.props.axis === "horizontal" ? "HStack" : "VStack")) {
        c.props.spacing = numOf(arg(only.base, "spacing"), 8);
        c.children = viewChildren(closure(only.base)?.stmts ?? [], ctx, "inner");
      } else {
        c.props.spacing = 8;
        c.children = viewChildren(closure(call)?.stmts ?? [], ctx, "inner");
      }
      break;
    }
    case "ForEach": {
      const data = firstUnlabeled(call) ?? arg(call, "data");
      const body = call.closures[0]?.body;
      const id = arg(call, "id");
      let props = null;
      if (data?.kind === "binary" && data.op === "..<" && data.left.kind === "num" && data.left.v === 0 && data.right.kind === "num") props = { mode: "count", count: data.right.v };
      else if (data?.kind === "array" && data.items.length && data.items.every((x) => x.kind === "str" && !/[,\n]/.test(x.v)) && id?.name === "\\.self")
        props = { mode: "items", items: data.items.map((x) => x.v).join(", ") };
      if (!props || !body || (body.params?.length ?? 0) > 1 || call.closures.length > 1) {
        return keep("This ForEach's data isn't a 0..<n range or an array of string literals, so it's kept as Custom SwiftUI (exported as written, shown as a placeholder).");
      }
      const v = body.params?.[0];
      c = makeComponent("foreach", { ...props, variable: v && v !== "_" ? v : "item" });
      c.children = viewChildren(body.stmts, ctx, where);
      break;
    }
    case "DisclosureGroup": {
      const t = strLit(firstUnlabeled(call));
      if (t === null || closure(call, "label")) return keep();
      c = makeComponent("disclosure", { title: t });
      const b = arg(call, "isExpanded");
      if (b) bind(c, b, ctx, "isExpanded");
      c.children = viewChildren(closure(call)?.stmts ?? [], ctx, where);
      break;
    }
    case "OutlineGroup": {
      const tree = outlineTree(firstUnlabeled(call));
      if (!tree || arg(call, "children")?.name !== "\\.children") return keep();
      c = makeComponent("outline", { items: treeText(tree) });
      break;
    }
    case "Table": {
      const rows = firstUnlabeled(call);
      const cols = (closure(call)?.stmts ?? []).filter((s) => s.kind === "expr").map((s) => unchain(s.expr));
      const cell = (e) => (e?.kind === "str" && !/[,\n]/.test(e.v) ? e.v : null);
      const names = cols.map(({ base, mods: m }, i) => (calleeName(base) === "TableColumn" && !m.length && arg(base, "value")?.name === `\\.values[${i}]` ? cell(firstUnlabeled(base)) : null));
      const data = rows?.kind === "array" ? rows.items.map((r) => (calleeName(r) === "TableRowItem" && r.args.every((a) => a.label === null) ? r.args.map((a) => cell(a.value)) : null)) : null;
      if (!names.length || names.includes(null) || !data || data.some((r) => !r || r.includes(null))) return keep();
      c = makeComponent("table", { columns: names.join(", "), rows: data.map((r) => r.join(", ")).join("\n") });
      break;
    }
    case "Grid": {
      c = makeComponent("grid");
      const al = nameOf(arg(call, "alignment"));
      c.props.alignment = UNIT_POINTS.includes(al) ? al : "center";
      c.props.hspacing = numOf(arg(call, "horizontalSpacing"), 8);
      c.props.vspacing = numOf(arg(call, "verticalSpacing"), 8);
      c.children = viewChildren(closure(call)?.stmts ?? [], ctx, "inner");
      break;
    }
    case "GridRow": {
      const al = nameOf(arg(call, "alignment"));
      c = makeComponent("gridrow", { alignment: ["top", "center", "bottom"].includes(al) ? al : "center" });
      c.children = viewChildren(closure(call)?.stmts ?? [], ctx, "inner");
      break;
    }
    case "LazyVGrid": case "LazyHGrid": {
      const list = arg(call, name === "LazyVGrid" ? "columns" : "rows");
      const kinds = list?.kind === "array" ? list.items.map(gridItem) : null;
      if (!kinds?.length || kinds.includes(null) || kinds.some((k) => k.kind !== kinds[0].kind || k.size !== kinds[0].size)) return keep();
      c = makeComponent(name === "LazyVGrid" ? "lazyvgrid" : "lazyhgrid", { kind: kinds[0].kind, count: kinds.length, spacing: numOf(arg(call, "spacing"), 8) });
      if (kinds[0].size != null) c.props.size = kinds[0].size;
      c.children = viewChildren(closure(call)?.stmts ?? [], ctx, "inner");
      break;
    }
    // ---- controls ----
    case "TextEditor":
      c = makeComponent("texteditor");
      bind(c, arg(call, "text"), ctx, "text");
      { const f = modMap.get("frame"); c.props.height = numOf(arg({ args: f?.args ?? [] }, "height") ?? arg({ args: f?.args ?? [] }, "minHeight"), 0); }
      break;
    case "Link": {
      const t = strLit(firstUnlabeled(call)), url = urlOf(arg(call, "destination"), true);
      if (t === null || url === null || call.closures.length) return keep();
      c = makeComponent("link", { title: t, url });
      break;
    }
    case "ShareLink": {
      const url = urlOf(arg(call, "item"), true);
      const t = firstUnlabeled(call);
      if (url === null || (t && t.kind !== "str") || call.closures.length || call.args.some((a) => a.label !== null && a.label !== "item")) return keep();
      c = makeComponent("sharelink", { title: t?.v ?? "", url });
      break;
    }
    case "Menu": {
      let title = strLit(firstUnlabeled(call)), symbol = "";
      const lab = closure(call, "label");
      if (lab) {
        const e = lab.stmts.length === 1 && lab.stmts[0].kind === "expr" ? unchain(lab.stmts[0].expr) : null;
        if (!e || e.mods.length || calleeName(e.base) !== "Label") return keep();
        title = strLit(firstUnlabeled(e.base));
        symbol = symbolOf(arg(e.base, "systemImage"), ctx) ?? "";
      }
      const items = (closure(call)?.stmts ?? []).map((s) => {
        if (s.kind !== "expr") return null;
        const { base, mods: m } = unchain(s.expr);
        const action = base.closures?.[0]?.body ?? arg(base, "action")?.body;
        const t2 = strLit(firstUnlabeled(base));
        return calleeName(base) === "Button" && !m.length && t2 !== null && !/[,\n]/.test(t2) && action && !action.stmts.length ? t2 : null;
      });
      // only menus of plain, empty-action buttons are modelled (real actions would be lost)
      if (title === null || items.includes(null)) return keep();
      c = makeComponent("menu", { title, symbol, items: items.join(", ") });
      break;
    }
    case "EditButton": c = makeComponent("editbutton"); break;
    case "PasteButton": {
      const pt = arg(call, "payloadType");
      const target = pasteTarget(closure(call) ?? arg(call, "onPaste")?.body);
      if (!(pt?.kind === "member" && pt.name === "self" && pt.base.name === "String") || !target) return keep();
      c = makeComponent("pastebutton");
      bind(c, { kind: "binding", name: target, tok: call.tok }, ctx, "");
      break;
    }
    case "SignInWithAppleButton": {
      const label = nameOf(firstUnlabeled(call)) ?? "signIn";
      const req = closure(call) ?? arg(call, "onRequest")?.body;
      const done = closure(call, "onCompletion") ?? arg(call, "onCompletion")?.body;
      const scopesOk = req && req.stmts.every((s) => s.kind === "assign" && s.target.kind === "member" && s.target.name === "requestedScopes" &&
        s.value.kind === "array" && s.value.items.map(nameOf).join(",") === "fullName,email");
      if (!["signIn", "continue", "signUp"].includes(label) || !scopesOk || !done || done.stmts.length) {
        return keep("This Sign in with Apple button has its own request/completion code, so it's kept as Custom SwiftUI (exported as written).");
      }
      const st = nameOf(useMod("signInWithAppleButtonStyle")?.args[0]?.value);
      c = makeComponent("signin", { label, style: ["black", "white", "whiteOutline"].includes(st) ? st : "black", height: frameOf(modMap).height });
      break;
    }
    // ---- pickers & indicators ----
    case "DatePicker": {
      const t = strLit(firstUnlabeled(call));
      const dc = arg(call, "displayedComponents");
      const comps = !dc ? "both" : dc.kind === "array" ? (dc.items.map(nameOf).sort().join(",") === "date,hourAndMinute" ? "both" : null)
        : ["date", "hourAndMinute"].includes(nameOf(dc)) ? nameOf(dc) : null;
      if (t === null || comps === null || arg(call, "in")) return keep();
      c = makeComponent("datepicker", { label: t, components: comps });
      bind(c, arg(call, "selection"), ctx, "selection");
      const st = nameOf(useMod("datePickerStyle")?.args[0]?.value);
      c.props.style = ["compact", "graphical", "wheel"].includes(st) ? st : "automatic";
      break;
    }
    case "MultiDatePicker": {
      const t = strLit(firstUnlabeled(call));
      if (t === null || arg(call, "in")) return keep();
      c = makeComponent("multidatepicker", { label: t });
      bind(c, arg(call, "selection"), ctx, "selection");
      break;
    }
    case "ColorPicker": {
      const t = strLit(firstUnlabeled(call));
      if (t === null) return keep();
      c = makeComponent("colorpicker", { label: t });
      bind(c, arg(call, "selection"), ctx, "selection");
      c.props.initial = hexOf(ctx.stateExprs.get(c.props.binding)) ?? "#0a84ff";
      const op = arg(call, "supportsOpacity");
      c.props.opacity = op?.kind === "bool" ? op.v : true;
      break;
    }
    case "Gauge": {
      const value = arg(call, "value");
      const label = onlyText(closure(call));
      const cur = closure(call, "currentValueLabel");
      const curText = cur ? onlyText(cur) : "";
      const r = arg(call, "in") ? rangeOf(arg(call, "in")) : [0, 1];
      if (value?.kind !== "num" || label === null || curText === null || !r || call.closures.some((k) => k.label && k.label !== "currentValueLabel")) return keep();
      const st = nameOf(useMod("gaugeStyle")?.args[0]?.value);
      c = makeComponent("gauge", { label, value: value.v, min: r[0], max: r[1], valueLabel: curText, style: GAUGE_STYLES.includes(st) ? st : "automatic" });
      break;
    }
    // ---- shapes & colour ----
    case "Rectangle": case "RoundedRectangle": case "UnevenRoundedRectangle": case "Circle": case "Ellipse": case "Capsule": case "ContainerRelativeShape": {
      const type = { Rectangle: "rectangle", RoundedRectangle: "roundedrect", UnevenRoundedRectangle: "unevenrect", Circle: "circle", Ellipse: "ellipse", Capsule: "capsule", ContainerRelativeShape: "containershape" }[name];
      const labels = { roundedrect: ["cornerRadius"], unevenrect: ["topLeadingRadius", "bottomLeadingRadius", "bottomTrailingRadius", "topTrailingRadius"] }[type] ?? [];
      if (call.args?.some((a) => !labels.includes(a.label) || a.value.kind !== "num") || (type === "roundedrect" && !arg(call, "cornerRadius"))) return keep();
      c = makeComponent(type);
      if (type === "roundedrect") c.props.cornerRadius = arg(call, "cornerRadius").v;
      if (type === "unevenrect") for (const [k, l] of [["topLeading", labels[0]], ["bottomLeading", labels[1]], ["bottomTrailing", labels[2]], ["topTrailing", labels[3]]]) c.props[k] = numOf(arg(call, l), 0);
      const stroke = useMod("stroke") ?? useMod("strokeBorder");
      const fill = useMod("fill") ?? useMod("foregroundStyle");
      const color = stroke ? colorNameOf(stroke.args[0]?.value) : fill ? colorNameOf(fill.args[0]?.value) : "primary";
      if (!color || (stroke && fill)) return keep();
      c.props.color = color;
      c.props.mode = stroke ? "stroke" : "fill";
      if (stroke) c.props.lineWidth = numOf(arg({ args: stroke.args }, "lineWidth"), 1);
      Object.assign(c.props, frameOf(modMap));
      break;
    }
    case "Color": {
      // Color.blue (a member, not a call); Color(red:…) and asset colours are kept as code
      const first = mods[0];
      if (call.kind !== "id" || !first || first.args.length || first.closures.length) return keep();
      const n = first.name === "accentColor" ? "accent" : first.name;
      if (!SHAPE_COLORS.includes(n)) return keep();
      known.add(first.name);
      c = makeComponent("color", { color: n, ...frameOf(modMap) });
      break;
    }
    case "LinearGradient": case "RadialGradient": case "AngularGradient": case "EllipticalGradient": {
      const cols = colorsOf(arg(call, "colors"));
      const pt = (l) => { const v = nameOf(arg(call, l)); return UNIT_POINTS.includes(v) ? v : null; };
      const want = { LinearGradient: ["colors", "startPoint", "endPoint"], RadialGradient: ["colors", "center", "startRadius", "endRadius"],
        AngularGradient: ["colors", "center", "startAngle", "endAngle"], EllipticalGradient: ["colors", "center", "startRadiusFraction", "endRadiusFraction"] }[name];
      if (!cols || call.args.length !== want.length || call.args.some((a, i) => a.label !== want[i])) return keep();
      let props;
      if (name === "LinearGradient") props = { start: pt("startPoint"), end: pt("endPoint") };
      if (name === "RadialGradient") props = { center: pt("center"), startRadius: numOrNull(arg(call, "startRadius")), endRadius: numOrNull(arg(call, "endRadius")) };
      if (name === "AngularGradient") props = { center: pt("center"), startAngle: degOf(arg(call, "startAngle")), endAngle: degOf(arg(call, "endAngle")) };
      if (name === "EllipticalGradient") props = { center: pt("center"), startFraction: numOrNull(arg(call, "startRadiusFraction")), endFraction: numOrNull(arg(call, "endRadiusFraction")) };
      if (Object.values(props).includes(null)) return keep();
      c = makeComponent(name.toLowerCase(), { colors: cols, ...props, ...frameOf(modMap) });
      break;
    }
    case "MeshGradient": {
      const cols = colorsOf(arg(call, "colors"));
      const pts = arg(call, "points");
      const flat = pts?.kind === "array" ? pts.items.map((p) => (p.kind === "array" ? p.items.map((n) => numOrNull(n)).join(",") : "?")).join(" ") : "";
      if (numOf(arg(call, "width"), 0) !== 3 || numOf(arg(call, "height"), 0) !== 3 || !cols || splitList(cols).length !== 9 ||
        flat !== "0,0 0.5,0 1,0 0,0.5 0.5,0.5 1,0.5 0,1 0.5,1 1,1" || call.args.length !== 4) return keep();
      c = makeComponent("meshgradient", { colors: cols, ...frameOf(modMap) });
      break;
    }
    // ---- media & web ----
    case "AsyncImage": {
      const url = urlOf(arg(call, "url"), false);
      if (url === null || call.args.length !== 1) return keep();
      let mode = "original";
      if (call.closures.length) {
        const content = call.closures[0], ph = closure(call, "placeholder");
        const e = content.label === null && content.body.stmts.length === 1 && content.body.stmts[0].kind === "expr" ? unchain(content.body.stmts[0].expr) : null;
        const p = ph?.stmts.length === 1 && ph.stmts[0].kind === "expr" ? unchain(ph.stmts[0].expr) : null;
        const names = e?.mods.map((m) => m.name).join(",");
        if (!e || e.base.kind !== "id" || e.base.name !== content.body.params?.[0] || !["resizable,scaledToFit", "resizable,scaledToFill"].includes(names) ||
          !p || p.mods.length || calleeName(p.base) !== "ProgressView" || p.base.args?.length || call.closures.length !== 2) return keep();
        mode = names.endsWith("Fill") ? "fill" : "fit";
      }
      known.add("clipped");
      c = makeComponent("asyncimage", { url, mode, height: frameOf(modMap).height });
      break;
    }
    case "VideoPlayer": {
      const pl = arg(call, "player");
      const url = pl?.kind === "nil" ? "" : pl?.kind === "call" && calleeName(pl) === "AVPlayer" ? urlOf(arg(pl, "url"), true) : null;
      if (url === null || call.args.length !== 1 || call.closures.length) return keep();
      c = makeComponent("videoplayer", { url, height: frameOf(modMap).height });
      break;
    }
    case "Map": {
      const m = mapOf(call);
      if (!m) return keep();
      c = makeComponent("map", { ...m, height: frameOf(modMap).height });
      break;
    }
    case "WebView": {
      const url = urlOf(arg(call, "url"), false);
      if (url === null || call.args.length !== 1 || call.closures.length) return keep();
      c = makeComponent("webview", { url, height: frameOf(modMap).height });
      break;
    }
    // ---- charts ----
    case "Chart": {
      const ch = chartOf(call);
      if (!ch) return keep();
      c = makeComponent("chart", { ...ch, height: frameOf(modMap).height });
      break;
    }
    default:
      return keep(ctx.typeToScreen.get(name) ? `Embedding another screen (${name}) isn't previewed; it's kept as Custom SwiftUI and exported as written.` : undefined);
  }

  // modifiers every view may carry that the preview simply ignores (layout details)
  for (const n of ["frame", "padding", "multilineTextAlignment", "font", "fontWeight", "bold", "italic", "foregroundStyle", "foregroundColor",
    "buttonStyle", "controlSize", "alert", "tag", "pickerStyle", "tint", "listRowBackground", "accessibilityLabel", "id", "disabled", "labelsHidden", "lineLimit", "monospacedDigit"]) {
    if (["frame", "accessibilityLabel", "id", "lineLimit", "monospacedDigit", "listRowBackground", "labelsHidden", "disabled", "controlSize", "tint"].includes(n)) known.add(n);
  }
  for (const m of mods) if (!known.has(m.name)) ctx.warn(m.tok, `.${m.name}(…) isn't previewed yet; it will still work in Xcode.`);
  return c;
}

// ---- helpers for the newer components ----
const PICKER_STYLES = ["segmented", "menu", "wheel", "inline", "navigationLink"];
const LIST_STYLES = ["insetGrouped", "plain", "grouped", "inset", "sidebar"];
const GAUGE_STYLES = ["linearCapacity", "accessoryLinear", "accessoryLinearCapacity", "accessoryCircular", "accessoryCircularCapacity"];
const nameOf = (e) => (e?.kind === "implicit" ? e.name : e?.kind === "member" && e.base.kind === "id" ? e.name : null);
const strLit = (e) => (e?.kind === "str" ? e.v : null);
const numOrNull = (e) => (e?.kind === "num" ? e.v : null);
const degOf = (e) => (e?.kind === "call" && e.callee.kind === "implicit" && e.callee.name === "degrees" ? numOrNull(e.args[0]?.value) : null);
/** URL(string: "…") (force-unwrapped or not: the parser skips the postfix “!”) → the string */
function urlOf(e) {
  return e?.kind === "call" && calleeName(e) === "URL" && e.args.length === 1 ? strLit(arg(e, "string")) : null;
}
function colorNameOf(e) {
  const n = nameOf(e);
  const v = n === "tint" || n === "accentColor" ? "accent" : n;
  return SHAPE_COLORS.includes(v) ? v : null;
}
function colorsOf(e) {
  if (e?.kind !== "array" || !e.items.length) return null;
  const v = e.items.map(colorNameOf);
  return v.includes(null) ? null : v.join(", ");
}
function frameOf(modMap) {
  const f = { args: modMap.get("frame")?.args ?? [] };
  return { width: numOf(arg(f, "width"), 0), height: numOf(arg(f, "height"), 0) };
}
/** A closure holding just Text("…") → its string (null otherwise). */
function onlyText(block) {
  const e = block?.stmts.length === 1 && block.stmts[0].kind === "expr" ? unchain(block.stmts[0].expr) : null;
  return e && !e.mods.length && calleeName(e.base) === "Text" ? strLit(firstUnlabeled(e.base)) : null;
}
function outlineTree(e) {
  if (e?.kind !== "array") return null;
  const out = e.items.map((it) => {
    const n = it.kind === "call" && calleeName(it) === "OutlineItem" ? strLit(firstUnlabeled(it)) : null;
    if (n === null || !n.trim() || n.includes("\n")) return null;
    const kids = arg(it, "children");
    const children = kids ? outlineTree(kids) : [];
    return children ? { name: n.trim(), children } : null;
  });
  return out.includes(null) ? null : out;
}
function gridItem(e) {
  if (calleeName(e) !== "GridItem" || e.args.length !== 1) return null;
  const k = e.args[0].value;
  if (k?.kind !== "call" || k.callee.kind !== "implicit") return null;
  if (k.callee.name === "flexible" && !k.args.length) return { kind: "flexible", size: null };
  if (k.callee.name === "fixed" && k.args.length === 1) return numOrNull(k.args[0].value) === null ? null : { kind: "fixed", size: k.args[0].value.v };
  if (k.callee.name === "adaptive" && k.args.length === 1 && k.args[0].label === "minimum") return numOrNull(k.args[0].value) === null ? null : { kind: "adaptive", size: k.args[0].value.v };
  return null;
}
/** PasteButton's closure: `target = …` or `if let x = strings.first { target = x }` → target */
function pasteTarget(block) {
  if (block?.stmts.length !== 1) return null;
  let s = block.stmts[0];
  if (s.kind === "if" && !s.otherwise && s.then.stmts.length === 1) s = s.then.stmts[0];
  return s.kind === "assign" && s.target.kind === "id" ? s.target.name : null;
}
function mapOf(call) {
  const ip = arg(call, "initialPosition");
  const reg = ip?.kind === "call" && ip.callee.kind === "implicit" && ip.callee.name === "region" ? ip.args[0]?.value : null;
  if (calleeName(reg) !== "MKCoordinateRegion" || call.args.length !== 1) return null;
  const coord = (e) => (calleeName(e) === "CLLocationCoordinate2D" ? [numOrNull(arg(e, "latitude")), numOrNull(arg(e, "longitude"))] : [null, null]);
  const [lat, lon] = coord(arg(reg, "center"));
  const m1 = numOrNull(arg(reg, "latitudinalMeters")), m2 = numOrNull(arg(reg, "longitudinalMeters"));
  if (lat === null || lon === null || m1 === null || m1 !== m2) return null;
  let marker = "";
  if (call.closures.length) {
    const b = closure(call);
    const e = b?.stmts.length === 1 && b.stmts[0].kind === "expr" ? unchain(b.stmts[0].expr) : null;
    const [a, o] = e ? coord(arg(e.base, "coordinate")) : [null, null];
    marker = e && !e.mods.length && calleeName(e.base) === "Marker" && a === lat && o === lon ? strLit(firstUnlabeled(e.base)) : null;
    if (!marker || call.closures.length > 1) return null;
  }
  return { latitude: lat, longitude: lon, meters: m1, marker };
}
function chartOf(call) {
  const stmts = closure(call)?.stmts ?? [];
  if (!stmts.length || call.args?.length) return null;
  const pv = (e) => (e?.kind === "call" && e.callee.kind === "implicit" && e.callee.name === "value" && e.args.length === 2 ? [strLit(e.args[0].value), e.args[1].value] : null);
  const MARKS = { BarMark: "bar", LineMark: "line", PointMark: "point", AreaMark: "area", SectorMark: "sector" };
  let mark = null, xLabel = null, yLabel = null, color = "accent";
  const data = [];
  for (const s of stmts) {
    if (s.kind !== "expr") return null;
    const { base, mods } = unchain(s.expr);
    const m = MARKS[calleeName(base)];
    if (!m || (mark && m !== mark) || mods.length !== 1 || mods[0].name !== "foregroundStyle") return null;
    mark = m;
    let label, value, xl, yl;
    if (m === "sector") {
      const a = pv(arg(base, "angle")), by = pv(arg({ args: mods[0].args }, "by"));
      if (!a || !by || base.args.length !== 1 || a[1].kind !== "num" || by[1].kind !== "str") return null;
      [yl, value] = [a[0], a[1].v]; [xl, label] = [by[0], by[1].v];
    } else {
      const x = pv(arg(base, "x")), y = pv(arg(base, "y"));
      const col = colorNameOf(mods[0].args[0]?.value);
      if (!x || !y || base.args.length !== 2 || x[1].kind !== "str" || y[1].kind !== "num" || !col || (data.length && col !== color)) return null;
      color = col; [xl, label] = [x[0], x[1].v]; [yl, value] = [y[0], y[1].v];
    }
    if (xl === null || yl === null || (xLabel !== null && (xl !== xLabel || yl !== yLabel)) || /[:\n]/.test(label)) return null;
    xLabel = xl; yLabel = yl;
    data.push(`${label}: ${value}`);
  }
  return { mark, data: data.join("\n"), color, xLabel, yLabel };
}

function textMods(c, useMod, ctx) {
  const font = useMod("font")?.args[0]?.value;
  if (font?.kind === "implicit") {
    if (STYLES.includes(font.name)) c.props.style = font.name === "caption2" ? "caption" : font.name;
    else ctx.warn(font.tok, `Font .${font.name} is previewed as body.`);
  } else if (font) ctx.warn(font.tok, "Custom fonts are previewed as body.");
  const w = useMod("fontWeight")?.args[0]?.value;
  if (w?.kind === "implicit") c.props.weight = ["regular", "medium", "semibold", "bold", "heavy"].includes(w.name) ? w.name : (w.name === "black" ? "heavy" : w.name === "light" || w.name === "thin" || w.name === "ultraLight" ? "regular" : "regular");
  if (useMod("bold")) c.props.weight = "bold";
  useMod("italic");
  const fg = useMod("foregroundStyle") ?? useMod("foregroundColor");
  if (fg) c.props.color = colorOf(fg.args[0]?.value) ?? "primary";
  const al = useMod("multilineTextAlignment")?.args[0]?.value;
  if (al?.kind === "implicit") c.props.align = ["leading", "center", "trailing"].includes(al.name) ? al.name : "leading";
}

function buttonStyle(c, useMod, ctx, where) {
  const s = useMod("buttonStyle")?.args[0]?.value;
  if (s?.kind === "implicit") {
    c.props.style = ["borderedProminent", "bordered", "plain", "glass", "glassProminent"].includes(s.name) ? (s.name === "glassProminent" ? "glass" : s.name) : "bordered";
  } else if (where !== "row") c.props.style = "plain";
}

function labelContent(block, ctx, forRow = false) {
  const e = block.stmts.find((s) => s.kind === "expr")?.expr;
  if (!e) return {};
  const { base } = unchain(e);
  const n = calleeName(base);
  if (n === "Text") return { label: strOf(firstUnlabeled(base), ctx) ?? "" };
  if (n === "Label") return { label: strOf(firstUnlabeled(base), ctx) ?? "", symbol: symbolOf(arg(base, "systemImage"), ctx) ?? "" };
  if (n === "Image") return { label: "", symbol: symbolOf(arg(base, "systemName"), ctx) ?? "" };
  if (n === "RowLabel") return { label: strOf(arg(base, "title"), ctx) ?? "", symbol: symbolOf(arg(base, "systemImage"), ctx) ?? "", tint: hexOf(arg(base, "tint")), detail: strOf(arg(base, "detail"), ctx) ?? "" };
  if (forRow && (n === "HStack")) ctx.warn(base.tok, "Custom row layouts are previewed as their first Text.");
  const inner = n && closure(base) ? textInside(closure(base), ctx) : null;
  return inner ? { label: inner } : {};
}

function bind(c, e, ctx, what) {
  if (e?.kind === "binding") {
    c.props.binding = e.name;
    if (ctx.states.has(e.name)) {
      const v = ctx.states.get(e.name);
      if (v !== undefined && "initial" in CATALOG[c.type].props) c.props.initial = v;
    } else ctx.warn(e.tok, `“${e.name}” isn't declared. Add “@State private var ${e.name} = …” to the view.`);
  } else if (e?.kind === "call" && calleeName(e) === ".constant") {
    // .constant(x)
  } else {
    ctx.warn(e?.tok, `${what}: expects a binding like $${swiftVarName(c.props.binding)}.`);
  }
}

/** .toolbar { ToolbarItem(placement:) { … } } */
function toolbar(m, ctx) {
  const items = [];
  const body = m.closures[0]?.body;
  for (const s of body?.stmts ?? []) {
    if (s.kind !== "expr") continue;
    const { base } = unchain(s.expr);
    const n = calleeName(base);
    let content = base, placement = "trailing", contentMods = unchain(s.expr).mods;
    if (n === "ToolbarItem") {
      const p = arg(base, "placement");
      if (p?.kind === "implicit") placement = /Leading|cancellationAction|navigation/.test(p.name) ? "leading" : "trailing";
      const inner = closure(base)?.stmts.find((x) => x.kind === "expr")?.expr;
      if (!inner) continue;
      ({ base: content, mods: contentMods } = unchain(inner));
    } else if (n === "ToolbarItemGroup") {
      ctx.warn(base.tok, "ToolbarItemGroup is previewed as separate items.");
    }
    const cn = calleeName(content);
    const item = { id: `t_${Math.random().toString(36).slice(2, 9)}`, placement, symbol: "", label: "", target: "" };
    if (cn === "Button" || cn === "NavigationLink") {
      const t = firstUnlabeled(content);
      if (t?.kind === "str") item.label = t.v;
      const lab = closure(content, "label");
      if (lab) { const lc = labelContent(lab, ctx); item.label = lc.label || item.label; item.symbol = lc.symbol ?? ""; }
      const sym = arg(content, "systemImage");
      if (sym) item.symbol = symbolOf(sym, ctx) ?? "";
      if (cn === "NavigationLink") {
        const dest = closure(content)?.stmts.find((x) => x.kind === "expr")?.expr ?? arg(content, "destination");
        if (dest) item.target = ctx.typeToScreen.get(calleeName(unchain(dest).base)) ?? "";
      }
      const acc = contentMods.find((x) => x.name === "accessibilityLabel");
      if (acc && !item.label) item.label = strOf(acc.args[0]?.value, ctx) ?? "";
      if (!item.symbol && !item.label) item.label = "Item";
      items.push(item);
    } else ctx.warn(content.tok, "Toolbar items should be a Button or NavigationLink.");
  }
  return items.slice(0, 4);
}

/** Keep component ids stable across re-parses (selection, live values) by matching tree position + type. */
export function carryIds(oldList, newList) {
  newList.forEach((n, i) => {
    const o = oldList?.[i];
    if (o && o.type === n.type) {
      n.id = o.id;
      if (n.children) carryIds(o.children, n.children);
    } else if (n.children) carryIds([], n.children);
  });
}

export { CATALOG };

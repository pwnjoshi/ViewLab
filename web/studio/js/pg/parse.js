// Swift Playground, part 1: lexer and parser for a subset of Swift.
//
// It covers what intro courses and quick experiments use: values, optionals, functions, closures,
// collections, control flow, switch with patterns, structs, classes (with inheritance), enums (raw and
// associated values), protocols with extensions, errors and generics (parsed, then run dynamically).
// Anything outside the subset is a syntax error with the reason, never silently wrong.

export class SwiftSyntaxError extends Error {
  constructor(message, line, col) { super(message); this.line = line; this.col = col; }
}

// Words that can't be used as plain identifiers in an expression.
const RESERVED = new Set(["let", "var", "func", "if", "else", "guard", "while", "repeat", "for", "in", "return", "break",
  "continue", "switch", "case", "default", "fallthrough", "struct", "class", "enum", "protocol", "extension", "init",
  "true", "false", "nil", "import", "throw", "try", "do", "catch", "defer", "where", "is", "as", "static",
  "inout", "typealias", "subscript", "deinit", "operator", "associatedtype"]);
const MODIFIERS = new Set(["static", "mutating", "nonmutating", "private", "fileprivate", "public", "internal", "open", "final",
  "override", "lazy", "weak", "unowned", "convenience", "required", "indirect", "dynamic", "nonisolated"]);

const OPS3 = ["...", "..<", "===", "!=="];
const OPS2 = ["&+", "&-", "&*", "->", "==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "/=", "%=", "??", "?.", "<<", "&=", "|=", "^="];
const SINGLE = "{}()[].,:;=@#!?<>+-*/%&|^~\\";

// ---------------------------------------------------------------- lexer

export function lex(src, base = { line: 1, col: 1 }) {
  const toks = [];
  let i = 0, line = base.line, col = base.col, nl = false, sb = false;
  const err = (m, l = line, c = col) => { throw new SwiftSyntaxError(m, l, c); };
  const adv = (n = 1) => { for (let k = 0; k < n; k++) { if (src[i] === "\n") { line++; col = 1; } else col++; i++; } };

  while (i < src.length) {
    const c = src[i];
    if (c === "\n") { nl = true; sb = true; adv(); continue; }
    if (c === " " || c === "\t" || c === "\r" || c === "﻿") { sb = true; adv(); continue; }
    if (src.startsWith("//", i)) { while (i < src.length && src[i] !== "\n") adv(); sb = true; continue; }
    if (src.startsWith("/*", i)) {
      const l0 = line, c0 = col;
      let depth = 0;
      do {
        if (src.startsWith("/*", i)) { depth++; adv(2); } else if (src.startsWith("*/", i)) { depth--; adv(2); } else adv();
        if (i >= src.length && depth) err("Unterminated '/*' comment", l0, c0);
      } while (depth > 0);
      sb = true;
      continue;
    }
    const tok = { line, col, nl, sb };
    nl = false; sb = false;
    const prev = toks[toks.length - 1];

    const hashes = c === "#" ? /^#+(?=")/.exec(src.slice(i, i + 16))?.[0] : null;
    if (hashes) {
      tok.t = "str";
      tok.parts = readRaw(tok, hashes.length);
    } else if (c === '"') {
      tok.t = "str";
      if (src.startsWith('"""', i)) tok.parts = readMultiline(tok);
      else tok.parts = readString(tok);
    } else if (/[0-9]/.test(c)) {
      readNumber(tok, prev && prev.t === "op" && (prev.v === "." || prev.v === "?.") && !tok.sb);
    } else if (/[A-Za-z_$]/.test(c) || (c > "\x7f" && /[\p{L}\p{Extended_Pictographic}]/u.test(c))) {
      let s = "";
      while (i < src.length && (/[A-Za-z0-9_$]/.test(src[i]) || (src[i] > "\x7f" && /[\p{L}\p{N}\p{Extended_Pictographic}‍️]/u.test(src[i])))) {
        const cp = String.fromCodePoint(src.codePointAt(i));
        s += cp; for (let k = 0; k < cp.length; k++) adv();
      }
      tok.t = "id"; tok.v = s;
    } else if (c === "`") {
      adv(); let s = "";
      while (i < src.length && src[i] !== "`") { if (src[i] === "\n") err("Unterminated '`'"); s += src[i]; adv(); }
      adv();
      tok.t = "id"; tok.v = s; tok.escaped = true;
    } else {
      const three = src.substr(i, 3), two = src.substr(i, 2);
      const op = OPS3.includes(three) ? three : OPS2.includes(two) ? two : SINGLE.includes(c) ? c : null;
      if (!op) err(`Unexpected character '${c}'`);
      tok.t = "op"; tok.v = op;
      adv(op.length);
    }
    toks.push(tok);
  }
  toks.push({ t: "eof", v: "", line, col, nl: true, sb: true });
  for (let k = 0; k < toks.length; k++) toks[k].sa = k + 1 < toks.length ? toks[k + 1].sb : true;
  return toks;

  function readNumber(tok, intOnly) {
    let s = "";
    if (!intOnly && src[i] === "0" && /[xob]/.test(src[i + 1] ?? "")) {
      const radix = { x: 16, o: 8, b: 2 }[src[i + 1]];
      adv(2);
      while (i < src.length && /[0-9a-fA-F_]/.test(src[i])) { s += src[i]; adv(); }
      tok.t = "num"; tok.v = BigInt(parseInt(s.replace(/_/g, ""), radix)); tok.int = true;
      return;
    }
    while (i < src.length && /[0-9_]/.test(src[i])) { s += src[i]; adv(); }
    let dbl = false;
    if (!intOnly && src[i] === "." && /[0-9]/.test(src[i + 1] ?? "")) {
      dbl = true; s += "."; adv();
      while (i < src.length && /[0-9_]/.test(src[i])) { s += src[i]; adv(); }
    }
    if (!intOnly && /[eE]/.test(src[i] ?? "") && /[0-9+-]/.test(src[i + 1] ?? "")) {
      dbl = true; s += "e"; adv();
      if (/[+-]/.test(src[i])) { s += src[i]; adv(); }
      while (i < src.length && /[0-9]/.test(src[i])) { s += src[i]; adv(); }
    }
    s = s.replace(/_/g, "");
    tok.t = "num"; tok.int = !dbl; tok.v = dbl ? Number(s) : BigInt(s);
  }

  // Finds the raw text of a one-line string (interpolations may contain strings and parentheses).
  function readString(tok) {
    adv();
    const startLine = line, startCol = col;
    let raw = "";
    for (;;) {
      if (i >= src.length || src[i] === "\n") err("Unterminated string literal", tok.line, tok.col);
      if (src[i] === '"') { adv(); break; }
      if (src[i] === "\\" && src[i + 1] === "(") {
        raw += "\\("; adv(2);
        let depth = 1;
        while (i < src.length && depth) {
          const ch = src[i];
          if (ch === "\n") err("Unterminated string interpolation", tok.line, tok.col);
          if (ch === '"') { raw += ch; adv(); while (i < src.length && src[i] !== '"' && src[i] !== "\n") { if (src[i] === "\\") { raw += src[i]; adv(); } raw += src[i]; adv(); } raw += '"'; adv(); continue; }
          if (ch === "(") depth++;
          if (ch === ")") depth--;
          raw += ch; adv();
        }
        continue;
      }
      if (src[i] === "\\") { raw += src[i]; adv(); }
      raw += src[i]; adv();
    }
    return stringParts(raw, startLine, startCol);
  }

  function readMultiline(tok) {
    adv(3);
    while (src[i] === " " || src[i] === "\t") adv();
    if (src[i] === "\r") adv();
    if (src[i] !== "\n") err("A multi-line string literal's content must start on a new line", tok.line, tok.col);
    adv();
    const startLine = line;
    const end = src.indexOf('"""', i);
    if (end < 0) err("Unterminated multi-line string literal", tok.line, tok.col);
    let body = src.slice(i, end);
    while (i < end) adv();
    adv(3);
    const lines = body.split("\n");
    const indent = /^[ \t]*$/.test(lines[lines.length - 1]) ? lines.pop() : "";
    const text = lines.map((l) => (l.startsWith(indent) ? l.slice(indent.length) : l.trimStart())).join("\n").replace(/\r/g, "");
    return stringParts(text, startLine, 1);
  }

  // A raw string #"…"# (any number of #, one line or """ multi-line): backslashes are literal except \#( and \#n,
  // which interpolate and escape as \( and \n do in a plain string.
  function readRaw(tok, n) {
    const hs = "#".repeat(n);
    adv(n);
    const multi = src.startsWith('"""', i);
    const close = (multi ? '"""' : '"') + hs;
    adv(multi ? 3 : 1);
    if (multi) {
      while (src[i] === " " || src[i] === "\t") adv();
      if (src[i] === "\r") adv();
      if (src[i] !== "\n") err("A multi-line string literal's content must start on a new line", tok.line, tok.col);
      adv();
    }
    const startLine = line, startCol = col;
    const end = src.indexOf(close, i);
    if (end < 0 || (!multi && src.slice(i, end).includes("\n"))) err("Unterminated raw string literal", tok.line, tok.col);
    let body = src.slice(i, end);
    while (i < end) adv();
    adv(close.length);
    if (multi) {
      const lines = body.split("\n");
      const indent = /^[ \t]*$/.test(lines[lines.length - 1]) ? lines.pop() : "";
      body = lines.map((l) => (l.startsWith(indent) ? l.slice(indent.length) : l.trimStart())).join("\n").replace(/\r/g, "");
    }
    // rewrite as a plain string body: literal backslashes doubled, \#…# escapes made ordinary
    let out = "";
    for (let k = 0; k < body.length; k++) {
      if (body[k] === "\\" && body.startsWith(hs, k + 1)) { out += "\\"; k += n; continue; }
      out += body[k] === "\\" ? "\\\\" : body[k];
    }
    return stringParts(out, startLine, multi ? 1 : startCol);
  }

  function stringParts(raw, l0, c0) {
    const parts = [];
    let cur = "", k = 0, ln = l0, cl = c0;
    while (k < raw.length) {
      const ch = raw[k];
      if (ch === "\n") { ln++; cl = 1; }
      if (ch === "\\") {
        const e = raw[k + 1];
        if (e === "(") {
          let depth = 1, j = k + 2;
          for (; j < raw.length && depth; j++) {
            if (raw[j] === '"') { j++; while (j < raw.length && raw[j] !== '"') { if (raw[j] === "\\") j++; j++; } continue; }
            if (raw[j] === "(") depth++;
            else if (raw[j] === ")") depth--;
          }
          parts.push(cur); cur = "";
          parts.push({ src: raw.slice(k + 2, j - 1), line: ln, col: cl + 2 });
          cl += j - k; k = j;
          continue;
        }
        if (e === "u" && raw[k + 2] === "{") {
          const close = raw.indexOf("}", k);
          cur += String.fromCodePoint(parseInt(raw.slice(k + 3, close), 16));
          cl += close + 1 - k; k = close + 1;
          continue;
        }
        const map = { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", "'": "'", "0": "\0" };
        if (!(e in map)) err(`Invalid escape sequence '\\${e}' in string`, ln, cl);
        cur += map[e]; k += 2; cl += 2;
        continue;
      }
      cur += ch; k++; cl++;
    }
    parts.push(cur);
    return parts.filter((p, idx) => p !== "" || (idx === 0 && parts.length === 1));
  }
}

// ---------------------------------------------------------------- parser

const PREC = {
  "=": 1, "+=": 1, "-=": 1, "*=": 1, "/=": 1, "%=": 1, "&=": 1, "|=": 1, "^=": 1,
  "?": 2,
  "||": 3, "&&": 4,
  "==": 5, "!=": 5, "<": 5, ">": 5, "<=": 5, ">=": 5, "===": 5, "!==": 5, "~=": 5,
  "??": 6, "is": 7, "as": 7,
  "...": 8, "..<": 8,
  "+": 9, "-": 9, "|": 9, "^": 9, "&+": 9, "&-": 9,
  "*": 10, "/": 10, "%": 10, "&": 10, "&*": 10,
  "<<": 11, ">>": 11,
};
const RIGHT = new Set(["=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "??", "?"]);
const OPFN = new Set(["+", "-", "*", "/", "%", "<", ">", "<=", ">=", "==", "!=", "&&", "||"]);

export function parse(src) {
  return new Parser(lex(src)).program();
}

class Parser {
  constructor(toks) { this.t = toks; this.p = 0; this.noTrail = 0; this.ctx = []; }
  get tok() { return this.t[this.p]; }
  peek(n = 1) { return this.t[Math.min(this.p + n, this.t.length - 1)]; }
  next() { const t = this.t[this.p]; if (t.t !== "eof") this.p++; return t; }
  is(v, t = this.tok) { return (t.t === "op" || (t.t === "id" && !t.escaped)) && t.v === v; }
  eat(v) { return this.is(v) ? this.next() : null; }
  expect(v, what) { if (!this.is(v)) this.fail(`Expected '${v}'${what ? " " + what : ""}`); return this.next(); }
  fail(m, t = this.tok) { throw new SwiftSyntaxError(m, t.line, t.col); }
  at(t = this.tok) { return { line: t.line, col: t.col }; }
  ident(what = "a name") {
    const t = this.tok;
    if (t.t !== "id" || (RESERVED.has(t.v) && !t.escaped)) this.fail(`Expected ${what}${t.t === "eof" ? "" : `, found '${t.v ?? "string"}'`}`);
    this.p++;
    return t.v;
  }
  isName(t = this.tok) { return t.t === "id" && (!RESERVED.has(t.v) || t.escaped); }
  inType() { return this.ctx[this.ctx.length - 1]; }

  program() {
    const body = [];
    while (this.tok.t !== "eof") this.stmtInto(body);
    return body;
  }

  block() {
    this.expect("{");
    const saved = this.noTrail; this.noTrail = 0;
    const body = [];
    while (!this.is("}")) {
      if (this.tok.t === "eof") this.fail("Expected '}' to close this block");
      this.stmtInto(body);
    }
    this.next();
    this.noTrail = saved;
    return body;
  }

  stmtInto(list) {
    if (this.eat(";")) return;
    const s = this.statement();
    if (Array.isArray(s)) list.push(...s); else if (s) list.push(s);
    if (this.eat(";")) return;
    const t = this.tok;
    if (!(t.nl || t.t === "eof" || this.is("}") || (this.is("case") || this.is("default")))) {
      this.fail("Consecutive statements on a line must be separated by ';'");
    }
  }

  statement() {
    // outer: for … — a label that break outer / continue outer name
    if (this.tok.t === "id" && this.peek().v === ":" && ["for", "while", "repeat", "switch", "if", "do"].includes(this.peek(2).v)) {
      const label = this.tok.v; this.next(); this.next();
      return { ...this.statement(), label };
    }
    const t = this.tok, at = this.at();
    // attributes and modifiers
    const mods = new Set();
    this.attrArgs = null;
    for (;;) {
      if (this.is("@")) {
        this.next(); const a = this.ident("an attribute");
        if (this.is("(") && !this.tok.sb) {
          // keep the argument text: SwiftUI property wrappers need it (@Environment(\.dismiss), @AppStorage("key"))
          const toks = this.skipBalanced("(", ")");
          (this.attrArgs ??= new Map()).set("@" + a, toks.slice(1, -1).map((t) => (t.t === "str" ? JSON.stringify(t.parts.filter((x) => typeof x === "string").join("")) : t.v)).join(""));
        }
        mods.add("@" + a);
        continue;
      }
      // async let a = f(): the Playground runs the call at once, so it is an ordinary let (await on it is a no-op)
      if (this.tok.t === "id" && this.tok.v === "async" && this.peek().v === "let") { this.next(); mods.add("async"); continue; }
      if (this.tok.t === "id" && MODIFIERS.has(this.tok.v) && (this.peek().t === "id" || this.peek().v === "(")) {
        const m = this.next().v;
        if (this.is("(")) { // private(set)
          const setOnly = this.peek().v === "set";
          this.skipBalanced("(", ")");
          mods.add(setOnly ? m + "(set)" : m);
        } else mods.add(m);
        continue;
      }
      if (this.is("class") && this.inType() && ["func", "var", "let"].includes(this.peek().v)) { this.next(); mods.add("static"); continue; }
      break;
    }
    const k = this.tok.t === "id" && !this.tok.escaped ? this.tok.v : null;
    switch (k) {
      case "let": case "var": { const args = this.attrArgs; this.attrArgs = null; const d = this.decl(mods); for (const x of Array.isArray(d) ? d : [d]) if (x) { x.mods = [...mods]; if (args) x.attrArgs = Object.fromEntries(args); } return d; }
      case "func": return { ...this.func(mods), mods: [...mods] };
      case "struct": case "class": case "enum": case "protocol": case "extension": case "actor": return { ...this.typeDecl(mods), mods: [...mods] };
      case "init": if (this.inType()) return { ...this.initDecl(mods), mods: [...mods] }; break;
      case "deinit": { this.next(); const body = this.block(); return this.inType() === "class" ? { k: "deinit", body, ...at } : null; }
      case "subscript": {
        // subscript(row: Int, col: Int) -> T { … } or { get { … } set { … } }: a getter method "subscript" and a setter "subscript="
        this.next();
        if (this.is("<") && !this.tok.sb) this.skipBalanced("<", ">");
        const params = this.params();
        for (const p of params) if (!p.twoNames) p.label = null; // subscript parameters have no argument labels unless written twice
        this.expect("->", "and the type the subscript returns");
        const ret = this.parseType();
        const d = /** @type {any} */ ({});
        this.accessors(d);
        const getter = { k: "func", name: "subscript", params, ret, body: d.get, throws: false, rethrows: false, mutating: false, static: mods.has("static"), mods: [...mods], ...at };
        if (!d.set) return getter;
        const setter = { k: "func", name: "subscript=", params: [...params, { label: null, name: d.set.param, type: ret, ...at }], ret: null, body: d.set.body, throws: false, rethrows: false, mutating: true, static: mods.has("static"), mods: [...mods], ...at };
        return [getter, setter];
      }
      case "case": if (this.inType() === "enum") return this.enumCase(mods); break;
      case "typealias": { this.next(); const name = this.ident(); this.expect("="); const type = this.parseType(); return { k: "typealias", name, type, ...at }; }
      case "associatedtype": this.next(); this.ident(); if (this.eat(":")) this.parseType(); return null;
      case "import": {
        this.next(); let name = this.ident("a module name");
        while (this.eat(".")) name += "." + this.ident();
        return { k: "import", name, ...at };
      }
      case "if": return this.ifStmt();
      case "guard": {
        this.next();
        const conds = this.condList();
        this.expect("else", "after guard condition");
        return { k: "guard", conds, else: this.block(), ...at };
      }
      case "while": { this.next(); const conds = this.condList(); return { k: "while", conds, body: this.block(), ...at }; }
      case "repeat": {
        this.next(); const body = this.block(); this.expect("while", "after repeat { … }");
        return { k: "repeat", body, cond: this.parseExpr(), ...at };
      }
      case "for": return this.forStmt();
      case "switch": return this.switchStmt();
      case "return": {
        this.next();
        const e = this.tok.nl || this.is("}") || this.is(";") || this.tok.t === "eof" ? null : this.parseExpr();
        return { k: "return", e, ...at };
      }
      case "break": case "continue": { this.next(); let label = null; if (this.isName() && !this.tok.nl) { label = this.tok.v; this.next(); } return { k: t.v, label, ...at }; }
      case "fallthrough": this.next(); return { k: "fallthrough", ...at };
      case "throw": this.next(); return { k: "throw", e: this.parseExpr(), ...at };
      case "defer": this.next(); return { k: "defer", body: this.block(), ...at };
      case "do": {
        this.next();
        const body = this.block();
        const catches = [];
        while (this.is("catch")) {
          const ct = this.at(); this.next();
          let pattern = null, where = null;
          if (!this.is("{")) { pattern = this.parsePattern(null); if (this.eat("where")) where = this.parseExprNT(); }
          catches.push({ pattern, where, body: this.block(), ...ct });
        }
        return { k: "do", body, catches, ...at };
      }
    }
    if (this.isName() && this.peek().v === ":" && ["for", "while", "repeat", "switch", "if", "do"].includes(this.peek(2).v)) {
      this.next(); this.next(); return this.statement(); // labelled statement: label is ignored
    }
    return { k: "expr", e: this.parseExpr(), ...at };
  }

  skipBalanced(open, close) {
    let depth = 0;
    const seen = [];
    do {
      if (this.is(open)) depth++;
      else if (this.is(close)) depth--;
      if (this.tok.t === "eof") this.fail(`Expected '${close}'`);
      seen.push(this.tok);
      this.next();
    } while (depth > 0);
    return seen;
  }

  decl(mods) {
    const isLet = this.next().v === "let";
    const out = [];
    do {
      const at = this.at();
      const pattern = this.is("(") ? this.parsePattern(isLet ? "let" : "var") : { p: "bind", name: this.ident("a variable name"), isLet };
      const type = this.eat(":") ? this.parseType() : null;
      let init = null;
      if (this.eat("=")) init = this.parseExpr(2, { noAccessorTrail: true });
      const d = { k: "decl", isLet, pattern, type, init, static: mods.has("static"), lazy: mods.has("lazy"), weak: mods.has("weak"), cont: out.length > 0, ...at };
      if (!isLet && this.is("{") && !this.tok.nl) this.accessors(d);
      else if (!isLet && this.is("{") && this.tok.nl && this.inType() && !init && type) this.accessors(d);
      out.push(d);
    } while (this.eat(","));
    return out;
  }

  accessors(d) {
    const accessorWord = (t) => ["get", "set", "willSet", "didSet"].includes(t.v) && (this.peek(1).v === "{" || this.peek(1).v === "(" || this.peek(1).v === "}" || this.peek(1).nl);
    this.expect("{");
    if (accessorWord(this.tok)) {
      while (!this.is("}")) {
        const word = this.ident("get, set, willSet or didSet");
        let param = null;
        if (this.eat("(")) { param = this.ident(); this.expect(")"); }
        if (!this.is("{")) { if (this.inType() === "protocol") continue; this.fail(`Expected '{' after ${word}`); }
        const body = this.block();
        if (word === "get") d.get = body;
        else if (word === "set") d.set = { param: param ?? "newValue", body };
        else if (word === "willSet") d.willSet = { param: param ?? "newValue", body };
        else if (word === "didSet") d.didSet = { param: param ?? "oldValue", body };
      }
      this.next();
    } else {
      this.p--; // back to "{"
      d.get = this.block();
    }
    if (d.get && d.init) this.fail("A computed property can't have an initial value", d);
  }

  params() {
    this.expect("(");
    const list = [];
    while (!this.is(")")) {
      const at = this.at();
      const pattrs = [];
      while (this.is("@")) { this.next(); pattrs.push("@" + this.ident()); } // init(@ViewBuilder content: () -> Content)
      let label = this.tok.t === "id" ? this.next().v : this.fail("Expected a parameter name");
      let name = label, twoNames = false;
      if (this.tok.t === "id" && !this.is(":")) { name = this.next().v; twoNames = true; }
      if (label === "_") label = null;
      this.expect(":", "and a type after the parameter name");
      let type = this.parseType();
      const p = /** @type {any} */ ({ label, name, type, ...at });
      if (twoNames) p.twoNames = true;
      if (pattrs.length) p.attrs = pattrs;
      if (type.inout) p.inout = true;
      if (type.k === "variadic") { p.variadic = true; type = type.of; p.type = type; }
      if (this.eat("=")) p.def = this.parseExpr(2);
      list.push(p);
      if (!this.eat(",")) break;
    }
    this.expect(")", "to close the parameter list");
    return list;
  }

  func(mods) {
    const at = this.at();
    this.next();
    let name;
    if (this.tok.t === "op") {
      name = this.next().v;
      if (name === "<" && this.is("(") ) { /* operator < */ }
      if (!(name in PREC) && !["-", "!"].includes(name)) this.fail("Custom operators aren't supported in the Playground yet");
    } else name = this.ident("a function name");
    if (this.is("<") && !this.tok.sb) this.skipBalanced("<", ">");
    const params = this.params();
    if (!/^[A-Za-z_]/.test(name)) params.forEach((p) => { p.label = null; }); // operator functions take no labels
    let throws = false, rethrows = false;
    while (this.is("throws") || this.is("rethrows") || this.is("async")) { const w = this.next().v; if (w !== "async") throws = true; if (w === "rethrows") rethrows = true; }
    const ret = this.eat("->") ? this.parseType() : null;
    if (this.is("where")) while (!this.is("{") && this.tok.t !== "eof" && !this.tok.nl) this.next();
    let body = null;
    if (this.is("{")) body = this.block();
    else if (this.inType() !== "protocol") this.fail("Expected '{' to start the function body");
    return { k: "func", name, params, ret, body, throws, rethrows, mutating: mods.has("mutating"), static: mods.has("static"), ...at };
  }

  initDecl(mods) {
    const at = this.at();
    this.next();
    let failable = false;
    if ((this.is("?") || this.is("!")) && !this.tok.sb) { this.next(); failable = true; }
    if (this.is("<")) this.skipBalanced("<", ">");
    const params = this.params();
    while (this.is("throws") || this.is("rethrows") || this.is("async")) this.next();
    let body = null;
    if (this.is("{")) body = this.block();
    else if (this.inType() !== "protocol") this.fail("Expected '{' to start the initializer body");
    return { k: "init", params, body, failable, convenience: mods.has("convenience"), ...at };
  }

  typeDecl(mods) {
    const at = this.at();
    let kind = this.next().v;
    if (kind === "actor") kind = "class";
    let name = this.ident("a type name");
    while (kind === "extension" && this.eat(".")) name += "." + this.ident();
    const generics = [];
    if (this.is("<")) { // record the generic parameter names: <T, U: Equatable>
      let depth = 0, expectName = true;
      do {
        if (this.is("<")) { depth++; expectName = depth === 1; }
        else if (this.is(">")) depth--;
        else if (depth === 1 && this.is(",")) expectName = true;
        else if (depth === 1 && expectName && this.tok.t === "id") { generics.push(this.tok.v); expectName = false; }
        if (this.tok.t === "eof") this.fail("Expected '>'");
        this.next();
      } while (depth > 0);
    }
    const inherits = [];
    if (this.eat(":")) {
      do { const tt = this.parseType(); inherits.push(tt.name ?? "?"); } while (this.eat(","));
    }
    if (this.is("where")) while (!this.is("{") && this.tok.t !== "eof") this.next();
    this.ctx.push(kind === "extension" ? "extension" : kind);
    const members = this.block();
    this.ctx.pop();
    return { k: kind, name, inherits, members, generics, indirect: mods.has("indirect"), ...at };
  }

  enumCase() {
    const at = this.at();
    this.next();
    const cases = [];
    do {
      const ct = this.at();
      const name = this.ident("a case name");
      let assoc = null, raw = null;
      if (this.is("(")) {
        this.next(); assoc = [];
        while (!this.is(")")) {
          let label = null;
          if (this.tok.t === "id" && this.peek().v === ":") { label = this.next().v; this.next(); }
          else if (this.tok.t === "id" && this.peek().t === "id" && this.peek(2).v === ":") { this.next(); label = this.next().v; this.next(); }
          const type = this.parseType();
          let def = null;
          if (this.eat("=")) def = this.parseExpr(2);
          assoc.push({ label: label === "_" ? null : label, type, def });
          if (!this.eat(",")) break;
        }
        this.expect(")");
      }
      if (this.eat("=")) raw = this.parseExpr(2);
      cases.push({ name, assoc, raw, ...ct });
    } while (this.eat(","));
    return { k: "enumcase", cases, ...at };
  }

  ifStmt() {
    const at = this.at();
    this.next();
    const conds = this.condList();
    const then = this.block();
    let els = null;
    if (this.eat("else")) els = this.is("if") ? [this.ifStmt()] : this.block();
    return { k: "if", conds, then, else: els, ...at };
  }

  condList() {
    this.noTrail++;
    const conds = [];
    do {
      const at = this.at();
      if (this.is("let") || this.is("var")) {
        const isLet = this.next().v === "let";
        const name = this.ident("a name to bind");
        const type = this.eat(":") ? this.parseType() : null;
        const e = this.eat("=") ? this.parseExpr(2) : { k: "id", name, ...at };
        conds.push({ kind: "let", isLet, name, type, e, ...at });
      } else if (this.is("case")) {
        this.next();
        const pattern = this.parsePattern(null);
        this.expect("=", "after the case pattern");
        conds.push({ kind: "case", pattern, e: this.parseExpr(2), ...at });
      } else if (this.is("#")) {
        this.next(); this.ident(); this.skipBalanced("(", ")");
        conds.push({ kind: "expr", e: { k: "bool", v: true, ...at }, ...at });
      } else conds.push({ kind: "expr", e: this.parseExpr(2), ...at });
    } while (this.eat(","));
    this.noTrail--;
    return conds;
  }

  forStmt() {
    const at = this.at();
    this.next();
    let pattern;
    if (this.eat("case")) pattern = this.parsePattern(null);
    else pattern = this.parsePattern("let");
    if (this.eat(":")) this.parseType();
    this.expect("in", "in for-in loop");
    this.noTrail++;
    const seq = this.parseExpr(2);
    const where = this.eat("where") ? this.parseExpr(2) : null;
    this.noTrail--;
    return { k: "for", pattern, seq, where, body: this.block(), ...at };
  }

  switchStmt() {
    const at = this.at();
    this.next();
    this.noTrail++;
    const e = this.parseExpr(2);
    this.noTrail--;
    this.expect("{", "after the switch value");
    const cases = [];
    while (!this.is("}")) {
      const ct = this.at();
      if (this.eat("@")) this.ident();
      let patterns = null;
      if (this.eat("default")) { this.expect(":"); }
      else {
        this.expect("case", "or 'default' in switch");
        patterns = [];
        do {
          const pat = this.parsePattern(null);
          const where = this.eat("where") ? this.parseExprNT() : null;
          patterns.push({ pat, where });
        } while (this.eat(","));
        this.expect(":", "after the case pattern");
      }
      const body = [];
      while (!this.is("case") && !this.is("default") && !this.is("}") && !this.is("@")) {
        if (this.tok.t === "eof") this.fail("Expected '}' to close the switch");
        this.stmtInto(body);
      }
      if (!body.length) this.fail(`'${patterns ? "case" : "default"}' label in a 'switch' must have at least one executable statement`, ct);
      cases.push({ patterns, body, ...ct });
    }
    this.next();
    if (!cases.length) this.fail("'switch' must contain at least one case", at);
    return { k: "switch", e, cases, ...at };
  }

  parseExprNT() { this.noTrail++; try { return this.parseExpr(2); } finally { this.noTrail--; } }

  // ------------------------------------------------ patterns

  /** bind: null (expression patterns), "let" or "var" (bare names bind). */
  parsePattern(bind) {
    const at = this.at();
    let pat;
    if (this.is("_") && !this.tok.escaped) { this.next(); pat = { p: "any", ...at }; }
    else if (this.is("let") || this.is("var")) { const v = this.next().v; return this.parsePattern(v); }
    else if (this.is("(")) {
      this.next();
      const items = [];
      while (!this.is(")")) {
        if (this.tok.t === "id" && this.peek().v === ":" ) { this.next(); this.next(); } // labels are ignored
        items.push(this.parsePattern(bind));
        if (!this.eat(",")) break;
      }
      this.expect(")");
      pat = items.length === 1 ? items[0] : { p: "tuple", items, ...at };
    } else if (this.is(".") && this.peek().t === "id") {
      this.next();
      const name = this.ident("a case name");
      pat = { p: "case", qual: null, name, sub: this.is("(") && !this.tok.sb ? this.subPatterns(bind) : null, ...at };
    } else if (this.is("is")) {
      this.next(); pat = { p: "is", type: this.parseType(), ...at };
    } else if (bind && this.isName()) {
      pat = { p: "bind", name: this.next().v, isLet: bind === "let", ...at };
    } else if (this.tok.t === "id" && /^[A-Z]/.test(this.tok.v) && this.peek().v === "." && this.peek(2).t === "id" &&
               !(this.peek(3).v === "." || this.peek(3).v === "[" || (this.peek(3).v === "(" && this.peek(3).sb))) {
      const qual = this.next().v; this.next();
      const name = this.ident();
      const sub = this.is("(") && !this.tok.sb ? this.subPatterns(bind) : null;
      pat = { p: "case", qual, name, sub, e: { k: "member", base: { k: "id", name: qual, ...at }, name, ...at }, ...at };
    } else {
      this.noTrail++;
      const e = this.parseExpr(3);
      this.noTrail--;
      pat = { p: "expr", e, ...at };
    }
    if (this.is("?") && !this.tok.sb) { this.next(); pat = { p: "opt", pat, ...at }; }
    if (this.is("as") && pat.p !== "expr") { this.next(); pat = { p: "as", pat, type: this.parseType(), ...at }; }
    return pat;
  }

  subPatterns(bind) {
    this.expect("(");
    const list = [];
    while (!this.is(")")) {
      if (this.tok.t === "id" && this.peek().v === ":") { this.next(); this.next(); }
      list.push(this.parsePattern(bind));
      if (!this.eat(",")) break;
    }
    this.expect(")");
    return list;
  }

  // ------------------------------------------------ types

  parseType() {
    const at = this.at();
    let t;
    while (this.is("@")) { this.next(); this.ident(); }
    if ((this.is("some") || this.is("any")) && this.peek().t === "id") this.next();
    if (this.is("inout")) { this.next(); t = this.parseType(); return { ...t, inout: true }; }
    if (this.eat("[")) {
      const a = this.parseType();
      if (this.eat(":")) { const b = this.parseType(); this.expect("]"); t = { k: "dict", key: a, val: b }; }
      else { this.expect("]"); t = { k: "arr", of: a }; }
    } else if (this.eat("(")) {
      const items = [], labels = [];
      while (!this.is(")")) {
        let label = null;
        if (this.tok.t === "id" && (this.peek().v === ":" || (this.peek().t === "id" && this.peek(2).v === ":"))) {
          label = this.next().v; if (!this.is(":")) label = this.next().v; this.next();
        }
        labels.push(label === "_" ? null : label);
        items.push(this.parseType());
        if (!this.eat(",")) break;
      }
      this.expect(")");
      while (this.is("throws") || this.is("async") || this.is("rethrows")) this.next();
      if (this.eat("->")) { const ret = this.parseType(); t = { k: "fn", params: items, ret }; }
      else t = items.length === 1 ? items[0] : { k: "tuple", items, labels };
    } else {
      if (this.tok.t !== "id") this.fail("Expected a type");
      let name = this.next().v;
      while (this.is(".") && this.peek().t === "id" && !this.tok.sb) { this.next(); name += "." + this.next().v; }
      const args = [];
      if (this.is("<") && !this.tok.sb) {
        this.next();
        while (!this.is(">")) { args.push(this.parseType()); if (!this.eat(",")) break; }
        this.expect(">");
      }
      if (name === "Array" && args.length === 1) t = { k: "arr", of: args[0] };
      else if (name === "Dictionary" && args.length === 2) t = { k: "dict", key: args[0], val: args[1] };
      else if (name === "Optional" && args.length === 1) t = { k: "opt", of: args[0] };
      else t = { k: "name", name, args };
    }
    for (;;) {
      if ((this.is("?") || this.is("!")) && !this.tok.sb) { this.next(); t = { k: "opt", of: t }; continue; }
      if (this.is("...") ) { this.next(); t = { k: "variadic", of: t }; continue; }
      if (this.is("&")) { this.next(); this.parseType(); continue; } // protocol composition
      break;
    }
    if (this.is("->") && t.k !== "fn") { this.next(); t = { k: "fn", params: [t], ret: this.parseType() }; }
    return { ...t, ...at };
  }

  // ------------------------------------------------ expressions

  binop() {
    const t = this.tok;
    if (t.t === "op") {
      if (t.v === "?") return t.sb ? "?" : null;
      if (t.v === ">" && this.peek().v === ">" && !this.peek().sb) return ">>";
      if (t.v === "~" && this.peek().v === "=" && !this.peek().sb) return null;
      if (!(t.v in PREC)) return null;
      // a newline before an operator with no space after it starts a new statement (prefix operator)
      if (t.nl && !t.sa) return null;
      if (t.v === "=" && t.nl) return null;
      return t.v;
    }
    if (t.t === "id" && !t.escaped && (t.v === "is" || t.v === "as")) return t.v;
    return null;
  }

  parseExpr(min = 0, opts = {}) {
    let left = this.prefix(opts);
    for (;;) {
      const op = this.binop();
      if (!op) break;
      const prec = PREC[op];
      if (prec < min) break;
      const t = this.tok, at = this.at();
      if (op === "?") {
        this.next();
        const a = this.parseExpr(0);
        this.expect(":", "in ternary expression");
        const b = this.parseExpr(2);
        left = { k: "tern", c: left, a, b, ...at };
        continue;
      }
      if (prec === 1) {
        this.next();
        const value = this.parseExpr(1);
        left = { k: "assign", op, target: left, value, ...at };
        continue;
      }
      if (op === "is" || op === "as") {
        this.next();
        let mode = op;
        if (op === "as" && (this.is("?") || this.is("!")) && !this.tok.sb) mode += this.next().v;
        left = { k: "cast", op: mode, e: left, type: this.parseType(), ...at };
        continue;
      }
      this.next();
      if (op === ">>") this.next();
      if ((op === "..." || op === "..<") && (this.is("]") || this.is(")") || this.is(",") || this.is(":") || this.tok.nl || this.is("{"))) {
        left = { k: "range", op, lo: left, hi: null, ...at };
        continue;
      }
      const right = this.parseExpr(RIGHT.has(op) ? prec : prec + 1, opts);
      left = (op === "..." || op === "..<") ? { k: "range", op, lo: left, hi: right, ...at } : { k: "bin", op, l: left, r: right, ...at };
      void t;
    }
    return left;
  }

  prefix(opts) {
    const t = this.tok, at = this.at();
    if (t.t === "op" && OPFN.has(t.v) && (this.peek().v === ")" || this.peek().v === ",")) { this.next(); return { k: "opfn", op: t.v, ...at }; }
    if (t.t === "op" && ["-", "+", "!", "~"].includes(t.v)) {
      this.next();
      const e = this.prefix(opts);
      if (t.v === "-" && e.k === "num") return { ...e, v: -e.v, ...at };
      return { k: "un", op: t.v, e, ...at };
    }
    if (this.is("&")) { this.next(); return { k: "inout", e: this.prefix(opts), ...at }; }
    if (this.is("...") || this.is("..<")) { this.next(); return { k: "range", op: t.v, lo: null, hi: this.parseExpr(9), ...at }; }
    if (this.is("try")) {
      this.next();
      let mode = "";
      if ((this.is("?") || this.is("!")) && !this.tok.sb) mode = this.next().v;
      return { k: "try", mode, e: this.parseExpr(mode ? 3 : 2, opts), ...at };
    }
    if (this.is("await")) { this.next(); return this.prefix(opts); }
    return this.postfix(this.primary(), opts);
  }

  primary() {
    const t = this.tok, at = this.at();
    if (t.t === "num") { this.next(); return { k: "num", v: t.v, int: t.int, ...at }; }
    if (t.t === "str") { this.next(); return { k: "str", parts: t.parts.map((p) => (typeof p === "string" ? p : this.subExpr(p))), ...at }; }
    if (t.t === "id" && !t.escaped) {
      switch (t.v) {
        case "true": case "false": this.next(); return { k: "bool", v: t.v === "true", ...at };
        case "nil": this.next(); return { k: "nil", ...at };
        case "self": this.next(); return { k: "self", ...at };
        case "super": this.next(); return { k: "super", ...at };
        case "init": break;
      }
    }
    if (t.t === "id") {
      // Swift 5.9: if and switch as expressions; each branch's last expression is the value
      if ((t.v === "if" || t.v === "switch") && !t.escaped) { const at = this.at(); return { k: "stmtexpr", s: yieldify(t.v === "if" ? this.ifStmt() : this.switchStmt()), ...at }; }
      if (RESERVED.has(t.v) && !t.escaped) this.fail(`Expected an expression, found '${t.v}'`);
      this.next();
      // Generic type arguments: Array<Int>(), Set<String>()
      if (/^[A-Z]/.test(t.v) && this.is("<") && !this.tok.sb) {
        const save = this.p;
        try {
          this.next();
          const args = [];
          while (!this.is(">")) { args.push(this.parseType()); if (!this.eat(",")) break; }
          this.expect(">");
          if (this.is("(") || this.is(".")) return { k: "id", name: t.v, targs: args, ...at };
        } catch { /* not generic arguments */ }
        this.p = save;
      }
      return { k: "id", name: t.v, ...at };
    }
    if (this.is(".") && this.peek().t === "id") {
      this.next();
      return { k: "implicit", name: this.next().v, ...at };
    }
    if (this.is("[")) return this.collection();
    if (this.is("(")) {
      this.next();
      const saved = this.noTrail; this.noTrail = 0;
      const items = [];
      while (!this.is(")")) {
        let label = null;
        if (this.tok.t === "id" && this.peek().v === ":") { label = this.next().v; this.next(); }
        items.push({ label, e: this.parseExpr(0) });
        if (!this.eat(",")) break;
      }
      this.expect(")", "to close the parentheses");
      this.noTrail = saved;
      if (items.length === 1 && !items[0].label) return { k: "paren", e: items[0].e, ...at };
      return { k: "tuple", items, ...at };
    }
    if (this.is("{")) return this.closure();
    if (this.is("\\")) { // key path used as a function: \.name, \.address.city, \Person.name, \.self
      this.next();
      let root = null;
      if (this.tok.t === "id" && /^[A-Z]/.test(this.tok.v) && !this.tok.sb) root = this.next().v;
      const path = [];
      while (this.is(".")) { this.next(); if (this.tok.t === "num" && this.tok.int) { path.push(String(this.next().v)); continue; } if (this.tok.t !== "id") this.fail("Expected a property name in the key path"); path.push(this.next().v); }
      if (!path.length) this.fail("Expected '.' and a property name in the key path, like \\.name");
      return { k: "keypath", root, path, ...at };
    }
    if (this.is("#")) this.fail("'#' directives aren't supported in the Playground");
    if (t.t === "eof") this.fail("Expected an expression");
    this.fail(`Expected an expression, found '${t.v}'`);
  }

  subExpr(part) {
    const toks = lex(part.src, { line: part.line, col: part.col });
    const sub = new Parser(toks);
    const e = sub.parseExpr(0);
    if (sub.is(",")) {
      // "\(price, specifier: "%.2f")", "\(n, format: .number)": parsed as a call to the __interp built-in.
      const call = new Parser(lex(`__interp(${part.src})`, { line: part.line, col: part.col - 9 })).parseExpr(0);
      return call;
    }
    if (sub.tok.t !== "eof") sub.fail("Unexpected text in string interpolation");
    return e;
  }

  collection() {
    const at = this.at();
    this.next();
    const saved = this.noTrail; this.noTrail = 0;
    let out;
    if (this.eat(":")) { this.expect("]"); out = { k: "dict", entries: [], ...at }; }
    else if (this.eat("]")) out = { k: "arr", items: [], ...at };
    else {
      const first = this.parseExpr(0);
      if (this.eat(":")) {
        const entries = [[first, this.parseExpr(0)]];
        while (this.eat(",")) {
          if (this.is("]")) break;
          const key = this.parseExpr(0); this.expect(":"); entries.push([key, this.parseExpr(0)]);
        }
        this.expect("]", "to close the dictionary literal");
        out = { k: "dict", entries, ...at };
      } else {
        const items = [first];
        while (this.eat(",")) { if (this.is("]")) break; items.push(this.parseExpr(0)); }
        this.expect("]", "to close the array literal");
        out = { k: "arr", items, ...at };
      }
    }
    this.noTrail = saved;
    return out;
  }

  closure() {
    const at = this.at();
    this.expect("{");
    const saved = this.noTrail; this.noTrail = 0;
    let params = null, ret = null, captures = null;
    if (this.closureHasSignature()) {
      // a capture list: [n] and [total = a + b] copy the value now; [weak self] changes nothing here
      if (this.is("[")) {
        this.next();
        captures = [];
        while (!this.is("]")) {
          let weak = false;
          if (this.is("weak") || this.is("unowned")) { this.next(); weak = true; if (this.is("(")) this.skipBalanced("(", ")"); }
          const name = this.next().v;
          const e = this.eat("=") ? this.parseExpr(0) : null;
          if (!(weak && name === "self") && name !== "self") captures.push({ name, e });
          if (!this.eat(",")) break;
        }
        this.expect("]");
      }
      params = [];
      if (this.is("(")) {
        this.next();
        while (!this.is(")")) {
          let name = this.next().v;
          if (this.tok.t === "id" && !this.is(":")) name = this.next().v;
          const type = this.eat(":") ? this.parseType() : null;
          params.push({ name, type });
          if (!this.eat(",")) break;
        }
        this.expect(")");
      } else {
        while (!this.is("in") && !this.is("->") && !this.is("throws")) { params.push({ name: this.next().v }); if (!this.eat(",")) break; }
      }
      while (this.is("throws") || this.is("async")) this.next();
      if (this.eat("->")) ret = this.parseType();
      this.expect("in");
    }
    const body = [];
    while (!this.is("}")) {
      if (this.tok.t === "eof") this.fail("Expected '}' to close the closure", at);
      this.stmtInto(body);
    }
    this.next();
    this.noTrail = saved;
    return captures?.length ? { k: "closure", params, ret, body, captures, ...at } : { k: "closure", params, ret, body, ...at };
  }

  closureHasSignature() {
    let j = this.p, depth = 0;
    const ok = new Set([",", ":", "->", "?", "!", ".", "(", ")", "[", "]", "<", ">", "@", "..."]);
    // a capture list first ([m = n * 10] in): skip it whole, whatever expressions it holds
    if (this.t[j]?.t === "op" && this.t[j].v === "[") {
      let d = 0;
      for (; j < this.t.length; j++) { const tk = this.t[j]; if (tk.t === "eof") return false; if (tk.t === "op" && tk.v === "[") d++; if (tk.t === "op" && tk.v === "]" && --d === 0) { j++; break; } }
      const nx = this.t[j];
      if (!(nx?.t === "id" && nx.v === "in") && !(nx?.t === "op" && nx.v === "(") && nx?.t !== "id") return false;
    }
    for (; j < this.t.length; j++) {
      const tk = this.t[j];
      if (tk.t === "eof") return false;
      if (tk.t === "id") {
        if (tk.v === "in" && depth === 0 && !tk.escaped) return j > this.p || true;
        if (RESERVED.has(tk.v) && !["inout", "_"].includes(tk.v) && !tk.escaped) return false;
        continue;
      }
      if (tk.t !== "op" || !ok.has(tk.v)) return false;
      if ("([<".includes(tk.v)) depth++;
      if (")]>".includes(tk.v)) depth--;
    }
    return false;
  }

  args(close) {
    const saved = this.noTrail; this.noTrail = 0;
    const list = [];
    while (!this.is(close)) {
      let label = null;
      if ((this.tok.t === "id") && this.peek().v === ":" && !(this.tok.t === "id" && this.peek(2).v === ":")) { label = this.next().v; this.next(); }
      list.push({ label, e: this.parseExpr(0) });
      if (!this.eat(",")) break;
    }
    this.expect(close, close === ")" ? "to close the argument list" : "to close the subscript");
    this.noTrail = saved;
    return list;
  }

  postfix(e, opts = {}) {
    let chain = false;
    for (;;) {
      const t = this.tok, at = this.at();
      if (this.is(".") && (this.peek().t === "id" || this.peek().t === "num")) {
        this.next();
        const n = this.next();
        e = { k: "member", base: e, name: n.t === "num" ? String(n.v) : n.v, ...at };
        continue;
      }
      if (this.is("?.") && !t.sb) {
        this.next();
        const n = this.next();
        e = { k: "member", base: e, name: n.t === "num" ? String(n.v) : n.v, opt: true, ...at };
        chain = true;
        continue;
      }
      if (this.is("?") && !t.sb && (this.peek().v === "[" || this.peek().v === "(") && !this.peek().sb) {
        this.next();
        const open = this.next().v;
        e = open === "[" ? { k: "index", base: e, args: this.args("]"), opt: true, ...at } : { k: "call", callee: e, args: this.args(")"), opt: true, ...at };
        chain = true;
        continue;
      }
      if (this.is("!") && !t.sb) { this.next(); e = { k: "force", e, ...at }; continue; }
      if (this.is("(") && !t.nl) { this.next(); e = { k: "call", callee: e, args: this.args(")"), ...at }; e = this.trailing(e, opts); continue; }
      if (this.is("[") && !t.nl) { this.next(); e = { k: "index", base: e, args: this.args("]"), ...at }; continue; }
      if (this.is("{") && !t.nl && !this.noTrail && this.canTrail(e, opts)) {
        e = this.trailing({ k: "call", callee: e, args: [], ...at }, opts, true);
        continue;
      }
      break;
    }
    return chain ? { k: "chain", e } : e;
  }

  canTrail(e, opts) {
    if (!["id", "member", "implicit", "call", "index"].includes(e.k)) return false;
    const nx = this.peek();
    if (opts.noAccessorTrail && ["didSet", "willSet", "get", "set"].includes(nx.v)) return false;
    return true;
  }

  trailing(call, opts, force = false) {
    if (!(this.is("{") && !this.tok.nl && !this.noTrail && (force || this.canTrail(call, opts)))) return call;
    call.args.push({ label: null, e: this.closure(), trailing: true });
    // more trailing closures: label: { … }
    while (this.tok.t === "id" && !this.tok.nl && this.peek().v === ":" && this.peek(2).v === "{") {
      const label = this.next().v; this.next();
      call.args.push({ label, e: this.closure(), trailing: true });
    }
    return call;
  }
}

/** an if or switch used as a value: the last expression of each branch becomes a { k: "yield" } statement */
function yieldify(s) {
  const yb = (b) => { const last = b[b.length - 1]; if (last?.k === "expr") b[b.length - 1] = { ...last, k: "yield" }; return b; };
  if (s.k === "if") { yb(s.then); if (s.else) { if (s.else.length === 1 && s.else[0].k === "if") yieldify(s.else[0]); else yb(s.else); } }
  else if (s.k === "switch") for (const c of s.cases) yb(c.body);
  return s;
}

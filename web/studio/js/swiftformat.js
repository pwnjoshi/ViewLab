// Format Document for Swift: a careful, text-based formatter.
// It changes layout only (indentation, spacing, blank lines) and never the
// text inside strings or comments, so the program means the same afterwards.

const UNIT = "    ";

/**
 * Splits one line into code and non-code pieces. A piece is
 * {code: true, text} or {code: false, text} (strings, comments).
 * `state` carries an open block comment or multi-line string between lines.
 * @param {string} line
 * @param {{block: number, multi: boolean}} state
 */
function pieces(line, state) {
  const out = [];
  let i = 0, buf = "";
  const flush = (code) => { if (buf) out.push({ code, text: buf }); buf = ""; };
  while (i < line.length) {
    if (state.multi) {
      const j = line.indexOf('"""', i);
      if (j < 0) { buf += line.slice(i); i = line.length; break; }
      buf += line.slice(i, j + 3); i = j + 3; state.multi = false; flush(false); continue;
    }
    if (state.block > 0) {
      const o = line.indexOf("/*", i), c = line.indexOf("*/", i);
      if (c < 0 && o < 0) { buf += line.slice(i); i = line.length; break; }
      if (o >= 0 && (c < 0 || o < c)) { buf += line.slice(i, o + 2); i = o + 2; state.block++; continue; }
      buf += line.slice(i, c + 2); i = c + 2; state.block--; if (!state.block) flush(false); continue;
    }
    const ch = line[i];
    if (line.startsWith("//", i)) { flush(true); buf = line.slice(i); i = line.length; flush(false); break; }
    if (line.startsWith("/*", i)) { flush(true); buf = "/*"; i += 2; state.block = 1; continue; }
    if (line.startsWith('"""', i)) { flush(true); buf = '"""'; i += 3; state.multi = true; continue; }
    if (ch === '"') {
      flush(true);
      let j = i + 1, depth = 0;
      // a one-line string, allowing "\( … )" with nested quotes inside
      while (j < line.length) {
        if (line[j] === "\\" && line[j + 1] === "(") { depth++; j += 2; continue; }
        if (line[j] === "\\") { j += 2; continue; }
        if (depth > 0 && line[j] === "(") depth++;
        else if (depth > 0 && line[j] === ")") depth--;
        else if (depth === 0 && line[j] === '"') { j++; break; }
        j++;
      }
      buf = line.slice(i, j); i = j; flush(false); continue;
    }
    buf += ch; i++;
  }
  flush(state.block > 0 || state.multi ? false : true);
  return out;
}

/** Tidies spacing in a piece of code (never a string or comment). */
function space(t) {
  return t
    .replace(/,(?=\S)(?![)\]])/g, ", ")                        // a,b → a, b
    .replace(/\s+,/g, ",")                                     // a , b → a, b
    .replace(/([\w)\]?!"])\{/g, "$1 {")                       // ){ → ) {
    .replace(/\}(else|catch)\b/g, "} $1")                      // }else → } else
    .replace(/\b(if|guard|while|for|switch|return|in|else|catch)\{/g, "$1 {")
    .replace(/(\w)\s*->\s*/g, "$1 -> ")                        // a->B → a -> B
    .replace(/\)\s*->\s*/g, ") -> ")
    .replace(/([\w)\]"])\s*(==|!=|<=|>=|&&|\|\||\+=|-=|\*=|\/=|\?\?)\s*(?=[\w(\["!.$\-])/g, "$1 $2 ")
    .replace(/([^\s=!<>+\-*/%&|^~.])[ \t]*=(?![=>])[ \t]*/g, "$1 = ")  // x=1 → x = 1
    .replace(/(\w)[ \t]*:(?=[\w\\."[(@$])/g, "$1: ")          // x:Int, id:\.self → x: Int, id: \.self
    .replace(/\{(?=[^\s}])/g, "{ ").replace(/([^\s{])\}/g, "$1 }")  // {a} → { a }
    .replace(/\(\s+/g, "(").replace(/(\S)\s+\)/g, "$1)");      // ( a ) → (a)
}

/**
 * Formats Swift source. Returns the new text (unchanged text if nothing to do).
 * @param {string} code
 */
export function formatSwift(code) {
  const eol = code.includes("\r\n") ? "\r\n" : "\n";
  const lines = code.replace(/\r\n/g, "\n").split("\n");
  const state = { block: 0, multi: false };
  let depth = 0;
  /** @type {string[]} */
  const out = [];
  for (const raw of lines) {
    const inside = state.block > 0 || state.multi;
    const ps = pieces(raw, state);
    if (inside) {
      // a line that starts inside a comment or multi-line string keeps its text;
      // only trailing spaces go (not inside a multi-line string, where they count)
      out.push(state.multi ? raw : raw.replace(/[ \t]+$/, ""));
      for (const p of ps) if (p.code) depth = Math.max(0, depth + count(p.text));
      continue;
    }
    // strings and comments become placeholders while spacing is tidied
    const kept = [];
    const masked = ps.map((p) => {
      if (p.code) return p.text;
      kept.push(p.text);
      return p.text.startsWith("/") ? `\u0002${kept.length - 1}\u0002` : `"\u0001${kept.length - 1}\u0001"`;
    }).join("");
    let t = space(masked).replace(/"?\u0001(\d+)\u0001"?|\u0002(\d+)\u0002/g, (m, a, b) => kept[+(a ?? b)]);
    t = state.multi ? t.replace(/^\s+/, "") : t.trim();
    if (!t) { out.push(""); continue; }
    const codeText = ps.filter((p) => p.code).map((p) => p.text).join("").trim();
    const lead = (codeText.match(/^(?:[})\]]\s*)+/)?.[0].match(/[})\]]/g)?.length ?? 0);
    const isCase = /^(case\b|default\s*:)/.test(t) && insideSwitch(out);
    const d = Math.max(0, depth - lead - (isCase ? 1 : 0));
    for (const p of ps) if (p.code) depth = Math.max(0, depth + count(p.text));
    out.push(UNIT.repeat(d) + t);
  }
  // blank lines: at most one in a row, none just inside braces, none at the ends
  const tidy = [];
  for (let i = 0; i < out.length; i++) {
    const l = out[i];
    if (l === "") {
      const prev = tidy[tidy.length - 1];
      let next = i + 1; while (next < out.length && out[next] === "") next++;
      if (prev === undefined || prev === "" || next >= out.length) continue;
      if (/[{(\[]\s*$/.test(prev) || /^\s*[})\]]/.test(out[next])) continue;
    }
    tidy.push(l);
  }
  return tidy.join(eol) + eol;
}

/** Whether the nearest enclosing open brace above belongs to a switch. */
function insideSwitch(out) {
  let bal = 0;
  for (let i = out.length - 1; i >= 0; i--) {
    const t = out[i];
    bal += (t.match(/\}/g)?.length ?? 0) - (t.match(/\{/g)?.length ?? 0);
    if (bal < 0) return /\bswitch\b/.test(t);
  }
  return false;
}

function count(t) {
  return (t.match(/[{([]/g)?.length ?? 0) - (t.match(/[})\]]/g)?.length ?? 0);
}

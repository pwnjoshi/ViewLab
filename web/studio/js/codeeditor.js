// A small Xcode-style Swift editor: a transparent <textarea> over a highlighted layer, plus
// line numbers, current-line highlight, diagnostics (gutter icons, squiggles, inline messages),
// auto-indent, bracket pairing, comment toggling, Xcode <#placeholders#> and code completion.
// No dependencies; all text goes into the DOM via textContent.
import { h } from "./icons.js";
import { membersAt } from "./swifttypes.js";
import { formatSwift } from "./swiftformat.js";

const FOLD = " \u2026fold", FOLD_END = "\u2026 "; // placeholder for a folded block: "{ …fold3… }"
const UNIT = "    "; // indent with 4 spaces, like Xcode and codegen.js
const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"' };
const CLOSERS = new Set([")", "]", "}"]);
const KW = new Set(("import struct class enum extension protocol var let func some return if else for in while repeat guard switch case default " +
  "true false nil self Self private fileprivate public internal static mutating throws try await async inout where as is").split(" "));

export class CodeEditor {
  /**
   * opts: { value, readOnly, onChange(text), onCursor(line, col), completions(ctx) → items }
   * items: { label, detail, kind: "view"|"modifier"|"value"|"keyword"|"state"|"type", insert }
   */
  constructor(opts = {}) {
    this.opts = opts;
    this.diags = [];
    this.ta = h("textarea", { class: "ce-input", spellcheck: "false", autocapitalize: "off", autocomplete: "off", "aria-label": opts.label ?? "Code editor",
      wrap: "off", readOnly: !!opts.readOnly });
    this.hl = h("pre", { class: "ce-hl", "aria-hidden": "true" });
    this.deco = h("div", { class: "ce-deco", "aria-hidden": "true" });
    this.gutter = h("div", { class: "ce-gutter", "aria-hidden": "true" });
    this.content = h("div", { class: "ce-content" }, this.deco, this.hl, this.ta);
    this.scroller = h("div", { class: "ce-scroll" }, this.gutter, this.content);
    this.el = h("div", { class: `ce${opts.readOnly ? " ce-readonly" : ""}` }, this.scroller);
    this.popup = null;
    /** @type {Map<string, number>} completions picked in this session, ranked higher next time */
    this.recent = new Map();
    /** @type {HTMLElement | null} the rename or go-to-line box */
    this.inline = null;
    /** @type {{ el: HTMLElement, canvas: HTMLCanvasElement, view: HTMLElement, raf: number } | null} */
    this.map = null;
    /** @type {[number, number][] | null} uses tinted while renaming */
    this.renaming = null;
    /** @type {{anchor: number, head: number}[]} extra cursors; the textarea's own selection is the main one */
    this.extra = [];
    this.multiEdit = false;
    /** @type {any} */ (this.el).__editor = this; // tests and tools reach the editor from its element

    this.ta.value = opts.value ?? "";
    this.ta.addEventListener("input", (e) => this.#onInput(e));
    this.ta.addEventListener("keydown", (e) => this.#onKey(e));
    this.ta.addEventListener("mousedown", (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const a = this.ta.selectionStart, b = this.ta.selectionEnd;
        const dir = this.ta.selectionDirection === "backward";
        this.extra.push({ anchor: dir ? b : a, head: dir ? a : b });
      } else if (this.extra.length && !e.shiftKey) { this.extra = []; }
    });
    this.ta.addEventListener("paste", (e) => {
      if (!this.extra.length || this.ta.readOnly) return;
      e.preventDefault();
      const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/\r\n/g, "\n");
      const parts = text.split("\n");
      const n = this.extra.length + 1;
      // one line per cursor when the counts match (as after copying with the same cursors)
      this.#multiApply((r, i) => ({ from: r.from, to: r.to, text: parts.length === n ? parts[i] : text }));
    });
    for (const kind of ["copy", "cut"]) {
      this.ta.addEventListener(kind, (e) => {
        if (!this.extra.length) return;
        e.preventDefault();
        const rs = this.#ranges();
        e.clipboardData?.setData("text/plain", rs.map((r) => this.ta.value.slice(r.from, r.to)).join("\n"));
        if (kind === "cut" && !this.ta.readOnly) this.#multiApply((r) => ({ from: r.from, to: r.to, text: "" }));
      });
    }
    this.ta.addEventListener("click", (e) => {
      if (e.altKey && this.extra.length) { this.#dedupe(); this.render(); return; }
      this.closeCompletions(); this.mark = null; this.#cursorMoved();
      if (e.ctrlKey || e.metaKey) this.goToDefinition(); // Ctrl/⌘+click jumps to the declaration
    });
    this.ta.addEventListener("keyup", (e) => { if (/^(Arrow|Home|End|Page)/.test(e.key)) this.#cursorMoved(); });
    this.ta.addEventListener("select", () => this.#cursorMoved());
    this.ta.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== this.ta) this.closeCompletions(); this.render(); }, 150));
    this.ta.addEventListener("focus", () => this.render());
    this.ta.addEventListener("scroll", () => { this.ta.scrollTop = 0; this.ta.scrollLeft = 0; }); // the outer scroller does the scrolling
    // Code-folding ribbon: hovering the gutter highlights the block (Xcode's focus ribbon); clicking a
    // line with an opening brace folds that block. Folded text is kept in this.folds and restored on unfold.
    this.hoverLine = 0;
    /** @type {Map<string, string>} */
    this.folds = new Map();
    this.foldSeq = 0;
    this.gutter.addEventListener("mousemove", (e) => {
      const line = Math.floor((e.clientY - this.gutter.getBoundingClientRect().top - 10) / this.lh) + 1;
      if (line !== this.hoverLine) { this.hoverLine = line; this.render(); }
    });
    this.gutter.addEventListener("mouseleave", () => { this.hoverLine = 0; this.render(); });
    this.gutter.addEventListener("click", (e) => {
      const ln = /** @type {HTMLElement} */ (e.target)?.closest?.(".ce-fold");
      if (ln) { e.preventDefault(); this.toggleFold(Number(ln.getAttribute("data-line"))); }
    });
    this.ro = new ResizeObserver(() => this.#layout());
    this.ro.observe(this.scroller);
    requestAnimationFrame(() => { this.#measure(); this.render(); });
  }

  /** The innermost {…} block spanning more than one line that contains `line`: [openLine, closeLine] or null. */
  blockAt(line) {
    const text = this.ta.value, pairs = bracketPairs(text);
    const lineOf = (i) => text.slice(0, i).split("\n").length;
    let best = null;
    for (const [a, b] of pairs) {
      if (a > b || text[a] !== "{") continue;
      const la = lineOf(a), lb = lineOf(b);
      if (lb > la && la <= line && line <= lb && (!best || lb - la < best[1] - best[0])) best = [la, lb];
    }
    return best;
  }
  /** Folds the block opened on `line` to "{ … }", or unfolds it. */
  toggleFold(line) {
    const v = this.ta.value, lines = v.split("\n");
    const marker = lines[line - 1]?.indexOf(FOLD);
    if (marker >= 0) {
      const id = lines[line - 1].slice(marker + FOLD.length).match(/^(\d+)/)?.[1];
      const body = this.folds?.get(id);
      if (body == null) return;
      const start = v.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0) + marker;
      this.#replace(start, start + FOLD.length + id.length + FOLD_END.length, body, start);
      this.folds.delete(id);
      return;
    }
    const block = this.blockAt(line);
    if (!block || block[0] !== line) return;
    const pairs = bracketPairs(v);
    const ls = v.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
    const open = v.indexOf("{", ls), close = pairs.get(open);
    if (open < 0 || close == null) return;
    this.folds ??= new Map();
    const id = String((this.foldSeq = (this.foldSeq ?? 0) + 1));
    this.folds.set(id, v.slice(open + 1, close));
    this.#replace(open + 1, close, FOLD + id + FOLD_END, open);
  }
  /** The text with every fold expanded (what is saved and compiled). */
  get value() { return this.#unfold(this.ta.value); }
  #unfold(text) {
    if (!this.folds?.size) return text;
    let out = text, again = true;
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    while (again) { again = false; out = out.replace(new RegExp(esc(FOLD) + "(\\d+)" + esc(FOLD_END), "g"), (m, id) => { again = true; return this.folds.get(id) ?? ""; }); }
    return out;
  }
  setValue(text) {
    if (text === this.value) return;
    this.folds?.clear();
    const { selectionStart: a, selectionEnd: b } = this.ta;
    const top = this.scroller.scrollTop;
    this.ta.value = text;
    this.ta.setSelectionRange(Math.min(a, text.length), Math.min(b, text.length));
    this.render();
    this.scroller.scrollTop = top;
  }
  setReadOnly(ro) { this.ta.readOnly = ro; this.el.classList.toggle("ce-readonly", ro); }
  /** Tints lines [from, to] (e.g. the view selected on the canvas) and scrolls to them; null clears. */
  markLines(from, to = from) {
    this.mark = from ? [from, to] : null;
    this.render();
    if (!from) return;
    const y = (from - 1) * this.lh, y2 = to * this.lh, s = this.scroller;
    if (y < s.scrollTop || y2 > s.scrollTop + s.clientHeight) s.scrollTop = Math.max(0, y - s.clientHeight / 4);
  }
  setDiagnostics(list) { this.diags = list ?? []; this.render(); }
  focus() { this.ta.focus({ preventScroll: true }); }
  destroy() { this.ro.disconnect(); this.closeCompletions(); this.find?.bar.remove(); if (this.map) cancelAnimationFrame(this.map.raf); }

  /** Cursor position as 1-based line/col. */
  cursor() {
    const before = this.ta.value.slice(0, this.ta.selectionStart);
    const line = before.split("\n").length;
    return { line, col: before.length - before.lastIndexOf("\n") };
  }
  /** Select lines [from, to] (1-based), scroll them into view, optionally focus. */
  revealLines(from, to = from, { select = false, focus = true } = {}) {
    const lines = this.ta.value.split("\n");
    const start = lines.slice(0, from - 1).reduce((n, l) => n + l.length + 1, 0);
    const indent = (lines[from - 1] ?? "").match(/^\s*/)[0].length;
    if (select) {
      const end = lines.slice(0, to).reduce((n, l) => n + l.length + 1, 0) - 1;
      this.ta.setSelectionRange(start + indent, Math.max(start + indent, end));
    } else this.ta.setSelectionRange(start + indent, start + indent);
    if (focus) this.focus();
    this.render();
    const y = (from - 1) * this.lh;
    const view = this.scroller.clientHeight;
    if (y < this.scroller.scrollTop + 20 || y > this.scroller.scrollTop + view - 60) this.scroller.scrollTop = Math.max(0, y - view / 3);
  }
  /** Move the caret to line:col and show it. */
  goTo(line, col = 1) {
    const lines = this.ta.value.split("\n");
    const pos = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0) + Math.max(0, col - 1);
    this.ta.setSelectionRange(pos, pos);
    this.focus();
    this.render();
    this.#ensureCaretVisible();
  }

  // ---------- rendering ----------
  #measure() {
    const probe = h("span", { class: "ce-probe", text: "M".repeat(50) });
    this.content.append(probe);
    const r = probe.getBoundingClientRect();
    this.cw = r.width / 50 || 7.8;
    this.lh = parseFloat(getComputedStyle(this.hl).lineHeight) || 20;
    probe.remove();
  }
  // Size the content from the text alone; CSS (the 1fr column and min-height: 100%) makes it fill the view.
  // Sizing it from the scroller's client size made a loop: a scrollbar appearing shrank the client size,
  // which shrank the content, which removed the scrollbar again, so the scrollbars shook.
  #layout() {
    if (!this.cw) this.#measure();
    const lines = this.ta.value.split("\n");
    const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
    this.content.style.minWidth = Math.ceil((longest + 4) * this.cw) + 32 + "px";
    this.content.style.height = 10 + lines.length * this.lh + this.lh * (this.opts.tailLines ?? 6) + "px";
  }
  render() {
    if (!this.cw) this.#measure();
    const text = this.ta.value;
    const lines = text.split("\n");
    highlightSwift(this.hl, text);
    const cur = this.cursor().line;
    const byLine = new Map();
    for (const d of this.diags) {
      const list = byLine.get(d.line) ?? [];
      list.push(d);
      byLine.set(d.line, list);
    }
    // gutter: line numbers + diagnostic icons
    const frag = document.createDocumentFragment();
    const foldable = new Set();
    const pairs = bracketPairs(text);
    for (const [a, b] of pairs) if (a < b && text[a] === "{" && text.slice(a, b).includes("\n")) foldable.add(text.slice(0, a).split("\n").length);
    const folded = new Set(); lines.forEach((l, i) => { if (l.includes(FOLD)) folded.add(i + 1); });
    lines.forEach((_, i) => {
      const n = i + 1;
      const ds = byLine.get(n);
      const sev = ds?.some((d) => d.severity === "error") ? "error" : ds?.some((d) => d.severity === "warning") ? "warning" : ds ? "info" : null;
      frag.append(h("div", { class: `ce-ln${n === cur ? " cur" : ""}${sev ? " " + sev : ""}`, title: ds ? ds.map((d) => d.message).join("\n") : null },
        sev ? h("span", { class: "ce-dot", text: sev === "error" ? "!" : sev === "info" ? "i" : "▲" }) : null, String(n),
        folded.has(n) ? h("span", { class: "ce-fold folded", "data-line": String(n), title: "Unfold", text: "▸" })
          : foldable.has(n) ? h("span", { class: "ce-fold", "data-line": String(n), title: "Fold", text: "▾" }) : null));
    });
    this.gutter.replaceChildren(frag);
    // decorations: current line, diagnostic tints, squiggles, inline messages
    const deco = document.createDocumentFragment();
    if (!this.ta.readOnly || document.activeElement === this.ta) deco.append(h("div", { class: "ce-curline", style: { top: (cur - 1) * this.lh + "px", height: this.lh + "px" } }));
    if (this.hoverLine) { const b = this.blockAt(this.hoverLine); if (b) deco.append(h("div", { class: "ce-scope", style: { top: (b[0] - 1) * this.lh + "px", height: (b[1] - b[0] + 1) * this.lh + "px" } })); }
    if (this.mark) deco.append(h("div", { class: "ce-mark", style: { top: (this.mark[0] - 1) * this.lh + "px", height: (this.mark[1] - this.mark[0] + 1) * this.lh + "px" } }));
    for (const [n, ds] of byLine) {
      if (n > lines.length) continue;
      const sev = ds.some((d) => d.severity === "error") ? "error" : ds.some((d) => d.severity === "warning") ? "warning" : "info";
      const top = (n - 1) * this.lh;
      deco.append(h("div", { class: `ce-linetint ${sev}`, style: { top: top + "px", height: this.lh + "px" } }));
      for (const d of ds) {
        const lineText = lines[n - 1];
        let c0 = Math.max(0, Math.min((d.col ?? 1) - 1, lineText.length));
        let len = (lineText.slice(c0).match(/^(<#.*?#>|"(?:\\.|[^"\\])*"?|[A-Za-z_][A-Za-z0-9_]*|\S)/)?.[0].length) ?? 1;
        if (c0 >= lineText.length) { c0 = Math.max(0, lineText.length - 1); len = 1; }
        deco.append(h("div", { class: `ce-squiggle ${d.severity}`, style: { top: top + this.lh - 4 + "px", left: 8 + c0 * this.cw + "px", width: Math.max(1, len) * this.cw + "px" } }));
      }
      const first = ds.find((d) => d.severity === "error") ?? ds[0];
      deco.append(h("div", { class: `ce-msg ${sev}`, style: { top: top + 1 + "px", left: 8 + (lines[n - 1].length + 3) * this.cw + "px", height: this.lh - 2 + "px" },
        text: first.message + (ds.length > 1 ? `  (+${ds.length - 1})` : "") }));
    }
    // matching bracket (Xcode style): when the caret touches a bracket, box it and its partner
    if (document.activeElement === this.ta && this.ta.selectionStart === this.ta.selectionEnd) {
      const pairs = bracketPairs(text);
      const at = bracketAtCaret(text, this.ta.selectionStart, pairs);
      if (at >= 0) for (const i of [at, pairs.get(at)]) {
        const ls = text.lastIndexOf("\n", i - 1) + 1;
        const line = text.slice(0, ls).split("\n").length;
        const col = text.slice(ls, i).replace(/\t/g, "    ").length;
        deco.append(h("div", { class: "ce-brmatch", style: { top: (line - 1) * this.lh + "px", left: 8 + col * this.cw + "px", width: this.cw + "px", height: this.lh + "px" } }));
      }
    }
    // other uses of the identifier at the caret (or of the selected word), like Xcode
    if (document.activeElement === this.ta) {
      const a = this.ta.selectionStart, b = this.ta.selectionEnd;
      let word = "";
      if (a !== b) { const sel = text.slice(a, b); if (/^[A-Za-z_]\w*$/.test(sel)) word = sel; }
      else { const l = text.slice(0, a).match(/[A-Za-z_]\w*$/)?.[0] ?? "", r = text.slice(a).match(/^\w*/)?.[0] ?? ""; word = /^[A-Za-z_]/.test(l + r) ? l + r : ""; }
      if (word && !KW.has(word) && word.length > 1) {
        const re = new RegExp(String.raw`\b${word}\b`, "g");
        const hits = [...text.matchAll(re)];
        if (hits.length > 1 && hits.length < 200) for (const m of hits) {
          const ls = text.lastIndexOf("\n", m.index - 1) + 1;
          const line = text.slice(0, ls).split("\n").length;
          const col = text.slice(ls, m.index).replace(/\t/g, "    ").length;
          deco.append(h("div", { class: "ce-occ", style: { top: (line - 1) * this.lh + "px", left: 8 + col * this.cw + "px", width: word.length * this.cw + "px", height: this.lh + "px" } }));
        }
      }
    }
    for (const [s, e] of this.renaming ?? []) {
      const { line, col } = this.#posOf(s);
      deco.append(h("div", { class: "ce-findhit cur", style: { top: (line - 1) * this.lh + "px", left: 8 + (col - 1) * this.cw + "px", width: (e - s) * this.cw + "px", height: this.lh + "px" } }));
    }
    if (this.find?.hits?.length) {
      const hits = this.find.hits;
      for (let i = 0; i < hits.length && i < 2000; i++) {
        const [s, e] = hits[i];
        const ls = text.lastIndexOf("\n", s - 1) + 1;
        const line = text.slice(0, ls).split("\n").length;
        const col = text.slice(ls, s).replace(/\t/g, "    ").length;
        const w = Math.max(1, (text.slice(s, e).split("\n")[0].length)) * this.cw;
        deco.append(h("div", { class: `ce-findhit${i === this.find.cur ? " cur" : ""}`, style: { top: (line - 1) * this.lh + "px", left: 8 + col * this.cw + "px", width: w + "px", height: this.lh + "px" } }));
      }
    }
    // indent guides: a faint line at each 4-space level; blank lines take the deeper of their neighbours
    const lvl = lines.map((l) => (l.trim() ? Math.floor(l.match(/^ */)[0].length / UNIT.length) : -1));
    for (let i = 0; i < lvl.length; i++) if (lvl[i] < 0) { let u = i - 1, d = i + 1; while (u >= 0 && lvl[u] < 0) u--; while (d < lvl.length && lvl[d] < 0) d++; lvl[i] = Math.min(u >= 0 ? lvl[u] : 0, d < lvl.length ? lvl[d] : 0); }
    const step = UNIT.length * this.cw;
    const activeBlock = this.blockAt(cur);
    lvl.forEach((n, i) => {
      if (n < 1 || i > 3000) return;
      deco.append(h("div", { class: "ce-guide", style: { top: i * this.lh + "px", height: this.lh + "px", left: 8 + "px", width: n * step + "px", backgroundSize: `${step}px 100%` } }));
    });
    if (activeBlock && activeBlock[1] - activeBlock[0] > 1) {
      const lv = Math.floor((lines[activeBlock[0] - 1].match(/^ */)?.[0].length ?? 0) / UNIT.length);
      deco.append(h("div", { class: "ce-guide-on", style: { top: activeBlock[0] * this.lh + "px", height: (activeBlock[1] - activeBlock[0] - 1) * this.lh + "px", left: 8 + lv * step + "px" } }));
    }
    // extra cursors and their selections
    for (const c of this.extra) {
      const a = Math.min(c.anchor, c.head), b = Math.max(c.anchor, c.head);
      if (b > a) {
        let p = a;
        while (p < b) {
          const ls = text.lastIndexOf("\n", p - 1) + 1, le = text.indexOf("\n", p), end = Math.min(b, le < 0 ? text.length : le);
          const row = text.slice(0, ls).split("\n").length - 1;
          deco.append(h("div", { class: "ce-msel", style: { top: row * this.lh + "px", left: 8 + (p - ls) * this.cw + "px", width: Math.max(0.5, end - p + (end < b ? 0.5 : 0)) * this.cw + "px", height: this.lh + "px" } }));
          p = end + 1;
        }
      }
      const ls = text.lastIndexOf("\n", c.head - 1) + 1, row = text.slice(0, ls).split("\n").length - 1;
      deco.append(h("div", { class: "ce-mcaret", style: { top: row * this.lh + "px", left: 8 + (c.head - ls) * this.cw + "px", height: this.lh + "px" } }));
    }
    this.deco.replaceChildren(deco);
    this.#layout();
    this.#drawMap();
  }

  // ---------- minimap: a small picture of the whole file; click or drag it to scroll ----------
  #drawMap() {
    if (this.opts.minimap === false) return;
    // Narrow editors (lessons, side panes) keep their width for code.
    const narrow = this.el.clientWidth > 0 && this.el.clientWidth < 700;
    this.el.classList.toggle("map-off", narrow);
    if (narrow) return;
    if (!this.map) {
      const canvas = h("canvas", { class: "ce-map-c", "aria-hidden": "true" });
      const view = h("div", { class: "ce-map-view" });
      const el = h("div", { class: "ce-map", title: "Minimap: click or drag to scroll" }, canvas, view);
      this.el.append(el);
      this.el.classList.add("has-map");
      this.map = { el, canvas, view, raf: 0 };
      const scrollTo = (e) => {
        const r = el.getBoundingClientRect(), s = this.scroller;
        const total = this.ta.value.split("\n").length, rowH = Math.min(3, r.height / Math.max(1, total));
        const line = (e.clientY - r.top) / rowH;
        s.scrollTop = Math.max(0, line * this.lh - s.clientHeight / 2);
      };
      el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); scrollTo(e); el.onpointermove = scrollTo; });
      el.addEventListener("pointerup", (e) => { el.releasePointerCapture(e.pointerId); el.onpointermove = null; });
      this.scroller.addEventListener("scroll", () => this.#mapView(), { passive: true });
    }
    cancelAnimationFrame(this.map.raf);
    this.map.raf = requestAnimationFrame(() => {
      const { el, canvas } = this.map, r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
      const g = canvas.getContext("2d");
      if (!g) return;
      g.scale(dpr, dpr);
      const text = this.ta.value, lines = text.split("\n");
      const rowH = Math.min(3, r.height / Math.max(1, lines.length)), colW = Math.min(1.2, (r.width - 8) / 100);
      const css = getComputedStyle(this.hl), col = (cls) => { const s = this.hl.querySelector("." + cls); return s ? getComputedStyle(s).color : css.color; };
      const palette = { k: col("k"), s: col("s"), c: col("c"), t: col("t"), n: col("n"), m: col("m"), x: css.color };
      g.globalAlpha = 0.75;
      let line = 0, x = 0;
      for (const m of text.matchAll(SWIFT_TOKENS)) {
        const t = m[0];
        const kind = m[1] ? "c" : m[2] ? "s" : m[5] ? "n" : m[6] ? "m" : m[7] ? (KW.has(m[7]) ? "k" : /^[A-Z]/.test(m[7]) ? "t" : "x") : "x";
        for (const part of t.split(/(\n)/)) {
          if (part === "\n") { line++; x = 0; continue; }
          if (!part) continue;
          if (part.trim()) { g.fillStyle = palette[kind]; g.fillRect(4 + x * colW, line * rowH, Math.max(1, part.length * colW), Math.max(1, rowH - 1)); }
          x += part.length;
        }
      }
      this.#mapView();
    });
  }
  #mapView() {
    if (!this.map) return;
    const r = this.map.el.getBoundingClientRect(), s = this.scroller;
    const total = this.ta.value.split("\n").length, rowH = Math.min(3, r.height / Math.max(1, total));
    const top = (s.scrollTop / this.lh) * rowH, height = Math.max(12, (s.clientHeight / this.lh) * rowH);
    Object.assign(this.map.view.style, { top: top + "px", height: height + "px" });
    this.map.el.classList.toggle("fits", total * this.lh <= s.clientHeight);
  }

  #ensureCaretVisible() {
    const { line, col } = this.cursor();
    const y = (line - 1) * this.lh, x = (col - 1) * this.cw;
    const s = this.scroller, gw = this.gutter.offsetWidth;
    if (y < s.scrollTop) s.scrollTop = y;
    else if (y + this.lh * 2 > s.scrollTop + s.clientHeight) s.scrollTop = y + this.lh * 2 - s.clientHeight;
    if (x < s.scrollLeft) s.scrollLeft = Math.max(0, x - 40);
    else if (x + gw + 40 > s.scrollLeft + s.clientWidth) s.scrollLeft = x + gw + 40 - s.clientWidth;
  }

  #cursorMoved() {
    this.render();
    this.#ensureCaretVisible();
    const { line, col } = this.cursor();
    this.opts.onCursor?.(line, col);
  }

  // ---------- editing primitives (execCommand keeps the browser's undo stack) ----------
  #replace(from, to, text, selA = null, selB = null) {
    const ta = this.ta;
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(from, to);
    let ok = false;
    try { ok = text ? document.execCommand("insertText", false, text) : document.execCommand("delete"); } catch { ok = false; }
    if (!ok) { ta.setRangeText(text, from, to, "end"); ta.dispatchEvent(new Event("input")); }
    if (selA !== null) ta.setSelectionRange(selA, selB ?? selA);
  }
  /** The whole lines the selection touches: [start, end) without the final newline. */
  #lineSpan() {
    const v = this.ta.value, a = this.ta.selectionStart;
    let b = this.ta.selectionEnd;
    if (b > a && v[b - 1] === "\n") b--;
    return [this.#lineStart(a), this.#lineEnd(b)];
  }
  /** Moves the selected lines up (-1) or down (+1), keeping them selected. */
  moveLines(dir) {
    const v = this.ta.value, [s, e] = this.#lineSpan();
    const a = this.ta.selectionStart - s, b = this.ta.selectionEnd - s;
    const block = v.slice(s, e);
    if (dir < 0) {
      if (s === 0) return;
      const ps = this.#lineStart(s - 1), prev = v.slice(ps, s - 1);
      this.#replace(ps, e, block + "\n" + prev, ps + a, ps + b);
    } else {
      if (e >= v.length) return;
      const ne = this.#lineEnd(e + 1), next = v.slice(e + 1, ne);
      const at = s + next.length + 1;
      this.#replace(s, ne, next + "\n" + block, at + a, at + b);
    }
  }
  /** Copies the selected lines below themselves (Xcode ⌘D on a line). */
  duplicateLines() {
    const v = this.ta.value, [s, e] = this.#lineSpan();
    const a = this.ta.selectionStart, b = this.ta.selectionEnd, block = v.slice(s, e), d = block.length + 1;
    this.#replace(e, e, "\n" + block, a + d, b + d);
  }
  /** Re-indents the selected lines (or the whole file when nothing is selected) from the brackets, like Xcode ⌃I. */
  reindent() {
    const v = this.ta.value;
    const whole = this.ta.selectionStart === this.ta.selectionEnd;
    const [s, e] = whole ? [0, v.length] : this.#lineSpan();
    // depth at the first line comes from the brackets before it
    let depth = 0;
    const count = (line) => { const t = line.replace(/"(?:\\.|[^"\\])*"/g, "").replace(/\/\/.*$/, ""); return (t.match(/[{([]/g)?.length ?? 0) - (t.match(/[})\]]/g)?.length ?? 0); };
    for (const line of v.slice(0, s).split("\n").slice(0, -1)) depth += count(line);
    depth = Math.max(0, depth);
    const out = v.slice(s, e).split("\n").map((line) => {
      const t = line.trim();
      if (!t) return "";
      const lead = t.match(/^[})\]]+/)?.[0].length ?? 0;
      const isCase = /^(case\b|default\s*:)/.test(t);
      const d = Math.max(0, depth - lead - (isCase ? 1 : 0));
      depth = Math.max(0, depth + count(t));
      return UNIT.repeat(d) + t;
    }).join("\n");
    if (out === v.slice(s, e)) return;
    this.#replace(s, e, out, whole ? Math.min(this.ta.selectionStart, s + out.length) : s, whole ? null : s + out.length);
  }
  // ---------- Multiple cursors ----------
  /** All cursors, main one included, as sorted {from, to, anchor, head, main}. */
  #ranges() {
    const ta = this.ta, back = ta.selectionDirection === "backward";
    const all = [{ anchor: back ? ta.selectionEnd : ta.selectionStart, head: back ? ta.selectionStart : ta.selectionEnd, main: true }, ...this.extra.map((c) => ({ ...c, main: false }))];
    return all.map((c) => ({ ...c, from: Math.min(c.anchor, c.head), to: Math.max(c.anchor, c.head) })).sort((x, y) => x.from - y.from || x.to - y.to);
  }
  /** Drops cursors that sit on or inside another one. */
  #dedupe() {
    const rs = this.#ranges(), keep = [];
    for (const r of rs) {
      const last = keep[keep.length - 1];
      if (last && r.from <= last.to && (r.from < last.to || r.to === r.from && last.to === r.from)) {
        if (r.main) { keep[keep.length - 1] = { ...r, from: Math.min(r.from, last.from), to: Math.max(r.to, last.to) }; }
        else last.to = Math.max(last.to, r.to);
        continue;
      }
      keep.push(r);
    }
    this.#setRanges(keep);
  }
  #setRanges(rs) {
    const main = rs.find((r) => r.main) ?? rs[0];
    this.extra = rs.filter((r) => r !== main).map((r) => ({ anchor: r.anchor, head: r.head }));
    const back = main.head < main.anchor;
    this.ta.setSelectionRange(Math.min(main.anchor, main.head), Math.max(main.anchor, main.head), back ? "backward" : "forward");
  }
  /**
   * One edit at every cursor, as one undo step. fn(range, index) gives {from, to, text}
   * (the text replacing from..to); each cursor then sits after its inserted text.
   * @param {(r: {from: number, to: number, anchor: number, head: number, main: boolean}, i: number) => {from: number, to: number, text: string}} fn
   */
  #multiApply(fn) {
    const v = this.ta.value;
    const rs = this.#ranges();
    const edits = rs.map((r, i) => ({ ...fn(r, i), main: r.main }));
    // edits must not overlap (two cursors deleting the same character)
    const ok = [];
    for (const e of edits) { const last = ok[ok.length - 1]; if (last && e.from < last.to) continue; ok.push(e); }
    const lo = ok[0].from, hi = ok[ok.length - 1].to;
    let out = "", at = lo, shift = 0;
    const next = [];
    for (const e of ok) {
      out += v.slice(at, e.from) + e.text;
      at = e.to;
      const pos = e.from + shift + e.text.length;
      next.push({ anchor: pos, head: pos, from: pos, to: pos, main: e.main });
      shift += e.text.length - (e.to - e.from);
    }
    out += v.slice(at, hi);
    this.multiEdit = true;
    try { this.#replace(lo, hi, out); } finally { this.multiEdit = false; }
    if (!next.some((r) => r.main)) next[0].main = true;
    this.#setRanges(next);
    this.#dedupe();
    this.render();
    this.#ensureCaretVisible();
  }
  /** Moves every cursor; with extend, the selections grow instead. */
  #multiMove(key, extend) {
    const v = this.ta.value;
    const lineStart = (p) => v.lastIndexOf("\n", p - 1) + 1;
    const lineEnd = (p) => { const i = v.indexOf("\n", p); return i < 0 ? v.length : i; };
    const rs = this.#ranges().map((r) => {
      let h = r.head;
      const collapsed = r.from === r.to;
      if (!extend && !collapsed && (key === "ArrowLeft" || key === "ArrowRight")) h = key === "ArrowLeft" ? r.from : r.to;
      else if (key === "ArrowLeft") h = Math.max(0, h - 1);
      else if (key === "ArrowRight") h = Math.min(v.length, h + 1);
      else if (key === "Home") { const ls = lineStart(h), ind = ls + (v.slice(ls).match(/^[ \t]*/)?.[0].length ?? 0); h = h === ind ? ls : ind; }
      else if (key === "End") h = lineEnd(h);
      else if (key === "ArrowUp" || key === "ArrowDown") {
        const ls = lineStart(h), col = h - ls;
        if (key === "ArrowUp") { if (ls === 0) h = 0; else { const ps = lineStart(ls - 1); h = Math.min(ps + col, ls - 1); } }
        else { const le = lineEnd(h); if (le >= v.length) h = v.length; else { const ns = le + 1; h = Math.min(ns + col, lineEnd(ns)); } }
      }
      return { ...r, anchor: extend ? r.anchor : h, head: h };
    });
    this.#setRanges(rs);
    this.#dedupe();
    this.render();
  }
  /** A new cursor on the line above or below the outermost one, at the same column. */
  addCursorVertical(dir) {
    const v = this.ta.value, rs = this.#ranges();
    const edge = dir < 0 ? rs[0] : rs[rs.length - 1];
    const ls = v.lastIndexOf("\n", edge.head - 1) + 1, col = edge.head - ls;
    let ns;
    if (dir < 0) { if (ls === 0) return; ns = v.lastIndexOf("\n", ls - 2) + 1; }
    else { const le = v.indexOf("\n", edge.head); if (le < 0) return; ns = le + 1; }
    const ne = v.indexOf("\n", ns), lineLen = (ne < 0 ? v.length : ne) - ns;
    const p = ns + Math.min(col, lineLen);
    this.#setRanges([...rs, { anchor: p, head: p, from: p, to: p, main: false }]);
    this.#dedupe();
    this.render();
  }
  /** Ctrl/⌘+Shift+D: selects the word, then adds the next match of the selection as a cursor. With all, every match. */
  addNextOccurrence(all = false) {
    const v = this.ta.value, ta = this.ta;
    if (ta.selectionStart === ta.selectionEnd && !this.extra.length) {
      const w = this.wordAtCaret();
      if (!w) return;
      ta.setSelectionRange(w.start, w.end);
      if (!all) { this.render(); return; }
    }
    const rs = this.#ranges();
    const main = rs.find((r) => r.main);
    const needle = v.slice(main.from, main.to);
    if (!needle) return;
    const word = /^\w+$/.test(needle);
    const isHit = (i) => !word || (!/\w/.test(v[i - 1] ?? "") && !/\w/.test(v[i + needle.length] ?? ""));
    const taken = new Set(rs.map((r) => r.from));
    const hits = [];
    for (let i = v.indexOf(needle); i >= 0; i = v.indexOf(needle, i + 1)) if (isHit(i)) hits.push(i);
    if (all) {
      const add = hits.filter((i) => !taken.has(i)).map((i) => ({ anchor: i, head: i + needle.length, from: i, to: i + needle.length, main: false }));
      this.#setRanges([...rs, ...add]);
      this.#flash(`${hits.length} cursors`);
    } else {
      const lastTo = Math.max(...rs.map((r) => r.from));
      const nextAt = hits.find((i) => i > lastTo && !taken.has(i)) ?? hits.find((i) => !taken.has(i));
      if (nextAt === undefined) { this.#flash("No more matches"); return; }
      // the new match becomes the main cursor, so the view follows it
      const moved = rs.map((r) => ({ ...r, main: false }));
      this.#setRanges([...moved, { anchor: nextAt, head: nextAt + needle.length, from: nextAt, to: nextAt + needle.length, main: true }]);
    }
    this.#dedupe();
    this.render();
    this.#ensureCaretVisible();
  }
  /** Keys while there are extra cursors. Returns true when handled. */
  #multiKey(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "Escape") { e.preventDefault(); this.extra = []; this.render(); return true; }
    if (/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(e.key) && !mod && !e.altKey) { e.preventDefault(); this.#multiMove(e.key, e.shiftKey); return true; }
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      const v = this.ta.value, back = e.key === "Backspace";
      this.#multiApply((r) => {
        if (r.from !== r.to) return { from: r.from, to: r.to, text: "" };
        if (mod || e.altKey) { // a whole word
          let p = r.from;
          if (back) { while (p > 0 && /\s/.test(v[p - 1]) && v[p - 1] !== "\n") p--; while (p > 0 && /\w/.test(v[p - 1])) p--; if (p === r.from) p = Math.max(0, p - 1); return { from: p, to: r.from, text: "" }; }
          while (p < v.length && /\s/.test(v[p]) && v[p] !== "\n") p++; while (p < v.length && /\w/.test(v[p])) p++; if (p === r.from) p = Math.min(v.length, p + 1); return { from: r.from, to: p, text: "" };
        }
        return back ? { from: Math.max(0, r.from - 1), to: r.from, text: "" } : { from: r.from, to: Math.min(v.length, r.from + 1), text: "" };
      });
      return true;
    }
    if (e.key === "Enter" && !mod) {
      e.preventDefault();
      const v = this.ta.value;
      this.#multiApply((r) => { const ls = v.lastIndexOf("\n", r.from - 1) + 1; return { from: r.from, to: r.to, text: "\n" + (v.slice(ls).match(/^[ \t]*/)?.[0] ?? "") }; });
      return true;
    }
    if (e.key === "Tab" && !mod && !e.shiftKey) { e.preventDefault(); this.#multiApply((r) => ({ from: r.from, to: r.to, text: UNIT })); return true; }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.isComposing) { e.preventDefault(); this.#multiApply((r) => ({ from: r.from, to: r.to, text: e.key })); return true; }
    // select all, undo and other commands act on the main cursor only
    if (mod && !e.shiftKey && !e.altKey && /^[azy]$/i.test(e.key)) { this.extra = []; this.render(); }
    return false;
  }

  /** Format Document (Shift+Alt+F): tidies indentation, spacing and blank lines in one undo step. */
  formatDocument() {
    const ta = this.ta, v = ta.value;
    if (ta.readOnly) return false;
    const out = formatSwift(v);
    if (out === v) { this.#flash("Already formatted"); return false; }
    // keep the caret on the same line, at the same place within the line's text
    const before = v.slice(0, ta.selectionStart).split("\n");
    const row = before.length - 1, lineNow = v.split("\n")[row] ?? "";
    const col = before[row].length, lead = lineNow.match(/^\s*/)[0].length;
    const lines = out.split("\n"), r = Math.min(row, lines.length - 1);
    const nl = lines[r], nlead = nl.match(/^\s*/)[0].length;
    const c = Math.min(nl.length, nlead + Math.max(0, col - lead));
    const at = lines.slice(0, r).reduce((n, l) => n + l.length + 1, 0) + c;
    this.#replace(0, v.length, out, at);
    this.#flash("Formatted");
    return true;
  }
  #lineStart(pos) { return this.ta.value.lastIndexOf("\n", pos - 1) + 1; }
  #lineEnd(pos) { const i = this.ta.value.indexOf("\n", pos); return i < 0 ? this.ta.value.length : i; }
  #indentOf(pos) { const s = this.#lineStart(pos); return this.ta.value.slice(s).match(/^[ \t]*/)[0]; }

  /** Applies fn(lines) to every line touched by the selection; keeps them selected. */
  #mapLines(fn) {
    const ta = this.ta, v = ta.value;
    const a = this.#lineStart(ta.selectionStart);
    let endPos = ta.selectionEnd;
    if (endPos > ta.selectionStart && v[endPos - 1] === "\n") endPos--;
    const b = this.#lineEnd(endPos);
    const lines = v.slice(a, b).split("\n");
    const out = fn(lines).join("\n");
    const single = ta.selectionStart === ta.selectionEnd;
    const caretDelta = out.length - (b - a);
    const caret = ta.selectionStart;
    this.#replace(a, b, out);
    if (single && lines.length === 1) ta.setSelectionRange(Math.max(a, caret + caretDelta), Math.max(a, caret + caretDelta));
    else ta.setSelectionRange(a, a + out.length);
  }
  indent() { this.#mapLines((ls) => ls.map((l) => (l.trim() ? UNIT + l : l))); }
  outdent() { this.#mapLines((ls) => ls.map((l) => l.replace(new RegExp(`^( {1,${UNIT.length}}|\\t)`), ""))); }
  toggleComment() {
    this.#mapLines((ls) => {
      const code = ls.filter((l) => l.trim());
      const all = code.length && code.every((l) => /^\s*\/\//.test(l));
      if (all) return ls.map((l) => l.replace(/^(\s*)\/\/ ?/, "$1"));
      const min = Math.min(...code.map((l) => l.match(/^\s*/)[0].length));
      return ls.map((l) => (l.trim() ? l.slice(0, min) + "// " + l.slice(min) : l));
    });
  }
  /** Selects the next (or previous) <#placeholder#>. Returns false if there is none. */
  nextPlaceholder(back = false) {
    const v = this.ta.value;
    const re = /<#[^#\n]*#>/g;
    const all = [...v.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
    if (!all.length) return false;
    const pos = back ? this.ta.selectionStart : this.ta.selectionEnd;
    const hit = back ? [...all].reverse().find(([a]) => a < pos) ?? all[all.length - 1] : all.find(([a]) => a >= pos) ?? all[0];
    this.ta.setSelectionRange(hit[0], hit[1]);
    this.#cursorMoved();
    return true;
  }
  /** Inserts a snippet (may contain \n and <#placeholders#>), indenting continuation lines. */
  insertSnippet(from, to, snippet) {
    const indent = this.#indentOf(from);
    const text = snippet.replace(/\n/g, "\n" + indent);
    this.#replace(from, to, text);
    const ph = text.search(/<#[^#\n]*#>/);
    if (ph >= 0) {
      const m = text.slice(ph).match(/^<#[^#\n]*#>/)[0];
      this.ta.setSelectionRange(from + ph, from + ph + m.length);
    } else this.ta.setSelectionRange(from + text.length, from + text.length);
    this.#cursorMoved();
  }

  // ---------- events ----------
  #onInput(e) {
    if (this.extra.length && !this.multiEdit) this.extra = [];
    this.render();
    this.#ensureCaretVisible();
    this.opts.onChange?.(this.value);
    this.opts.onCursor?.(this.cursor().line, this.cursor().col);
    if (this.find) this.#findRun(false);
    if (this.multiEdit || this.extra.length) this.closeCompletions(); // one popup cannot serve many cursors
    else if (e?.inputType === "insertText" && /[A-Za-z0-9_.$]/.test(e.data ?? "")) this.openCompletions(false);
    else if (e?.inputType?.startsWith("delete") && this.popup) this.openCompletions(false);
    else this.closeCompletions();
  }

  // ---------- Rename, Go to Definition, Go to Line ----------
  /** The identifier at (or touching) the caret: { word, start, end } or null. */
  wordAtCaret() {
    const v = this.ta.value, a = this.ta.selectionStart;
    const l = v.slice(0, a).match(/[A-Za-z_]\w*$/)?.[0] ?? "", r = v.slice(a).match(/^\w*/)?.[0] ?? "";
    const word = l + r;
    return /^[A-Za-z_]\w*$/.test(word) ? { word, start: a - l.length, end: a - l.length + word.length } : null;
  }
  /** Offsets of every use of `name` as code: not in comments or plain string text, but inside "\(…)". */
  symbolRanges(name, text = this.ta.value) {
    const out = [], re = new RegExp(String.raw`\b${name}\b`, "g");
    for (const m of text.matchAll(SWIFT_TOKENS)) {
      if (m[1] || m[3]) continue; // comment, placeholder
      if (m[2]) { // a string: only the code inside \( … )
        const s = m[2];
        for (const seg of s.matchAll(/\\\(((?:[^()]|\([^()]*\))*)\)/g)) for (const w of seg[1].matchAll(re)) out.push(m.index + seg.index + 2 + w.index);
        continue;
      }
      if (m[6] && m[6].slice(1) === name) { out.push(m.index + 1); continue; } // .name (member access)
      if (m[7] === name) out.push(m.index);
    }
    return out;
  }
  /** Where `name` is declared: var/let/func/struct/class/enum/protocol/case/typealias, or a parameter. */
  definitionOf(name) {
    const v = this.ta.value;
    const decl = new RegExp(String.raw`\b(?:var|let|func|struct|class|enum|protocol|actor|typealias|case|associatedtype)\s+(?:[A-Za-z_]\w*\s*,\s*)*(${name})\b`, "g");
    const uses = new Set(this.symbolRanges(name));
    for (const m of v.matchAll(decl)) { const at = m.index + m[0].length - name.length; if (uses.has(at)) return at; }
    // a closure or function parameter: { name in, (name: Type), for name in
    const param = new RegExp(String.raw`(?:\{\s*\(?|,\s*|\(\s*(?:\w+\s+)?|\bfor\s+)(${name})\b(?=\s*(?:[:,)]|in\b))`, "g");
    for (const m of v.matchAll(param)) { const at = m.index + m[0].length - name.length; if (uses.has(at)) return at; }
    return -1;
  }
  goToDefinition() {
    const w = this.wordAtCaret();
    if (!w) return false;
    const at = this.definitionOf(w.word);
    if (at < 0) { this.#flash(`No declaration of ‘${w.word}’ in this file`); return false; }
    this.ta.setSelectionRange(at, at + w.word.length);
    this.focus(); this.render(); this.#ensureCaretVisible();
    this.opts.onCursor?.(this.cursor().line, this.cursor().col);
    return true;
  }
  /** F2: an inline box over the name; Enter renames every use in this file in one undo step. */
  startRename() {
    const w = this.wordAtCaret();
    if (!w || KW.has(w.word)) { this.#flash("Put the cursor on a name to rename it"); return; }
    const uses = this.symbolRanges(w.word);
    if (!uses.length) return;
    this.closeInline();
    const input = h("input", { class: "ce-inline-in", value: w.word, "aria-label": `Rename ${w.word}`, spellcheck: "false" });
    const note = h("span", { class: "ce-inline-note", text: `${uses.length} ${uses.length === 1 ? "place" : "places"} · Enter to rename` });
    const box = h("div", { class: "ce-inline glass" }, input, note);
    const { line, col } = this.#posOf(w.start);
    box.style.top = line * this.lh + 2 + "px";
    box.style.left = Math.max(0, 8 + (col - 1) * this.cw - 6) + "px";
    this.content.append(box);
    this.inline = box;
    // tint every use while the box is open
    this.renaming = uses.map((s) => [s, s + w.word.length]);
    this.render();
    input.focus(); input.select();
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); this.closeInline(); this.focus(); }
      if (e.key !== "Enter") return;
      e.preventDefault();
      const to = input.value.trim();
      if (!/^[A-Za-z_]\w*$/.test(to) || KW.has(to)) { note.textContent = "Use a valid Swift name (letters, digits, _)"; return; }
      if (to === w.word) { this.closeInline(); this.focus(); return; }
      if (this.symbolRanges(to).length) { note.textContent = `‘${to}’ is already used in this file`; return; }
      const text = this.ta.value, ranges = this.symbolRanges(w.word);
      let out = "", last = 0;
      for (const s of ranges) { out += text.slice(last, s) + to; last = s + w.word.length; }
      out += text.slice(last);
      const caret = w.start + ranges.filter((s) => s < w.start).length * (to.length - w.word.length);
      this.closeInline();
      this.#replace(0, text.length, out, caret, caret + to.length);
      this.render();
    });
    input.addEventListener("blur", () => setTimeout(() => { if (this.inline === box && document.activeElement !== input) { this.closeInline(); } }, 120));
  }
  /** Ctrl/⌘L: jump to a line (and optionally :column). */
  openGoToLine() {
    this.closeInline();
    const total = this.ta.value.split("\n").length;
    const input = h("input", { class: "ce-inline-in", placeholder: `Line (1–${total})`, inputmode: "numeric", "aria-label": "Go to line" });
    const box = h("div", { class: "ce-inline ce-gotoline glass" }, input, h("span", { class: "ce-inline-note", text: "Enter to go · line:column works too" }));
    this.el.append(box);
    this.inline = box;
    input.focus();
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); this.closeInline(); this.focus(); }
      if (e.key !== "Enter") return;
      e.preventDefault();
      const m = input.value.trim().match(/^(\d+)(?:[:,](\d+))?$/);
      if (!m) return;
      this.closeInline();
      this.goTo(Math.min(total, Math.max(1, Number(m[1]))), Number(m[2] ?? 1));
    });
    input.addEventListener("blur", () => setTimeout(() => { if (this.inline === box && document.activeElement !== input) this.closeInline(); }, 120));
  }
  closeInline() { this.inline?.remove(); this.inline = null; if (this.renaming) { this.renaming = null; this.render(); } }
  #posOf(offset) {
    const before = this.ta.value.slice(0, offset);
    return { line: before.split("\n").length, col: before.length - before.lastIndexOf("\n") };
  }
  /** A short message under the caret line that fades by itself. */
  #flash(text) {
    const { line } = this.cursor();
    const n = h("div", { class: "ce-flash glass", role: "status", text, style: { top: line * this.lh + 2 + "px", left: "40px" } });
    this.content.append(n);
    setTimeout(() => n.remove(), 1800);
  }

  // ---------- Find and Replace ----------
  /** Opens the find bar (with the replace row when replace is true), seeded with the selected word. */
  openFind(replace) {
    if (!this.find) {
      const q = h("input", { class: "ce-find-q", placeholder: "Find", "aria-label": "Find", spellcheck: "false" });
      const r = h("input", { class: "ce-find-r", placeholder: "Replace", "aria-label": "Replace with", spellcheck: "false" });
      const count = h("span", { class: "ce-find-count", "aria-live": "polite" });
      const btn = (label, title, fn, cls = "") => h("button", { class: `ce-find-btn ${cls}`, type: "button", title, "aria-label": title, onclick: fn }, label);
      const opt = (label, title, key) => { const b = btn(label, title, () => { this.find[key] = !this.find[key]; b.setAttribute("aria-pressed", String(this.find[key])); this.#findRun(); this.ta.focus({ preventScroll: true }); q.focus(); }, "opt"); b.setAttribute("aria-pressed", "false"); return b; };
      const row2 = h("div", { class: "ce-find-row ce-find-rep" }, r,
        btn("Replace", "Replace this match", () => this.findReplace(false)),
        btn("All", "Replace all matches", () => this.findReplace(true)));
      const bar = h("div", { class: "ce-find glass", role: "search" },
        h("div", { class: "ce-find-row" }, q, opt("Aa", "Match case", "cs"), opt("W", "Whole word", "ww"), opt(".*", "Regular expression", "rx"), count,
          btn("‹", "Previous match (Shift+Enter)", () => this.findStep(-1)), btn("›", "Next match (Enter)", () => this.findStep(1)),
          btn("⇄", "Show replace", () => { bar.classList.toggle("with-rep"); if (bar.classList.contains("with-rep")) r.focus(); }), btn("✕", "Close (Esc)", () => this.closeFind())),
        row2);
      q.addEventListener("input", () => { this.#findRun(true); });
      q.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); this.findStep(e.shiftKey ? -1 : 1); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.closeFind(); }
      });
      r.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); this.findReplace(mod(e)); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.closeFind(); }
      });
      const mod = (e) => e.ctrlKey || e.metaKey;
      this.find = { bar, q, r, count, hits: [], cur: -1, cs: false, ww: false, rx: false };
      this.el.append(bar);
    }
    const f = this.find, sel = this.ta.value.slice(this.ta.selectionStart, this.ta.selectionEnd);
    if (sel && !sel.includes("\n")) f.q.value = sel;
    f.bar.classList.toggle("with-rep", !!replace || f.bar.classList.contains("with-rep") && replace !== false);
    if (replace) f.bar.classList.add("with-rep");
    f.q.focus(); f.q.select();
    this.#findRun(true);
  }
  closeFind() {
    if (!this.find) return;
    this.find.bar.remove();
    this.find = null;
    this.render();
    this.ta.focus({ preventScroll: true });
  }
  /** The regular expression for the current query, or null (empty or invalid). */
  #findRe() {
    const f = this.find, q = f?.q.value ?? "";
    if (!q) return null;
    let src = f.rx ? q : q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (f.ww) src = `\\b${src}\\b`;
    try { return new RegExp(src, f.cs ? "g" : "gi"); } catch { return null; }
  }
  /** Recomputes the matches; with jump, selects the first match at or after the caret. */
  #findRun(jump = false) {
    const f = this.find;
    if (!f) return;
    const re = this.#findRe(), text = this.ta.value;
    f.hits = [];
    if (re) for (const m of text.matchAll(re)) { if (!m[0].length) break; f.hits.push([m.index, m.index + m[0].length]); if (f.hits.length > 5000) break; }
    f.bar.classList.toggle("none", !!f.q.value && !f.hits.length);
    if (jump) {
      const at = this.ta.selectionStart;
      f.cur = f.hits.length ? Math.max(0, f.hits.findIndex(([s]) => s >= at)) : -1;
      if (f.cur >= 0 && f.hits.findIndex(([s]) => s >= at) < 0) f.cur = 0;
    } else if (f.cur >= f.hits.length) f.cur = f.hits.length - 1;
    f.count.textContent = !f.q.value ? "" : f.hits.length ? `${f.cur + 1} of ${f.hits.length}` : "No results";
    if (jump && f.cur >= 0) this.#showHit();
    this.render();
  }
  #showHit() {
    const f = this.find, [s, e] = f.hits[f.cur];
    this.ta.setSelectionRange(s, e);
    this.render();
    this.#ensureCaretVisible();
    f.count.textContent = `${f.cur + 1} of ${f.hits.length}`;
  }
  /** Selects the next (1) or previous (-1) match, wrapping around. */
  findStep(dir) {
    const f = this.find;
    if (!f) return this.openFind(false);
    if (!f.hits.length) return;
    f.cur = (f.cur + dir + f.hits.length) % f.hits.length;
    this.#showHit();
  }
  /** Replaces the current match (and moves on), or every match; each is one undo step. */
  findReplace(all) {
    const f = this.find;
    if (!f || !f.hits.length) return;
    const re = this.#findRe();
    const rep = (m) => (f.rx ? m.replace(new RegExp(re.source, re.flags.replace("g", "")), f.r.value) : f.r.value);
    if (all) {
      const text = this.ta.value;
      let out = "", last = 0;
      for (const [s, e] of f.hits) { out += text.slice(last, s) + rep(text.slice(s, e)); last = e; }
      out += text.slice(last);
      const n = f.hits.length;
      this.#replace(0, text.length, out, 0);
      this.#findRun(false);
      f.count.textContent = `Replaced ${n}`;
      return;
    }
    const [s, e] = f.hits[Math.max(0, f.cur)];
    const r = rep(this.ta.value.slice(s, e));
    this.#replace(s, e, r, s + r.length);
    this.#findRun(true);
  }

  #onKey(e) {
    const ta = this.ta;
    if (ta.readOnly) return;
    const mod = e.ctrlKey || e.metaKey;
    const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
    if (this.popup) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); this.#movePopup(e.key === "ArrowDown" ? 1 : -1); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); this.#accept(); return; }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.closeCompletions(); return; }
    }
    // Multiple cursors: Ctrl/⌘+Shift+D next match, Ctrl/⌘+Shift+L all matches, Ctrl/⌘+Alt+↑/↓ a cursor above/below, Alt+click
    if (mod && e.shiftKey && !e.altKey && e.code === "KeyD") { e.preventDefault(); this.addNextOccurrence(false); return; }
    if (mod && e.shiftKey && !e.altKey && e.code === "KeyL") { e.preventDefault(); this.addNextOccurrence(true); return; }
    if (mod && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); this.addCursorVertical(e.key === "ArrowUp" ? -1 : 1); return; }
    if (this.extra.length && !this.popup && this.#multiKey(e)) return;
    // Find (Ctrl/⌘F), Find and Replace (Ctrl+H / ⌥⌘F), next/previous match (F3, Ctrl/⌘G, with Shift for previous)
    if (mod && !e.altKey && e.key.toLowerCase() === "f") { e.preventDefault(); this.openFind(false); return; }
    if ((e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "h") || (e.metaKey && e.altKey && e.code === "KeyF")) { e.preventDefault(); this.openFind(true); return; }
    if (this.find && (e.key === "F3" || (mod && e.key.toLowerCase() === "g"))) { e.preventDefault(); this.findStep(e.shiftKey ? -1 : 1); return; }
    if (this.find && e.key === "Escape" && !this.popup) { e.preventDefault(); this.closeFind(); return; }
    if (e.key === "F2") { e.preventDefault(); this.startRename(); return; }
    if (e.key === "F12" || (mod && e.altKey && e.key.toLowerCase() === "j")) { e.preventDefault(); this.goToDefinition(); return; }
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "l") { e.preventDefault(); this.openGoToLine(); return; }
    if (mod && (e.key === " " || e.code === "Space")) { e.preventDefault(); this.openCompletions(true); return; }
    if (mod && e.key === "/") { e.preventDefault(); this.toggleComment(); return; }
    if (mod && e.key === "]") { e.preventDefault(); this.indent(); return; }
    if (mod && e.key === "[") { e.preventDefault(); this.outdent(); return; }
    // Xcode: ⌥⌘[ / ⌥⌘] (and ⌥↑ / ⌥↓) move lines, ⌘D duplicates, ⌃I re-indents
    if ((mod && e.altKey && (e.code === "BracketLeft" || e.code === "BracketRight")) || (e.altKey && !mod && (e.key === "ArrowUp" || e.key === "ArrowDown"))) {
      e.preventDefault(); this.moveLines(e.code === "BracketLeft" || e.key === "ArrowUp" ? -1 : 1); return;
    }
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "d") { e.preventDefault(); this.duplicateLines(); return; }
    if (e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "i") { e.preventDefault(); this.reindent(); return; }
    // Format Document: Shift+Alt+F (⇧⌥F)
    if (e.shiftKey && e.altKey && !mod && e.code === "KeyF") { e.preventDefault(); this.formatDocument(); return; }
    if (e.key === "Tab" && !mod && !e.altKey) {
      e.preventDefault();
      const multi = v.slice(a, b).includes("\n");
      if (e.shiftKey) { if (multi || !this.nextPlaceholder(true)) this.outdent(); return; }
      if (multi) { this.indent(); return; }
      if (this.nextPlaceholder()) return;
      const col = a - this.#lineStart(a);
      this.#replace(a, b, " ".repeat(UNIT.length - (col % UNIT.length)));
      return;
    }
    if (e.key === "Enter" && !mod && !e.altKey) {
      e.preventDefault();
      const indent = this.#indentOf(a);
      const before = v.slice(this.#lineStart(a), a).trimEnd();
      const prev = before.slice(-1), next = v[b];
      const opens = prev === "{" || prev === "(" || prev === "[" || /\bin$/.test(before) && before.includes("{");
      if (opens && next && CLOSERS.has(next)) {
        const inner = "\n" + indent + UNIT, outer = "\n" + indent;
        this.#replace(a, b, inner + outer, a + inner.length);
      } else this.#replace(a, b, "\n" + indent + (opens ? UNIT : ""));
      return;
    }
    if (CLOSERS.has(e.key) && !mod) {
      if (a === b && v[a] === e.key) { e.preventDefault(); ta.setSelectionRange(a + 1, a + 1); this.#cursorMoved(); return; }
      // typing } on a blank line: outdent it first
      const ls = this.#lineStart(a);
      if (a === b && /^[ \t]*$/.test(v.slice(ls, a)) && v.slice(ls, a).length >= UNIT.length) {
        e.preventDefault();
        const indent = v.slice(ls, a).slice(UNIT.length);
        this.#replace(ls, a, indent + e.key);
        return;
      }
    }
    if (PAIRS[e.key] && !mod) {
      const close = PAIRS[e.key];
      if (a !== b) { e.preventDefault(); const sel = v.slice(a, b); this.#replace(a, b, e.key + sel + close, a + 1, b + 1); return; }
      if (e.key === '"' && v[a] === '"') { e.preventDefault(); ta.setSelectionRange(a + 1, a + 1); this.#cursorMoved(); return; }
      const nextCh = v[a];
      const prevCh = v[a - 1];
      const okNext = nextCh === undefined || /[\s)\]},;:]/.test(nextCh);
      const okPrev = e.key !== '"' || !/[A-Za-z0-9_\\]/.test(prevCh ?? "");
      if (okNext && okPrev) { e.preventDefault(); this.#replace(a, b, e.key + close, a + 1); return; }
    }
    if (e.key === "Backspace" && a === b && a > 0 && !mod) {
      const p = v[a - 1], n = v[a];
      if (PAIRS[p] && PAIRS[p] === n) { e.preventDefault(); this.#replace(a - 1, a + 1, ""); return; }
      const ls = this.#lineStart(a);
      const lead = v.slice(ls, a);
      if (lead.length && /^ +$/.test(lead)) {
        e.preventDefault();
        const del = lead.length % UNIT.length || UNIT.length;
        this.#replace(a - del, a, "");
        return;
      }
    }
  }

  // ---------- completion ----------
  #wordBefore() {
    const a = this.ta.selectionStart;
    const line = this.ta.value.slice(this.#lineStart(a), a);
    const m = line.match(/[A-Za-z_][A-Za-z0-9_]*$/);
    const word = m ? m[0] : "";
    const beforeWord = line.slice(0, line.length - word.length);
    return { word, from: a - word.length, beforeWord };
  }
  openCompletions(force) {
    if (!this.opts.completions || this.ta.readOnly || this.ta.selectionStart !== this.ta.selectionEnd) return;
    const { word, from, beforeWord } = this.#wordBefore();
    const trigger = beforeWord.endsWith(".") ? "." : beforeWord.endsWith("$") ? "$" : "";
    // inside a string or comment: no completions
    const line = beforeWord;
    if (((line.match(/"/g) ?? []).length % 2 === 1) || line.includes("//")) { this.closeCompletions(); return; }
    if (!force && !trigger && word.length < 1) { this.closeCompletions(); return; }
    if (!force && trigger === "." && /[0-9]\.$/.test(beforeWord)) { this.closeCompletions(); return; }
    // what came before the dot decides between modifiers and values
    let kind = "top";
    if (trigger === ".") {
      // `.` starting a line or after a view (`)`, `}`, `]`, `"`) → modifier; after `(`, `,`, `:`, `=`
      // or a type like Color / Font, or inside a value like `.background.` → enum-style value.
      const pre = beforeWord.slice(0, -1).trimEnd();
      if (pre === "" || /[)\]}"]$/.test(pre)) kind = "modifier";
      else if (/\b(Color|Font|ShapeStyle)$/.test(pre) || /\.[A-Za-z_][A-Za-z0-9_]*$/.test(pre)) kind = "value";
      else if (/[A-Za-z0-9_]$/.test(pre)) kind = "modifier";
      else kind = "value";
    } else if (trigger === "$") kind = "state";
    // After "name." with a type we can work out (String, [Int], your own struct or enum…): only that type's members.
    const typed = trigger === "." ? membersAt(this.ta.value, this.ta.selectionStart, word) : null;
    const items = typed ? typed.items.map((it) => ({ ...it, type: it.type, owner: typed.type })) : this.opts.completions({ kind, word, text: this.ta.value });
    const q = word.toLowerCase();
    const seen = new Set();
    const ranked = items
      .map((it) => {
        const l = it.label.toLowerCase();
        const score = !q ? 1 : it.label.startsWith(word) ? 4 : l.startsWith(q) ? 3.5 : humps(it.label, word) ? 3 : l.includes(q) ? 2 : fuzzy(l, q) ? 1 : 0;
        return { it, score: score && score + Math.min(1, (this.recent.get(it.label) ?? 0) * 0.25) };
      })
      .filter((x) => x.score > 0)
      .sort((x, y) => y.score - x.score || x.it.label.length - y.it.label.length)
      .filter((x) => { const k = x.it.label + "|" + (x.it.insert ?? ""); if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 60)
      .map((x) => x.it);
    if (!ranked.length || (ranked.length === 1 && ranked[0].label === word && !force)) { this.closeCompletions(); return; }
    this.#showPopup(ranked, from, word);
  }
  closeCompletions() { this.popup?.el.remove(); this.popup = null; }
  #showPopup(items, from, word) {
    this.closeCompletions();
    const list = h("div", { class: "ce-pop-list", role: "listbox" });
    const help = h("div", { class: "ce-pop-help" });
    const el = h("div", { class: "ce-pop glass" }, list, help);
    this.popup = { el, list, help, items, index: 0, from, word };
    items.forEach((it, i) => {
      list.append(h("div", { class: "ce-pop-item", role: "option", onmousedown: (e) => { e.preventDefault(); this.popup.index = i; this.#accept(); } },
        h("span", { class: `ce-kind k-${it.kind}`, text: KIND_LETTER[it.kind] ?? "•" }),
        h("span", { class: "ce-pop-label", text: it.label }),
        h("span", { class: "ce-pop-detail", text: it.type ?? "" })));
    });
    const { line, col } = this.cursor();
    const left = 8 + (col - 1 - word.length) * this.cw - 28;
    const below = (line) * this.lh + 2;
    el.style.left = Math.max(0, left) + "px";
    el.style.top = below + "px";
    this.content.append(el);
    // flip above when there's no room below
    const sr = this.scroller.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (er.bottom > sr.bottom - 4 && (line - 1) * this.lh - er.height > this.scroller.scrollTop) el.style.top = (line - 1) * this.lh - er.height - 2 + "px";
    this.#movePopup(0);
  }
  #movePopup(d) {
    const p = this.popup;
    p.index = (p.index + d + p.items.length) % p.items.length;
    [...p.list.children].forEach((n, i) => { n.classList.toggle("sel", i === p.index); n.setAttribute("aria-selected", String(i === p.index)); });
    p.list.children[p.index]?.scrollIntoView({ block: "nearest" });
    const it = p.items[p.index];
    p.help.replaceChildren(h("b", { text: it.owner ? `${it.owner}.${it.label}` : it.label }), h("span", { text: it.detail ?? "" }));
  }
  #accept() {
    const p = this.popup;
    if (!p) return;
    const it = p.items[p.index];
    this.recent?.set(it.label, (this.recent.get(it.label) ?? 0) + 1);
    this.closeCompletions();
    const a = this.ta.selectionStart;
    let insert = it.insert ?? it.label;
    // don't double up closing characters already typed after the cursor
    this.insertSnippet(p.from, a, insert);
  }
}

const KIND_LETTER = { view: "V", modifier: "M", value: "E", keyword: "K", state: "S", type: "T", snippet: "{}" };

/** CamelCase abbreviation: "fS" or "fs" matches foregroundStyle, "nT" matches navigationTitle. */
function humps(label, q) {
  if (q.length < 2) return false;
  const caps = (label[0] + label.slice(1).replace(/[^A-Z]/g, "")).toLowerCase();
  return caps.startsWith(q.toLowerCase());
}

function fuzzy(s, q) {
  let i = 0;
  for (const ch of s) if (ch === q[i]) i++;
  return i === q.length;
}

const SWIFT_TOKENS = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?)|(<#[^#\n]*#>)|(@\w+|#\w+)|(\b\d+(?:\.\d+)?\b)|(\.[a-z][A-Za-z0-9_]*)|(\b[A-Za-z_]\w*\b)|([\s\S])/g;
const OPEN = { "(": ")", "[": "]", "{": "}" }, CLOSE = { ")": "(", "]": "[", "}": "{" };

/**
 * Matching brackets in Swift code, ignoring those inside strings and comments.
 * Returns a Map from each bracket's index to its partner's index (unmatched brackets are left out).
 */
export function bracketPairs(code) {
  const pairs = new Map(), stack = [];
  for (const m of code.matchAll(SWIFT_TOKENS)) {
    const ch = m[8];
    if (!ch) continue;
    if (OPEN[ch]) stack.push([ch, m.index]);
    else if (CLOSE[ch]) {
      // pop to the nearest matching opener (a stray closer doesn't break the rest)
      let k = stack.length - 1;
      while (k >= 0 && stack[k][0] !== CLOSE[ch]) k--;
      if (k < 0) continue;
      const [, at] = stack[k];
      stack.length = k;
      pairs.set(at, m.index).set(m.index, at);
    }
  }
  return pairs;
}

/** Index of the bracket the caret touches (just before it, else just after it, like Xcode), or -1. */
export function bracketAtCaret(code, caret, pairs) {
  if (pairs.has(caret - 1) && CLOSE[code[caret - 1]]) return caret - 1;
  if (pairs.has(caret) && OPEN[code[caret]]) return caret;
  if (pairs.has(caret - 1)) return caret - 1;
  if (pairs.has(caret)) return caret;
  return -1;
}

/** Swift highlighting into a <pre>; builds spans with textContent (no HTML parsing of the code).
 *  Brackets get data-br/data-mate so hovering or clicking one lights up its partner. */
export function highlightSwift(pre, code) {
  const pairs = bracketPairs(code);
  const frag = document.createDocumentFragment();
  let buf = "";
  const flush = () => { if (buf) { frag.append(buf); buf = ""; } };
  const span = (cls, t) => { flush(); const s = document.createElement("span"); s.className = cls; s.textContent = t; frag.append(s); return s; };
  // code inside "\( … )" is coloured as code, like Xcode
  const inner = (src) => {
    for (const t of src.matchAll(SWIFT_TOKENS)) {
      if (t[2]) span("s", t[2]);
      else if (t[5]) span("n", t[5]);
      else if (t[6]) span("m", t[6]);
      else if (t[7]) { if (KW.has(t[7])) span("k", t[7]); else if (/^[A-Z]/.test(t[7])) span("t", t[7]); else buf += t[7]; }
      else buf += t[0];
    }
  };
  const string = (s) => {
    let last = 0;
    for (const seg of s.matchAll(/\\\(((?:[^()]|\([^()]*\))*)\)/g)) {
      if (seg.index > last) span("s", s.slice(last, seg.index));
      span("s ip", "\\("); inner(seg[1]); span("s ip", ")");
      last = seg.index + seg[0].length;
    }
    if (last < s.length) span("s", s.slice(last));
  };
  // bracket pairs get one of three colours by nesting depth
  const depth = new Map();
  { let d = 0; const opens = new Set([...pairs].filter(([a, b]) => a < b).map(([a]) => a));
    for (const i of [...pairs.keys()].sort((x, y) => x - y)) { if (opens.has(i)) { depth.set(i, d % 3); depth.set(pairs.get(i), d % 3); d++; } else d = Math.max(0, d - 1); } }
  for (const m of code.matchAll(SWIFT_TOKENS)) {
    if (m[1]) span("c", m[1]);
    else if (m[2]) string(m[2]);
    else if (m[3]) span("ph", m[3]);
    else if (m[4]) span(m[4] === "@main" ? "k" : "a", m[4]);
    else if (m[5]) span("n", m[5]);
    else if (m[6]) span("m", m[6]);
    else if (m[7]) { if (KW.has(m[7])) span("k", m[7]); else if (/^[A-Z]/.test(m[7])) span("t", m[7]); else buf += m[7]; }
    else if (pairs.has(m.index)) { const b = span(`br d${depth.get(m.index) ?? 0}`, m[8]); b.dataset.br = String(m.index); b.dataset.mate = String(pairs.get(m.index)); }
    else buf += m[8];
  }
  flush();
  frag.append("\n"); // keep the last empty line's height
  pre.replaceChildren(frag);
}

// Read-only code (lessons, exam review, traps): hover or click a bracket to see its partner.
let lit = [];
function lightPair(target) {
  for (const el of lit) el.classList.remove("br-on");
  lit = [];
  const b = target instanceof Element ? target.closest(".br[data-mate]") : null;
  const pre = b?.closest("pre");
  if (!b || !pre || pre.closest(".ce")) return; // the editor draws its own match
  const mate = pre.querySelector(`.br[data-br="${b.getAttribute("data-mate")}"]`);
  lit = mate ? [b, mate] : [b];
  for (const el of lit) el.classList.add("br-on");
}
if (typeof document !== "undefined") {
  document.addEventListener("mouseover", (e) => lightPair(e.target));
  document.addEventListener("click", (e) => lightPair(e.target));
}

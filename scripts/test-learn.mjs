// Checks the Learn lessons: node scripts/test-learn.mjs [s3 ...]
// - every `run`, `predict` and Playground project file runs in the Playground interpreter and prints exactly `out`
// - every `fails` block is rejected (an error, not output)
// - predict options contain the right answer; quiz answers point at a real option
// With LEARN_DUMP=<dir>, also writes each sample as <id>.swift plus <id>.out (expected output) or <id>.fail,
// so the same programs can be compiled with real swiftc (see docs/ROADMAP.md).
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "learn-test-"));
const only = process.argv.slice(2);
const dump = process.env.LEARN_DUMP;
if (dump) mkdirSync(dump, { recursive: true });
const clean = (s) => s.replace(/^\n/, "").replace(/\s+$/, "");
let pass = 0, fail = 0;
const problems = [];
try {
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  mkdirSync(join(dir, "pg")); mkdirSync(join(dir, "learn"));
  for (const f of readdirSync(join(root, "web/studio/js/pg"))) cpSync(join(root, "web/studio/js/pg", f), join(dir, "pg", f));
  for (const f of readdirSync(join(root, "web/studio/js/learn"))) if (f.endsWith(".js")) cpSync(join(root, "web/studio/js/learn", f), join(dir, "learn", f));
  const { runSwift } = await import(pathToFileURL(join(dir, "pg/runtime.js")));
  const { SESSIONS } = await import(pathToFileURL(join(dir, "learn/course.js")));
  const { LABS } = await import(pathToFileURL(join(dir, "learn/labs.js")));
  const seenIds = new Set();
  const shape = (cond, msg) => { if (cond) pass++; else { fail++; problems.push(msg); } };
  // Lab units are checked like sessions: their projects and any blocks.
  const all = [...SESSIONS, ...LABS.map((u) => ({ ...u, sections: u.sections ?? [] }))];

  for (const s of all) {
    if (only.length && !only.includes(s.id)) continue;
    let n = 0;
    const check = (where, code, out, expectFail) => {
      const id = `${s.id}-${String(++n).padStart(2, "0")}`;
      const src = clean(code);
      const r = runSwift(src, { timeLimit: 4000 });
      const got = r.output.map((o) => o.text).join("").replace(/\n$/, "");
      if (expectFail) {
        if (r.error) pass++;
        else { fail++; problems.push(`${id} ${where}: expected an error, but it ran and printed:\n${got}`); }
      } else if (r.error) {
        fail++; problems.push(`${id} ${where}: ${r.error.kind} error line ${r.error.line}: ${r.error.message}\n${src.split("\n")[r.error.line - 1] ?? ""}`);
      } else if (got !== clean(out)) {
        fail++; problems.push(`${id} ${where}: output differs\n--- got:\n${got}\n--- expected:\n${clean(out)}`);
      } else pass++;
      if (dump) {
        writeFileSync(join(dump, id + ".swift"), src + "\n");
        writeFileSync(join(dump, id + (expectFail ? ".fail" : ".out")), expectFail ? "" : clean(out) + "\n");
        writeFileSync(join(dump, id + ".name"), `${s.id} ${where}`);
      }
    };
    for (const sec of s.sections) {
      for (const b of sec.blocks) {
        if (b.run != null) check(sec.id + " run", b.run, b.out ?? "", false);
        if (b.predict != null) {
          check(sec.id + " predict", b.predict, b.out, false);
          if (b.options && !b.options.includes(b.out)) { fail++; problems.push(`${s.id} ${sec.id}: predict options don't include the answer`); }
        }
        if (b.fails != null) check(sec.id + " fails", b.fails, "", true);
        if (b.bughunt != null) shape(Array.isArray(b.bugs) && b.bugs.length > 0 && b.bugs.every((x) => x.length === 3 && b.bughunt.includes(`[${x[0]}]`)),
          `${s.id} ${sec.id}: bughunt needs bugs [[label, what, fix]] and a // [label] marker in the code for each`);
        if (b.reveal != null) shape(typeof b.answer === "string" && b.answer.length > 0, `${s.id} ${sec.id}: reveal needs an answer`);
      }
    }
    for (const p of s.projects ?? []) {
      shape(!seenIds.has(p.id), `${s.id}: duplicate project id ${p.id}`); seenIds.add(p.id);
      shape(p.title && p.goal && Array.isArray(p.steps) && Array.isArray(p.tests) && Array.isArray(p.files), `${s.id} project ${p.id}: needs title, goal, steps, tests, files`);
      if (p.solution) shape(Array.isArray(p.solution) && p.solution.every((f) => f.name && f.code), `${s.id} project ${p.id}: solution must be [{ name, code }]`);
      if (p.why) shape(Array.isArray(p.why) && p.why.every((x) => x.length === 2), `${s.id} project ${p.id}: why must be [[q, a]]`);
      if (p.bugs) shape(p.bugs.every((x) => x.length === 3), `${s.id} project ${p.id}: bugs must be [[label, what, fix]]`);
      if (!p.playground) continue;
      for (const f of [...p.files, ...(p.solution ?? []).filter((f) => f.out != null)]) check(`project ${p.id}`, f.code, f.out ?? "", false);
    }
    for (const [i, q] of (s.quiz ?? []).entries()) {
      if (!(q.answer >= 0 && q.answer < q.options.length)) { fail++; problems.push(`${s.id} quiz ${i + 1}: bad answer index`); }
      if (new Set(q.options).size !== q.options.length) { fail++; problems.push(`${s.id} quiz ${i + 1}: duplicate options`); }
    }
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
for (const p of problems) console.log("FAIL " + p + "\n");
console.log(`${pass}/${pass + fail} lesson checks passed`);
process.exitCode = fail ? 1 : 0;

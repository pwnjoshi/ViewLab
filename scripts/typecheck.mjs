// Type-checks web/studio/js with TypeScript (JSDoc types, no build): npm run typecheck
// The app is plain JS, so some loose spots are known. Their per-file counts live in scripts/typecheck-baseline.json.
// The check fails if any file gets MORE errors than its baseline; fixing errors lowers the baseline
// (run with --update to rewrite it after you fix some).
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const basePath = join(root, "scripts", "typecheck-baseline.json");
let out = "";
try { out = execSync("npx tsc -p jsconfig.json", { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
catch (e) { out = (e.stdout ?? "") + (e.stderr ?? ""); }
const lines = out.split(/\r?\n/).filter((l) => /error TS\d+/.test(l));
const counts = {};
for (const l of lines) { const f = l.slice(0, l.indexOf("(")); counts[f] = (counts[f] ?? 0) + 1; }

if (process.argv.includes("--update") || !existsSync(basePath)) {
  writeFileSync(basePath, JSON.stringify(Object.fromEntries(Object.entries(counts).sort()), null, 2) + "\n");
  console.log(`baseline written: ${lines.length} known errors in ${Object.keys(counts).length} files`);
  process.exit(0);
}
const base = JSON.parse(readFileSync(basePath, "utf8"));
const worse = Object.entries(counts).filter(([f, n]) => n > (base[f] ?? 0));
const total = lines.length, baseTotal = Object.values(base).reduce((a, b) => a + b, 0);
if (worse.length) {
  for (const [f] of worse) for (const l of lines.filter((x) => x.startsWith(f))) console.log(l);
  console.log(`\nNew type errors in: ${worse.map(([f, n]) => `${f} (${n} > ${base[f] ?? 0})`).join(", ")}`);
  process.exit(1);
}
console.log(`typecheck ok: ${total} known errors (baseline ${baseTotal})${total < baseTotal ? ". Fewer than the baseline: run with --update" : ""}`);

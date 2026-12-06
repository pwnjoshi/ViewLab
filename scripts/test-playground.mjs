// Runs the Swift Playground interpreter tests: node scripts/test-playground.mjs
// The interpreter files are plain ES modules in web/ (no package.json "type"), so they're copied to a
// temp folder marked as ESM first.
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "pg-test-"));
try {
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  for (const f of readdirSync(join(root, "web/studio/js/pg"))) cpSync(join(root, "web/studio/js/pg", f), join(dir, f));
  for (const f of readdirSync(join(root, "scripts/playground-tests"))) cpSync(join(root, "scripts/playground-tests", f), join(dir, f));
  let failed = false;
  for (const t of ["exercises.mjs", "heldout.mjs"]) {
    try { process.stdout.write(execFileSync(process.execPath, [join(dir, t)], { encoding: "utf8" })); }
    catch (e) { process.stdout.write(e.stdout ?? ""); failed = true; }
  }
  void pathToFileURL;
  process.exitCode = failed ? 1 : 0;
} finally { rmSync(dir, { recursive: true, force: true }); }

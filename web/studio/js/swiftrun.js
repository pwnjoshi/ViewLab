// Runs Swift source in the Playground interpreter off the main thread and resolves with its result.
// One worker is shared; a run that takes too long is killed and the worker replaced.
const TIME_LIMIT = 4000;
let worker = null;
let seq = 0;
const pending = new Map();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./pg/worker.js", import.meta.url), { type: "module" });
  worker.onmessage = (e) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    clearTimeout(p.kill);
    p.resolve(e.data.result);
  };
  worker.onerror = (e) => { e.preventDefault?.(); failAll(); };
  return worker;
}
function failAll() {
  worker?.terminate(); worker = null;
  for (const [id, p] of pending) { clearTimeout(p.kill); pending.delete(id); p.fallback(); }
}
const stopped = (message) => ({ output: [], results: [], warnings: [], error: { message, line: 0, col: 0, kind: "runtime" }, ms: 0 });

export function runSwiftAsync(src) {
  return new Promise((resolve) => {
    const id = ++seq;
    const fallback = async () => {
      // no module workers (or the worker failed): run on this thread; the interpreter still stops itself
      const { runSwift } = await import("./pg/runtime.js");
      resolve(runSwift(src, { timeLimit: TIME_LIMIT }));
    };
    try {
      const w = getWorker();
      const kill = setTimeout(() => {
        pending.delete(id);
        worker?.terminate(); worker = null;
        // other runs queued on the killed worker: run them again on a fresh one
        for (const [pid, p] of [...pending]) { pending.delete(pid); clearTimeout(p.kill); runSwiftAsync(p.src).then(p.resolve); }
        resolve(stopped(`Stopped: it didn't finish in ${(TIME_LIMIT + 2000) / 1000} seconds`));
      }, TIME_LIMIT + 2000);
      pending.set(id, { resolve, fallback, kill, src });
      w.postMessage({ id, src, timeLimit: TIME_LIMIT });
    } catch { fallback(); }
  });
}

export const outputText = (r) => r.output.map((o) => o.text).join("").replace(/\n$/, "");
export function errorLine(r) {
  if (!r.error) return "";
  const where = r.error.line ? `Line ${r.error.line}: ` : "";
  const kind = r.error.kind === "compile" || r.error.kind === "syntax" ? "Compile error" : r.error.kind === "runtime" ? "Crash" : "Error";
  return `${kind}. ${where}${r.error.message}`;
}

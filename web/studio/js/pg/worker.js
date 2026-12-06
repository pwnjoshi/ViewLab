// Runs a playground off the main thread, so a slow or endless program can't freeze the editor.
import { runSwift } from "./runtime.js";

self.onmessage = (e) => {
  const { id, src, timeLimit } = e.data;
  let result;
  try { result = runSwift(src, { timeLimit }); }
  catch (err) { result = { output: [], results: [], warnings: [], error: { message: "Internal Playground error: " + (err?.message ?? err), line: 0, col: 0, kind: "internal" }, ms: 0 }; }
  self.postMessage({ id, result });
};

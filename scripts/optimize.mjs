// Shrinks web/dist/Demo.wasm with Binaryen's wasm-opt, then writes precompressed
// .br and .gz copies that web/serve.mjs sends to browsers that accept them.
//
// Usage: node scripts/optimize.mjs            (wasm-opt from $WASM_OPT, else web/node_modules/binaryen
//                                             (npm install in web/), else PATH)
//        WASM_OPT=F:\tools\binaryen-version_134.a\bin\wasm-opt.exe node scripts/optimize.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { brotliCompressSync, gzipSync, constants } from "node:zlib";
import { fileURLToPath } from "node:url";

const wasm = fileURLToPath(new URL("../web/dist/Demo.wasm", import.meta.url));
// The binaryen npm package ships wasm-opt as a Node script (Binaryen compiled to Wasm): slower than the
// native binary but needs no install beyond `npm install` in web/.
const localOpt = fileURLToPath(new URL("../web/node_modules/binaryen/bin/wasm-opt", import.meta.url));
const [cmd, pre] = process.env.WASM_OPT ? [process.env.WASM_OPT, []]
  : existsSync(localOpt) ? [process.execPath, [localOpt]] : ["wasm-opt", []];
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

if (!existsSync(wasm)) {
  console.error(`missing ${wasm}; run scripts/build.sh first`);
  process.exit(1);
}

const before = readFileSync(wasm).length;
const tmp = wasm + ".opt";
// Features match what the Swift Wasm SDK emits. -Oz = optimize hard for size.
execFileSync(cmd, [...pre,
  wasm, "-Oz", "--strip-debug", "--strip-producers",
  "--enable-bulk-memory", "--enable-sign-ext", "--enable-mutable-globals",
  "--enable-nontrapping-float-to-int",
  "-o", tmp,
], { stdio: "inherit" });
renameSync(tmp, wasm);

const bytes = readFileSync(wasm);
const br = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
const gz = gzipSync(bytes, { level: 9 });
writeFileSync(wasm + ".br", br);
writeFileSync(wasm + ".gz", gz);

console.log(`Demo.wasm  ${kb(before)} -> ${kb(bytes.length)} raw · ${kb(gz.length)} gzip · ${kb(br.length)} brotli`);

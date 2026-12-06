// Optional production build: `npm run package -- --vite` (or `npm run build` for just the bundle).
// Bundles and minifies the three app pages; the Swift → Wasm demo (demo.html) keeps its import map and is copied as is.
import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  root: "web",
  base: "./",
  publicDir: false,
  build: {
    outDir: resolve("build-vite"),
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      input: { index: resolve("web/index.html"), studio: resolve("web/studio.html"), run: resolve("web/run.html") },
    },
  },
  worker: { format: "es" },
});

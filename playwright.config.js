// Browser tests: npm run test:e2e (starts the dev server on port 8093, runs e2e/*.spec.js in Chromium).
import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:8093", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: /landing|learn/ },
  ],
  // E2E_ROOT=deploy tests the packaged build (node scripts/package.mjs [--vite]) instead of web/
  webServer: { command: `node web/serve.mjs 8093${process.env.E2E_ROOT ? " --root " + process.env.E2E_ROOT : ""}`, url: "http://localhost:8093/", reuseExistingServer: true, timeout: 30_000 },
});

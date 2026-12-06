// Runs the browser tests against a deployed site: LIVE_URL=https://… npx playwright test -c playwright.live.config.js
import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config.js";
export default defineConfig({
  ...base,
  webServer: undefined,
  use: { ...base.use, baseURL: process.env.LIVE_URL ?? "https://iosviewlab.netlify.app" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: /landing|learn/ },
  ],
});

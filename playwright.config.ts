import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testIgnore: '**/original-live.spec.ts',
  timeout: 60000,
  use: { baseURL: "http://127.0.0.1:3010", browserName: "chromium", launchOptions: { executablePath: existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe") ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined }, headless: true },
  webServer: { command: `npm run dev -- --host 127.0.0.1 --port 3010${process.env.PLAYWRIGHT_BYPASS_VITE_LOCK === 'true' ? ' --bypass-lock' : ''}`, url: "http://127.0.0.1:3010", reuseExistingServer: false, timeout: 120000, env: { BACKEND_URL: process.env.BACKEND_URL || "http://127.0.0.1:4011", VITE_DASHBOARD_DATA_MODE: process.env.PLAYWRIGHT_LIVE_DASHBOARD === 'true' ? 'api' : 'demo' } },
});

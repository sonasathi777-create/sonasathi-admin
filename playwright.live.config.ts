import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({ ...base, testIgnore: [], testMatch: '**/original-live.spec.ts', webServer: [
  { ...(base.webServer as object), command: `npm run dev -- --host 127.0.0.1 --port 3010${process.env.PLAYWRIGHT_BYPASS_VITE_LOCK === 'true' ? ' --bypass-lock' : ''}`, url: 'http://127.0.0.1:3010', reuseExistingServer: false, env: { BACKEND_URL: 'http://127.0.0.1:4011', VITE_DASHBOARD_DATA_MODE: 'api', VITE_CLERK_PUBLISHABLE_KEY: '' } },
  { command: 'npm run dev -- --host 127.0.0.1 --port 3011', cwd: '../frontend', url: 'http://127.0.0.1:3011', reuseExistingServer: false, timeout: 120000, env: { BACKEND_URL: 'http://127.0.0.1:4011', VITE_CLERK_PUBLISHABLE_KEY: '' } },
] });

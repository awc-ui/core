import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.AWC_OVERLAY_PREVIEW_PORT || 54841);
const baseURL = 'http://127.0.0.1:' + port;
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  workers: 1,
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
  webServer: {
    command: 'node server.mjs',
    cwd: fileURLToPath(new URL('.', import.meta.url)),
    url: baseURL,
    timeout: 10_000,
  },
});

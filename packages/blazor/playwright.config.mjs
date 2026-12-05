import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { hostedRunUrl, readPublishedLabDigests } from './scripts/qualification-report.mjs';

// Browser layer (AD-19, workstream c): Playwright Test against the Laboratory
// app, in Chromium, Firefox, and WebKit. The Laboratory `dev` script builds the
// Library script, stages Core, and serves the app; a running Laboratory is
// reused for local source runs. A published run must start its own process.
// The one origin of the Laboratory: AWC_BLAZOR_URL without trailing slashes. Its
// port goes to the Laboratory launcher (AWC_BLAZOR_PORT), so the server that
// starts is the one the tests wait for. The specs use baseURL and relative URLs.
const origin = (process.env.AWC_BLAZOR_URL || 'http://127.0.0.1:5189').replace(/\/+$/, '');
const url = new URL(origin);
const port = url.port || '80';
const run = hostedRunUrl();
const ci = Boolean(process.env.CI || run);
const published = process.env.AWC_BLAZOR_PUBLISHED_DIR && resolve(process.env.AWC_BLAZOR_PUBLISHED_DIR);
const partition = process.env.AWC_BLAZOR_BROWSER_PARTITION;
const identity = partition === 'identity';
const identitySpec = '**/identity.spec.mjs';
if (run && (url.origin !== origin || url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname))) {
  throw new Error('Hosted browser qualification must use the local packed laboratory HTTP origin.');
}
const awcQualification = run && {
  run,
  packageDigests: readPublishedLabDigests(published),
  profile: process.env.AWC_SELECT_FR57_SSR ? 'select-ssr' : 'browser',
};

export default defineConfig({
  testDir: 'tests/browser',
  testMatch: identity ? identitySpec : '*.spec.mjs',
  testIgnore: partition === 'regular' ? identitySpec : undefined,
  outputDir: 'test-results',
  timeout: 180_000,
  retries: 0,
  // The slow transport scenarios stay serial inside each project and file.
  // CI can exercise two independent slices of the matrix at once.
  workers: ci && !identity ? 2 : 1,
  fullyParallel: false,
  forbidOnly: ci,
  metadata: awcQualification ? { awcQualification } : undefined,
  // The JSON report feeds scripts/check-browser-results.mjs (test:browser).
  reporter: [['list'], ['json', { outputFile: 'test-results/report.json' }], ...(ci ? [['html', { open: 'never' }]] : [])],
  use: {
    baseURL: origin,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: published
      ? 'pnpm --filter @awc-ui/test-blazor exec node scripts/start.mjs'
      : 'pnpm --filter @awc-ui/test-blazor dev',
    ...(identity
      ? { wait: { stdout: new RegExp(String.raw`^\s*Now listening on: http://127\.0\.0\.1:${port}\s*$`, 'm') } }
      : { url: `${origin}/server` }),
    timeout: 600_000,
    reuseExistingServer: !identity && !ci && !published,
    env: {
      AWC_BLAZOR_PORT: port, ProbeCircuitRetentionMs: '5000',
      ...(published ? { AWC_BLAZOR_PUBLISHED_DIR: published } : {}),
    },
    stdout: 'pipe',
    stderr: 'pipe',
  },
});

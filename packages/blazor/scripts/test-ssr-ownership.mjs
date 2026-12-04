import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const result = spawnSync(process.execPath, [
  require.resolve('@playwright/test/cli'), 'test', 'md-select-ownership.spec.mjs',
  '--reporter', 'list,json', '--output', 'test-results/select-ssr',
], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, AWC_SELECT_FR57_SSR: '1', PLAYWRIGHT_JSON_OUTPUT_FILE: 'test-results/select-ssr-report.json' },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

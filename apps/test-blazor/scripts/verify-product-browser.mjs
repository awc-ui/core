import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const blazor = new URL('../../../packages/blazor/', import.meta.url);
const require = createRequire(new URL('package.json', blazor));
const modeTests = new Map([
  ['server', 'Regular server lab uses public binding'],
  ['wasm', 'Regular wasm lab uses public binding'],
  ['auto', 'Regular auto cold lab uses public binding'],
  ['auto-warm', 'Regular auto warm lab uses public binding'],
]);

const modes = (process.env.AWC_BLAZOR_MODES ?? [...modeTests.keys()].join(','))
  .split(',').map(mode => mode.trim());
for (const mode of modes) {
  if (!modeTests.has(mode)) throw new Error(`Unknown AWC_BLAZOR_MODES entry: ${mode}`);
}

const grep = [
  'Regular lab routes prerender',
  ...(modes.length === modeTests.size ? ['Regular lab navigation'] : []),
  ...modes.map(mode => modeTests.get(mode)),
].join('|');
const output = fileURLToPath(new URL('../test-results/', import.meta.url));
const result = spawnSync(process.execPath, [
  require.resolve('@playwright/test/cli'), 'test', 'laboratory.spec.mjs',
  '--project=chromium', '--grep', grep, '--output', output, '--reporter=list',
], { cwd: blazor, stdio: 'inherit' });

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

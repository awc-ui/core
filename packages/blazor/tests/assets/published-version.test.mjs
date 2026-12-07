import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const helper = new URL('../browser/expected-package-version.mjs', import.meta.url).href;

function readVersion(libraries) {
  const directory = mkdtempSync(join(tmpdir(), 'awc-published-version-'));
  try {
    // The host assembly filename remains unchanged when the NuGet ID changes.
    writeFileSync(join(directory, 'Awc.Blazor.Prototype.deps.json'), JSON.stringify({ libraries }));
    return spawnSync(process.execPath, ['--input-type=module', '-e',
      `import { expectedPackageVersion } from ${JSON.stringify(helper)}; process.stdout.write(expectedPackageVersion);`], {
      env: { ...process.env, AWC_BLAZOR_PUBLISHED_DIR: directory }, encoding: 'utf8', timeout: 10_000,
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test('packed browser tests resolve the new package ID independently of the host assembly name', () => {
  const result = readVersion({ 'AWCUI.Blazor/1.3.2': {}, 'AWCUI.Blazor.Ssr/1.3.2': {} });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '1.3.2');
});

test('packed browser tests reject retired, missing and ambiguous package versions', () => {
  for (const libraries of [
    { 'Awc.Blazor/1.3.2': {} },
    { 'AWCUI.Blazor.Ssr/1.3.2': {} },
    { 'AWCUI.Blazor/1.3.2': {}, 'AWCUI.Blazor/1.3.3': {} },
  ]) {
    const result = readVersion(libraries);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Expected one AWCUI\.Blazor dependency/);
  }
});

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { stageAssets } from '../scripts/stage-assets.mjs';

test('stages isolated Core fixtures without a second bridge or renderer', async (t) => {
  const destination = mkdtempSync(join(tmpdir(), 'awc-stage-'));
  t.after(() => rmSync(destination, { recursive: true, force: true }));
  const retired = ['bridge.mjs', 'asset-manifest.json', 'material-symbols-outlined.woff2'];
  for (const path of retired) writeFileSync(join(destination, path), 'stale fixture');
  await stageAssets({ destination });
  for (const path of ['esm/loader.js', 'tokens.css', 'tabs/adapter.mjs']) {
    assert.ok(existsSync(join(destination, path)), path);
  }
  for (const path of [...retired, 'bootstrap.mjs', 'spike']) {
    assert.equal(existsSync(join(destination, path)), false, path);
  }
});

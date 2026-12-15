import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { packedStarterHtml } from './lib/starter-html.mjs';

const read = file => readFileSync(new URL('../starters/html/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const range = JSON.parse(read('package.json')).dependencies['@awc-ui/core'];
const snapshot = '0.0.0-snapshot.20261214120000.ab12cde';

test('packed HTML serves all three assets for releases and workflow snapshots', () => {
  for (const version of [range.slice(1), range.slice(1) + '-beta.1', snapshot]) {
    const result = packedStarterHtml(html, range, version);
    assert.equal(result.match(/\/packed-core\//g)?.length, 3);
    assert(!result.includes('cdn.jsdelivr.net/npm/@awc-ui/core@'));
  }
});

test('snapshot builds still require a matching CDN version, loader and both stylesheets', () => {
  assert.throws(() => packedStarterHtml(html, '^1.3.2', snapshot));
  assert.throws(() => packedStarterHtml(html.replace(range.slice(1), '1.3.2'), range, snapshot));
  assert.throws(() => packedStarterHtml(html.replace('pre-upgrade.css', 'md3.css'), range, snapshot));
  for (const version of ['1.3.2', '0.0.0', '0.0.0-snapshot.invalid']) {
    assert.throws(() => packedStarterHtml(html, range, version));
  }
});

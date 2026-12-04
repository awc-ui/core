import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

// The Library and the Laboratory each pin an SDK; the Laboratory's `dev` builds
// with the Library's, so the two pins must not drift apart.
test('packages/blazor and apps/test-blazor pin the same SDK', () => {
  const library = read('../../global.json').sdk;
  const laboratory = read('../../../../apps/test-blazor/global.json').sdk;
  assert.ok(library.version);
  assert.deepEqual(laboratory, library);
});

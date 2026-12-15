import assert from 'node:assert/strict';
import test from 'node:test';
import { needsShadowRoots } from './dsd-protocol.mjs';

test('SSR expands AWC elements and skips unrelated HTML and Material Web elements', () => {
  assert.equal(needsShadowRoots('<main><awc-button>Save</awc-button></main>'), true);
  assert.equal(needsShadowRoots('<main><md-button>Save</md-button></main>'), false);
  assert.equal(needsShadowRoots('<main class="awc-button">Save</main>'), false);
});

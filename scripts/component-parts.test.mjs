import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dynamicComponentParts } from './component-parts.mjs';

test('publishes separately annotated tokens from a dynamic JSX part expression', () => {
  assert.deepEqual(dynamicComponentParts(`/**
   * @part line - Each text placeholder row.
   * @part line-last - Tapered last row.
   */
   <span part={last ? 'line line-last' : 'line'} />`), [
    { name: 'line', description: 'Each text placeholder row.' }, { name: 'line-last', description: 'Tapered last row.' },
  ]);
});
test('ignores undocumented dynamic values, non-rendered annotations, selector placeholders and ordinary prose', () => {
  assert.deepEqual(dynamicComponentParts('/**\n * @part invented - Not rendered.\n * @party invalid\n * prose is not a part\n */\n<div part="shape" /><span part={active ? "active" : "rest"} />\nquerySelector(`[part="${part}"]`)'), []);
});

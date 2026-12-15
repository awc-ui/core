import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shadowStyleOptimizer } from '../shadow-style-optimizer.ts';

test('Button optimization renames only declared private CSS properties and their complete references', () => {
  const css = [
    ':host { --_shade: red; color: var(--md-button-label-color, var(--_shade));',
    'background: var(--_shade_old, blue); content: "var(--_shade)"; }',
    '[data-value="var(--_shade)"] { --_shade: #123456; color: var(--_shade); }',
  ].join('\n');
  const optimized = shadowStyleOptimizer.transform(css, 'src/components/awc-button/awc-button.css');
  assert.match(optimized, /(--_z\w+):red;[^}]+var\(--md-button-label-color,var\(\1\)\)/);
  assert.match(optimized, /var\(--_shade_old,/);
  assert.match(optimized, /content:"var\(--_shade\)"/);
  assert.match(optimized, /\[data-value="var\(--_shade\)"\]/);
  assert.match(optimized, /--_z\w+:#123456/);
  assert.doesNotMatch(optimized, /--_shade:/);
});

test('Unrelated shadow styles skip the optimizer', () => {
  assert.equal(shadowStyleOptimizer.transform(':host { opacity: 0; }', 'awc-select.css'), null);
});

test('Registered and animated custom properties retain their names and reserve their aliases', () => {
  const css = [
    '@property --_za { syntax: "<color>"; inherits: false; initial-value: red; }',
    ':host { --_shade: blue; --_background: red; color: var(--_shade);',
    'background: var(--_background); transition-property: --_shade; }',
  ].join('\n');
  const optimized = shadowStyleOptimizer.transform(css, 'awc-button.css');
  assert.match(optimized, /@property --_za/);
  assert.match(optimized, /transition-property:--_shade/);
  assert.match(optimized, /color:var\(--_shade\)/);
  assert.match(optimized, /background:var\(--_zb\)/);
  assert.doesNotMatch(optimized, /--_za:/);
});

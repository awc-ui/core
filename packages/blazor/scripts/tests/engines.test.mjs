import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engines, engineTags, notDeclaredReason, scenario, validateEngines } from '../../tests/browser/scenario.mjs';

test('a valid declaration is accepted and tagged per engine', () => {
  assert.deepEqual(validateEngines('s', ['chromium', 'firefox', 'webkit']), engines);
  assert.deepEqual(engineTags(['firefox']), ['@firefox']);
  assert.equal(notDeclaredReason('webkit'), 'not declared for webkit');
});

test('an empty or non-list declaration names the scenario', () => {
  for (const declared of [[], undefined, 'chromium']) {
    assert.throws(() => validateEngines('my scenario', declared), /scenario "my scenario": declare at least one engine/);
  }
  assert.throws(() => scenario('my scenario', [], async () => {}), /my scenario/);
});

test('an unknown or duplicate engine names the scenario', () => {
  assert.throws(() => validateEngines('my scenario', ['chromium', 'edge']), /scenario "my scenario": unknown engine edge/);
  assert.throws(() => validateEngines('my scenario', ['webkit', 'webkit']), /scenario "my scenario": duplicate engine/);
});

test('an omitted engine needs the observed failure and the owner story', () => {
  const two = ['chromium', 'firefox'];
  assert.throws(() => validateEngines('s', two), /webkit is not declared and needs omitted\.webkit = \{ failure, story \}/);
  assert.throws(() => validateEngines('s', two, { webkit: { failure: 'x' } }), /webkit is not declared/);
  assert.throws(() => validateEngines('s', two, { webkit: { failure: ' ', story: '4.13' } }), /webkit is not declared/);
  const omitted = { webkit: { failure: 'focus is lost on adoption', story: '4.13' } };
  assert.deepEqual(validateEngines('s', two, omitted), two);
  assert.equal(notDeclaredReason('webkit', omitted), 'not declared for webkit: focus is lost on adoption (owner Story 4.13)');
  assert.throws(() => validateEngines('s', engines, { webkit: omitted.webkit }), /both declared and omitted/);
  assert.throws(() => validateEngines('s', two, { ...omitted, edge: omitted.webkit }), /unknown engine edge/);
});

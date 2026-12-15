import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { loadModules } from './support/bundle.mjs';

const { mountTextFieldPlaceholder, revealTextField, hasRenderedTextFieldSnapshot, waitForReadoutHandoff } = await loadModules(['./client/src/browser-placeholder.ts']);
const pending = 'data-awc-browser-pending';

test('a locally mounted readout uses text nodes and preserves unrelated slots at handoff', () => {
  const dom = new JSDOM('<awc-text-field><span slot="leading-icon">person</span></awc-text-field>');
  try {
    const host = dom.window.document.querySelector('awc-text-field');
    const icon = host.firstElementChild;
    const value = '<input autofocus> & Ada';
    mountTextFieldPlaceholder(host, new Map([
      ['label', 'Name & contact'], ['variant', 'outlined'], ['density', -2],
      ['supportingText', 'Hint <details>'], ['maxLength', 128],
    ]), value);
    const readout = host.querySelector('[slot="awc-browser-placeholder"]');
    assert.ok(host.hasAttribute(pending));
    assert.equal(readout.getAttribute('aria-busy'), 'true');
    assert.equal(readout.dataset.awcPlaceholderVariant, 'outlined');
    assert.equal(readout.dataset.awcPlaceholderDensity, '-2');
    assert.equal(readout.querySelector('[data-awc-placeholder-label]').textContent, 'Name & contact');
    assert.equal(readout.querySelector('[data-awc-placeholder-value]').textContent, value);
    assert.equal(readout.querySelector('[data-awc-placeholder-support]').textContent, `Hint <details>${value.length}/128`);
    assert.equal(readout.querySelector('input, textarea, button, [contenteditable], [tabindex], [style]'), null);

    revealTextField(host);
    assert.equal(host.hasAttribute(pending), false);
    assert.equal(host.querySelector('[slot="awc-browser-placeholder"]'), null);
    assert.equal(host.firstElementChild, icon);
  } finally {
    dom.window.close();
  }
});

test('empty readouts float their label for a placeholder or an explicitly focused appearance', () => {
  const dom = new JSDOM('<main></main>');
  try {
    const document = dom.window.document;
    const cases = [
      { value: null, hint: '', focused: false, floating: false, expected: '' },
      { value: '', hint: 'e.g. <Ada>', focused: false, floating: true, expected: 'e.g. <Ada>' },
      { value: '', hint: '', focused: true, floating: true, expected: '' },
      { value: 'Ada', hint: 'e.g. <Ada>', focused: false, floating: true, expected: 'Ada' },
    ];
    for (const { value, hint, focused, floating, expected } of cases) {
      const host = document.createElement('awc-text-field');
      document.querySelector('main').append(host);
      mountTextFieldPlaceholder(host, new Map([
        ['label', 'Name'], ['placeholder', hint], ['appearFocused', focused], ['maxLength', 75],
      ]), value);
      const readout = host.querySelector('[slot="awc-browser-placeholder"]');
      assert.equal(readout.hasAttribute('data-awc-placeholder-floating'), floating);
      assert.equal(readout.querySelector('[data-awc-placeholder-label]').textContent, 'Name');
      assert.equal(readout.querySelector('[data-awc-placeholder-value]').textContent, expected);
      assert.equal(readout.querySelector('[data-awc-placeholder-value]').childElementCount, 0);
      assert.equal(readout.querySelector('[data-awc-placeholder-support]').textContent, `${(value ?? '').length}/75`);
    }
  } finally {
    dom.window.close();
  }
});

test('password drafts stay out of the readout text, markup and character count', () => {
  const dom = new JSDOM('<awc-text-field></awc-text-field>');
  try {
    const host = dom.window.document.querySelector('awc-text-field');
    const secret = 'do not put this in DOM';
    mountTextFieldPlaceholder(host, new Map([['type', 'PASSWORD'], ['maxLength', 75], ['placeholder', 'Enter password']]), secret);
    assert.ok(!host.outerHTML.includes(secret));
    assert.ok(host.querySelector('[slot="awc-browser-placeholder"]').hasAttribute('data-awc-placeholder-floating'));
    assert.equal(host.querySelector('[data-awc-placeholder-value]').textContent, '');
    assert.equal(host.querySelector('[data-awc-placeholder-support]').textContent, '0/75');
  } finally {
    dom.window.close();
  }
});

test('handoff waits for rendered label and native value while allowing native value normalization', () => {
  const dom = new JSDOM('<awc-text-field></awc-text-field>');
  try {
    const host = dom.window.document.querySelector('awc-text-field');
    const root = host.attachShadow({ mode: 'open' });
    assert.equal(hasRenderedTextFieldSnapshot(host, 'Name', 'Ada'), false);
    root.innerHTML = '<label part="label">Old</label><input value="Ada">';
    assert.equal(hasRenderedTextFieldSnapshot(host, 'Name', 'Ada'), false);
    root.querySelector('label').textContent = 'Name';
    assert.equal(hasRenderedTextFieldSnapshot(host, 'Name', 'Grace'), false);
    assert.equal(hasRenderedTextFieldSnapshot(host, 'Name', 'Ada'), true);
    root.querySelector('input').type = 'number';
    assert.equal(hasRenderedTextFieldSnapshot(host, 'Name', 'not a number'), true);
  } finally {
    dom.window.close();
  }
});

test('handoff normalizes a range value with the live constraints on a detached input', t => {
  const dom = new JSDOM('<awc-text-field></awc-text-field>');
  try {
    const document = dom.window.document;
    const host = document.querySelector('awc-text-field');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<input type="range" min="100" max="200" step="5">';
    const input = root.querySelector('input');
    input.value = '';
    assert.equal(input.value, '150');

    const create = document.createElement.bind(document);
    let probe;
    t.mock.method(document, 'createElement', name => {
      probe = create(name);
      return probe;
    });
    assert.equal(hasRenderedTextFieldSnapshot(host, '', ''), true);
    assert.notEqual(probe, input);
    assert.equal(probe.isConnected, false);
    assert.deepEqual([probe.min, probe.max, probe.step], ['100', '200', '5']);
    assert.equal(hasRenderedTextFieldSnapshot(host, '', '175'), false);
    assert.equal(input.value, '150');
  } finally {
    dom.window.close();
  }
});

test('snapshot handoff observes a real DOM change and rejects a missing snapshot at its ceiling', async () => {
  const dom = new JSDOM('<awc-text-field></awc-text-field>', { pretendToBeVisual: true });
  try {
    const host = dom.window.document.querySelector('awc-text-field');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<input value="old">';
    const signal = new AbortController().signal;
    const ready = () => hasRenderedTextFieldSnapshot(host, '', 'new');
    const pending = waitForReadoutHandoff(dom.window, signal, 1000, ready);
    root.querySelector('input').value = 'new';
    await pending;
    await assert.rejects(waitForReadoutHandoff(dom.window, signal, 20, () => false), /did not render/);
  } finally {
    dom.window.close();
  }
});

test('reentrant cancellation during a readiness check does not leave a scheduled frame', async () => {
  const dom = new JSDOM('<awc-text-field></awc-text-field>', { pretendToBeVisual: true });
  try {
    const host = dom.window.document.querySelector('awc-text-field');
    const cancellation = new AbortController();
    const reason = new Error('disposed during the check');
    let scheduled = 0;
    dom.window.requestAnimationFrame = () => ++scheduled;
    await assert.rejects(waitForReadoutHandoff(dom.window, cancellation.signal, 1000, () => {
      cancellation.abort(reason);
      return false;
    }), reason);
    assert.equal(scheduled, 0);
  } finally {
    dom.window.close();
  }
});

test('a semantic handoff finishes when browser animation frames are suspended', async () => {
  const { window } = new JSDOM('<awc-checkbox></awc-checkbox>', { pretendToBeVisual: true });
  try {
    const host = window.document.querySelector('awc-checkbox');
    const released = [];
    window.requestAnimationFrame = () => 42;
    window.cancelAnimationFrame = frame => released.push(frame);
    const pending = waitForReadoutHandoff(window, new AbortController().signal, 50,
      () => host.getAttribute('role') === 'checkbox', [host]);
    host.setAttribute('role', 'checkbox');
    await pending;
    assert.deepEqual(released, [42]);
  } finally {
    window.close();
  }
});

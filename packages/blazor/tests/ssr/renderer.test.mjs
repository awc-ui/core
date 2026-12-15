import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFragment } from 'parse5';
import { renderControl, validateRequest } from '../../src/Awc.Blazor.Ssr/node/renderer.mjs';

test('all three controls include real server-rendered shadow content and initial state', async () => {
  for (const [kind, props, expected] of [
    ['text', { id: 'ssr-text', label: 'Name', value: 'Ada & "Lin"' }, 'value="Ada &amp; &quot;Lin&quot;"'],
    ['checkbox', { id: 'ssr-checkbox', checked: true, label: 'Enabled' }, 'checked'],
    ['select', { id: 'ssr-select', label: 'Size', value: 'large', options: [{ value: 'large', label: 'Large' }] }, 'Large'],
  ]) {
    const { html } = await renderControl({ kind, props });
    assert.match(html, /<template shadowrootmode="open"[ >]/);
    assert.match(html, /s-id="\d+"/);
    assert.ok(html.includes(expected), `${kind} initial state missing`);
    assert.match(html, /<style[ >]/);
  }
});

// F04: awc-checkbox has no label property; the visible label names the
// role="checkbox" host through aria-labelledby, serialized as an attribute.
test('checkbox host references its visible label through aria-labelledby', async () => {
  const { html } = await renderControl({
    kind: 'checkbox', props: { id: 'notify', ariaLabelledby: 'notify-label', checked: false },
  });
  const host = parseFragment(html).childNodes.find(node => node.tagName === 'awc-checkbox');
  assert.ok(host, 'awc-checkbox host missing');
  assert.deepEqual(host.attrs.find(attribute => attribute.name === 'aria-labelledby'),
    { name: 'aria-labelledby', value: 'notify-label' });
  assert.throws(() => validateRequest({ kind: 'checkbox', props: { ariaLabelledby: 'x" onfocus="bad' } }), TypeError);
});

test('only typed control data can enter the renderer', () => {
  for (const input of [
    { kind: 'script', props: {} },
    { kind: 'text', props: { onclick: 'alert(1)' } },
    { kind: 'text', props: { value: {} } },
    { kind: 'checkbox', props: { checked: 'false' } },
    { kind: 'text', props: { id: 'x" onfocus="bad' } },
    { kind: 'select', props: { options: [{ value: 'x', label: 'X', html: '<script>' }] } },
  ]) assert.throws(() => validateRequest(input), TypeError);
});

test('hostile strings remain data in SSR output', async () => {
  const { html } = await renderControl({ kind: 'text', props: { label: '<script>alert(1)</script>', value: '"><img src=x onerror=alert(1)>' } });
  const walk = node => {
    assert.ok(!['script', 'img'].includes(node.tagName));
    assert.ok(!node.attrs?.some(attribute => attribute.name.startsWith('on')));
    for (const child of node.childNodes ?? []) walk(child);
    if (node.content) walk(node.content);
  };
  walk(parseFragment(html));
  assert.ok(html.includes('&lt;script'));
});

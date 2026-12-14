import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFragment } from 'parse5';
import { renderControl } from '../../src/Awc.Blazor.Ssr/node/renderer.mjs';
import { validateCatalogRequest } from '../../src/Awc.Blazor.Ssr/node/catalog-renderer.mjs';

const request = (tag, value, children = [], properties = {}) => ({
  kind: 'catalog', props: { tag, snapshot: { presentation: { properties }, value, children } },
});
const option = (value, disabled = false) => ({ key: value, data: { value, label: `Option ${JSON.stringify(value)}`, icon: '', iconColor: '', supportingText: '', disabled } });
const fixtures = {
  'awc-multi-select': key => request('awc-multi-select', [key], [option(key)]),
  'awc-accordion': key => request('awc-accordion', [key], [{ key, data: { headline: 'Item', headlineText: null, contentText: null, supportingText: '', icon: '', disabled: false, contentMaxHeight: '', density: 0 } }]),
  'awc-stepper': key => request('awc-stepper', key, [{ key, data: { label: 'Step', description: '', contentText: null, completed: false, error: false, errorText: '', disabled: false, optional: false, editable: false, icon: '', completedIcon: 'check', errorIcon: 'priority_high', accessibleName: null, hideActions: false, density: 0 } }]),
  'awc-segmented-button-set': key => request('awc-segmented-button-set', [key], [{ key, data: { label: 'Segment', ariaLabel: null, icon: '', disabled: false, softDisabled: false, noCheckmark: false, ripple: true, density: 0 } }]),
  'awc-list': key => request('awc-list', null, [{ key, data: { type: 'text', headline: 'Row', overline: '', 'supporting-text': '', 'trailing-supporting-text': '', 'leading-icon': '', 'trailing-icon': '', href: '', target: '', disabled: false, 'soft-disabled': false, lines: 1, density: 0 } }]),
  'awc-breadcrumbs': key => request('awc-breadcrumbs', null, [{ key, data: { label: 'Crumb', href: '', target: '', rel: '', icon: '', disabled: false, density: 0, disableEnhancedNavigation: false } }]),
  'awc-transfer-list': key => request('awc-transfer-list', [key], [], { items: JSON.stringify([{ value: key, label: 'Item' }]) }),
};
const elements = root => [root, ...(root.childNodes ?? []).flatMap(elements), ...(root.content ? elements(root.content) : [])];
const attr = (node, name) => node.attrs?.find(attribute => attribute.name === name)?.value;

for (const [tag, fixture] of Object.entries(fixtures)) {
  test(`${tag} retains nonempty opaque whitespace keys through Core SSR`, async () => {
    for (const key of [' ', '\r\n\t']) {
      const input = fixture(key);
      assert.ok(validateCatalogRequest(input), 'valid nonempty key');
      const { html } = await renderControl(input);
      const nodes = elements(parseFragment(html));
      const host = nodes.find(node => node.tagName === tag);
      assert.ok(host.childNodes.some(node => node.tagName === 'template' && attr(node, 'shadowrootmode') === 'open'));
      const props = JSON.parse(attr(host, 'data-awc-catalog-props'));
      if (tag === 'awc-transfer-list') assert.equal(props.items[0].value, key);
      else assert.ok(nodes.some(node => attr(node, 'data-awc-child-key') === key), 'key survives HTML parsing unchanged');
      if (input.props.snapshot.value !== null) assert.deepEqual(props[tag === 'awc-stepper' ? 'activeKey' : 'value'], input.props.snapshot.value);
    }
  });

  test(`${tag} still rejects empty duplicate malformed and oversized opaque keys`, () => {
    for (const key of ['', '\0', '\ud800', 'x'.repeat(8193)]) assert.equal(validateCatalogRequest(fixture(key)), null);
    const duplicate = fixture(' ');
    if (tag === 'awc-transfer-list') {
      const items = JSON.parse(duplicate.props.snapshot.presentation.properties.items);
      duplicate.props.snapshot.presentation.properties.items = JSON.stringify([...items, ...items]);
    } else duplicate.props.snapshot.children.push(structuredClone(duplicate.props.snapshot.children[0]));
    assert.equal(validateCatalogRequest(duplicate), null);
  });
}

test('MultiSelect filters only the Core selection by exact available keys in authored order', async () => {
  const children = [option('one'), option('disabled', true), option(' one ')];
  for (const [desired, expected] of [
    [['missing'], []],
    [['missing', 'disabled', ' one ', 'one', 'other'], ['disabled', ' one ', 'one']],
    [[], []],
  ]) {
    const input = request('awc-multi-select', desired, children);
    const before = JSON.stringify(input);
    const tree = validateCatalogRequest(input);
    assert.ok(tree);
    assert.deepEqual(tree.props.value, expected);
    assert.notEqual(tree.props.value, desired, 'Core projection does not alias authoritative selection');
    const { html } = await renderControl(input);
    const host = elements(parseFragment(html)).find(node => node.tagName === 'awc-multi-select');
    assert.deepEqual(JSON.parse(attr(host, 'data-awc-catalog-props')).value, expected);
    assert.equal(JSON.stringify(input), before, 'authored value and snapshot remain unchanged');
    assert.deepEqual(tree.children.map(node => node.props.value), ['one', 'disabled', ' one ']);
    assert.equal(tree.children[1].props.disabled, true);
  }
});

// These managed families deliberately require nonblank rather than opaque keys.
for (const [tag, value, data] of [
  ['awc-menu', null, { tag: 'awc-menu-item', attributes: { headline: 'Item' }, children: [] }],
  ['awc-fab-menu', null, { label: 'Action', icon: 'add', density: 0, disabled: false, softDisabled: false }],
  ['awc-tabs', 0, { label: 'Tab', icon: '', panelText: 'Panel', panelSizing: 'stable', disabled: false, inlineIcon: false, density: 0 }],
  ['awc-navigation-bar', null, { id: null, label: 'Tab', icon: '', activeIcon: '', badgeValue: '', href: '', target: '', badge: false, disabled: false, softDisabled: false, badgeMax: 99, density: 0, labelBehavior: null, disableEnhancedNavigation: false }],
]) test(`${tag} retains its stricter managed nonblank key requirement`, () => {
  assert.ok(validateCatalogRequest(request(tag, value, [{ key: 'valid', data }])));
  for (const key of [' ', '\r\n\t']) assert.equal(validateCatalogRequest(request(tag, value, [{ key, data }])), null);
});

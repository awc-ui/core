import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { parseFragment } from 'parse5';
import { renderControl } from '../../src/Awc.Blazor.Ssr/node/renderer.mjs';
import { validateCatalogRequest } from '../../src/Awc.Blazor.Ssr/node/catalog-renderer.mjs';
import { loadModules } from '../client/support/bundle.mjs';

const { navigationRouteIndex } = await loadModules(['./client/src/navigation-bar-library.ts']);
const catalog = (tag, properties = {}, children = []) => ({ kind: 'catalog', props: { tag, snapshot: { presentation: { properties }, value: null, children } } });
const attr = (node, name) => node.attrs?.find(attribute => attribute.name === name)?.value;
const elements = root => [root, ...(root.childNodes ?? []).flatMap(elements), ...(root.content ? elements(root.content) : [])];
const find = (root, tag) => elements(root).find(node => node.tagName === tag);
const instance = 'a'.repeat(32);
const radio = (key, selected) => ({ kind: 'catalog', props: { tag: 'awc-radio', snapshot: {
  presentation: { name: 'choice', selected }, value: null,
  children: [{ key, data: { instance, name: '', value: 'wire value differs from key', density: 0, required: false, disabled: false, softDisabled: false, valueMissingLabel: 'Required', attributes: { 'aria-label': 'Choice' } } }],
} } });

for (const selected of ['one', 'two\r\n"<&', null, 'unmatched']) test(`grouped radio SSR keeps opaque keys and exact selection ${JSON.stringify(selected)}`, async () => {
  for (const key of ['one', 'two\r\n"<&']) {
    const host = find(parseFragment((await renderControl(radio(key, selected))).html), 'awc-radio');
    assert.ok(host.childNodes.some(node => node.tagName === 'template'));
    assert.equal(attr(host, 'data-awc-child-key'), key);
    assert.equal(JSON.parse(attr(host, 'data-awc-catalog-props')).checked, selected === key);
    assert.equal(attr(host, 'aria-checked'), String(selected === key));
    assert.equal(attr(find(host, 'input'), 'checked') !== undefined, selected === key);
    assert.equal(JSON.parse(attr(host, 'data-awc-catalog-props')).value, 'wire value differs from key');
    assert.equal(attr(host, 'name'), 'choice'); // Group name overrides the member's default empty name.
  }
});

test('actual standalone radio registration includes its generated member name', async () => {
  const request = radio('radio', 'radio');
  request.props.snapshot.presentation.name = 'receipt';
  request.props.snapshot.children[0].data.name = 'receipt';
  request.props.snapshot.children[0].data.value = '';
  const host = find(parseFragment((await renderControl(request)).html), 'awc-radio');
  assert.ok(host.childNodes.some(node => node.tagName === 'template'));
  assert.equal(attr(host, 'name'), 'receipt');
  assert.equal(attr(host, 'aria-checked'), 'true');
  assert.equal(attr(find(host, 'input'), 'value'), '');
});

test('radio registration rejects invalid keys, instances, and reserved consumer carriers', () => {
  for (const key of ['', '  ', 3, 'x'.repeat(8193)]) assert.equal(validateCatalogRequest(radio(key, null)), null);
  for (const selected of ['', '  ', 3, {}]) assert.equal(validateCatalogRequest(radio('one', selected)), null);
  for (const name of [null, 3, {}]) {
    const request = radio('one', null);
    request.props.snapshot.children[0].data.name = name;
    assert.equal(validateCatalogRequest(request), null);
  }
  const request = radio('one', null);
  request.props.snapshot.children[0].data.attributes['data-awc-child-key'] = 'forged';
  assert.equal(validateCatalogRequest(request), null);
  delete request.props.snapshot.children[0].data.attributes['data-awc-child-key'];
  request.props.snapshot.children[0].data.instance = 'invalid';
  assert.equal(validateCatalogRequest(request), null);
});

const tab = (href, changes = {}) => ({ instance, id: null, label: href || 'Action', icon: '', activeIcon: '', badgeValue: '', href, target: '', badge: false, disabled: false, softDisabled: false, badgeMax: 99, density: 0, labelBehavior: null, disableEnhancedNavigation: false, ...changes });
const routes = [
  ['second route', 'https://example.test/reports', 'https://example.test/', [tab('/home'), tab('/reports')], 0, 1],
  ['no match or prefix match', 'https://example.test/reports/archive', 'https://example.test/', [tab('/home'), tab('/reports')], 0, -1],
  ['relative base', 'https://example.test/app/reports', 'https://example.test/app/', [tab('home'), tab('reports')], 0, 1],
  ['query and fragment specificity', 'https://example.test/app/reports?view=new#last', 'https://example.test/app/', [tab('reports'), tab('reports?view=new'), tab('reports?view=new#last')], 0, 2],
  ['unavailable candidates', 'https://example.test/reports?view=new#last', 'https://example.test/', [tab('/reports'), tab('/reports?view=new', { disabled: true }), tab('/reports?view=new#last', { softDisabled: true })], 0, 0],
  ['all matches unavailable', 'https://example.test/reports', 'https://example.test/', [tab('/reports', { disabled: true }), tab('/reports', { softDisabled: true })], 0, -1],
  ['query fragment mismatch', 'https://example.test/reports?view=old#first', 'https://example.test/', [tab('/reports?view=new'), tab('/reports#last')], 0, -1],
  ['equal matches retain initial index', 'https://example.test/reports', 'https://example.test/', [tab('/reports'), tab('/reports')], 1, 1],
  ['trailing slash exactness', 'https://example.test/reports///', 'https://example.test/', [tab('/report'), tab('/reports/')], 0, 1],
  ['foreign and credentialed links', 'https://example.test/reports', 'https://example.test/', [tab('https://other.test/reports'), tab('https://user:pass@example.test/reports'), tab('/reports')], 0, 2],
  ['href-less explicit selection', 'https://example.test/reports', 'https://example.test/', [tab(''), tab('')], 1, 1],
];
for (const [name, currentUri, baseUri, tabs, activeIndex, expected] of routes) test(`navigation SSR agrees with the actual browser matcher: ${name}`, async () => {
  const request = catalog('awc-navigation-bar', { activeIndex }, tabs.map((data, index) => ({ key: String(index), data })));
  request.props.snapshot.presentation.navigation = { currentUri, baseUri };
  request.props.snapshot.presentation.attributes = { 'data-awc-navigation-location': 'https://evil.test/', 'data-awc-catalog-props': '{"activeIndex":88}' };
  const tree = validateCatalogRequest(request);
  assert.ok(tree);
  assert.equal(tree.props.activeIndex, expected);
  const { window } = new JSDOM('<awc-navigation-bar></awc-navigation-bar>', { url: currentUri });
  try {
    const base = window.document.createElement('base'); base.href = baseUri; window.document.head.append(base);
    const host = window.document.querySelector('awc-navigation-bar');
    for (const [index, data] of tabs.entries()) {
      const node = window.document.createElement('awc-navigation-tab');
      node.setAttribute('href', data.href);
      if (data.disabled) node.setAttribute('disabled', '');
      if (data.softDisabled) node.setAttribute('soft-disabled', '');
      if (index === activeIndex) node.setAttribute('active', '');
      host.append(node);
    }
    assert.equal(navigationRouteIndex(host, window.URL) ?? activeIndex, tree.props.activeIndex);
  } finally { window.close(); }
  const host = find(parseFragment((await renderControl(request)).html), 'awc-navigation-bar');
  const projected = host.childNodes.filter(node => node.tagName === 'awc-navigation-tab');
  assert.equal(projected.findIndex(node => attr(node, 'active') !== undefined), expected);
  assert.equal(attr(host, 'data-awc-navigation-location'), undefined);
  for (const [index, node] of projected.entries()) {
    const anchor = find(node, 'a');
    if (anchor) assert.equal(attr(anchor, 'aria-current'), index === expected ? 'page' : undefined);
  }
});

test('navigation context is a closed wrapper-only field and required for linked SSR', () => {
  const request = catalog('awc-navigation-bar', {}, [{ key: 'one', data: tab('/home') }]);
  assert.equal(validateCatalogRequest(request), null);
  for (const navigation of [null, {}, { currentUri: '/home', baseUri: 'https://example.test/' }, { currentUri: 'https://example.test/', baseUri: 'javascript:bad' }, { currentUri: 'https://example.test/', baseUri: 'https://example.test/', activeIndex: 1 }]) {
    request.props.snapshot.presentation.navigation = navigation;
    assert.equal(validateCatalogRequest(request), null);
  }
  const other = catalog('awc-card');
  other.props.snapshot.presentation.navigation = { currentUri: 'https://example.test/', baseUri: 'https://example.test/' };
  assert.equal(validateCatalogRequest(other), null);
});

test('stepper projects only its fixed direct content carrier and retains author state', async () => {
  const data = { label: 'One', description: '', contentText: 'Step <content>', completed: true, error: true, errorText: 'Error', disabled: false, optional: false, editable: false, icon: '', completedIcon: 'check', errorIcon: 'error', accessibleName: null, hideActions: false, density: 0 };
  for (const contentText of [data.contentText, null, '', '  ']) {
    const request = catalog('awc-stepper', {}, [{ key: 'one', data: { ...data, contentText } }]);
    request.props.snapshot.value = 'one';
    request.props.snapshot.presentation.attributes = { 'data-awc-stepper-panel': 'forged' };
    const host = find(parseFragment((await renderControl(request)).html), 'awc-stepper');
    const step = find(host, 'awc-step');
    const panels = step.childNodes.filter(node => attr(node, 'data-awc-stepper-panel') !== undefined);
    assert.equal(panels.length, contentText?.trim() ? 1 : 0);
    if (panels.length) { assert.equal(panels[0].tagName, 'div'); assert.equal(attr(panels[0], 'data-awc-stepper-panel'), ''); }
    assert.equal(attr(host, 'data-awc-stepper-panel'), undefined);
    const props = JSON.parse(attr(step, 'data-awc-catalog-props'));
    assert.equal(props.completed, true); assert.equal(props.error, true);
  }
});

test('Search uses only the fixed docked/bar adapter projection before hydration', async () => {
  const request = catalog('awc-search', { placeholder: 'Find a book' });
  request.props.snapshot.value = 'book';
  request.props.snapshot.presentation.attributes = { layout: 'full-screen', trigger: 'icon', 'trigger-for': 'elsewhere', 'voice-search': '' };
  const host = find(parseFragment((await renderControl(request)).html), 'awc-search');
  assert.equal(attr(host, 'layout'), 'docked');
  assert.equal(attr(host, 'trigger'), 'bar');
  const props = JSON.parse(attr(host, 'data-awc-catalog-props'));
  assert.equal(props.layout, 'docked'); assert.equal(props.trigger, 'bar');
  assert.equal(props.triggerFor, ''); assert.equal(props.voiceSearch, false);
  assert.equal(Object.hasOwn(props, 'triggerElement'), false);
  const input = elements(host).find(node => node.tagName === 'input' && attr(node, 'part') === 'input');
  assert.ok(input); assert.equal(attr(input, 'type'), 'search'); assert.equal(attr(input, 'value'), 'book');
  for (const [name, value] of Object.entries({ layout: 'docked', trigger: 'bar', triggerFor: '', voiceSearch: false, triggerElement: null })) {
    const invalid = structuredClone(request); invalid.props.snapshot.presentation.properties[name] = value;
    assert.equal(validateCatalogRequest(invalid), null, name);
  }
});

test('MultiSelect fixes virtualization to the browser adapter policy', async () => {
  const request = catalog('awc-multi-select'); request.props.snapshot.value = [];
  request.props.snapshot.presentation.attributes = { virtualize: 'always' };
  const host = find(parseFragment((await renderControl(request)).html), 'awc-multi-select');
  assert.equal(attr(host, 'virtualize'), 'never');
  assert.equal(JSON.parse(attr(host, 'data-awc-catalog-props')).virtualize, 'never');
  request.props.snapshot.presentation.properties.virtualize = 'never';
  assert.equal(validateCatalogRequest(request), null);
});

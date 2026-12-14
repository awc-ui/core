import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFragment } from 'parse5';
import { renderControl } from '../../src/Awc.Blazor.Ssr/node/renderer.mjs';

const catalog = (tag, properties = {}, value = null, children = [], slots = {}) => ({
  kind: 'catalog', props: { tag, snapshot: { presentation: { properties, slots }, value, children } },
});

test('catalog card uses actual Core shadow rendering and the client text-slot marker', async () => {
  const { html } = await renderControl(catalog('awc-card', { variant: 'outlined', fullWidth: true }, null, [], { '': 'Catalog <content>' }));
  const host = parseFragment(html).childNodes.find(node => node.tagName === 'awc-card');
  assert.ok(host, 'Core card host');
  assert.ok(host.attrs.some(a => a.name === 's-id'), 'Core hydration annotation');
  assert.match(html, /<template shadowrootmode="open"/);
  assert.match(html, /<style[ >]/);
  assert.ok(host.childNodes.some(node => node.attrs?.some(a => a.name === 'data-awc-card-content' && a.value === '')));
  assert.match(html, /Catalog &lt;content&gt;/);
  assert.match(html, /variant="outlined"/);
  assert.match(html, /full-width/);
});

import metadata from '../../src/Awc.Blazor.Ssr/node/catalog-metadata.generated.json' with { type: 'json' };
import { validateCatalogRequest } from '../../src/Awc.Blazor.Ssr/node/catalog-renderer.mjs';
const attr = (node, name) => node.attrs?.find(attribute => attribute.name === name)?.value;
const elements = root => [root, ...(root.childNodes ?? []).flatMap(elements), ...(root.content ? elements(root.content) : [])];
const find = (root, tag) => elements(root).find(node => node.tagName === tag);
const keyed = (key, data) => ({ key, data });

for (const [tag, kind] of Object.entries(metadata).filter(([, kind]) => kind.mode === 'shell')) {
  test(`${tag} has a real Core-rendered catalog host with bounded startup metadata`, async () => {
    const value = kind.binding ? ({ string: '', number: 0, boolean: false, 'string-array': [] })[kind.binding.wire] : null;
    const children = tag === 'awc-organization-chart' ? [keyed('nodes', { nodes: [] })] : tag === 'awc-table-container' ? [keyed('table', { label: 'Data', caption: '', summary: '', minWidth: '', columnTemplate: '', columns: 0, striped: false, noDividers: false })] : [];
    const { html } = await renderControl(catalog(tag, {}, value, children));
    const host = find(parseFragment(html), tag);
    assert.ok(host, tag);
    assert.ok(host.childNodes.some(node => node.tagName === 'template' && attr(node, 'shadowrootmode') === 'open'), `${tag} missing Core shadow`);
    assert.equal(attr(host, 'data-awc-catalog-pending'), '');
    assert.equal(attr(host, 'inert'), attr(host, 'data-awc-catalog-readable') === '' ? undefined : 'awc-catalog');
    assert.ok(JSON.parse(attr(host, 'data-awc-catalog-props')));
    assert.ok(elements(parseFragment(html)).some(node => attr(node, 'data-awc-catalog-status') === '' && attr(node, 'role') === 'status'));
  });
}

const accordion = [keyed('first', { headline: 'Fallback', headlineText: 'Heading <one>', contentText: 'Panel <one>', supportingText: '', icon: '', disabled: false, contentMaxHeight: '', density: 0 })];
const segments = [keyed('one', { label: 'One', ariaLabel: null, icon: '', disabled: false, softDisabled: false, noCheckmark: false, ripple: true, density: 0 })];
const steps = [keyed('one', { label: 'One', description: '', contentText: 'Step content', completed: true, error: false, errorText: '', disabled: false, optional: false, editable: false, icon: '', completedIcon: 'check', errorIcon: 'priority_high', accessibleName: null, hideActions: false, density: 0 })];
const tabs = [keyed('first', { label: 'First', icon: '', panelText: 'Panel one', disabled: false, inlineIcon: false, density: 0, panelSizing: 'stable' }), keyed('second', { label: 'Second', icon: '', panelText: 'Panel two', disabled: false, inlineIcon: false, density: 0, panelSizing: 'stable' })];
const options = [keyed('one', { value: 'one', label: 'Option <one>', icon: '', iconColor: '', supportingText: '', disabled: false })];
for (const [tag, value, children, childTag, expected] of [
  ['awc-accordion', ['first'], accordion, 'awc-accordion-item', 'Panel &lt;one&gt;'],
  ['awc-segmented-button-set', ['one'], segments, 'awc-segmented-button', 'One'],
  ['awc-stepper', 'one', steps, 'awc-step', 'Step content'],
  ['awc-tabs', 1, tabs, 'awc-tab', 'Panel two'],
  ['awc-multi-select', ['one'], options, 'awc-select-option', 'Option &lt;one&gt;'],
]) test(`${tag} projects typed child identity and actual child shadows`, async () => {
  const { html } = await renderControl(catalog(tag, {}, value, children));
  const fragment = parseFragment(html);
  const child = find(fragment, childTag);
  assert.equal(attr(child, 'data-awc-child-key'), children[0].key);
  assert.ok(child.childNodes.some(node => node.tagName === 'template'));
  assert.ok(html.includes(expected));
  if (tag === 'awc-accordion') assert.ok(elements(fragment).some(node => attr(node, 'data-awc-accordion-panel') === ''));
  if (tag === 'awc-tabs') {
    const panels = find(fragment, 'awc-tab-panels');
    assert.equal(attr(panels, 'data-awc-tab-panels'), '');
    assert.equal(elements(panels).filter(node => node.tagName === 'awc-tab-panel').length, 2);
    assert.ok(attr(child, 'controls'));
  }
});

test('autocomplete selected label and organization nodes are projected through Core properties', async () => {
  const auto = parseFragment((await renderControl(catalog('awc-autocomplete', { label: 'Choice' }, 'one', options))).html);
  const host = find(auto, 'awc-autocomplete');
  assert.equal(JSON.parse(attr(host, 'data-awc-catalog-props')).options[0].label, 'Option <one>');
  assert.ok(elements(auto).some(node => node.tagName === 'input' && attr(node, 'value') === 'Option <one>'));
  const org = parseFragment((await renderControl(catalog('awc-organization-chart', {}, null, [keyed('nodes', { nodes: [{ id: 'one', token: 1, name: 'Root', children: [{ id: 'two', token: 2, name: 'Child' }] }] })]))).html);
  const nodes = JSON.parse(attr(find(org, 'awc-organization-chart'), 'data-awc-catalog-props')).nodes;
  assert.equal(nodes[0].children[0].name, 'Child');
  assert.equal(nodes[0].token, undefined);
  assert.ok(elements(org).some(node => attr(node, 'data-id') === 'one'));
});

for (const [tag, property, data] of [
  ['awc-sparkline', 'data', [1, null, 3]],
  ['awc-area-chart', 'series', [{ label: 'Revenue', data: [1, 2, null] }]],
  ['awc-bar-chart', 'series', [{ label: 'Revenue', data: [1, 2] }]],
  ['awc-line-chart', 'series', [{ label: 'Revenue', data: [{ x: 1, y: 2 }] }]],
  ['awc-pie-chart', 'data', [{ label: 'Revenue', value: 3 }]],
]) test(`${tag} receives typed data before hydration and prerenders meaningful Core plot geometry`, async () => {
  const { html } = await renderControl(catalog(tag, { [property]: JSON.stringify(data), ...(tag === 'awc-sparkline' ? {} : { label: 'Revenue' }) }));
  const fragment = parseFragment(html);
  assert.deepEqual(JSON.parse(attr(find(fragment, tag), 'data-awc-catalog-props'))[property], data);
  const plot = elements(find(fragment, tag)).find(node => attr(node, 'part') === 'canvas');
  const frame = plot && elements(plot).find(node => attr(node, 'data-md-chart-prerender') === '');
  assert.ok(frame, 'Core owns a prerendered frame inside the reserved plot box');
  assert.equal(attr(frame, 'part'), 'plot-prerender');
  for (const dimension of ['width', 'height']) assert.ok(Number(attr(frame, `data-reference-${dimension}`)) > 0);
  const nodes = elements(frame), svgs = nodes.filter(node => node.tagName === 'svg');
  assert.ok(svgs.length > 0, 'real same-painter SVG geometry');
  for (const svg of svgs) {
    const box = attr(svg, 'viewBox').split(/\s+/).map(Number);
    assert.equal(box.length, 4); assert.ok(box.every(Number.isFinite) && box[2] > 0 && box[3] > 0);
  }
  const paths = nodes.filter(node => node.tagName === 'path');
  for (const path of paths) { assert.match(attr(path, 'd'), /^M[-\d.]+ [\d.-]+[LA]/); assert.doesNotMatch(attr(path, 'd'), /NaN|Infinity/); }
  const dataPaths = paths.filter(node => /--md-sys-color-primary/.test(`${attr(node, 'fill')} ${attr(node, 'stroke')}`));
  if (tag === 'awc-bar-chart') {
    const bars = nodes.filter(node => attr(node, 'data-md-chart-rect') === '');
    assert.equal(bars.length, data[0].data.length, 'one painted bar per datum, not just gridlines');
    for (const bar of bars) {
      const style = attr(bar, 'style'); assert.match(style, /background-color: var\(--md-sys-color-primary/);
      for (const dimension of ['width', 'height']) assert.ok(Number(style.match(new RegExp(`${dimension}: calc\\(([\\d.]+) \\*`))?.[1]) > 0, `positive bar ${dimension}`);
    }
  } else {
    assert.ok(dataPaths.length > 0, 'data-colored plot geometry, not only axes or a box');
    if (tag === 'awc-area-chart') assert.ok(paths.some(node => /^url\(#/.test(attr(node, 'fill')) && /Z$/.test(attr(node, 'd'))), 'closed filled area');
    if (tag === 'awc-sparkline') {
      assert.ok(dataPaths.some(node => attr(node, 'stroke')?.includes('--md-sys-color-primary') && attr(node, 'vector-effect') === 'non-scaling-stroke'));
      assert.equal(dataPaths.filter(node => attr(node, 'fill')?.includes('--md-sys-color-primary') && /A/.test(attr(node, 'd'))).length, 2, 'both finite endpoint marks');
    }
    if (tag === 'awc-line-chart') { assert.equal(dataPaths.length, 1); assert.match(attr(dataPaths[0], 'd'), /A/); assert.ok(svgs.some(node => /width: [\d.]+px; height: [\d.]+px/.test(attr(node, 'style'))), 'visible singleton data mark'); }
    if (tag === 'awc-pie-chart') { assert.equal(dataPaths.length, data.length); assert.match(attr(dataPaths[0], 'd'), /A.*Z$/); assert.equal(attr(svgs[0], 'preserveAspectRatio'), 'xMidYMid meet'); }
  }
  assert.equal(find(frame, 'foreignObject'), undefined, 'text is not stretched inside SVG');
  assert.equal(find(plot, 'canvas'), undefined, 'SSR cannot depend on a blank canvas');
  if (tag !== 'awc-sparkline') { assert.ok(html.includes('Revenue')); assert.ok(find(fragment, 'table')); }
});

test('catalog rejects untyped properties, hostile structure, duplicate keys and oversized inputs before Core', () => {
  const requests = [
    catalog('script'), catalog('awc-card', { innerHTML: '<img>' }), catalog('awc-card', { variant: 'bogus' }),
    catalog('awc-card', { disabled: 'false' }), catalog('awc-card', { density: -5 }),
    catalog('awc-accordion', {}, [], [...accordion, ...accordion]),
    catalog('awc-card', {}, null, [keyed('unknown', {})]),
    catalog('awc-card', {}, null, [], { '': 'x'.repeat(8193) }),
    catalog('awc-area-chart', { series: '[{"label":"Bad","data":[{"x":1}]}]' }),
    catalog('awc-pie-chart', { data: '[{"label":"Bad","value":-1}]' }),
    catalog('awc-meter', { formatOptions: '{"constructor":{}}' }),
    catalog('awc-card', {}, null, [], { unknown: 'slot' }),
  ];
  for (const request of requests) assert.equal(validateCatalogRequest(request), null, JSON.stringify(request).slice(0, 180));
});

const tableSettings = { label: 'Inventory', caption: 'Current stock', summary: '', minWidth: '', columnTemplate: '1fr 1fr', columns: 2, striped: true, noDividers: false };
const cellData = (key, text, changes = {}) => ({ key, text, align: 'start', rowHeader: false, numeric: false, ellipsis: false, ...changes });
const tableEntries = [
  keyed('table', tableSettings),
  keyed('controls', { sortBy: 'name', sortOrder: 'asc', selection: 'multiple' }),
  keyed('toolbar', { headline: 'Inventory', supportingText: '', labelSelected: '%n% selected', compact: false, density: 0 }),
  keyed('head', { rows: [{ key: 'heading', highlight: false, cells: [cellData('name', '', { sort: { column: 'name', label: 'Name', defaultOrder: 'asc', iconPosition: 'end', icon: 'arrow_upward', inactiveIcon: 'hover', disabled: false, sortedAscendingLabel: 'ascending', sortedDescendingLabel: 'descending', density: 0 } })] }] }),
  keyed('body', { rows: [{ key: 'one', highlight: true, expanded: true, details: 'Expanded <details>', cells: [cellData('name', 'Gadget'), cellData('toggle', '', { expand: { buttonLabel: 'Details', icon: 'expand_more' } }), cellData('select', '', { select: 'Select row' })] }], window: { offset: 10, totalRows: 100 } }),
  keyed('pagination', { commandOwner: 'a'.repeat(32), count: 100, page: 1, rowsPerPage: 10, rowsPerPageOptions: '10,25,50', showFirstLast: true, compact: false, disabled: false, density: 0, labelDisplayedRows: '%from%–%to% of %count%', labelRowsPerPage: 'Rows', labelFirstPage: 'First', labelPreviousPage: 'Previous', labelNextPage: 'Next', labelLastPage: 'Last' }),
];
test('table projects nested rows/cells, sort/select/expand controls, chrome and row-window coordinates', async () => {
  const { html } = await renderControl(catalog('awc-table-container', {}, null, tableEntries));
  const fragment = parseFragment(html);
  const table = find(fragment, 'awc-table');
  assert.equal(attr(table, 'data-awc-table-managed'), '');
  assert.equal(attr(table, 'row-count'), '100');
  assert.equal(attr(table, 'row-offset'), '10');
  assert.equal(attr(table, 'selection'), 'multiple');
  for (const tag of ['awc-table-container', 'awc-table', 'awc-table-head', 'awc-table-body', 'awc-table-row', 'awc-table-cell', 'awc-table-sort-label', 'awc-table-expand-toggle', 'awc-checkbox', 'awc-table-toolbar', 'awc-table-pagination']) {
    const node = find(fragment, tag);
    assert.ok(node, tag);
    assert.ok(node.childNodes.some(child => child.tagName === 'template'), `${tag} missing Core shadow`);
  }
  assert.ok(html.includes('Expanded &lt;details&gt;'));
  assert.equal(attr(find(fragment, 'awc-table-pagination'), 'data-awc-table-managed'), '');
  assert.equal(attr(find(fragment, 'awc-table-toolbar'), 'slot'), 'top');
  assert.ok(!html.includes('commandOwner'));
});

const instanceId = 'a'.repeat(32);
for (const [tag, childTag, children] of [
  ['awc-breadcrumbs', 'awc-breadcrumb-item', [keyed('home', { label: 'Home', href: '/home', target: '', rel: '', icon: '', disabled: false, density: 0, disableEnhancedNavigation: true })]],
  ['awc-list', 'awc-list-item', [keyed('row', { version: 'v1', type: 'text', headline: 'Row', overline: '', 'supporting-text': '', 'trailing-supporting-text': '', 'leading-icon': '', 'trailing-icon': '', href: '', target: '', disabled: false, 'soft-disabled': false, lines: 1, density: 0 })]],
  ['awc-navigation-bar', 'awc-navigation-tab', [keyed('home', { instance: instanceId, id: null, label: 'Home', icon: 'home', activeIcon: '', badgeValue: '', href: '', target: '', badge: false, disabled: false, softDisabled: false, badgeMax: 99, density: 0, labelBehavior: null, disableEnhancedNavigation: false })]],
  ['awc-navigation-rail', 'awc-navigation-rail-tab', [keyed('home', { label: 'Home', icon: 'home', href: '', target: '', badgeValue: '', badge: false, disabled: false, density: 0, disableEnhancedNavigation: false, active: true })]],
  ['awc-fab-menu', 'awc-fab-menu-item', [keyed('create', { instance: instanceId, label: 'Create', icon: 'add', density: 0, disabled: false, softDisabled: false })]],
  ['awc-menu', 'awc-menu-item-group', [keyed('group', { instance: instanceId, tag: 'awc-menu-item-group', attributes: { label: 'Group' }, children: [keyed('branch', { instance: instanceId, tag: 'awc-sub-menu-item', attributes: { headline: 'More' }, children: [keyed('leaf', { instance: instanceId, tag: 'awc-menu-item', attributes: { headline: 'Leaf' }, children: [] })] })] })]],
]) test(`${tag} retains the client adapter's ordered keyed light DOM`, async () => {
  const { html } = await renderControl(catalog(tag, {}, null, children));
  const fragment = parseFragment(html);
  assert.equal(attr(find(fragment, childTag), 'data-awc-child-key'), children[0].key);
  assert.ok(find(fragment, childTag).childNodes.some(child => child.tagName === 'template'));
  if (tag === 'awc-menu') {
    assert.equal(attr(find(fragment, 'awc-menu'), 'data-awc-menu-managed'), '');
    assert.ok(elements(fragment).some(node => node.tagName === 'awc-menu' && attr(node, 'slot') === 'submenu'));
    assert.equal(attr(find(fragment, 'awc-menu-item'), 'data-awc-child-key'), 'leaf');
  }
});

test('meter formats and transfer items arrive as typed properties, preserving Core content', async () => {
  const format = { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 };
  const meter = parseFragment((await renderControl(catalog('awc-meter', { value: 42, locale: 'en', color: '#123456', formatOptions: JSON.stringify(format), showValue: true }))).html);
  assert.deepEqual(JSON.parse(attr(find(meter, 'awc-meter'), 'data-awc-catalog-props')).formatOptions, format);
  const items = [{ value: 'one', label: 'First', description: 'Description', disabled: false }, { value: 'two', label: 'Second', disabled: true }];
  const transfer = parseFragment((await renderControl(catalog('awc-transfer-list', { items: JSON.stringify(items) }, ['one']))).html);
  assert.deepEqual(JSON.parse(attr(find(transfer, 'awc-transfer-list'), 'data-awc-catalog-props')).items, items);
  assert.ok(elements(transfer).some(node => node.nodeName === '#text' && node.value === 'First'));
});

test('consumer presentation stays escaped and reserved ownership cannot overwrite Core or startup markers', async () => {
  const request = catalog('awc-card', { variant: 'outlined' }, null, [], { '': '</span><script>bad()</script>' });
  Object.assign(request.props.snapshot.presentation, {
    class: 'consumer hydrated md-card--filled', style: '--example: 4px; transform: scale(2); color: red;',
    attributes: { title: '"><img src=x>', 'data-awc-catalog-props': '{"innerHTML":"bad"}', inert: '', onclick: 'bad()', variant: 'filled' },
  });
  const { html } = await renderControl(request);
  const fragment = parseFragment(html);
  const host = find(fragment, 'awc-card');
  assert.equal(attr(host, 'variant'), 'outlined');
  assert.equal(attr(host, 'inert'), '');
  assert.equal(attr(host, 'onclick'), undefined);
  assert.equal(attr(host, 'title'), '"><img src=x>');
  assert.equal(JSON.parse(attr(host, 'data-awc-catalog-props')).variant, 'outlined');
  assert.ok(!find(fragment, 'script') && !find(fragment, 'img'));
  assert.ok(!(attr(host, 'style') ?? '').includes('scale(2)'));
  assert.ok((attr(host, 'style') ?? '').includes('--example'));
});

test('opaque child keys retain carriage returns and quotes after HTML parsing', async () => {
  const key = 'one\r\n"<&';
  const children = structuredClone(accordion);
  children[0].key = key;
  const { html } = await renderControl(catalog('awc-accordion', {}, [key], children));
  assert.equal(attr(find(parseFragment(html), 'awc-accordion-item'), 'data-awc-child-key'), key);
});

test('actual wrapper empty literals, uncontrolled chips, and nullable rating are accepted narrowly', async () => {
  for (const request of [catalog('awc-avatar', { crossorigin: '', size: '40px', initials: 'AM' }), catalog('awc-chip', { variant: 'filter', selected: null, removable: null, selectable: null, label: 'Filter' }), catalog('awc-rating', { precision: 0.5 }, null)]) {
    const { html } = await renderControl(request);
    assert.ok(find(parseFragment(html), request.props.tag).childNodes.some(node => node.tagName === 'template'));
  }
  assert.equal(validateCatalogRequest(catalog('awc-avatar', { crossorigin: 'bogus' })), null);
  assert.equal(validateCatalogRequest(catalog('awc-chip', { selected: 'false' })), null);
});

for (const tag of ['awc-button-group', 'awc-toolbar']) test(`${tag} projects typed text/icon action members`, async () => {
  const children = [keyed('text', { label: 'Action', icon: null, iconOnly: false, disabled: false, initiallySelected: false, ...(tag === 'awc-toolbar' ? { slot: 'leading' } : {}) }), keyed('icon', { label: 'Save', icon: 'save', iconOnly: true, disabled: false, initiallySelected: tag === 'awc-button-group', ...(tag === 'awc-toolbar' ? { slot: 'trailing' } : {}) })];
  const { html } = await renderControl(catalog(tag, {}, null, children));
  const fragment = parseFragment(html);
  assert.equal(attr(find(fragment, 'awc-button'), 'data-awc-child-key'), 'text');
  assert.equal(attr(find(fragment, 'awc-icon-button'), 'data-awc-child-key'), 'icon');
  assert.ok(find(fragment, 'awc-button').childNodes.some(node => node.tagName === 'template'));
  assert.ok(find(fragment, 'awc-icon-button').childNodes.some(node => node.tagName === 'template'));
  if (tag === 'awc-toolbar') assert.equal(attr(find(fragment, 'awc-button'), 'slot'), 'leading');
});

for (const tag of ['awc-dialog', 'awc-side-sheet', 'awc-bottom-sheet']) test(`${tag} projects the preview body with adoptable carriers`, async () => {
  const { html } = await renderControl(catalog(tag, { headline: 'Overlay' }, null, [keyed('overlay-state', { open: false, revision: 1, blockUserClose: false, text: 'Overlay <body>', actionLabel: 'Act' })]));
  const fragment = parseFragment(html);
  assert.ok(elements(fragment).some(node => attr(node, 'data-awc-overlay-text') === ''));
  assert.ok(elements(fragment).some(node => node.tagName === 'button' && attr(node, 'data-awc-overlay-action') === ''));
  assert.ok(!attr(find(fragment, tag), 'data-awc-catalog-props').includes('revision'));
});

test('anchored managed FAB menu renders without browser-only observer globals', async () => {
  const request = catalog('awc-fab-menu', { anchor: 'quick-actions', menuLabel: 'File actions' }, null, [keyed('edit', { instance: instanceId, label: 'Edit', icon: 'edit', density: 0, disabled: false, softDisabled: false })]);
  const { html } = await renderControl(request);
  assert.ok(find(parseFragment(html), 'awc-fab-menu').childNodes.some(node => node.tagName === 'template'));
});

for (const [value, expected] of [[null, 50], [3.7, 4], [200, 100]]) test(`managed slider ${value} uses Core's native-compatible SSR range projection`, async () => {
  const { html } = await renderControl(catalog('awc-slider', { min: 0, max: 100, step: 1 }, value));
  const fragment = parseFragment(html);
  const host = find(fragment, 'awc-slider');
  assert.deepEqual(JSON.parse(attr(host, 'data-awc-catalog-props')).awcManagedValue, { value, preservePointer: false });
  const input = elements(fragment).find(node => node.tagName === 'input' && attr(node, 'type') === 'range');
  assert.equal(attr(input, 'value'), String(expected));
  assert.equal(attr(input, 'aria-valuenow'), String(expected));
});

test('standalone radio accepts the actual RadioPreviewSession snapshot shape', async () => {
  const request = { kind: 'catalog', props: { tag: 'awc-radio', snapshot: { presentation: { name: 'choice', selected: 'radio' }, value: null, children: [keyed('radio', { instance: instanceId, value: 'yes', density: 0, required: true, disabled: false, softDisabled: false, valueMissingLabel: 'Required', attributes: { 'aria-label': 'Choose yes' } })] } } };
  const { html } = await renderControl(request);
  const host = find(parseFragment(html), 'awc-radio');
  assert.ok(host.childNodes.some(node => node.tagName === 'template'));
  const props = JSON.parse(attr(host, 'data-awc-catalog-props'));
  assert.equal(props.checked, true);
  assert.equal(props.value, 'yes');
  assert.equal(props.name, 'choice');
  assert.equal(attr(host, 'aria-label'), 'Choose yes');
});

test('table controls match the two-row catalog declaration including header selection', async () => {
  const entries = structuredClone(tableEntries);
  const section = key => entries.find(entry => entry.key === key).data;
  section('controls').sortBy = ''; section('controls').sortOrder = 'none';
  const sort = section('head').rows[0].cells[0].sort;
  Object.assign(sort, { icon: '', inactiveIcon: 'always' });
  section('head').rows[0].cells = [cellData('0', '', { select: 'Select all visible projects' }), cellData('1', '', { sort }), cellData('2', '', { sort: { ...sort, column: 'status', label: 'Status', disabled: true } })];
  section('body').rows = ['Beta', 'Alpha'].map(key => ({ key, highlight: false, expanded: false, details: `${key} details`, cells: [cellData('0', '', { select: `Select ${key}` }), cellData('1', key, { rowHeader: true }), cellData('2', '', { expand: { buttonLabel: `Details for ${key}`, icon: 'chevron_right' } })] }));
  delete section('body').window;
  Object.assign(section('pagination'), { count: 6, page: 0, rowsPerPage: 2, rowsPerPageOptions: '2,3,6' });
  const { html } = await renderControl(catalog('awc-table-container', {}, null, entries));
  assert.ok(find(parseFragment(html), 'awc-table-container').childNodes.some(node => node.tagName === 'template'));
});

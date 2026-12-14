import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFragment } from 'parse5';
import { renderControl } from '../../src/Awc.Blazor.Ssr/node/renderer.mjs';
import { validateCatalogRequest } from '../../src/Awc.Blazor.Ssr/node/catalog-renderer.mjs';

const readable = ['awc-avatar', 'awc-badge', 'awc-divider', 'awc-loading-indicator', 'awc-meter', 'awc-progress-indicator',
  'awc-skeleton', 'awc-status-dot', 'awc-area-chart', 'awc-bar-chart', 'awc-line-chart', 'awc-pie-chart', 'awc-sparkline',
  'awc-organization-chart', 'awc-table', 'awc-table-container'];
const table = { label: 'Inventory', caption: '', summary: '', minWidth: '', columnTemplate: '', columns: 1, striped: false, noDividers: false };
const request = (tag, properties = {}, attributes = {}) => ({ kind: 'catalog', props: { tag, snapshot: {
  presentation: { properties, attributes }, value: tag === 'awc-slider' ? 0 : null,
  children: tag === 'awc-organization-chart' ? [{ key: 'nodes', data: { nodes: [] } }]
    : tag === 'awc-table-container' ? [{ key: 'table', data: table }] : [],
} } });
const elements = root => [root, ...(root.childNodes ?? []).flatMap(elements), ...(root.content ? elements(root.content) : [])];
const attr = (node, name) => node.attrs?.find(attribute => attribute.name === name)?.value;

test('only reviewed presentation/data families receive the private readable marker; authored inert remains', () => {
  for (const tag of readable) {
    const tree = validateCatalogRequest(request(tag));
    assert.ok(tree, tag);
    assert.equal(tree.attributes['data-awc-catalog-readable'], '', tag);
    assert.equal(tree.attributes.inert, undefined, tag);
    const authored = validateCatalogRequest(request(tag, {}, { inert: '' }));
    assert.equal(authored.attributes.inert, '', tag);
    assert.equal(authored.attributes['data-awc-catalog-readable'], '', tag);
  }
  for (const tag of ['awc-card', 'awc-chip', 'awc-slider', 'awc-button-group', 'awc-fab', 'awc-menu']) {
    const tree = validateCatalogRequest(request(tag, {}, { 'data-awc-catalog-readable': '' }));
    assert.ok(tree, tag);
    assert.equal(tree.attributes['data-awc-catalog-readable'], undefined, tag);
    assert.equal(tree.attributes.inert, 'awc-catalog', tag);
  }
});

test('optional private loading text is bounded, closed and escaped without extra English guidance', async () => {
  const input = request('awc-meter');
  const slow = 'Încă se încarcă <script id="attack">alert(1)</script> & \"date\"';
  input.props.loadingText = slow;
  assert.ok(validateCatalogRequest(input));
  const { html } = await renderControl(input);
  const nodes = elements(parseFragment(html));
  const status = nodes.find(node => attr(node, 'data-awc-catalog-status') === '');
  assert.equal(status.childNodes.map(node => node.value ?? '').join(''), slow);
  assert.equal(nodes.some(node => node.tagName === 'script'), false);
  assert.doesNotMatch(html, /you can type|actions become available|Loading control/);
  input.props.loadingText = 'x'.repeat(8192);
  assert.ok(validateCatalogRequest(input));
  for (const invalid of ['x'.repeat(8193), '\0', '\ud800', 3, null, {}, []]) {
    input.props.loadingText = invalid;
    assert.equal(validateCatalogRequest(input), null);
  }
  delete input.props.loadingText;
  assert.ok(validateCatalogRequest(input), 'old private requests may omit the field');
  input.props.loadingTextUnknown = 'bad';
  assert.equal(validateCatalogRequest(input), null);
});

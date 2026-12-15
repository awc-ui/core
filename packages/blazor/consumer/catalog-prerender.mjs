import assert from 'node:assert/strict';
import { parse } from 'parse5';

// Independent inventory of the roots rendered by PackedCatalog.razor.in.
export const shellCounts = {
  'awc-text-field': 1, 'awc-checkbox': 1, 'awc-select': 1, 'awc-button': 2,
  'awc-fab': 1, 'awc-switch': 1, 'awc-segmented-button-set': 1, 'awc-search': 1,
  'awc-number-field': 1, 'awc-date-picker': 1, 'awc-accordion': 1,
  'awc-navigation-bar': 1, 'awc-dialog': 1, 'awc-menu': 1, 'awc-snackbar': 1,
  'awc-avatar': 1, 'awc-divider': 1, 'awc-meter': 1, 'awc-status-dot': 1,
  'awc-table': 1, 'awc-sparkline': 1, 'awc-organization-chart': 1,
};
export const hiddenInitially = ['awc-dialog', 'awc-menu', 'awc-snackbar'];

const attribute = (node, name) => node.attrs?.find(attr => attr.name === name)?.value;
const children = node => node.content?.childNodes ?? node.childNodes ?? [];
function descendants(node) {
  return children(node).flatMap(child => [child, ...descendants(child)]);
}
function textContent(node) {
  if (['style', 'script'].includes(node.tagName)) return '';
  return node.nodeName === '#text' ? node.value : children(node).map(textContent).join(' ');
}

// Inspect the actual HTTP body, before any browser script can create hosts or DSD.
export function inspectPrerenderHtml(html) {
  const nodes = descendants(parse(html));
  const runtime = nodes.find(node => attribute(node, 'id') === 'catalog-runtime');
  assert.equal(attribute(runtime ?? {}, 'data-interactive'), 'false', 'The response is not a prerendered catalog');
  const types = nodes.find(node => attribute(node, 'id') === 'catalog-type-count');
  assert.equal(textContent(types ?? {}).trim(), '344', 'The prerendered public Md inventory must contain 344 types');
  assert.ok(nodes.some(node => attribute(node, 'id') === 'catalog-rendered'), 'The catalog response is incomplete');
  const shells = nodes.filter(node => node.tagName === 'awc-shell');
  const actual = {};
  const hosts = new Map();
  const evidence = [];
  for (const shell of shells) {
    const tag = attribute(shell, 'data-awc-kind');
    actual[tag] = (actual[tag] ?? 0) + 1;
    assert.ok(attribute(shell, 'data-awc-restore'), `${tag}: missing prerender restore identity`);
    assert.equal(attribute(shell, 'data-awc-attach'), undefined, `${tag}: unexpectedly interactive in initial HTML`);
    const roots = children(shell).filter(child => child.tagName === tag);
    assert.equal(roots.length, 1, `${tag}: expected one actual Core host, not an empty shell or readout alone`);
    const host = roots[0];
    const templates = children(host).filter(child => child.tagName === 'template' && attribute(child, 'shadowrootmode') === 'open');
    // The existing baseline SSR provider deliberately falls back for Submit.
    // Permit only this named fixture; every other root still requires Core DSD.
    if (tag === 'awc-button' && templates.length === 0) {
      const placeholders = children(host).filter(node => attribute(node, 'data-awc-browser-placeholder') === 'awc-button');
      assert.equal(placeholders.length, 1, 'Submit fallback must contain its visible readout');
      assert.equal(textContent(placeholders[0]).trim(), 'Save delivery', 'Only the Submit fixture may use baseline fallback');
      assert.equal(attribute(placeholders[0], 'aria-busy'), 'true');
      assert.equal(attribute(host, 'data-awc-browser-pending'), '');
      evidence.push({ tag, markup: 'baseline-submit-readout', text: 'Save delivery' });
      continue;
    }
    assert.equal(templates.length, 1, `${tag}: missing direct declarative shadow root`);
    const elements = descendants(templates[0]).filter(node => node.tagName && !['style', 'script', 'link', 'template'].includes(node.tagName));
    if (tag === 'awc-status-dot') {
      // Core paints this labelled primitive directly on its host; its DSD is CSS-only.
      assert.equal(attribute(host, 'role'), 'img');
      assert.equal(attribute(host, 'aria-label'), 'Delivery service online');
      assert.ok(children(templates[0]).some(node => node.tagName === 'style' &&
        children(node).some(text => text.nodeName === '#text' && text.value.includes('background-color'))),
        'StatusDot requires its real Core stylesheet');
    } else assert.ok(elements.length, `${tag}: empty declarative shadow content`);
    hosts.set(tag, host);
    evidence.push({ tag, shadowElements: elements.length });
  }
  assert.deepEqual(actual, shellCounts, 'The initial HTML must contain every catalog root');
  assert.equal(evidence.filter(row => row.markup === 'baseline-submit-readout').length, 1, 'Exactly the baseline Submit fixture uses its documented readout');
  for (const [tag, childTag, count] of [
    ['awc-select', 'awc-select-option', 2], ['awc-segmented-button-set', 'awc-segmented-button', 2],
    ['awc-accordion', 'awc-accordion-item', 1], ['awc-navigation-bar', 'awc-navigation-tab', 2],
    ['awc-menu', 'awc-menu-item', 1], ['awc-table', 'awc-table-row', 3],
    ['awc-table', 'awc-table-cell', 3], ['awc-table', 'awc-table-sort-label', 1],
  ]) {
    assert.equal(descendants(hosts.get(tag)).filter(node => node.tagName === childTag).length, count,
      `${tag}: incomplete initial ${childTag} declarations`);
  }
  for (const [tag, expected] of [
    ['awc-text-field', 'Initial'], ['awc-number-field', '1.5'], ['awc-date-picker', '28.02.2024'],
  ]) {
    assert.ok(descendants(hosts.get(tag)).some(node => node.tagName === 'input' && attribute(node, 'value') === expected),
      `${tag}: missing initial native input value ${expected}`);
  }
  for (const [tag, labels] of [
    ['awc-fab', ['Create delivery']], ['awc-segmented-button-set', ['List view', 'Grid view']],
    ['awc-accordion', ['Delivery details', 'Packed catalog details']],
    ['awc-navigation-bar', ['Delivery overview', 'Delivery history']],
    ['awc-dialog', ['Delivery dialog', 'Review the delivery']], ['awc-menu', ['Archive delivery']],
    ['awc-snackbar', ['Delivery archived', 'Undo delivery']], ['awc-table', ['Delivery project', 'Beta', 'Alpha']],
    ['awc-organization-chart', ['Delivery director', 'Delivery analyst']],
  ]) {
    const text = textContent(hosts.get(tag)).replace(/\s+/g, ' ');
    for (const label of labels) assert.ok(text.includes(label), `${tag}: missing initial content ${label}`);
  }
  return { status: 'passed', shellCount: shells.length, publicMdTypes: 344, roots: evidence };
}

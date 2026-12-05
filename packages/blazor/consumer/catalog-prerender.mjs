import assert from 'node:assert/strict';
import { parse } from 'parse5';

// Independent inventory of the roots rendered by PackedCatalog.razor.in.
export const shellCounts = {
  'md-text-field': 1, 'md-checkbox': 1, 'md-select': 1, 'md-button': 2,
  'md-fab': 1, 'md-switch': 1, 'md-segmented-button-set': 1, 'md-search': 1,
  'md-number-field': 1, 'md-date-picker': 1, 'md-accordion': 1,
  'md-navigation-bar': 1, 'md-dialog': 1, 'md-menu': 1, 'md-snackbar': 1,
  'md-avatar': 1, 'md-divider': 1, 'md-meter': 1, 'md-status-dot': 1,
  'md-table': 1, 'md-sparkline': 1, 'md-organization-chart': 1,
};
export const hiddenInitially = ['md-dialog', 'md-menu', 'md-snackbar'];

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
    if (tag === 'md-button' && templates.length === 0) {
      const placeholders = children(host).filter(node => attribute(node, 'data-awc-browser-placeholder') === 'md-button');
      assert.equal(placeholders.length, 1, 'Submit fallback must contain its visible readout');
      assert.equal(textContent(placeholders[0]).trim(), 'Save delivery', 'Only the Submit fixture may use baseline fallback');
      assert.equal(attribute(placeholders[0], 'aria-busy'), 'true');
      assert.equal(attribute(host, 'data-awc-browser-pending'), '');
      evidence.push({ tag, markup: 'baseline-submit-readout', text: 'Save delivery' });
      continue;
    }
    assert.equal(templates.length, 1, `${tag}: missing direct declarative shadow root`);
    const elements = descendants(templates[0]).filter(node => node.tagName && !['style', 'script', 'link', 'template'].includes(node.tagName));
    if (tag === 'md-status-dot') {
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
    ['md-select', 'md-select-option', 2], ['md-segmented-button-set', 'md-segmented-button', 2],
    ['md-accordion', 'md-accordion-item', 1], ['md-navigation-bar', 'md-navigation-tab', 2],
    ['md-menu', 'md-menu-item', 1], ['md-table', 'md-table-row', 3],
    ['md-table', 'md-table-cell', 3], ['md-table', 'md-table-sort-label', 1],
  ]) {
    assert.equal(descendants(hosts.get(tag)).filter(node => node.tagName === childTag).length, count,
      `${tag}: incomplete initial ${childTag} declarations`);
  }
  for (const [tag, expected] of [
    ['md-text-field', 'Initial'], ['md-number-field', '1.5'], ['md-date-picker', '28.02.2024'],
  ]) {
    assert.ok(descendants(hosts.get(tag)).some(node => node.tagName === 'input' && attribute(node, 'value') === expected),
      `${tag}: missing initial native input value ${expected}`);
  }
  for (const [tag, labels] of [
    ['md-fab', ['Create delivery']], ['md-segmented-button-set', ['List view', 'Grid view']],
    ['md-accordion', ['Delivery details', 'Packed catalog details']],
    ['md-navigation-bar', ['Delivery overview', 'Delivery history']],
    ['md-dialog', ['Delivery dialog', 'Review the delivery']], ['md-menu', ['Archive delivery']],
    ['md-snackbar', ['Delivery archived', 'Undo delivery']], ['md-table', ['Delivery project', 'Beta', 'Alpha']],
    ['md-organization-chart', ['Delivery director', 'Delivery analyst']],
  ]) {
    const text = textContent(hosts.get(tag)).replace(/\s+/g, ' ');
    for (const label of labels) assert.ok(text.includes(label), `${tag}: missing initial content ${label}`);
  }
  return { status: 'passed', shellCount: shells.length, publicMdTypes: 344, roots: evidence };
}

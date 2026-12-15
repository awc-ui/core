import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFragment } from 'parse5';
import { renderControl } from '../../src/Awc.Blazor.Ssr/node/renderer.mjs';
import { renderCatalog, validateCatalogRequest } from '../../src/Awc.Blazor.Ssr/node/catalog-renderer.mjs';

const request = (tag, properties = {}) => ({ kind: 'catalog', props: { tag, snapshot: {
  presentation: { properties }, value: tag === 'awc-skeleton' ? null : tag === 'awc-otp-field' ? '' : 0, children: [],
} } });
const elements = root => [root, ...(root.childNodes ?? []).flatMap(elements), ...(root.content ? elements(root.content) : [])];
const attr = (node, name) => node.attrs?.find(attribute => attribute.name === name)?.value;
const cases = [
  ['awc-rating', 'max', 64, 'item'],
  ['awc-otp-field', 'length', 64, 'cell'],
  ['awc-skeleton', 'lines', 128, 'line'],
];

for (const [tag, property, ceiling, part] of cases) {
  test(`${tag} renders its private count ceiling without truncating authored state`, async () => {
    const input = request(tag, { [property]: ceiling });
    const before = JSON.stringify(input);
    const tree = validateCatalogRequest(input);
    assert.ok(tree);
    assert.equal(tree.props[property], ceiling);
    const { html } = await renderControl(input);
    assert.equal(elements(parseFragment(html)).filter(node => attr(node, 'part')?.split(' ').includes(part)).length, ceiling);
    assert.equal(JSON.stringify(input), before);
  });
  test(`${tag} rejects excess and malformed counts before Core, then renders a normal follow-up`, async () => {
    for (const count of [ceiling + 1, 1e9, 0.5, -1, Number.MAX_SAFE_INTEGER + 1, Infinity, '2', null]) {
      assert.equal(validateCatalogRequest(request(tag, { [property]: count })), null, String(count));
    }
    let calls = 0;
    const hydrate = async () => { calls++; return { html: '<template shadowrootmode="open"></template>', diagnostics: [] }; };
    const tree = validateCatalogRequest(request(tag));
    tree.props[property] = ceiling + 1;
    await assert.rejects(renderCatalog(hydrate, () => ({ attributes: '' }), String, tree), TypeError);
    assert.equal(calls, 0, 'even a changed projected tree cannot reach Core');
    await renderCatalog(hydrate, () => ({ attributes: '' }), String, validateCatalogRequest(request(tag)));
    assert.equal(calls, 1);
    assert.match((await renderControl(request(tag))).html, /shadowrootmode="open"/);
  });
}

test('Slider bounds derived tick counts and arithmetic overflow without restricting non-rendered ranges', async () => {
  const input = request('awc-slider', { stops: true, min: 0, max: 255, step: 1 });
  assert.ok(validateCatalogRequest(input));
  const { html } = await renderControl(input);
  assert.equal(elements(parseFragment(html)).filter(node => attr(node, 'class')?.split(' ').includes('md-slider__tick')).length, 256);
  for (const properties of [
    { stops: true, min: 0, max: 256, step: 1 },
    { stops: true, min: 0, max: 1, step: Number.MIN_VALUE },
    { stops: true, min: -Number.MAX_VALUE, max: Number.MAX_VALUE, step: 1 },
  ]) assert.equal(validateCatalogRequest(request('awc-slider', properties)), null);
  assert.ok(validateCatalogRequest(request('awc-slider', { stops: false, max: 1e9 })));
  assert.ok(validateCatalogRequest(request('awc-slider', { stops: true, step: 0 })));
});

test('Rating bounds escaped repeated icon bytes, including the empty icon path', async () => {
  const large = '&'.repeat(1024);
  for (const properties of [{ icon: large }, { outlineEmpty: false, emptyIcon: large }]) {
    assert.equal(validateCatalogRequest(request('awc-rating', { max: 64, ...properties })), null);
    const input = request('awc-rating', { max: 1, ...properties });
    assert.ok(validateCatalogRequest(input));
    const { html } = await renderControl(input);
    assert.match(html, /&amp;/);
  }
});

test('Projected descendants and siblings share count and repeated-text budgets before hydration', async () => {
  let calls = 0;
  const hydrate = async () => { calls++; return { html: '<template shadowrootmode="open"></template>', diagnostics: [] }; };
  const render = tree => renderCatalog(hydrate, () => ({ attributes: '' }), String, tree);
  const root = () => ({ tag: 'div', props: {}, attributes: {}, text: '', children: [] });
  const invalidChild = validateCatalogRequest(request('awc-skeleton'));
  invalidChild.props.lines = 129;
  await assert.rejects(render({ ...root(), children: [{ ...root(), children: [invalidChild] }] }), TypeError);
  await assert.rejects(render({ ...root(), siblings: [invalidChild] }), TypeError);
  const skeleton = validateCatalogRequest(request('awc-skeleton', { lines: 128 }));
  await assert.rejects(render({ ...root(), children: Array.from({ length: 32 }, () => skeleton) }), TypeError);
  const rating = validateCatalogRequest(request('awc-rating', { max: 32, icon: '&'.repeat(100) }));
  assert.ok(rating, 'each subtree alone is within budget');
  await assert.rejects(render({ ...root(), children: Array.from({ length: 5 }, () => rating) }), TypeError);
  assert.equal(calls, 0);
  await render(validateCatalogRequest(request('awc-rating')));
  assert.equal(calls, 1, 'failure does not poison the next request budget');
});

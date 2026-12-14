import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { renderToString } from '@awc-ui/core/hydrate';
import { encodeSsrAttributes, escapeSsrAttribute } from '@awc-ui/core/ssr/attributes';

test('escapes each HTML attribute delimiter and preserves primitive values', () => {
  assert.equal(escapeSsrAttribute('&"\'<>'), '&amp;&quot;&#39;&lt;&gt;');
  const raw = 'A "quoted" & <value> \'again\'';
  const encoded = encodeSsrAttributes('awc-text-field', {
    label: raw, maxLength: 0, disabled: false, colorFromName: false,
    'aria-hidden': false, 'data-enabled': false, hidden: false,
    value: null, supportingText: undefined, 'bad name': 'invalid',
    onClick: 'ignored', ref: {}, key: 'ignored',
  }, {
    label: 'label', maxLength: 'max-length', disabled: 'disabled',
    colorFromName: 'color-from-name', value: 'value', supportingText: 'supporting-text',
  });

  assert.equal(encoded.attributes,
    ' label="A &quot;quoted&quot; &amp; &lt;value&gt; &#39;again&#39;" max-length="0"' +
    ' color-from-name="false" aria-hidden="false" data-enabled="false"');
  assert.deepEqual(encoded.properties, {
    label: raw, maxLength: 0, disabled: false, colorFromName: false,
    value: null, supportingText: undefined,
  });
});

test('framework aliases and styles retain their order and apply one HTML escape pass', () => {
  const style = { '--label': '"A&B"' };
  const formatter = value => value;
  const complex = { label: 'unchanged' };
  const encoded = encodeSsrAttributes('awc-text-field', {
    className: 'wrapper', style, maxLength: 12, formatter, complex,
  }, { maxLength: 'max-length', formatter: undefined }, {
    fallbackAttributes: { className: 'class', maxLength: 'maxlength' },
    serializeStyle(value) {
      assert.equal(value, style);
      return '--label:"A&B";';
    },
  });
  assert.equal(encoded.attributes, ' class="wrapper" style="--label:&quot;A&amp;B&quot;;" max-length="12"');
  assert.equal(encoded.properties.formatter, formatter);
  assert.equal(encoded.properties.complex, complex);
  assert.equal(encoded.properties.maxLength, 12);
});

test('only Core array readers receive JSON arrays and string selection markers', () => {
  const options = [{ value: 'a', label: '<tag> & "quoted"' }];
  const pairs = [
    ['awc-autocomplete', 'options'], ['awc-multi-select', 'options'],
    ['awc-select', 'options'], ['awc-organization-chart', 'nodes'], ['awc-transfer-list', 'items'],
  ];
  for (const [tag, name] of pairs) {
    const result = encodeSsrAttributes(tag, { [name]: options }, {});
    assert.equal(result.attributes, ` ${name}="${escapeSsrAttribute(JSON.stringify(options))}"`);
    assert.equal(result.properties[name], options);
  }

  for (const tag of ['awc-autocomplete', 'awc-multi-select']) {
    const selection = ['a', '<b>'];
    const result = encodeSsrAttributes(tag, { value: selection }, { value: 'value' });
    assert.equal(result.attributes, ' data-awc-initial-values="[&quot;a&quot;,&quot;&lt;b&gt;&quot;]"');
    assert.equal(result.properties.value, selection);
    assert.equal(encodeSsrAttributes(tag, { value: [] }, {}).attributes, ' data-awc-initial-values="[]"');
    assert.equal(encodeSsrAttributes(tag, { value: ['a', 1] }, {}).attributes, '');
  }

  const result = encodeSsrAttributes('awc-text-field', { options, value: ['a'] }, {});
  assert.equal(result.attributes, '');
  assert.equal(result.properties.options, options);
  assert.deepEqual(result.properties.value, ['a']);
});

test('a Node renderer can pass encoded arrays and original properties to the Core hydrate bundle', async () => {
  const tag = 'awc-multi-select';
  const label = 'Apple "<fruit>" & fresh';
  const { attributes, properties } = encodeSsrAttributes(tag, {
    options: [{ value: 'a', label }], value: ['a'], disabled: false,
  }, { options: 'options', value: 'value', disabled: 'disabled' });
  const result = await renderToString(`<${tag}${attributes}></${tag}>`, {
    fullDocument: false,
    serializeShadowRoot: 'declarative-shadow-dom',
    beforeHydrate(document) {
      Object.assign(document.querySelector(tag), properties);
    },
  });
  assert.deepEqual(result.diagnostics.filter(item => item.level === 'error'), []);
  const dom = new JSDOM(result.html);
  try {
    const host = dom.window.document.querySelector(tag);
    assert.equal(host.hasAttribute('disabled'), false);
    assert.deepEqual(JSON.parse(host.getAttribute('data-awc-initial-values')), ['a']);
    const chip = host.querySelector('template').content.querySelector('awc-chip');
    assert.equal(chip.getAttribute('aria-label'), label);
    assert.equal(chip.querySelector('template').content.querySelector('[part="label"]').textContent.trim(), label);
  } finally {
    dom.window.close();
  }
});


test('chart descriptors keep structured data and typed labels across HTML serialization', () => {
  const data = [11, null, 33];
  const childSlices = [{ label: 'Nested "<&>', value: 7 }];
  for (const [tag, name, attribute, value] of [
    ['awc-chart-series', 'data', 'data', data],
    ['awc-chart-series', 'pointColors', 'point-colors', ['red', 'blue']],
    ['awc-pie-slice', 'childSlices', 'child-slices', childSlices],
    ['awc-pie-slice', 'childSlices', 'child-slices', null],
  ]) {
    const result = encodeSsrAttributes(tag, { [name]: value }, { [name]: attribute });
    const dom = new JSDOM(`<${tag}${result.attributes}></${tag}>`);
    try {
      assert.deepEqual(JSON.parse(dom.window.document.querySelector(tag).getAttribute(attribute)), value);
      assert.equal(result.properties[name], value);
    } finally { dom.window.close(); }
  }
  const date = new Date('2026-11-30T12:34:56.000Z');
  const literal = '{"$awcPointLabel":"number","value":0}';
  for (const [label, kind, expected] of [
    [null, 'null', null], [date, 'date', date.toISOString()],
    [0, 'number', 0], ['0', 'string', '0'], [literal, 'string', literal],
  ]) {
    const result = encodeSsrAttributes('awc-sparkline-point', { label, value: null }, { label: 'label', value: 'value' });
    const dom = new JSDOM(`<awc-sparkline-point${result.attributes}></awc-sparkline-point>`);
    try {
      const point = dom.window.document.querySelector('awc-sparkline-point');
      assert.deepEqual(JSON.parse(point.getAttribute('label')), { $awcPointLabel: kind, value: expected });
      assert.equal(point.getAttribute('value'), 'null');
      assert.equal(result.properties.label, label);
      assert.equal(result.properties.value, null);
    } finally { dom.window.close(); }
  }
});

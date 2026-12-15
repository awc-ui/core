import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Writable } from 'node:stream';
import React from 'react';
import { renderToStaticMarkup, renderToPipeableStream } from 'react-dom/server';
import { AwcPieChart, AwcPieSlice, AwcSparkline, AwcSparklinePoint } from '../dist/server.js';
import { renderToString } from '../../core/hydrate/index.mjs';

const requireCore = createRequire(new URL('../../core/package.json', import.meta.url));
const { JSDOM } = requireCore('jsdom');

async function stream(tree) {
  let html = '';
  await new Promise((resolve, reject) => {
    const sink = new Writable({ write(chunk, _encoding, callback) { html += chunk; callback(); } });
    sink.on('finish', resolve);
    const renderer = renderToPipeableStream(tree, { onAllReady() { renderer.pipe(sink); }, onError: reject });
  });
  return new JSDOM(html).window.document;
}

test('all eight pie slice fields survive React SSR, including children, false, zero and escaped labels', async () => {
  const childSlices = [{ label: 'Nested', value: 7, color: null, hidden: false, children: [{ label: 'Leaf', value: 0 }] }];
  const values = { label: 'Slice "quoted" & <safe>', value: 0, color: '', selected: false, radius: 0, sliceId: '', sliceHidden: false, childSlices };
  assert.equal(Object.keys(values).length, 8);
  const document = new JSDOM(renderToStaticMarkup(await AwcPieSlice(values))).window.document;
  const slice = document.querySelector('awc-pie-slice');
  const aliases = { sliceId: 'slice-id', sliceHidden: 'slice-hidden', childSlices: 'child-slices' };
  for (const [key, value] of Object.entries(values)) {
    if (key === 'childSlices') assert.deepEqual(JSON.parse(slice.getAttribute(aliases[key])), value);
    else assert.equal(slice.getAttribute(aliases[key] || key), String(value), key);
  }
  assert.equal(document.querySelector('safe'), null);
  const nullChildren = new JSDOM(renderToStaticMarkup(await AwcPieSlice({ childSlices: null }))).window.document;
  assert.equal(nullChildren.querySelector('awc-pie-slice').getAttribute('child-slices'), 'null');
});

test('Pie streaming SSR uses direct slices and retains recursive descendants and array fallback', async () => {
  const tree = React.createElement(AwcPieChart, { label: 'Traffic', data: [{ label: 'Legacy root', value: 999 }] },
    React.createElement(AwcPieSlice, { label: 'Parent', value: 60, sliceId: 'parent', childSlices: [{ label: 'Fallback child', value: 12 }] },
      React.createElement(AwcPieSlice, { label: 'Child', value: 20, sliceId: 'child', sliceHidden: false },
        React.createElement(AwcPieSlice, { label: 'Leaf', value: 0, selected: false, radius: 0 }))),
    React.createElement(AwcPieSlice, { label: 'Sibling', value: 40, childSlices: [{ label: 'Array child', value: 3 }] }),
    React.createElement(AwcPieSlice, { slot: 'header', label: 'Ignored header', value: 888 }));
  const document = await stream(tree);
  const chart = document.querySelector('awc-pie-chart');
  const table = chart.querySelector('template').content.querySelector('table');
  assert.match(table.textContent, /Parent/);
  assert.match(table.textContent, /Sibling/);
  assert.doesNotMatch(table.textContent, /Legacy root|Ignored header|Fallback child|Array child/);
  assert.deepEqual([...table.querySelectorAll('tbody td')].map(cell => cell.textContent.trim()), ['60', '60', '40', '40']);
  const direct = chart.querySelectorAll(':scope > awc-pie-slice:not([slot])');
  assert.equal(direct.length, 2);
  const child = direct[0].querySelector(':scope > awc-pie-slice');
  const leaf = child.querySelector(':scope > awc-pie-slice');
  assert.equal(child.getAttribute('label'), 'Child');
  assert.equal(child.getAttribute('slice-id'), 'child');
  assert.equal(child.getAttribute('slice-hidden'), 'false');
  assert.equal(leaf.getAttribute('label'), 'Leaf');
  assert.equal(leaf.getAttribute('value'), '0');
  assert.equal(leaf.getAttribute('selected'), 'false');
  assert.equal(leaf.getAttribute('radius'), '0');
  assert.deepEqual(JSON.parse(direct[0].getAttribute('child-slices')), [{ label: 'Fallback child', value: 12 }]);
  assert.deepEqual(JSON.parse(direct[1].getAttribute('child-slices')), [{ label: 'Array child', value: 3 }]);
  let restored;
  const rehydrated = await renderToString(chart.outerHTML, {
    fullDocument: false, serializeShadowRoot: 'declarative-shadow-dom',
    afterHydrate(document) {
      const read = host => [...host.children].filter(node => node.localName === 'awc-pie-slice' && !node.getAttribute('slot'))
        .map(slice => ({ label: slice.label, value: slice.value, id: slice.sliceId, hidden: slice.sliceHidden,
          selected: slice.selected, radius: slice.radius, childSlices: slice.childSlices, children: read(slice) }));
      restored = read(document.querySelector('awc-pie-chart'));
    },
  });
  assert.deepEqual(rehydrated.diagnostics.filter(diagnostic => diagnostic.level === 'error'), []);
  assert.equal(restored[0].children[0].id, 'child');
  assert.equal(restored[0].children[0].hidden, false);
  assert.deepEqual(restored[0].children[0].children[0], {
    label: 'Leaf', value: 0, selected: false, radius: 0, id: undefined, hidden: undefined, childSlices: undefined, children: [],
  });
  assert.deepEqual(restored[0].childSlices, [{ label: 'Fallback child', value: 12 }]);
  assert.deepEqual(restored[1].childSlices, [{ label: 'Array child', value: 3 }]);
});

test('Sparkline streaming SSR preserves null gaps, zero values and every label type', async () => {
  const collision = JSON.stringify({ $awcPointLabel: 'number', value: 42 });
  const labels = [0, '', new Date('2026-11-30T12:34:56.000Z'), collision, null];
  const values = [1, null, 0, 3, null];
  const document = await stream(React.createElement(AwcSparkline, { data: [999], labels: ['Legacy'] },
    ...values.map((value, index) => React.createElement(AwcSparklinePoint, { key: index, value, label: labels[index] })),
    React.createElement(AwcSparklinePoint, { slot: 'header', value: 888 })));
  const chart = document.querySelector('awc-sparkline');
  assert.match(chart.getAttribute('aria-label'), /latest 3, range 0 to 3/);
  assert.doesNotMatch(chart.getAttribute('aria-label'), /999|888/);
  const points = [...chart.querySelectorAll(':scope > awc-sparkline-point:not([slot])')];
  assert.deepEqual(points.map(point => point.getAttribute('value')), ['1', 'null', '0', '3', 'null']);
  assert.deepEqual(points.map(point => JSON.parse(point.getAttribute('label'))), [
    { $awcPointLabel: 'number', value: 0 },
    { $awcPointLabel: 'string', value: '' },
    { $awcPointLabel: 'date', value: '2026-11-30T12:34:56.000Z' },
    { $awcPointLabel: 'string', value: collision },
    { $awcPointLabel: 'null', value: null },
  ]);
});

test('Core hydrate restores typed Sparkline labels from descriptor SSR markup without losing gaps', async () => {
  const date = '2026-11-30T12:34:56.000Z';
  const labels = [{ $awcPointLabel: 'number', value: 0 }, { $awcPointLabel: 'string', value: '0' }, { $awcPointLabel: 'date', value: date }, { $awcPointLabel: 'null', value: null }];
  let restored;
  const markup = labels.map((label, index) => `<awc-sparkline-point value="${index === 1 ? 'null' : index}" label='${JSON.stringify(label)}'></awc-sparkline-point>`).join('');
  const result = await renderToString(`<awc-sparkline>${markup}</awc-sparkline>`, {
    fullDocument: false, serializeShadowRoot: 'declarative-shadow-dom',
    afterHydrate(document) {
      restored = [...document.querySelectorAll('awc-sparkline-point')].map(point => ({ value: point.value, label: point.label }));
    },
  });
  assert.deepEqual(result.diagnostics.filter(diagnostic => diagnostic.level === 'error'), []);
  assert.equal(restored[0].label, 0);
  assert.equal(restored[1].label, '0');
  assert.equal(restored[1].value, null);
  assert.equal(restored[2].label instanceof Date, true);
  assert.equal(restored[2].label.toISOString(), date);
  assert.equal(restored[3].label, null);
});

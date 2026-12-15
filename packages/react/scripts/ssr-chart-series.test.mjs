import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Writable } from 'node:stream';
import React from 'react';
import { renderToStaticMarkup, renderToPipeableStream } from 'react-dom/server';
import { AwcAreaChart, AwcBarChart, AwcChartSeries, AwcLineChart } from '../dist/server.js';
import { renderToString } from '../../core/hydrate/index.mjs';

const requireCore = createRequire(new URL('../../core/package.json', import.meta.url));
const { JSDOM } = requireCore('jsdom');
const values = {
  label: 'Revenue "quoted" & <safe>', data: [11, null, 33], stroke: false, fill: false,
  range: [[1, 2], null, [3, 4]], color: '#123456', stack: 'revenue', curve: 'linear',
  dash: 'dotted', seriesHidden: false, connectNulls: false, showMarks: false,
  symbol: 'circle', pointSymbols: { 0: 'diamond' }, pointColors: { 0: '#123456' },
  pointWidths: { 0: 0 }, overlay: false, widthRatio: 0, seriesId: 'revenue',
  yAxisIndex: 0, dashAfter: 0, hollow: false, lineWidth: 0, markSize: 0,
};
const structured = { data: 'data', range: 'range', pointSymbols: 'point-symbols', pointColors: 'point-colors', pointWidths: 'point-widths' };
const scalar = { seriesHidden: 'series-hidden', connectNulls: 'connect-nulls', showMarks: 'show-marks', widthRatio: 'width-ratio', seriesId: 'series-id', yAxisIndex: 'y-axis-index', dashAfter: 'dash-after', lineWidth: 'line-width', markSize: 'mark-size' };

async function stream(tree) {
  let html = '';
  await new Promise((resolve, reject) => {
    const sink = new Writable({ write(chunk, _encoding, callback) { html += chunk; callback(); } });
    sink.on('finish', resolve);
    const renderer = renderToPipeableStream(tree, { onAllReady() { renderer.pipe(sink); }, onError: reject });
  });
  return new JSDOM(html).window.document;
}

test('all 24 descriptor fields survive React SSR, including structured values, false, zero and escaped strings', async () => {
  assert.equal(Object.keys(values).length, 24);
  const html = renderToStaticMarkup(await AwcChartSeries(values));
  const document = new JSDOM(html).window.document;
  const descriptor = document.querySelector('awc-chart-series');
  for (const [key, value] of Object.entries(values)) {
    if (structured[key]) assert.deepEqual(JSON.parse(descriptor.getAttribute(structured[key])), value, key);
    else assert.equal(descriptor.getAttribute(scalar[key] || key), String(value), key);
  }
  assert.equal(document.querySelector('safe'), null);
});

for (const [tag, Component] of [['awc-line-chart', AwcLineChart], ['awc-area-chart', AwcAreaChart], ['awc-bar-chart', AwcBarChart]]) {
  test(`${tag} renders populated nested React descriptors into its initial accessible table`, async () => {
    const document = await stream(React.createElement(Component, {
      label: 'Chart title', series: [{ label: 'Legacy fallback', data: [99] }],
    }, React.createElement(AwcChartSeries, { label: 'Actual series', data: [11, null, 33], seriesHidden: false }),
    React.createElement(AwcChartSeries, { slot: 'header', label: 'Ignored header', data: [55] })));
    const chart = document.querySelector(tag);
    const shadow = chart.querySelector('template').content;
    const table = shadow.querySelector('table');
    assert.match(table.textContent, /Actual series/);
    assert.deepEqual([...table.querySelectorAll('tbody td')].map(cell => cell.textContent.trim()), ['11', '—', '33']);
    assert.doesNotMatch(table.textContent, /Legacy fallback|Ignored header/);
    assert.deepEqual(JSON.parse(chart.querySelector('awc-chart-series').getAttribute('data')), [11, null, 33]);
  });

  test(`${tag} hydrate accepts serialized descriptor data and rejects malformed JSON safely`, async () => {
    for (const [data, expected] of [['[11,22,33]', ['11', '22', '33']], ['not-json', []], ['{}', []]]) {
      const result = await renderToString(`<${tag} label="Chart"><awc-chart-series label="Actual series" data="${data}"></awc-chart-series></${tag}>`, {
        fullDocument: false, serializeShadowRoot: 'declarative-shadow-dom',
      });
      assert.deepEqual(result.diagnostics.filter(diagnostic => diagnostic.level === 'error'), [], data);
      const document = new JSDOM(result.html).window.document;
      const table = document.querySelector(tag).querySelector('template').content.querySelector('table');
      assert.deepEqual([...table.querySelectorAll('tbody td')].map(cell => cell.textContent.trim()), expected, data);
    }
  });
}

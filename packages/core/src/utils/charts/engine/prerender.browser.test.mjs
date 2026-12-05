// Run from packages/core: node --test src/utils/charts/engine/prerender.browser.test.mjs
// Bundles only chart sources in memory; never writes shared Core build outputs.
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import puppeteer from 'puppeteer';
import { paintedGeometry } from './test-utils/painted-geometry.mjs';

let browser, bundle;
before(async () => {
  const result = await build({
    stdin: { contents: `
      export { Build } from '@stencil/core';
      export { drawSceneCanvas } from './renderer-canvas';
      export { drawSceneSvg } from './renderer-svg';
      export { computeLayout } from './layout';
      export { computeBarLayout } from './bar-layout';
      export { computePieLayout } from './pie-layout';
      export { LineChartEngine } from './chart';
      export { BarChartEngine } from './bar-chart';
      export { PieChartEngine } from './pie-chart';
      export { readMdChartTheme } from '../theme';
    `, resolveDir: fileURLToPath(new URL('.', import.meta.url)), loader: 'ts' },
    bundle: true, write: false, format: 'iife', globalName: 'charts',
    plugins: [{ name: 'chart-test-build-flags', setup(b) {
      b.onResolve({ filter: /^@stencil\/core$/ }, () => ({ path: 'flags', namespace: 'test' }));
      b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: 'export const Build = { isServer: false };' }));
    } }],
  });
  bundle = result.outputFiles[0].text;
  browser = await puppeteer.launch({ headless: 'shell', args: ['--no-sandbox'], executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH });
});
after(async () => { await browser?.close(); });

async function pageWithCharts() {
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 500, deviceScaleFactor: 1 });
  await page.setContent('<style>body{margin:0;background:white;font-family:Arial}</style>');
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => {
    window.fixture = (kind, color = '#6750a4') => {
      const t = charts.readMdChartTheme(document.body);
      const theme = { ...t, gridLineColor: t.gridColor };
      const series = [{ label: 'One', color, data: [-3, 5, 2, null, 8], curve: 'smooth', connectNulls: false, showMarks: true, hidden: false }];
      if (['bar', 'chevron', 'polar'].includes(kind)) {
        return { theme, Engine: charts.BarChartEngine, layout: charts.computeBarLayout,
          spec: { series, categories: ['A', 'B', 'C', 'D', 'E'], categoryFormatter: String, valueScale: 'value', valueFormatter: String,
            stack: 'none', horizontal: false, categoryGapRatio: .3, barGapRatio: .2, cornerRadius: 6, showLabels: true, legend: 'top', polar: kind === 'polar' } };
      }
      if (['pie', 'donut', 'partial', 'single'].includes(kind)) {
        return { theme, Engine: charts.PieChartEngine, layout: charts.computePieLayout,
          spec: { data: (kind === 'single' ? [10] : [3, 8, .2]).map((value, i) => ({ label: `Slice ${i}`, value, color: [color, '#7d5260', '#625b71'][i] })),
            innerRadius: kind === 'pie' || kind === 'single' ? '0%' : '60%', outerRadius: '80%', startAngleDeg: 90, endAngleDeg: kind === 'partial' ? -90 : -270,
            paddingAngleDeg: 2, cornerRadius: 7, showLabels: true, highlight: 'none', legend: 'top', valueFormatter: String } };
      }
      return { theme, Engine: charts.LineChartEngine, layout: charts.computeLayout,
        spec: { series, xValues: ['A', 'B', 'C', 'D', 'E'], xScale: 'category', xFormatter: String, yScale: 'value', yFormatter: String,
          stack: 'none', area: kind !== 'line', legend: kind === 'sparkline' ? 'none' : 'top', compact: kind === 'sparkline' } };
    };
    window.comparePng = async (one, two) => {
      const read = async src => { const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0); return ctx.getImageData(0, 0, c.width, c.height).data; };
      const a = await read(one), b = await read(two);
      let absolute = 0, strong = 0, foreground = 0;
      for (let i = 0; i < a.length; i += 4) {
        const diff = Math.max(...[0, 1, 2].map(ch => Math.abs(a[i + ch] - b[i + ch])));
        absolute += [0, 1, 2].reduce((sum, ch) => sum + Math.abs(a[i + ch] - b[i + ch]), 0);
        if (diff > 40) strong++;
        if (Math.min(a[i], a[i + 1], a[i + 2]) < 230) foreground++;
      }
      return { meanChannelError: absolute / (a.length / 4 * 3), stronglyDifferentFraction: strong / (a.length / 4), foreground };
    };
  });
  return page;
}

for (const kind of ['line', 'area', 'sparkline', 'bar', 'chevron', 'polar', 'pie', 'donut', 'partial', 'single']) {
  test(`${kind}: serialized SVG agrees visually with the same Canvas2D painter`, async () => {
    const page = await pageWithCharts();
    try {
      await page.evaluate(kind => {
        const f = fixture(kind), scene = f.layout(f.spec, f.theme, 428, 188);
        if (kind === 'chevron') scene.bars = scene.bars.map(b => ({ ...b, arrow: 1 }));
        const svg = charts.drawSceneSvg(scene, document); svg.style.width = '428px'; svg.style.height = '188px';
        document.body.appendChild(svg);
        const canvas = document.createElement('canvas'); canvas.width = 428; canvas.height = 188;
        canvas.style.cssText = 'position:absolute;left:440px;top:0;width:428px;height:188px';
        document.body.appendChild(canvas); charts.drawSceneCanvas(canvas.getContext('2d'), scene);
      }, kind);
      const a = await page.screenshot({ clip: { x: 0, y: 0, width: 428, height: 188 }, encoding: 'base64' });
      const b = await page.screenshot({ clip: { x: 440, y: 0, width: 428, height: 188 }, encoding: 'base64' });
      const comparison = await page.evaluate((a, b) => comparePng(a, b), a, b);
      assert(comparison.foreground > 100, JSON.stringify(comparison));
      assert(comparison.meanChannelError < 1, JSON.stringify(comparison));
      assert(comparison.stronglyDifferentFraction < .01, JSON.stringify(comparison));
    } finally { await page.close(); }
  });
}

for (const width of [320, 988]) for (const dark of [false, true]) {
  test(`DSD hosts: ${width}px ${dark ? 'dark' : 'light'} initial/final coherence and atomic adoption`, async () => {
    const page = await pageWithCharts();
    try {
      await page.evaluate(({ width, dark }) => {
        document.body.style.background = dark ? '#141218' : '#fff';
        document.body.style.setProperty('--md-sys-color-primary', dark ? '#d0bcff' : '#6750a4');
        document.body.style.setProperty('--md-sys-color-on-surface', dark ? '#e6e1e5' : '#1c1b1f');
        document.body.style.setProperty('--md-sys-color-outline-variant', dark ? '#49454f' : '#cac4d0');
        charts.Build.isServer = true;
        const f = fixture('area', 'var(--md-sys-color-primary)');
        const container = document.createElement('div'); container.style.cssText = `position:relative;width:${width}px;height:188px`;
        document.body.appendChild(container);
        const engine = new f.Engine(container, false, { width, height: 188 }); engine.setSpec(f.spec, f.theme);
        const html = container.innerHTML; engine.dispose(); container.remove();
        // HTML parsing creates two real independent declarative shadow roots.
        document.body.insertAdjacentHTML('beforeend', '<div id="mount"></div>');
        document.querySelector('#mount').setHTMLUnsafe([0, 1].map(i => `<div id="host-${i}" style="position:relative;width:${width}px;height:188px"><template shadowrootmode="open"><div id="plot" style="position:relative;width:100%;height:100%">${html}</div></template></div>`).join(''));
        // The real server cannot read an external token sheet. Apply typography
        // only after serialization so this catches fallback-font adoption shifts.
        document.body.style.setProperty('--md-sys-typescale-label-medium-font-family', 'Roboto, sans-serif');
        document.body.style.setProperty('--md-sys-typescale-label-medium-font', '500 12px Roboto, sans-serif');
        window.cold = [...document.querySelectorAll('#mount > div')].map(host => ({
          fonts: [...host.shadowRoot.querySelectorAll('[data-key]')].map(e => getComputedStyle(e).fontFamily),
          html: host.shadowRoot.querySelector('#plot').innerHTML,
          texts: [...host.shadowRoot.querySelectorAll('[data-key]')].map(e => e.textContent),
          buttons: host.shadowRoot.querySelectorAll('button').length,
        }));
        charts.Build.isServer = false;
      }, { width, dark });
      const before = await page.screenshot({ clip: { x: 0, y: 0, width, height: 188 }, encoding: 'base64' });
      // Exact comparisons at identical screen coordinates: removing another
      // shadow root's definitions must not change this host's pixels at all.
      // Distinct palettes expose accidental cross-root fragment resolution.
      await page.evaluate(() => document.querySelector('#host-1').style.setProperty('--md-sys-color-primary', '#00aa44'));
      const second = await page.screenshot({ clip: { x: 0, y: 188, width, height: 188 }, encoding: 'base64' });
      const distinct = await page.evaluate((a, b) => comparePng(a, b), before, second);
      assert(distinct.meanChannelError > 1, 'each DSD host must resolve its own palette');
      for (const [index, original] of [[0, before], [1, second]]) {
        await page.evaluate(index => {
          window.otherFrame = document.querySelector(`#host-${1 - index}`).shadowRoot.querySelector('[data-md-chart-prerender]');
          otherFrame.remove();
        }, index);
        const isolated = await page.screenshot({ clip: { x: 0, y: index * 188, width, height: 188 }, encoding: 'base64' });
        const scoped = await page.evaluate((a, b) => comparePng(a, b), original, isolated);
        assert.deepEqual(scoped, { meanChannelError: 0, stronglyDifferentFraction: 0, foreground: scoped.foreground });
        await page.evaluate(index => {
          document.querySelector(`#host-${1 - index}`).shadowRoot.querySelector('#plot').appendChild(otherFrame);
        }, index);
      }
      await page.evaluate(() => document.querySelector('#host-1').style.removeProperty('--md-sys-color-primary'));
      const handoff = await page.evaluate(() => {
        const f = fixture('area', getComputedStyle(document.body).getPropertyValue('--md-sys-color-primary').trim());
        return [...document.querySelectorAll('#mount > div')].map((host, i) => {
          const plot = host.shadowRoot.querySelector('#plot'), svg = plot.querySelector('[data-md-chart-prerender]');
          const actualRemove = svg.remove.bind(svg); let paintedBeforeRemoval = false;
          svg.remove = () => { const c = plot.querySelector('canvas'), ctx = c.getContext('2d');
            paintedBeforeRemoval = ctx.getImageData(0, 0, c.width, c.height).data.some((v, j) => j % 4 === 3 && v > 0);
            actualRemove(); };
          const engine = new f.Engine(plot); engine.setSpec(f.spec, f.theme);
          const texts = [...plot.querySelectorAll('[data-key]')].map(e => e.textContent);
          return { paintedBeforeRemoval, svgs: plot.querySelectorAll('svg').length, canvases: plot.querySelectorAll('canvas').length,
            buttons: plot.querySelectorAll('button').length, oldButtons: cold[i].buttons, texts, oldTexts: cold[i].texts,
            fonts: [...plot.querySelectorAll('[data-key]')].map(e => getComputedStyle(e).fontFamily), oldFonts: cold[i].fonts,
            opacity: plot.querySelector('canvas').style.opacity };
        });
      });
      for (const state of handoff) {
        assert(state.paintedBeforeRemoval); assert.equal(state.svgs, 0); assert.equal(state.canvases, 1);
        assert.deepEqual(state.fonts, state.oldFonts); assert.equal(state.buttons, state.oldButtons); assert.deepEqual(state.texts, state.oldTexts); assert.notEqual(state.opacity, '0');
      }
      const after = await page.screenshot({ clip: { x: 0, y: 0, width, height: 188 }, encoding: 'base64' });
      const comparison = await page.evaluate((a, b) => comparePng(a, b), before, after);
      if (process.env.CHART_PRERENDER_ARTIFACTS) {
        await mkdir(process.env.CHART_PRERENDER_ARTIFACTS, { recursive: true });
        for (const [phase, png] of [['before', before], ['after', after]]) await writeFile(`${process.env.CHART_PRERENDER_ARTIFACTS}/${width}-${dark ? 'dark' : 'light'}-${phase}.png`, Buffer.from(png, 'base64'));
      }
      assert(comparison.meanChannelError < 1.5, JSON.stringify(comparison));
      assert(comparison.stronglyDifferentFraction < .02, JSON.stringify(comparison));
    } finally { await page.close(); }
  });
}

// Responsive source-engine contract. Actual built Core adoption is separately
// qualified after the coordinated build; these cases never replace that gate.
for (const kind of ['area', 'pie']) for (const width of [320, 988]) {
  test(`responsive frame: ${kind} ${width}px keeps unscaled text and coherent geometry`, async t => {
    const page = await pageWithCharts();
    try {
      const scaling = await page.evaluate(({ width, kind }) => {
        charts.Build.isServer = true;
        const f = fixture(kind); f.spec.legend = 'none';
        const plot = document.createElement('div'); plot.id = 'plot'; plot.style.cssText = `position:relative;width:${width}px;height:188px`;
        document.body.appendChild(plot);
        const engine = new f.Engine(plot); engine.setSpec(f.spec, f.theme);
        const svg = plot.querySelector('svg'), matrix = svg.getScreenCTM();
        const html = plot.innerHTML; engine.dispose(); plot.innerHTML = html;
        window.initialLabels = [...plot.querySelectorAll('[data-key]')].map(e => ({key:e.dataset.key, text:e.textContent, size:getComputedStyle(e).fontSize, rect:e.getBoundingClientRect().toJSON()}));
        return { reference: plot.querySelector('[data-md-chart-prerender]').dataset.referenceWidth, viewBox: svg.getAttribute('viewBox'), x: matrix.a, y: matrix.d, labels: initialLabels };
      }, { width, kind });
      assert.equal(scaling.reference, '288');
      assert(scaling.labels.every(e => e.rect.height > 0 && e.rect.height < 30), 'text retains readable CSS-pixel size');
      if (kind === 'pie') assert.equal(scaling.x, scaling.y, 'a pie must remain circular at both widths');
      const before = await page.screenshot({ clip: { x: 0, y: 0, width, height: 188 }, encoding: 'base64' });
      const adopted = await page.evaluate(kind => {
        charts.Build.isServer = false;
        const f = fixture(kind); f.spec.legend = 'none';
        const plot = document.querySelector('#plot'), engine = new f.Engine(plot);
        engine.setSpec(f.spec, f.theme);
        const labels = [...plot.querySelectorAll('[data-key]')].map(e => ({key:e.dataset.key, text:e.textContent, size:getComputedStyle(e).fontSize, rect:e.getBoundingClientRect().toJSON()}));
        return { labels, frames: plot.querySelectorAll('[data-md-chart-prerender]').length, opacity: plot.querySelector('canvas').style.opacity };
      }, kind);
      assert.equal(adopted.frames, 0); assert.notEqual(adopted.opacity, '0');
      for (const before of scaling.labels) {
        const after = adopted.labels.find(e => e.key === before.key && e.text === before.text);
        if (after) { assert.equal(after.size, before.size); assert(Math.abs(after.rect.height - before.rect.height) < .1); }
      }
      const after = await page.screenshot({ clip: { x: 0, y: 0, width, height: 188 }, encoding: 'base64' });
      const correction = await page.evaluate((a, b) => comparePng(a, b), before, after);
      t.diagnostic(JSON.stringify({ kind, width, scaling, correction, initialTicks: scaling.labels.length, finalTicks: adopted.labels.length }));
      assert(correction.meanChannelError < 1.5, JSON.stringify(correction));
      assert(correction.stronglyDifferentFraction < .02, JSON.stringify(correction));
      if (process.env.CHART_PRERENDER_ARTIFACTS) {
        await mkdir(process.env.CHART_PRERENDER_ARTIFACTS, { recursive: true });
        for (const [phase, png] of [['before', before], ['after', after]]) await writeFile(`${process.env.CHART_PRERENDER_ARTIFACTS}/estimated-${kind}-${width}-${phase}.png`, Buffer.from(png, 'base64'));
      }
    } finally { await page.close(); }
  });
}

// Regression from actual built Core: a compact 120×32 reference expands to a
// tall host with fractional (5.5px) plot gutters. Matching scene coordinates
// alone missed Chromium snapping the SVG's layout origin before rasterization.
for (const width of [320, 988]) for (const dpr of [1, 2]) {
  test(`fractional SVG origin: dark sparkline ${width}px DPR ${dpr}`, async t => {
    const page = await pageWithCharts();
    try {
      await page.setViewport({ width: 1100, height: 500, deviceScaleFactor: dpr });
      await page.evaluate(width => {
        document.body.style.background = '#141218';
        document.body.style.setProperty('--md-sys-color-primary', '#d0bcff');
        charts.Build.isServer = true;
        const f = fixture('sparkline', 'var(--md-sys-color-primary)');
        const data = [4, 9, 7, 10, 8, 12, 6, 13, 9, 11, 7, 14];
        f.spec.area = false; f.spec.xValues = data.map((_, i) => i);
        Object.assign(f.spec.series[0], { data, connectNulls: true, showMarks: false, markIndices: [0, 11] });
        const plot = document.createElement('div'); plot.id = 'plot'; plot.style.cssText = `position:relative;width:${width}px;height:220px`;
        document.body.appendChild(plot);
        const engine = new f.Engine(plot, false, { width: 120, height: 32 }); engine.setSpec(f.spec, f.theme);
        const html = plot.innerHTML; engine.dispose(); plot.innerHTML = html;
        window.sparkSpec = f.spec;
      }, width);
      const before = await page.screenshot({ clip: { x: 0, y: 0, width, height: 220 }, encoding: 'base64' });
      const handoff = await page.evaluate(() => {
        charts.Build.isServer = false;
        const plot = document.querySelector('#plot'), f = fixture('sparkline', '#d0bcff');
        sparkSpec.series[0].color = '#d0bcff';
        const engine = new f.Engine(plot); engine.setSpec(sparkSpec, f.theme);
        return { remaining: plot.querySelectorAll('[data-md-chart-prerender]').length, opacity: plot.querySelector('canvas').style.opacity };
      });
      assert.equal(handoff.remaining, 0); assert.notEqual(handoff.opacity, '0');
      const after = await page.screenshot({ clip: { x: 0, y: 0, width, height: 220 }, encoding: 'base64' });
      const comparison = await page.evaluate((a, b) => comparePng(a, b), before, after);
      t.diagnostic(JSON.stringify(comparison));
      assert(comparison.meanChannelError < 2, JSON.stringify(comparison));
      assert(comparison.stronglyDifferentFraction < .03, JSON.stringify(comparison));
    } finally { await page.close(); }
  });
}


test('deferred chart color cannot become an SVG paint resource', async () => {
  const page = await pageWithCharts();
  try {
    const result = await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0"><defs><linearGradient id="user-paint"><stop stop-color="lime"/></linearGradient></defs></svg>');
      const { spec, theme, layout } = fixture('line', 'var(--chart-color)');
      const svg = charts.drawSceneSvg(layout(spec, theme, 320, 188), document);
      document.body.appendChild(svg);
      const path = Array.from(svg.querySelectorAll('path')).find(p => p.getAttribute('stroke')?.includes('--chart-color'));
      svg.style.setProperty('--chart-color', '#6750a4');
      const valid = getComputedStyle(path).stroke;
      svg.style.setProperty('--chart-color', 'url(#user-paint)');
      const substituted = getComputedStyle(path).stroke;
      // A raw SVG variable would resolve this local paint server. No external
      // URL or network request is involved in this regression.
      const control = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      control.setAttribute('stroke', 'var(--chart-color)'); svg.appendChild(control);
      return { valid, substituted, control: getComputedStyle(control).stroke };
    });
    assert.equal(result.valid, 'color(srgb 0.403922 0.313726 0.643137)');
    assert.match(result.control, /url\(/);
    assert.equal(result.substituted, 'none');
  } finally { await page.close(); }
});

// The SSR grid reserves the real CSS width. Live layout must use that same
// fractional extent, not the integer offsetWidth that shifted build9's plot.
for (const kind of ['area', 'bar', 'pie']) for (const hostWidth of [320, 988]) {
  test(`fractional side legend: ${kind} at ${hostWidth}px reserves its measured width`, async () => {
    const page = await pageWithCharts();
    try {
      const state = await page.evaluate(({ kind, hostWidth }) => {
        const width = hostWidth - 32, height = 188;
        const f = fixture(kind), labels = ['North America desktop', 'North America mobile', 'European subscriptions', 'Asia Pacific subscriptions'];
        f.spec.legend = 'left';
        if (kind === 'pie') f.spec.data = labels.map((label, i) => ({ ...f.spec.data[i % f.spec.data.length], label }));
        else f.spec.series = labels.map((label, i) => ({ ...f.spec.series[0], label, color: ['#6750a4', '#7d5260', '#625b71', '#b3261e'][i] }));
        const plot = document.createElement('div'); plot.style.cssText = `position:relative;width:${width}px;height:${height}px`;
        document.body.appendChild(plot);
        const engine = new f.Engine(plot, true);
        try {
          engine.setSpec(f.spec, f.theme);
          const legend = plot.querySelector('[part="legend"]'), extent = legend.getBoundingClientRect().width;
          const ctx = plot.querySelector('canvas').getContext('2d'); ctx.font = `400 ${f.theme.labelSize}px ${f.theme.fontFamily}`;
          const expected = f.layout({ ...f.spec, legendExtent: extent }, f.theme, width, height, text => ctx.measureText(text).width);
          return { extent, integerExtent: legend.offsetWidth, actualPlot: engine.getScene().plot, expectedPlot: expected.plot };
        } finally { engine.dispose(); plot.remove(); }
      }, { kind, hostWidth });
      assert.notEqual(state.extent, state.integerExtent, 'fixture must exercise an actual fractional CSS width');
      assert.deepEqual(state.actualPlot, state.expectedPlot, 'live plot must reserve the full DOM legend extent');
    } finally { await page.close(); }
  });
}

// A zero-layout server frame is serialized into real DSD, then adopted by the
// live source engine. Built-component qualification remains a separate gate.
async function reviewFrame(page, options) {
  await page.evaluate(options => {
    const { kind, width, height, dir = 'ltr', changes = {} } = options;
    window.reviewOptions = options;
    window.reviewFixture = () => { const f = fixture(kind); Object.assign(f.spec, { legend: 'none' }, changes); if (f.spec.legend !== 'none' && f.spec.series?.length === 1) f.spec.series.push({ ...f.spec.series[0], label: 'Second series', color: '#7d5260' }); return f; };
    const server = document.createElement('div'); server.dir = dir; server.style.display = 'none'; document.body.appendChild(server);
    charts.Build.isServer = true;
    const f = reviewFixture(), engine = new f.Engine(server); engine.setSpec(f.spec, f.theme);
    window.reviewReference = engine.getScene(); const html = server.innerHTML;
    engine.dispose(); server.remove(); charts.Build.isServer = false;
    const mount = document.createElement('div'); document.body.appendChild(mount);
    mount.setHTMLUnsafe(`<div id="review-host" dir="${dir}" style="width:${width}px;height:${height}px"><template shadowrootmode="open"><div id="review-plot" style="position:relative;width:100%;height:100%">${html}</div></template></div>`);
    if (options.rootFont) document.documentElement.style.fontSize = options.rootFont;
    for (const [name, value] of Object.entries(options.tokens ?? {})) document.body.style.setProperty(name, value);
    window.reviewInspect = () => {
      const plot = document.querySelector('#review-host').shadowRoot.querySelector('#review-plot'), p = plot.getBoundingClientRect();
      const rect = el => { const r = el.getBoundingClientRect(); return { x:r.x-p.x,y:r.y-p.y,width:r.width,height:r.height }; };
      const svg = plot.querySelector('[data-md-chart-plot] > svg'), matrix = svg?.getScreenCTM();
      return { legend: plot.querySelector('[part="legend"]') && rect(plot.querySelector('[part="legend"]')),
        direction: getComputedStyle(plot.querySelector('[part="legend"]') ?? plot).direction,
        bars: [...plot.querySelectorAll('[data-md-chart-rect]')].map(rect),
        matrix: matrix && { a:matrix.a,d:matrix.d,e:matrix.e-p.x,f:matrix.f-p.y },
        labels: [...plot.querySelectorAll('[data-key]')].map(el => ({key:el.dataset.key,text:el.textContent,size:getComputedStyle(el).fontSize})),
        otherLabels: [...plot.querySelectorAll('span[style]')].filter(el=>!el.dataset.key&&!el.closest('[part="legend"]')).map(el=>({key:el.dataset.k??'',text:el.textContent,size:getComputedStyle(el).fontSize})),
        frames:plot.querySelectorAll('[data-md-chart-prerender]').length };
    };
  }, options);
  return page.evaluate(() => reviewInspect());
}
async function adoptReviewFrame(page) {
  return page.evaluate(() => {
    const plot=document.querySelector('#review-host').shadowRoot.querySelector('#review-plot'), f=reviewFixture();
    const engine=new f.Engine(plot); engine.setSpec(f.spec,f.theme); window.reviewEngine=engine;
    return { ...reviewInspect(), scene:engine.getScene() };
  });
}

for (const [width,height] of [[320,188],[800,188],[240,360]]) {
  test(`review polar frame: ${width}x${height} preserves circular geometry at adoption`, async () => {
    const page=await pageWithCharts();
    try {
      const before=await reviewFrame(page,{kind:'polar',width,height});
      const reference=await page.evaluate(()=>reviewReference);
      assert.equal(before.matrix.a,before.matrix.d,'polar circles must never become ellipses');
      const after=await adoptReviewFrame(page); assert.equal(after.frames,0);
      const initial=reference.slices.find(s=>s.seriesIndex===0), final=after.scene.slices.find(s=>s.seriesIndex===0);
      assert(Math.abs(initial.outerR*before.matrix.a-final.outerR)<1,'polar radius changed');
      assert(Math.abs(initial.cx*before.matrix.a+before.matrix.e-final.cx)<1,'polar center x changed');
      assert(Math.abs(initial.cy*before.matrix.d+before.matrix.f-final.cy)<1,'polar center y changed');
    } finally {await page.close();}
  });
}
for (const horizontal of [false,true]) for (const [width,height] of [[320,188],[800,360]]) {
  test(`review fixed bar width: ${horizontal?'horizontal':'vertical'} ${width}x${height}`, async () => {
    const page=await pageWithCharts();
    try {
      const before=await reviewFrame(page,{kind:'bar',width,height,changes:{barWidth:10,horizontal,showLabels:false}});
      const after=await adoptReviewFrame(page); assert.equal(before.bars.length,after.scene.bars.length);
      for (const [i,bar] of before.bars.entries()) {
        const live=after.scene.bars[i]; assert.equal(horizontal?bar.height:bar.width,10);
        assert.equal(horizontal?live.h:live.w,10);
        assert(Math.abs((horizontal?bar.y+bar.height/2:bar.x+bar.width/2)-(horizontal?live.y+live.h/2:live.x+live.w/2))<1,'fixed bar left its responsive slot center');
      }
    } finally {await page.close();}
  });
}
for (const dir of ['ltr','rtl']) for (const legend of ['left','right']) for (const [width,height] of [[320,188],[800,188],[320,320]]) {
  test(`review physical side legend: ${legend} ${dir} ${width}x${height}`, async () => {
    const page=await pageWithCharts();
    try {
      const before=await reviewFrame(page,{kind:'area',width,height,dir,changes:{legend}});
      const after=await adoptReviewFrame(page); assert.equal(before.direction,dir); assert.equal(after.direction,dir);
      for (const key of ['x','y','width','height']) assert(Math.abs(before.legend[key]-after.legend[key])<1,`${dir} legend ${key} changed: ${JSON.stringify({before:before.legend,after:after.legend})}`);
    } finally {await page.close();}
  });
}
for (const density of [-8,2]) {
  test(`review symbolic type sizes: late CSS tokens and density ${density}`, async () => {
    const page=await pageWithCharts();
    try {
      const before=await reviewFrame(page,{kind:'line',width:800,height:260,changes:{title:'Title',subtitle:'Subtitle'},tokens:{'--md-sys-typescale-label-small-size':'13px','--md-sys-typescale-title-small-size':'18px','--md-sys-density-scale':String(density)}});
      const after=await adoptReviewFrame(page);
      for (const label of before.labels) {
        assert.equal(label.size,`${Math.max(label.key==='title'?11:9,(label.key==='title'?18:13)+density*.5)}px`,label.key);
        const live=after.labels.find(x=>x.key===label.key&&x.text===label.text); if(live)assert.equal(label.size,live.size,label.key);
      }
    } finally {await page.close();}
  });
}

for(const [width,height]of [[220,150],[240,360]])test(`P2 polar painted stroke/caps: ${width}x${height}`,async()=>{
  const page=await pageWithCharts();try{
    await reviewFrame(page,{kind:'polar',width,height,changes:{categories:['A','B','C'],series:[{label:'One',data:[1,3,2],color:'#6750a4'}]}});
    const before=await page.screenshot({clip:{x:0,y:0,width,height},encoding:'base64'});
    const afterState=await adoptReviewFrame(page);const s=afterState.scene.slices.find(s=>s.seriesIndex===0&&s.dataIndex===0);
    const rays=[(s.startAngle+s.endAngle)/2,s.startAngle].map(angle=>({cx:s.cx,cy:s.cy,angle,mid:(s.innerR+s.outerR)/2,span:(s.outerR-s.innerR)/2+3}));
    const after=await page.screenshot({clip:{x:0,y:0,width,height},encoding:'base64'});
    const a=await paintedGeometry(page,before,rays),b=await paintedGeometry(page,after,rays);
    for(let i=0;i<2;i++)for(const edge of ['inner','outer']){assert(Number.isFinite(a.edges[i][edge]));assert(Number.isFinite(b.edges[i][edge]));assert(Math.abs(a.edges[i][edge]-b.edges[i][edge])<=1,JSON.stringify({a:a.edges,b:b.edges,part:i?'cap':'body'}));}
  }finally{await page.close();}
});
for(const horizontal of [false,true])for(const stack of ['none','normal'])for(const [width,height]of [[120,120],[800,360]])test(`P2 chevron paint: ${horizontal?'horizontal':'vertical'} ${stack} ${width}x${height}`,async()=>{
  const page=await pageWithCharts();try{
    const values=[1,3,2,1,2,3,2,1,3],series=[{label:'A',data:values,color:'#6750a4'},{label:'B',data:values.map(v=>v+1),color:'#e04080'}];
    await reviewFrame(page,{kind:'bar',width,height,changes:{series,categories:values.map((_,i)=>String(i)),horizontal,stack,chevron:true,barWidth:10,showLabels:false}});
    const paths=await page.evaluate(()=>[...document.querySelector('#review-host').shadowRoot.querySelectorAll('[data-md-chart-chevron]')].map(e=>getComputedStyle(e).clipPath));
    assert.equal(paths.length,18);assert(paths.every(p=>p.startsWith('polygon(')),'inspect actual arrow clipping paths');
    const before=await page.screenshot({clip:{x:0,y:0,width,height},encoding:'base64'});
    const live=await adoptReviewFrame(page);
    for(const bar of live.scene.bars)assert.equal(horizontal?bar.h:bar.w,Math.min(10,bar.widthLimit.slot));
    const after=await page.screenshot({clip:{x:0,y:0,width,height},encoding:'base64'});
    const a=await paintedGeometry(page,before),b=await paintedGeometry(page,after);
    for(let color=0;color<2;color++){
      const order=(x,y)=>horizontal?x.minY-y.minY:x.minX-y.minX;a.components[color].sort(order);b.components[color].sort(order);
      assert.equal(a.components[color].length,9);assert.equal(b.components[color].length,9);
      for(let i=0;i<9;i++)for(const edge of ['minX','maxX','minY','maxY'])assert(Math.abs(a.components[color][i][edge]-b.components[color][i][edge])<=1,JSON.stringify({color,i,edge,a:a.components[color][i],b:b.components[color][i]}));
    }
  }finally{await page.close();}
});
for(const kind of ['free','range','total','end'])for(const density of [-8,2])test(`P2 symbolic label layer: ${kind} density ${density}`,async()=>{
  const page=await pageWithCharts();try{
    const changes=kind==='end'?{seriesLabels:true}:kind==='range'?{showLabels:true,series:[{label:'A',color:'#6750a4',data:[],range:[[1,3],[2,5],[1,4]]}],categories:['A','B','C']}:kind==='total'?{showLabels:false,showTotals:true,stack:'normal',series:[{label:'A',color:'#6750a4',data:[1,3,2]},{label:'B',color:'#e04080',data:[2,1,3]}],categories:['A','B','C']}:{showLabels:true};
    const before=await reviewFrame(page,{kind:kind==='end'?'line':'bar',width:800,height:360,changes,tokens:{'--md-sys-typescale-label-small-size':'13px','--md-sys-density-scale':String(density)}});
    const after=await adoptReviewFrame(page);const expected=`${Math.max(9,13+density*.5)+(kind==='end'?1:0)}px`;
    assert(before.otherLabels.length>0);assert(after.otherLabels.length>0);
    for(const l of [...before.otherLabels,...after.otherLabels])assert.equal(l.size,expected,`${kind}: ${l.text}`);
  }finally{await page.close();}
});
for(const [label,title,expected]of [['13px','18px',[14,19]],['1rem','1.25rem',[21,26]],['calc(1rem + 3px)','calc(1.25rem + 2px)',[24,28]]])test(`P2 host CSS pixels: ${label}`,async()=>{
  const page=await pageWithCharts();try{
    const before=await reviewFrame(page,{kind:'line',width:800,height:300,rootFont:'20px',changes:{title:'Title'},tokens:{'--md-sys-typescale-label-small-size':label,'--md-sys-typescale-title-small-size':title,'--md-sys-density-scale':'2'}});
    const after=await adoptReviewFrame(page);
    for(const l of [...before.labels,...after.labels])assert.equal(l.size,`${expected[l.key==='title'?1:0]}px`,l.key);
    const leak=await page.evaluate(()=>{const host=document.querySelector('#review-host'),before=host.shadowRoot.childNodes.length;for(let i=0;i<50;i++)charts.readMdChartTheme(host);return{before,after:host.shadowRoot.childNodes.length};});assert.equal(leak.before,leak.after,'font probes must not accumulate');
  }finally{await page.close();}
});

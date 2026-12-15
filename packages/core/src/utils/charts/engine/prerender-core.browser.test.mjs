// Run only after the parent-coordinated Core build. Uses hydrate + shipped web
// components directly: no source bundle, replacement engine or manual handoff.
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { paintedGeometry } from './test-utils/painted-geometry.mjs';
import { renderToString } from '../../../../hydrate/index.mjs';

const core = fileURLToPath(new URL('../../../../', import.meta.url));
const out = process.env.CHART_PRERENDER_ARTIFACTS;
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const data = [4, 9, 7, 10, 8, 12, 6, 13, 9, 11, 7, 14];
const series = [{ label: 'Visits', data }];
const fixtures = [
  { name: 'area', tag: 'awc-area-chart', props: { label: 'Monthly traffic', series, xAxis: { data: months }, legend: 'none' } },
  { name: 'line', tag: 'awc-line-chart', props: { label: 'Monthly traffic', series, xAxis: { data: months }, showMarks: true, legend: 'none' } },
  { name: 'bar', tag: 'awc-bar-chart', props: { label: 'Monthly traffic', series, xAxis: { data: months }, showLabels: true, legend: 'none' } },
  { name: 'pie', tag: 'awc-pie-chart', props: { label: 'Traffic sources', data: [{ label: 'Desktop', value: 55 }, { label: 'Mobile', value: 35 }, { label: 'Tablet', value: 10 }], showLabels: true, legend: 'none' } },
  { name: 'sparkline', tag: 'awc-sparkline', props: { data, variant: 'line', showTooltip: true } },
];
for (const legend of ['top-end', 'bottom-end', 'left', 'right']) fixtures.push({ name: `legend-${legend}`, tag: 'awc-area-chart', props: {
  label: 'Traffic sources', series: ['North America desktop', 'North America mobile', 'European subscriptions', 'Asia Pacific subscriptions'].map((label, i) => ({ label, data: data.map(n => n + i * 2) })), xAxis: { data: months }, legend,
} });
// Review regressions are additional cases; the original 46 gates stay intact.
const reviewFixtures = [];
const reviewSeries = [{ label: 'One', data: [1, 3, 2] }];
for (const [width, height] of [[320,220],[800,220],[240,392]]) reviewFixtures.push({ name:`review-polar-${width}-${height}`, check:'polar', tag:'awc-bar-chart', width, height, props:{ series:reviewSeries, polar:true, legend:'none' } });
for (const horizontal of [false,true]) for (const [width,height] of [[320,220],[800,392]]) reviewFixtures.push({ name:`review-width-${horizontal}-${width}`, check:'width', tag:'awc-bar-chart', width, height, horizontal, props:{ series:reviewSeries, barWidth:10, layout:horizontal?'horizontal':'vertical', legend:'none' } });
for (const dir of ['ltr','rtl']) for (const legend of ['left','right']) for (const [width,height] of [[320,220],[800,220],[320,352]]) reviewFixtures.push({ name:`review-legend-${legend}-${dir}-${width}-${height}`, check:'legend', tag:'awc-area-chart', width, height, dir, props:{ series:[...reviewSeries,{label:'Second series',data:[2,4,3]}], legend } });
for (const density of [-8,2]) reviewFixtures.push({ name:`review-type-${density}`, check:'type', tag:'awc-line-chart', width:800, height:292, density, props:{label:'Title',series:reviewSeries,legend:'none'} });
// P2 cases exercise actual component props and painted shapes, not only scene metadata.
const paintedSeries = [{ label:'One', data:[1,3,2], color:'#6750a4' }];
for(const [width,height]of [[252,182],[272,392]])reviewFixtures.push({name:`p2-polar-paint-${width}-${height}`,check:'polar-paint',tag:'awc-bar-chart',width,height,props:{series:paintedSeries,xAxis:{data:['A','B','C']},polar:true,legend:'none'}});
for(const horizontal of [false,true])for(const stack of ['none','normal'])for(const [width,height]of [[152,160],[832,392]]){
  const values=[1,3,2,1,2,3,2,1,3];
  reviewFixtures.push({name:`p2-chevron-${horizontal}-${stack}-${width}`,check:'chevron',tag:'awc-bar-chart',width,height,horizontal,props:{series:[{label:'A',data:values,color:'#6750a4'},{label:'B',data:values.map(v=>v+1),color:'#e04080'}],xAxis:{data:values.map((_,i)=>String(i))},layout:horizontal?'horizontal':'vertical',stack,chevron:true,barWidth:10,showLabels:false,legend:'none'}});
}
for(const layer of ['free','range','total','end'])for(const density of [-8,2]){
  const props={series:paintedSeries,xAxis:{data:['A','B','C']},legend:'none'};
  if(layer==='end')props.seriesLabels=true;
  else if(layer==='range')Object.assign(props,{showLabels:true,series:[{label:'A',color:'#6750a4',data:[],range:[[1,3],[2,5],[1,4]]}]});
  else if(layer==='total')Object.assign(props,{showLabels:false,showTotals:true,stack:'normal',series:[...paintedSeries,{label:'Two',data:[2,1,3],color:'#e04080'}]});
  else props.showLabels=true;
  reviewFixtures.push({name:`p2-label-${layer}-${density}`,check:'layer',tag:layer==='end'?'awc-line-chart':'awc-bar-chart',width:832,height:392,layer,density,props});
}
for(const [label,title,expected]of [['13px','18px',[14,19]],['1rem','1.25rem',[21,26]],['calc(1rem + 3px)','calc(1.25rem + 2px)',[24,28]]])reviewFixtures.push({name:`p2-units-${expected[0]}`,check:'units',tag:'awc-line-chart',width:832,height:392,labelSize:label,titleSize:title,expected,props:{label:'Title',series:paintedSeries,xAxis:{data:['A','B','C']},legend:'none'}});
for (const f of reviewFixtures) f.props.height = `${f.height}px`;
let browser, server, origin, artifactHash;
const pages = new Map(), references = new Map();
const hash = async () => createHash('sha256').update(await readFile(`${core}hydrate/index.mjs`)).digest('hex');
before(async () => {
  artifactHash = await hash();
  for (const f of [...fixtures, ...reviewFixtures]) {
    const result = await renderToString(`<${f.tag} height="${f.height ?? 220}px"${f.dir ? ` dir="${f.dir}"` : ''}></${f.tag}>`, {
      serializeShadowRoot: 'declarative-shadow-dom', fullDocument: false,
      beforeHydrate(doc) { Object.assign(doc.querySelector(f.tag), f.props); },
      async afterHydrate(doc) { const engine = await doc.querySelector(f.tag).getInstance(); references.set(f.name, engine.getScene()); },
    });
    assert(!result.diagnostics.some(d => d.level === 'error'), JSON.stringify(result.diagnostics));
    assert(result.html.includes('data-md-chart-prerender'), 'Core artifacts do not contain the responsive source checkpoint; coordinate the build first');
    pages.set(f.name, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/dist/md3/md3.css"><style>body{margin:0} ${f.tag}{width:var(--test-width);height:${f.height ?? 220}px;display:block}</style>${result.html}`);
  }
  server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (path.startsWith('/fixture/')) { res.setHeader('content-type', 'text/html'); res.end(pages.get(path.slice(9))); }
      else if (path === '/dist/md3/md3.css') { res.setHeader('content-type', 'text/css'); res.end(await readFile(`${core}dist/md3/md3.css`)); }
      else if (/^\/dist\/components\/[\w.-]+\.js$/.test(path)) { res.setHeader('content-type', 'text/javascript'); res.end(await readFile(`${core}${path.slice(1)}`)); }
      else res.writeHead(404).end();
    } catch (e) { res.writeHead(500).end(String(e)); }
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); origin = `http://127.0.0.1:${server.address().port}`;
  // Linux can rasterize the static DOM with LCD subpixels, then switch to
  // grayscale text above the adopted Canvas layer. Compare both stages with
  // grayscale antialiasing; keep all text, geometry and pixel gates unchanged.
  browser = await puppeteer.launch({ headless: 'shell', args: ['--no-sandbox', '--disable-lcd-text'], executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH });
  if (out) await mkdir(out, { recursive: true });
});
after(async () => { await browser?.close(); server?.closeAllConnections(); server?.close(); assert.equal(await hash(), artifactHash, 'Core outputs changed during qualification'); });

// Rects, label collisions and data positions supplement the screenshot gate;
// a nonempty pixel count alone cannot qualify a coherent first display.
function inspect(tag) {
  const host = document.querySelector(tag), plot = host.shadowRoot.querySelector('[part="canvas"]'), p = plot.getBoundingClientRect();
  const rect = el => { const r = el.getBoundingClientRect(); return { x: r.x - p.x, y: r.y - p.y, width: r.width, height: r.height }; };
  const spans = [...plot.querySelectorAll('span')].filter(e => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0 && getComputedStyle(e).opacity !== '0');
  const overlaps = [];
  for (let i = 0; i < spans.length; i++) for (let j = i + 1; j < spans.length; j++) {
    const a = rect(spans[i]), b = rect(spans[j]);
    if (!spans[i].contains(spans[j]) && !spans[j].contains(spans[i]) && Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1) overlaps.push([spans[i].textContent, spans[j].textContent]);
  }
  const viewport = plot.querySelector('[data-md-chart-plot]'), geometry = viewport?.querySelector('svg'), matrix = geometry?.getScreenCTM();
  const background = getComputedStyle(host).backgroundColor === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : getComputedStyle(host).backgroundColor;
  const luminance = color => { const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722; };
  const backdrop = luminance(background);
  const contrast = [...plot.querySelectorAll('[data-key]')].filter(e => e.getBoundingClientRect().height > 0 && !e.dataset.key.startsWith('pl-')).map(e => {
    const color = getComputedStyle(e).color, text = luminance(color); return { key: e.dataset.key, color, ratio: (Math.max(text, backdrop) + .05) / (Math.min(text, backdrop) + .05) };
  });
  return { background, contrast, host: rect(host), plot: rect(plot), viewport: viewport && rect(viewport), overlaps,
    labels: [...plot.querySelectorAll('[data-key]')].filter(e => e.getBoundingClientRect().height > 0).map(e => ({ key: e.dataset.key, text: e.textContent, size: getComputedStyle(e).fontSize, family: getComputedStyle(e).fontFamily, color: getComputedStyle(e).color, ...rect(e) })),
    otherLabels: [...plot.querySelectorAll('span[style]')].filter(el=>!el.dataset.key&&!el.closest('[part="legend"]')).map(el=>({key:el.dataset.k??'',text:el.textContent,size:getComputedStyle(el).fontSize})),
    legends: [...plot.querySelectorAll('[part="legend"]')].map(rect), buttons: plot.querySelectorAll('button').length,
    radialScale: matrix && [matrix.a, matrix.d], markerScales: [...plot.querySelectorAll('[data-md-chart-prerender] svg')].filter(e => e !== geometry).map(e => { const m = e.getScreenCTM(); return [m.a, m.d]; }),
  };
}
for (const f of fixtures) for (const width of [320, 988]) for (const dark of [false, true]) {
  test(`built Core ${f.name}: ${width}px ${dark ? 'dark' : 'light'} SSR → DSD adoption`, { timeout: 20000 }, async t => {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
      await page.setViewport({ width: 1100, height: 260, deviceScaleFactor: 1 });
      await page.goto(`${origin}/fixture/${f.name}`, { waitUntil: 'load' });
      await page.evaluate(({ width, dark }) => {
        const style = document.documentElement.style; style.setProperty('--test-width', `${width}px`);
        // Use the shipped scheme, including surface containers, rather than a
        // partial palette that could put dark text tokens on a light fallback.
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        document.body.style.background = 'var(--md-sys-color-surface)';
      }, { width, dark });
      const initial = await page.evaluate(inspect, f.tag);
      assert(initial.contrast.every(label => label.ratio >= 4.5), JSON.stringify({ background: initial.background, contrast: initial.contrast }));
      assert.deepEqual(initial.overlaps, []); assert(initial.viewport.width > 0 && initial.viewport.height > 0);
      if (f.tag === 'awc-pie-chart') assert.equal(initial.radialScale[0], initial.radialScale[1], 'pie must stay circular');
      for (const scale of initial.markerScales) assert.deepEqual(scale, [1, 1], 'marker must retain CSS-pixel size');
      const before = await page.screenshot({ clip: { x: 0, y: 0, width, height: 220 }, encoding: 'base64' });
      if (out) await writeFile(`${out}/${f.name}-${width}-${dark ? 'dark' : 'light'}-before.png`, Buffer.from(before, 'base64'));
      const adoption = await page.evaluate(async ({ tag, props }) => {
        const host = document.querySelector(tag), shadow = host.shadowRoot, plot = shadow.querySelector('[part="canvas"]'), snapshot = plot.querySelector('[data-md-chart-prerender]');
        let removed = 0, paintedAtRemoval = false; const remove = snapshot.remove.bind(snapshot);
        snapshot.remove = () => { const canvas = plot.querySelector('canvas'), ctx = canvas?.getContext('2d');
          paintedAtRemoval = !!ctx && canvas.style.opacity !== '0' && ctx.getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v > 0);
          removed++; remove(); };
        // Bridge contract: restore authoritative props before registering Core.
        Object.assign(host, props);
        const ready = new Promise(resolve => host.addEventListener('mdReady', resolve, { once: true }));
        await import(`/dist/components/${tag}.js`); await ready;
        const engine = await host.getInstance(), frames = [];
        for (let i = 0; i < 2; i++) await new Promise(resolve => requestAnimationFrame(() => { frames.push({ opacity: plot.querySelector('canvas')?.style.opacity, intro: engine.introRaf }); resolve(); }));
        return { removed, paintedAtRemoval, sameShadow: shadow === host.shadowRoot, remaining: plot.querySelectorAll('[data-md-chart-prerender]').length, scene: engine.getScene(), frames };
      }, f);
      const final = await page.evaluate(inspect, f.tag);
      const after = await page.screenshot({ clip: { x: 0, y: 0, width, height: 220 }, encoding: 'base64' });
      if (out) await writeFile(`${out}/${f.name}-${width}-${dark ? 'dark' : 'light'}-after.png`, Buffer.from(after, 'base64'));
      if (out) await writeFile(`${out}/${f.name}-${width}-${dark ? 'dark' : 'light'}-stages.json`, JSON.stringify({initial,final}, null, 2));
      assert.equal(adoption.removed, 1); assert(adoption.paintedAtRemoval); assert(adoption.sameShadow); assert.equal(adoption.remaining, 0);
      assert(adoption.frames.every(f => f.opacity !== '0' && !f.intro), 'adoption must not replay entrance');
      assert.deepEqual(final.host, initial.host); assert.deepEqual(final.plot, initial.plot); assert.deepEqual(final.overlaps, []);
      assert.equal(final.background, initial.background); assert(final.contrast.every(label => label.ratio >= 4.5), JSON.stringify(final.contrast));
      assert.equal(final.buttons, initial.buttons); assert.equal(final.legends.length, initial.legends.length);
      for (const [i, legend] of initial.legends.entries()) for (const key of ['x', 'y', 'width', 'height']) assert(Math.abs(legend[key] - final.legends[i][key]) < 1, `legend ${key} shifted`);
      for (const label of initial.labels) { const other = final.labels.find(e => e.key === label.key && e.text === label.text);
        if (other) { assert.equal(other.size, label.size); assert.equal(other.color, label.color); assert.equal(other.family, label.family, JSON.stringify({initial:label,final:other})); assert(Math.abs(other.height - label.height) < .1, JSON.stringify({initial:label,final:other})); } }
      const keys = final.labels.map(e => e.key); assert.equal(new Set(keys).size, keys.length, 'duplicate SSR text overlay');
      // The supported responsive contract allows one visible density correction,
      // not arbitrary label changes hidden inside an aggregate pixel score.
      const ticks = stage => stage.labels.filter(e => /^(xt|ct)-/.test(e.key));
      const initialTicks = ticks(initial), finalTicks = ticks(final);
      const tickChanges = { initial: initialTicks.map(e => e.text), final: finalTicks.map(e => e.text),
        added: finalTicks.filter(e => !initialTicks.some(b => b.text === e.text)).map(e => e.text),
        removed: initialTicks.filter(e => !finalTicks.some(b => b.text === e.text)).map(e => e.text) };
      if (f.tag !== 'awc-pie-chart' && f.tag !== 'awc-sparkline') {
        const side = f.name === 'legend-left' || f.name === 'legend-right';
        assert.deepEqual(tickChanges.initial, months.filter((_, i) => i % (side ? 4 : 3) === 0));
        assert.deepEqual(tickChanges.final, months.filter((_, i) => i % (width === 988 ? (side ? 2 : 1) : (side ? 6 : 3)) === 0));
        for (const tick of initialTicks) { const other = finalTicks.find(e => e.text === tick.text);
          if (other) assert(Math.hypot((tick.x + tick.width / 2) - (other.x + other.width / 2), tick.y - other.y) < 1, 'retained tick moved'); }
      }
      const ref = references.get(f.name), p = ref.plot, v = initial.viewport; let maxDataDisplacement = 0;
      if (f.tag !== 'awc-pie-chart') for (const s of ref.hoverPoints ?? []) for (const [i, point] of Object.entries(s.byIndex ?? {})) {
        const actual = adoption.scene.hoverPoints.find(other => other.seriesIndex === s.seriesIndex)?.byIndex[i]; assert(actual, 'data point lost on adoption');
        maxDataDisplacement = Math.max(maxDataDisplacement, Math.hypot(v.x + (point.x - p.x) / p.width * v.width - actual.x, v.y + (point.y - p.y) / p.height * v.height - actual.y));
      }
      assert(maxDataDisplacement < 1, `data moved ${maxDataDisplacement}px`);
      const difference = await page.evaluate(async (a, b) => {
        const read = async s => { const image = new Image(); image.src = `data:image/png;base64,${s}`; await image.decode(); const c = document.createElement('canvas'); c.width = image.width; c.height = image.height; const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0); return ctx.getImageData(0, 0, c.width, c.height).data; };
        const aa = await read(a), bb = await read(b); let sum = 0, strong = 0;
        for (let i = 0; i < aa.length; i += 4) { let max = 0; for (let c = 0; c < 3; c++) { const d = Math.abs(aa[i + c] - bb[i + c]); sum += d; max = Math.max(max, d); } if (max > 40) strong++; }
        return { mean: sum / (aa.length / 4 * 3), strong: strong / (aa.length / 4) };
      }, before, after);
      const evidence = { artifactHash, maxDataDisplacement, difference, tickChanges, initial, final };
      if (out) await writeFile(`${out}/${f.name}-${width}-${dark ? 'dark' : 'light'}-evidence.json`, JSON.stringify(evidence, null, 2));
      t.diagnostic(JSON.stringify({ artifactHash, maxDataDisplacement, difference, tickChanges, background: initial.background, minimumTextContrast: Math.min(...initial.contrast.map(e => e.ratio)) }));
      assert(difference.mean < 2 && difference.strong < .03, JSON.stringify(difference)); assert.deepEqual(errors, []);
    } finally { await page.close(); }
  });
}

// Exercise the real component's watcher and ResizeObserver: SSR has data, the
// adopted component receives an authoritative empty update while unmeasurable,
// and its first valid paint must retire that stale snapshot.
for (const f of fixtures.slice(0, 5)) for (const width of [320, 988]) {
  test(`built Core ${f.name}: ${width}px empty update during zero-size adoption`, { timeout: 20000 }, async () => {
    const page = await browser.newPage();
    try {
      await page.goto(`${origin}/fixture/${f.name}`, { waitUntil: 'load' });
      await page.evaluate(width => document.documentElement.style.setProperty('--test-width', `${width}px`), width);
      const initial = await page.evaluate(inspect, f.tag);
      const pending = await page.evaluate(async ({ tag, props }) => {
        const host = document.querySelector(tag), plot = host.shadowRoot.querySelector('[part="canvas"]'), snapshot = plot.querySelector('[data-md-chart-prerender]');
        window.emptyAdoption = { clears: 0, removed: 0, validPaintAtRemoval: false };
        const clear = CanvasRenderingContext2D.prototype.clearRect;
        CanvasRenderingContext2D.prototype.clearRect = function (...args) { emptyAdoption.clears++; return clear.apply(this, args); };
        const remove = snapshot.remove.bind(snapshot);
        snapshot.remove = () => { const canvas = plot.querySelector('canvas'), rect = plot.getBoundingClientRect();
          emptyAdoption.validPaintAtRemoval = emptyAdoption.clears > 0 && rect.width >= 2 && rect.height >= 2 && canvas.style.opacity !== '0';
          emptyAdoption.removed++; remove(); };
        host.style.display = 'none'; Object.assign(host, props);
        const ready = new Promise(resolve => host.addEventListener('mdReady', resolve, { once: true }));
        await import(`/dist/components/${tag}.js`); await ready;
        if (tag === 'awc-pie-chart' || tag === 'awc-sparkline') host.data = []; else host.series = [];
        await new Promise(resolve => requestAnimationFrame(resolve));
        return { ...emptyAdoption, retained: snapshot.isConnected, width: plot.getBoundingClientRect().width };
      }, f);
      assert.equal(pending.width, 0); assert(pending.retained); assert.equal(pending.clears, 0); assert.equal(pending.removed, 0);
      await page.evaluate(tag => { document.querySelector(tag).style.display = 'block'; }, f.tag);
      await page.waitForFunction(tag => !document.querySelector(tag).shadowRoot.querySelector('[data-md-chart-prerender]'), { polling: 'raf', timeout: 5000 }, f.tag);
      const completed = await page.evaluate(async tag => {
        const host = document.querySelector(tag), engine = await host.getInstance(), scene = engine.getScene();
        return { ...emptyAdoption, content: [...scene.lines, ...scene.areas, ...scene.bars, ...scene.slices, ...scene.markers].length,
          intro: engine.introRaf, emptyMessage: host.shadowRoot.querySelector('[part="empty"]')?.textContent };
      }, f.tag);
      assert(completed.validPaintAtRemoval); assert.equal(completed.removed, 1); assert.equal(completed.content, 0); assert(!completed.intro);
      if (f.tag !== 'awc-sparkline') assert.match(completed.emptyMessage, /No data to display/);
      const final = await page.evaluate(inspect, f.tag); assert.deepEqual(final.host, initial.host); assert.deepEqual(final.plot, initial.plot);
    } finally { await page.close(); }
  });
}


for (const f of reviewFixtures) test(`built Core review: ${f.name}`, { timeout:20000 }, async t => {
  const page=await browser.newPage();
  try {
    await page.setViewport({width:1100,height:500,deviceScaleFactor:1});
    await page.goto(`${origin}/fixture/${f.name}`,{waitUntil:'load'});
    await page.evaluate(f=>{
      document.documentElement.style.setProperty('--test-width',`${f.width}px`);
      if(f.check==='type'||f.check==='layer')for(const [key,value]of Object.entries({'--md-sys-typescale-label-small-size':'13px','--md-sys-typescale-title-small-size':'18px','--md-sys-density-scale':String(f.density)}))document.documentElement.style.setProperty(key,value);
      if(f.check==='units'){
        document.documentElement.style.fontSize='20px';
        for(const [key,value]of Object.entries({'--md-sys-typescale-label-small-size':f.labelSize,'--md-sys-typescale-title-small-size':f.titleSize,'--md-sys-density-scale':'2'}))document.documentElement.style.setProperty(key,value);
      }
    },f);
    const cold=await page.evaluate(tag=>{
      const host=document.querySelector(tag),plot=host.shadowRoot.querySelector('[part="canvas"]'),p=plot.getBoundingClientRect();
      const svg=plot.querySelector('[data-md-chart-plot] > svg'),m=svg.getScreenCTM();
      return {paths:[...plot.querySelectorAll('[data-md-chart-chevron]')].map(el=>getComputedStyle(el).clipPath),matrix:{a:m.a,d:m.d,e:m.e-p.x,f:m.f-p.y},bars:[...plot.querySelectorAll('[data-md-chart-rect]')].map(el=>{const r=el.getBoundingClientRect();return{x:r.x-p.x,y:r.y-p.y,width:r.width,height:r.height};}),direction:getComputedStyle(plot.querySelector('[part="legend"]')??plot).direction};
    },f.tag);
    const initial=await page.evaluate(inspect,f.tag);
    const before=await page.screenshot({clip:{x:0,y:0,width:f.width,height:f.height},encoding:'base64'});
    if(out)await writeFile(`${out}/${f.name}-before.png`,Buffer.from(before,'base64'));
    const adopted=await page.evaluate(async f=>{
      const host=document.querySelector(f.tag),plot=host.shadowRoot.querySelector('[part="canvas"]'),frame=plot.querySelector('[data-md-chart-prerender]');
      let painted=false;const remove=frame.remove.bind(frame);frame.remove=()=>{const c=plot.querySelector('canvas'),ctx=c?.getContext('2d');painted=!!ctx&&ctx.getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0);remove();};
      Object.assign(host,f.props);const ready=new Promise(resolve=>host.addEventListener('mdReady',resolve,{once:true}));
      await import(`/dist/components/${f.tag}.js`);await ready;const engine=await host.getInstance();
      return{painted,scene:engine.getScene(),frames:plot.querySelectorAll('[data-md-chart-prerender]').length,intro:engine.introRaf,direction:getComputedStyle(plot.querySelector('[part="legend"]')??plot).direction};
    },f);
    const final=await page.evaluate(inspect,f.tag);
    const after=await page.screenshot({clip:{x:0,y:0,width:f.width,height:f.height},encoding:'base64'});
    const evidence={artifactHash,fixture:f,cold,initial,final,adopted};
    if(out){await writeFile(`${out}/${f.name}-evidence.json`,JSON.stringify(evidence,null,2));await writeFile(`${out}/${f.name}-after.png`,Buffer.from(after,'base64'));}
    assert(adopted.painted);assert.equal(adopted.frames,0);assert(!adopted.intro);assert.deepEqual(final.host,initial.host);assert.deepEqual(final.plot,initial.plot);
    if(f.check==='polar'){
      assert.equal(cold.matrix.a,cold.matrix.d,'polar circles must never stretch');
      const a=references.get(f.name).slices.find(s=>s.seriesIndex===0),b=adopted.scene.slices.find(s=>s.seriesIndex===0);
      assert(Math.abs(a.outerR*cold.matrix.a-b.outerR)<1,'polar radius changed');
      assert(Math.abs(a.cx*cold.matrix.a+cold.matrix.e-b.cx)<1,'polar center x changed');assert(Math.abs(a.cy*cold.matrix.d+cold.matrix.f-b.cy)<1,'polar center y changed');
    }
    if(f.check==='width'){
      assert.equal(cold.bars.length,adopted.scene.bars.length);
      for(const [i,a]of cold.bars.entries()){const b=adopted.scene.bars[i];assert.equal(f.horizontal?a.height:a.width,10);assert.equal(f.horizontal?b.h:b.w,10);assert(Math.abs((f.horizontal?a.y+a.height/2:a.x+a.width/2)-(f.horizontal?b.y+b.h/2:b.x+b.w/2))<1,'fixed bar left slot center');}
    }
    if(f.check==='legend'){
      assert.equal(cold.direction,f.dir);assert.equal(adopted.direction,f.dir);assert.equal(initial.legends.length,1);assert.equal(final.legends.length,1);
      for(const key of ['x','y','width','height'])assert(Math.abs(initial.legends[0][key]-final.legends[0][key])<1,`${f.dir} legend ${key} changed`);
    }
    if(f.check==='type')for(const label of initial.labels){assert.equal(label.size,`${Math.max(label.key==='title'?11:9,(label.key==='title'?18:13)+f.density*.5)}px`,label.key);const live=final.labels.find(x=>x.key===label.key&&x.text===label.text);if(live)assert.equal(label.size,live.size,label.key);}
    if(f.check==='polar-paint'){
      assert.equal(cold.matrix.a,cold.matrix.d);
      assert(f.width===252?cold.matrix.a<1:cold.matrix.a>1,'exercise both shrinking and enlarging polar geometry');
      const s=adopted.scene.slices.find(s=>s.seriesIndex===0&&s.dataIndex===0);
      const rays=[(s.startAngle+s.endAngle)/2,s.startAngle].map(angle=>({cx:s.cx-initial.host.x,cy:s.cy-initial.host.y,angle,mid:(s.innerR+s.outerR)/2,span:(s.outerR-s.innerR)/2+3}));
      const a=await paintedGeometry(page,before,rays),b=await paintedGeometry(page,after,rays);
      evidence.paintedEdges={initial:a.edges,final:b.edges};
      for(let i=0;i<2;i++)for(const edge of ['inner','outer']){assert(Number.isFinite(a.edges[i][edge]));assert(Number.isFinite(b.edges[i][edge]));assert(Math.abs(a.edges[i][edge]-b.edges[i][edge])<=1,JSON.stringify({a:a.edges,b:b.edges,part:i?'cap':'body'}));}
    }
    if(f.check==='chevron'){
      assert.equal(cold.paths.length,18);assert(cold.paths.every(p=>p.startsWith('polygon(')),'inspect actual arrow clipping paths');
      for(const bar of adopted.scene.bars)assert.equal(f.horizontal?bar.h:bar.w,Math.min(10,bar.widthLimit.slot));
      const a=await paintedGeometry(page,before),b=await paintedGeometry(page,after);
      evidence.paintedBounds={initial:a.components,final:b.components};
      for(let color=0;color<2;color++){
        const order=(x,y)=>f.horizontal?x.minY-y.minY:x.minX-y.minX;a.components[color].sort(order);b.components[color].sort(order);
        assert.equal(a.components[color].length,9);assert.equal(b.components[color].length,9);
        for(let i=0;i<9;i++)for(const edge of ['minX','maxX','minY','maxY'])assert(Math.abs(a.components[color][i][edge]-b.components[color][i][edge])<=1,JSON.stringify({color,i,edge,a:a.components[color][i],b:b.components[color][i]}));
      }
    }
    if(f.check==='layer'){
      assert(initial.otherLabels.length>0);assert(final.otherLabels.length>0);
      for(const label of [...initial.otherLabels,...final.otherLabels])assert.equal(label.size,`${Math.max(9,13+f.density*.5)+(f.layer==='end'?1:0)}px`,label.text);
    }
    if(f.check==='units')for(const label of [...initial.labels,...final.labels])assert.equal(label.size,`${f.expected[label.key==='title'?1:0]}px`,label.key);
    if(out)await writeFile(`${out}/${f.name}-evidence.json`,JSON.stringify(evidence,null,2));
    t.diagnostic(JSON.stringify({artifactHash,case:f.name}));
  }finally{await page.close();}
});

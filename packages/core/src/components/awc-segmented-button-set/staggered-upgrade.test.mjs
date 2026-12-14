import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer';

// Run against an existing Core CSR build with node --test on this file.
const elements = process.env.AWC_SEGMENTED_TEST_ELEMENTS
  ?? fileURLToPath(new URL('../../../dist/components-csr/', import.meta.url));
const origin = 'http://localhost';
const markup = `<!doctype html>
  <awc-segmented-button-set value='["a"]' aria-label="View">
    <awc-segmented-button value="a" label="A" selected></awc-segmented-button>
    <awc-segmented-button value="b" label="B"></awc-segmented-button>
  </awc-segmented-button-set>`;

test('a set projects its model when the segment definition arrives later', async () => {
  const browser = await puppeteer.launch({ headless: 'shell', executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', async request => {
      const url = new URL(request.url());
      if (url.origin !== origin) return request.abort();
      if (url.pathname === '/') {
        return request.respond({ contentType: 'text/html', body: markup });
      }
      if (!/^\/[\w.-]+\.js$/.test(url.pathname)) return request.respond({ status: 404 });
      const body = await readFile(resolve(elements, url.pathname.slice(1))).catch(() => undefined);
      return request.respond(body ? { contentType: 'text/javascript', body } : { status: 404 });
    });
    await page.goto(origin);

    const before = await page.evaluate(async () => {
      await import('/awc-segmented-button-set.js');
      await customElements.whenDefined('awc-segmented-button-set');
      const set = document.querySelector('awc-segmented-button-set');
      const changes = [];
      window.segmentedChanges = changes;
      for (const type of ['mdChange', 'awc-segmented-set-selection']) {
        set.addEventListener(type, event => changes.push(event.type));
      }
      const initialValue = set.value;
      set.value = ['b'];
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return {
        initialValue,
        draft: set.value,
        setReady: set.getAttribute('role') === 'radiogroup',
        childDefined: Boolean(customElements.get('awc-segmented-button')),
      };
    });
    assert.deepEqual(before, { initialValue: null, draft: ['b'], setReady: true, childDefined: false });

    const after = await page.evaluate(async () => {
      await import('/awc-segmented-button.js');
      await customElements.whenDefined('awc-segmented-button');
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const set = document.querySelector('awc-segmented-button-set');
      return {
        draft: set.value,
        checked: Array.from(set.children, child => child.getAttribute('aria-checked')),
        tabStops: Array.from(set.children, child => child.tabIndex),
        changes: window.segmentedChanges,
      };
    });
    assert.deepEqual(after, { draft: ['b'], checked: ['false', 'true'], tabStops: [-1, 0], changes: [] });
  } finally {
    await browser.close();
  }
});


// Unlike the CSR case above, this exercises actual serialized Core shadows and
// imports the children first. Their first paint must not wait for the set module.
for (const { density, multiselect } of [
  { density: 0, multiselect: false }, { density: -2, multiselect: false },
  { density: 0, multiselect: true }, { density: -2, multiselect: true },
]) {
  test(`SSR segments retain group positions, semantics and geometry at density ${density}, ${multiselect ? 'multi' : 'single'}-select when children upgrade before the set`, async () => {
    const hydrationElements = process.env.AWC_SEGMENTED_TEST_HYDRATION_ELEMENTS
      ?? fileURLToPath(new URL('../../../dist/components/', import.meta.url));
    const hydrate = process.env.AWC_SEGMENTED_TEST_HYDRATE
      ?? fileURLToPath(new URL('../../../hydrate/index.mjs', import.meta.url));
    const { renderToString } = await import(pathToFileURL(hydrate).href);
    const result = await renderToString(`<awc-segmented-button-set aria-label="View" density="${density}" ${multiselect ? 'multiselect' : ''}>
      <awc-segmented-button value="one" label="One" selected></awc-segmented-button>
      <awc-segmented-button value="hard" label="Hard disabled" disabled></awc-segmented-button>
      <awc-segmented-button value="two" label="Two"></awc-segmented-button>
      <awc-segmented-button value="soft" label="Soft disabled" soft-disabled></awc-segmented-button>
      <awc-segmented-button value="three" label="Three"></awc-segmented-button>
    </awc-segmented-button-set>`, { fullDocument: false, serializeShadowRoot: 'declarative-shadow-dom' });
    assert.deepEqual(result.diagnostics.filter(d => d.level === 'error'), []);
    const browser = await puppeteer.launch({ headless: 'shell', executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH, args: ['--no-sandbox'] });
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 900 });
      await page.setRequestInterception(true);
      page.on('request', async request => {
        const url = new URL(request.url());
        if (url.origin !== origin) return request.abort();
        if (url.pathname === '/') return request.respond({ contentType: 'text/html', body: `<!doctype html>${result.html}` });
        if (!/^\/[\w.-]+\.js$/.test(url.pathname)) return request.respond({ status: 404 });
        const body = await readFile(resolve(hydrationElements, url.pathname.slice(1))).catch(() => undefined);
        return request.respond(body ? { contentType: 'text/javascript', body } : { status: 404 });
      });
      await page.goto(origin);
      await page.evaluate(() => {
        const host = document.querySelector('awc-segmented-button-set');
        if (!host.shadowRoot) throw new Error('Expected actual Core declarative shadow tree');
        const children = [...host.children].filter(e => e.localName === 'awc-segmented-button');
        const roots = children.map(e => e.shadowRoot);
        if (roots.some(root => !root)) throw new Error('Every original child must have its Core shadow');
        const state = window.segmentedSsr = { phase: 'static', frames: [], events: [], stopped: false };
        for (const type of ['mdChange', 'awc-segmented-set-selection']) host.addEventListener(type, event => state.events.push(event.type));
        const sample = () => ({ phase: state.phase, width: host.getBoundingClientRect().width, height: host.getBoundingClientRect().height,
          identity: document.querySelector('awc-segmented-button-set') === host &&
            children.every((node, i) => host.children[i] === node && node.shadowRoot === roots[i]),
          children: children.map(e => ({ index: e.segmentIndex ?? null, total: e.segmentTotal ?? null,
            indexAttribute: e.getAttribute('segment-index'), totalAttribute: e.getAttribute('segment-total'),
            densityAttribute: e.getAttribute('segment-density'), height: e.getBoundingClientRect().height,
            role: e.getAttribute('role'), tabindex: e.getAttribute('tabindex'), checked: e.getAttribute('aria-checked'),
            multiselectAttribute: e.hasAttribute('segment-multiselect'), groupTabindexAttribute: e.getAttribute('group-tabindex'),
            selectedAttribute: e.hasAttribute('selected'),
            first: e.classList.contains('md-segmented-button--first'), last: e.classList.contains('md-segmented-button--last'),
            margin: getComputedStyle(e).marginInlineStart })) });
        const tick = () => { if (!state.stopped) { state.frames.push(sample()); requestAnimationFrame(tick); } };
        tick();
      });
      await page.waitForFunction(() => window.segmentedSsr.frames.length >= 2);
      await page.evaluate(async () => { window.segmentedSsr.phase = 'children'; await import('/awc-segmented-button.js'); });
      await page.waitForFunction(() => [...document.querySelectorAll('awc-segmented-button')].every(e => e.hasAttribute('data-awc-motion-ready')));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const parentDefined = await page.evaluate(() => Boolean(customElements.get('awc-segmented-button-set')));
      assert.equal(parentDefined, false, 'The regression must expose independent child upgrade');
      await page.evaluate(async () => { window.segmentedSsr.phase = 'parent'; await import('/awc-segmented-button-set.js'); });
      await page.waitForFunction(() => document.querySelector('awc-segmented-button-set').hasAttribute('data-awc-motion-ready'));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const evidence = await page.evaluate(() => { window.segmentedSsr.stopped = true; return window.segmentedSsr; });
      if (process.env.AWC_SEGMENTED_TEST_EVIDENCE) {
        const path = process.env.AWC_SEGMENTED_TEST_EVIDENCE.replace(/\.json$/, '') + `-density-${density}-${multiselect ? 'multi' : 'single'}.json`;
        await writeFile(path, JSON.stringify(evidence, null, 2) + '\n');
      }
      assert.ok(evidence.frames.some(frame => frame.phase === 'children'));
      assert.deepEqual(evidence.events, [], 'Activation must not emit a selection command');
      const initialWidth = evidence.frames[0].width;
      const expectedHeight = 40 + density * 4;
      assert.ok(initialWidth > 0);
      for (const [index, frame] of evidence.frames.entries()) {
        assert.equal(frame.identity, true, `paint ${index}: original host/children/shadows must survive`);
        assert.equal(frame.height, expectedHeight, `paint ${index}: group height must preserve density ${density}`);
        assert.deepEqual(frame.children.map(child => child.height), Array(5).fill(expectedHeight));
        assert.ok(Math.abs(frame.width - initialWidth) <= 1, `paint ${index}: width ${initialWidth} -> ${frame.width}; ${JSON.stringify(frame.children)}`);
      }
      for (const frame of evidence.frames) {
        assert.deepEqual(frame.children.map(child => child.role), Array(5).fill(multiselect ? 'checkbox' : 'radio'));
        assert.deepEqual(frame.children.map(child => child.tabindex), multiselect ? ['0', '-1', '0', '0', '0'] : ['0', '-1', '-1', '-1', '-1']);
        assert.deepEqual(frame.children.map(child => child.selectedAttribute), [true, false, false, false, false]);
        assert.deepEqual(frame.children.map(child => child.checked), ['true', 'false', 'false', 'false', 'false']);
      }
      for (const frame of evidence.frames) {
        assert.deepEqual(frame.children.map(child => child.groupTabindexAttribute), multiselect ? Array(5).fill(null) : ['0', '-1', '-1', '-1', '-1']);
        assert.deepEqual(frame.children.map(child => child.multiselectAttribute), Array(5).fill(multiselect));
        assert.deepEqual(frame.children.map(child => child.densityAttribute), Array(5).fill(String(density)));
        assert.deepEqual(frame.children.map(child => child.first), [true, false, false, false, false]);
        assert.deepEqual(frame.children.map(child => child.last), [false, false, false, false, true]);
        assert.deepEqual(frame.children.map(child => [child.indexAttribute, child.totalAttribute]),
          [['0', '5'], ['1', '5'], ['2', '5'], ['3', '5'], ['4', '5']]);
      }
      const detached = await page.evaluate(async () => {
        const segment = document.querySelectorAll('awc-segmented-button')[2];
        document.body.append(segment);
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return {
          role: segment.getAttribute('role'), tabindex: segment.getAttribute('tabindex'),
          groupTabindex: segment.getAttribute('group-tabindex'), multiselect: segment.hasAttribute('segment-multiselect'),
          index: segment.getAttribute('segment-index'), total: segment.getAttribute('segment-total'),
          density: segment.getAttribute('segment-density'), selected: segment.hasAttribute('selected'),
        };
      });
      assert.deepEqual(detached, { role: 'radio', tabindex: '0', groupTabindex: null, multiselect: false,
        index: '0', total: '1', density: '0', selected: false });
    } finally { await browser.close(); }
  });
}

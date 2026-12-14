import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

// Match the actual published assets, as in appearance-assets.spec.mjs. These
// gates release unchanged responses; no replacement CSS, fonts or fixture DOM.
const tokens = url => /\/core\/md3\/md3(?:\.[^/.]+)?\.css$/.test(url.pathname);
const iconFont = url => /\/fonts\/material-symbols-outlined(?:\.[^/.]+)?\.woff2$/.test(url.pathname);
const chip = [{ host: 'awc-shell[data-awc-kind="awc-chip"] > awc-chip', part: '[part="label"]', text: 'Archived' }];
const bars = [
  { host: '[data-testid="small-bar"] awc-app-bar', part: '[part="title"]', text: 'Project overview' },
  { host: '[data-testid="medium-bar"] awc-app-bar', part: '[part="expanded-headline"]', text: 'Editorial calendar' },
  { host: '[data-testid="large-bar"] awc-app-bar', part: '[part="expanded-headline"]', text: 'Publication history' },
];

async function holdAsset(page, match) {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const requests = [];
  await page.route(match, async route => {
    requests.push(route.request().url());
    await pending;
    await route.continue();
  });
  return { release, requests };
}

// Keep observing missing/hidden content once first display starts. Filtering
// those frames out would turn an adoption blank into a false positive.
function observeAppearance(samples) {
  const parent = node => node.assignedSlot ?? node.parentElement ?? node.getRootNode()?.host;
  const visible = node => {
    if (!node) return false;
    for (let current = node; current; current = parent(current)) {
      const css = getComputedStyle(current);
      if (current.hidden || css.display === 'none' || css.visibility === 'hidden' || Number(css.opacity) === 0) return false;
    }
    return true;
  };
  const deep = (root, selector) => {
    const result = [...root.querySelectorAll(selector)];
    if (root.shadowRoot) result.push(...deep(root.shadowRoot, selector));
    for (const node of root.querySelectorAll('*')) if (node.shadowRoot) result.push(...deep(node.shadowRoot, selector));
    return result;
  };
  function text(root) {
    if (!root) return '';
    let result = '';
    for (const node of root.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const range = document.createRange();
        range.selectNode(node);
        // SLOT and display:contents have no element box, but their glyphs do.
        if (visible(node.parentElement ?? root.host) && [...range.getClientRects()].some(rect => rect.width > 0 && rect.height > 0)) result += node.textContent;
      } else if (node.nodeType === Node.ELEMENT_NODE && !['STYLE', 'SCRIPT', 'TEMPLATE'].includes(node.tagName)) result += text(node);
    }
    if (root.shadowRoot) result += text(root.shadowRoot);
    return result.replace(/\s+/g, ' ').trim();
  }
  function box(node) {
    if (!visible(node)) return null;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0
      ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null;
  }
  const state = { phase: 'before-bootstrap', frames: [], motion: [], stopped: false, identities: null };
  const seenAnimations = new WeakSet();
  const seenRoots = new WeakSet();
  function watch(root) {
    if (seenRoots.has(root)) return;
    seenRoots.add(root);
    for (const type of ['animationstart', 'transitionrun']) root.addEventListener(type, event => {
      if (!state.stopped) state.motion.push({ phase: state.phase, type, name: event.animationName ?? event.propertyName, tag: event.target.localName });
    }, true);
  }
  const fontLoaded = () => [...document.fonts].some(face => face.family.replace(/^["']|["']$/g, '') === 'Material Symbols Outlined' && face.status === 'loaded') &&
    document.fonts.check('24px "Material Symbols Outlined"', 'menu arrow_back');
  function frame(time) {
    if (state.stopped) return;
    const hosts = samples.map(sample => document.querySelector(sample.host));
    if (!state.identities && hosts.every((host, index) => host?.shadowRoot?.querySelector(samples[index].part))) {
      state.identities = hosts.map(host => ({ host, root: host.shadowRoot,
        nested: deep(host, 'awc-icon-button').map(node => ({ node, root: node.shadowRoot })),
        keyed: deep(host, '[data-awc-child-key]'),
      }));
    }
    if (state.identities) {
      const rows = hosts.map((host, index) => {
        const saved = state.identities[index];
        const content = host?.shadowRoot?.querySelector(samples[index].part);
        const nested = host ? deep(host, 'awc-icon-button') : [];
        const keyed = host ? deep(host, '[data-awc-child-key]') : [];
        if (host) for (const node of [host, ...deep(host, '*')]) {
          if (node.shadowRoot) watch(node.shadowRoot);
          for (const animation of node.getAnimations?.() ?? []) {
            if (seenAnimations.has(animation)) continue;
            seenAnimations.add(animation);
            state.motion.push({ phase: state.phase, type: 'animation', name: animation.animationName ?? animation.transitionProperty ?? 'web-animation', tag: node.localName });
          }
        }
        const attached = /\battached\b/.test(host?.parentElement?.getAttribute('data-awc-ready') ?? '');
        return { box: box(host), contentBox: box(content), text: text(content), attached,
          guarded: host?.inert === true, shadow: Boolean(host?.shadowRoot),
          sameHost: host === saved.host && saved.host.isConnected,
          sameRoot: host?.shadowRoot === saved.root,
          sameNested: nested.length === saved.nested.length && nested.every((node, at) => node === saved.nested[at].node && node.shadowRoot === saved.nested[at].root && Boolean(node.shadowRoot)),
          sameKeys: keyed.length === saved.keyed.length && keyed.every((node, at) => node === saved.keyed[at]),
          glyphs: host ? deep(host, '.material-symbols-outlined').map(node => ({ text: node.textContent, box: box(node), font: getComputedStyle(node).fontFamily })) : [],
        };
      });
      const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')];
      state.frames.push({ time, phase: state.phase, rows,
        notice: document.querySelector('[data-awc-appearance]')?.getAttribute('data-awc-appearance') ?? null,
        styled: Boolean(getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim()),
        sheetsLoaded: sheets.length > 0 && sheets.every(sheet => sheet.sheet && !sheet.disabled && sheet.media !== 'not all'),
        fontLoaded: fontLoaded(),
      });
    }
    requestAnimationFrame(frame);
  }
  window.catalogAppearance = { state, stop: () => { state.stopped = true; return { frames: state.frames, motion: state.motion }; } };
  requestAnimationFrame(frame);
}

async function beforeBootstrap(page, path, samples, testInfo) {
  const response = await page.goto(path, { waitUntil: 'commit' });
  expect(response.status()).toBe(200);
  await testInfo.attach('initial-response.html', { body: await response.text(), contentType: 'text/html' });
  await expect(page.getByTestId('runtime')).toHaveText('Static');
  for (const sample of samples) {
    const host = page.locator(sample.host).first();
    expect(await host.evaluate(node => ({ dsd: Boolean(node.shadowRoot), defined: Boolean(customElements.get(node.localName)) })))
      .toEqual({ dsd: true, defined: false });
    await expect(host).toHaveJSProperty('inert', true);
    await expect(host.locator(sample.part)).toHaveText(sample.text);
    await expect(host.locator(sample.part)).toBeVisible();
  }
  await expect.poll(() => page.evaluate(() => window.catalogAppearance.state.frames.length)).toBeGreaterThanOrEqual(2);
}

function assertFrames(evidence, samples) {
  expect(evidence.frames.length).toBeGreaterThanOrEqual(3);
  expect(evidence.frames[0].phase).toBe('before-bootstrap');
  expect(evidence.frames[0].rows.every(row => !row.attached && row.guarded)).toBe(true);
  for (const [index, frame] of evidence.frames.entries()) for (const [at, sample] of samples.entries()) {
    const row = frame.rows[at];
    const label = `paint ${index} (${frame.phase}): ${sample.host}`;
    expect(row, label).toMatchObject({ text: sample.text, shadow: true, sameHost: true, sameRoot: true, sameNested: true, sameKeys: true });
    expect(row.box, `${label}: no blank host`).not.toBeNull();
    expect(row.contentBox, `${label}: visible content, not only a reserved box`).not.toBeNull();
    expect(row.guarded || row.attached, `${label}: commands are guarded until attachment`).toBe(true);
  }
  expect(evidence.motion, 'These text/action fixtures have no ambient loading animation; initialization must not animate interactions').toEqual([]);
}

async function phase(page, name) {
  await page.evaluate(value => { window.catalogAppearance.state.phase = value; }, name);
  await expect.poll(() => page.evaluate(value => window.catalogAppearance.state.frames.filter(frame => frame.phase === value).length, name)).toBeGreaterThanOrEqual(2);
}

async function attached(page, count) {
  await expect(page.locator('awc-shell[data-awc-ready~="attached"]')).toHaveCount(count);
  await expect(page.locator('[data-awc-startup-failure]')).toHaveCount(0);
  await phase(page, 'attached');
}

scenario('Catalog prerender Chip preserves visible SSR across a held token stylesheet', engines, async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'no-preference', viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  let gate;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await gateBlazor(page);
    gate = await holdAsset(page, tokens);
    await page.addInitScript(observeAppearance, chip);
    await beforeBootstrap(page, '/catalog-prerender/md-chip-experimental', chip, testInfo);
    await expect.poll(() => gate.requests.length, { message: 'A real token stylesheet reached the gate' }).toBeGreaterThan(0);
    const notice = page.locator('[data-awc-appearance]');
    await expect(notice).toHaveAttribute('data-awc-appearance', 'slow');
    await expect(notice.getByRole('status')).toHaveText('Still loading styles or icons');
    await expect(notice.getByRole('status')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.catalogAppearance.state.frames.some(frame => frame.notice === 'slow' && !frame.styled && !frame.sheetsLoaded))).toBe(true);
    // A held stylesheet can also leave FontFaceSet pending in WebKit. Save
    // measured fallback frames without invoking screenshot's hidden font wait.
    await testInfo.attach('stylesheet-held-frames.json', { body: JSON.stringify(await page.evaluate(() => window.catalogAppearance.state.frames)), contentType: 'application/json' });
    gate.release();
    await expect(notice).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.catalogAppearance.state.frames.at(-1)?.styled && window.catalogAppearance.state.frames.at(-1)?.sheetsLoaded)).toBe(true);
    await expect.poll(() => page.evaluate(sample => {
      const content = document.querySelector(sample.host)?.shadowRoot?.querySelector(sample.part);
      if (!content) return false;
      const css = getComputedStyle(content);
      return document.fonts.status === 'loaded' && document.fonts.check(`${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`, sample.text);
    }, chip[0]), { message: 'Actual first-display text font is ready before the styled baseline' }).toBe(true);
    await phase(page, 'styled-before-Blazor');
    // Firefox may keep the parser-blocking Blazor script pending until the
    // held stylesheet is released, despite already painting the SSR fallback.
    await expect.poll(() => page.evaluate(() => typeof window.awcStartBlazor)).toBe('function');
    await page.evaluate(() => window.awcStartBlazor());
    await attached(page, 4);
    const evidence = await page.evaluate(() => window.catalogAppearance.stop());
    assertFrames(evidence, chip);
    const initial = evidence.frames.find(frame => frame.phase === 'styled-before-Blazor').rows[0];
    // Missing tokens can change typography; measure that fallback separately.
    // Once real styles are available, activation must retain first styled geometry.
    for (const frame of evidence.frames.filter(frame => frame.phase === 'styled-before-Blazor' || frame.phase === 'attached')) {
      for (const key of ['width', 'height']) expect(Math.abs(frame.rows[0].box[key] - initial.box[key])).toBeLessThanOrEqual(1);
    }
    const host = page.locator(chip[0].host).first();
    await expect(host).toHaveJSProperty('inert', false);
    await host.click();
    await expect(page.getByTestId('commands')).toHaveText('activate filter, click filter');
    expect(errors).toEqual([]);
  } finally {
    if (!page.isClosed()) await testInfo.attach('appearance-frames.json', { body: JSON.stringify(await page.evaluate(() => window.catalogAppearance?.stop() ?? null)), contentType: 'application/json' });
    gate?.release();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

scenario('Catalog prerender AppBar keeps SSR titles and text-only readiness while its real icon font is held', engines, async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'no-preference', viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  let gate;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await gateBlazor(page);
    gate = await holdAsset(page, iconFont);
    await page.addInitScript(observeAppearance, bars);
    await beforeBootstrap(page, '/catalog-prerender/md-app-bar-experimental', bars, testInfo);
    await expect.poll(() => gate.requests.length, { message: 'Authored AppBar icons requested the published font without a synthetic glyph' }).toBeGreaterThan(0);
    const notice = page.locator('[data-awc-appearance]');
    await expect(notice).toHaveAttribute('data-awc-appearance', 'slow');
    await expect(notice.getByRole('status')).toHaveText('Still loading styles or icons');
    await expect(notice.getByRole('status')).toBeVisible();
    await phase(page, 'font-held');
    // Firefox may keep the parser-blocking Blazor script pending until the
    // held stylesheet is released, despite already painting the SSR fallback.
    await expect.poll(() => page.evaluate(() => typeof window.awcStartBlazor)).toBe('function');
    await page.evaluate(() => window.awcStartBlazor());
    const medium = page.getByTestId('medium-bar').locator('awc-shell');
    await expect(medium).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(medium.locator('awc-app-bar')).toHaveJSProperty('inert', false);
    for (const variant of ['small', 'large']) {
      const shell = page.getByTestId(`${variant}-bar`).locator('awc-shell');
      await expect(shell).not.toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(shell.locator('awc-app-bar')).toHaveJSProperty('inert', true);
    }
    await phase(page, 'text-only-attached-font-held');
    await expect(page.getByTestId('app-bar-activations')).toHaveText('0');
    // Playwright screenshots wait for fonts; retain the measured held-font
    // frames now, then take the screenshot after the real asset is released.
    await testInfo.attach('font-held-frames.json', { body: JSON.stringify(await page.evaluate(() => window.catalogAppearance.state.frames)), contentType: 'application/json' });
    gate.release();
    await expect(notice).toHaveCount(0);
    // Synchronous status/check polling also works in Firefox; never await a
    // page-world FontFaceSet promise in a startup harness.
    await expect.poll(() => page.evaluate(() => ({ status: document.fonts.status,
      loaded: window.catalogAppearance.state.frames.at(-1)?.fontLoaded }))).toEqual({ status: 'loaded', loaded: true });
    await attached(page, 3);
    const evidence = await page.evaluate(() => window.catalogAppearance.stop());
    assertFrames(evidence, bars);
    expect(evidence.frames.some(frame => frame.phase === 'text-only-attached-font-held' && !frame.fontLoaded && frame.rows[1].attached)).toBe(true);
    await testInfo.attach('font-released.png', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    const final = evidence.frames.at(-1);
    // Normal stylesheet loading is separate from the deliberately held font.
    // Keep every fallback frame above, but compare geometry from the first
    // frame with real styles; font release must not move that styled layout.
    const styledFrames = evidence.frames.filter(frame => frame.styled && frame.sheetsLoaded);
    expect(styledFrames.length).toBeGreaterThanOrEqual(3);
    expect(styledFrames[0].fontLoaded).toBe(false);
    for (const [index, initial] of styledFrames[0].rows.entries()) {
      for (const frame of styledFrames) for (const key of ['width', 'height']) {
        expect(Math.abs(frame.rows[index].box[key] - initial.box[key]), `AppBar ${index} reserves its own ${key} while the font is pending`).toBeLessThanOrEqual(1);
      }
    }
    for (const index of [0, 2]) {
      expect(final.rows[index].glyphs).toHaveLength(1);
      const glyph = final.rows[index].glyphs[0];
      expect(glyph.text).toBe(index === 0 ? 'menu' : 'arrow_back');
      expect(glyph.font).toContain('Material Symbols Outlined');
      expect(glyph.box).not.toBeNull();
      expect(glyph.box.width, 'Loaded ligature has one icon advance, not fallback letters').toBeCloseTo(24, 0);
    }
    await page.getByRole('button', { name: 'Open project navigation', exact: true }).click();
    await expect(page.getByTestId('app-bar-activations')).toHaveText('1');
    await page.getByRole('button', { name: 'Back to publications', exact: true }).press('Enter');
    await expect(page.getByTestId('app-bar-activations')).toHaveText('2');
    expect(errors).toEqual([]);
  } finally {
    if (!page.isClosed()) await testInfo.attach('appearance-frames.json', { body: JSON.stringify(await page.evaluate(() => window.catalogAppearance?.stop() ?? null)), contentType: 'application/json' });
    gate?.release();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

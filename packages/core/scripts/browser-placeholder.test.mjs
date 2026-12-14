// Run against the existing Core build with Puppeteer's Chromium installed.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { test } from 'node:test';
import puppeteer from 'puppeteer';

const core = new URL('../', import.meta.url);
const stylesheet = 'dist/md3/pre-upgrade.css';
const csp = "default-src 'none'; base-uri 'none'; script-src 'self'; style-src 'self'";
const stagingCss = 'body{margin:0} [data-test-cell]{inline-size:min(360px,100%)}';
const field = (variant = 'filled', density = 0, value = 'Ada &amp; Bob &lt;team&gt;') => `
  <div data-test-cell>
    <awc-text-field variant="${variant}" density="${density}" data-awc-browser-pending>
      <div slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-text-field" aria-busy="true"
        data-awc-placeholder-variant="${variant}" ${density ? `data-awc-placeholder-density="${density}"` : ''}>
        <span data-awc-placeholder-label>Contact name</span>
        <span data-awc-placeholder-value>${value}</span>
        <span data-awc-placeholder-support><span>Enter the project contact.</span></span>
      </div>
    </awc-text-field>
  </div>`;

const client = `
  const fixture = document.querySelector('template');
  if (fixture) document.querySelector('main').append(fixture.content);
  const cells = [...document.querySelectorAll('[data-test-cell]')];
  let eligible = false;
  let core;
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const state = window.run = { samples: [], effects: [], shifts: [], violations: [] };
  window.addEventListener('securitypolicyviolation', event => {
    state.violations.push(event.effectiveDirective + ':' + event.blockedURI);
  });
  const shifts = new PerformanceObserver(list => {
    state.shifts.push(...list.getEntries().filter(item => !item.hadRecentInput).map(item => item.value));
  });
  shifts.observe({ type: 'layout-shift', buffered: true });

  function sample() {
    state.samples.push(cells.map(cell => {
      const element = cell.querySelector('[data-awc-browser-placeholder]') || cell.querySelector('awc-text-field');
      const { x, y, width, height } = element.getBoundingClientRect();
      const shown = element.checkVisibility({ checkVisibilityCSS: true });
      const label = element.shadowRoot?.querySelector('[part="label"]')?.textContent ||
        element.querySelector('[data-awc-placeholder-label]')?.textContent;
      const value = element.shadowRoot?.querySelector('input')?.value ??
        element.querySelector('[data-awc-placeholder-value]')?.textContent;
      return { rect: [x,y,width,height], shown, label, value };
    }));
    if (!state.finished) requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);

  async function reveal() {
    if (!eligible || !core) return;
    const { applyWithoutInteractionMotion } = core;
    for (const cell of cells) {
      const field = cell.querySelector('awc-text-field');
      const placeholder = cell.querySelector('[data-awc-browser-placeholder]');
      field.shadowRoot.addEventListener('transitionrun', event => state.effects.push(event.propertyName));
      field.shadowRoot.addEventListener('animationstart', event => {
        // The zero-duration autofill-state signal changes a custom property.
        if (!event.animationName.startsWith('md-tf-autofill-')) state.effects.push(event.animationName);
      });
      if (!applyWithoutInteractionMotion(field, () => {
        field.label = placeholder.querySelector('[data-awc-placeholder-label]').textContent;
        field.value = placeholder.querySelector('[data-awc-placeholder-value]').textContent;
        field.supportingText = placeholder.querySelector('[data-awc-placeholder-support]').textContent.trim();
      })) throw new Error('Core has not loaded');
    }
    await frame(); await frame(); await frame();
    for (const cell of cells) {
      const field = cell.querySelector('awc-text-field');
      const placeholder = cell.querySelector('[data-awc-browser-placeholder]');
      if (field.shadowRoot.querySelector('input').value !== placeholder.querySelector('[data-awc-placeholder-value]').textContent) {
        throw new Error('Snapshot did not render before handoff');
      }
      placeholder.remove();
      field.removeAttribute('data-awc-browser-pending');
    }
    await frame(); await frame(); await frame();
    state.finished = true;
  }
  state.attach = () => { eligible = true; void reveal(); };
  state.upgrade = async () => {
    await import('/delayed.mjs');
    for (const element of document.querySelectorAll('awc-text-field')) {
      while (!element.classList.contains('hydrated') || !element.hasAttribute('data-awc-motion-ready')) await frame();
    }
    core = await import('/interaction-motion.mjs');
    state.upgraded = true;
    void reveal();
  };
`;

const files = new Map([
  ['/interaction-motion.mjs', 'interaction-motion.mjs'],
  ['/pre-upgrade.css', stylesheet],
  ['/tokens.css', 'dist/md3/md3.css'],
]);

test('Browser-only readouts hold geometry and content until the Core and capture handoff', async t => {
  assert.equal(import.meta.resolve('@awc-ui/core/css/pre-upgrade.css'), new URL(stylesheet, core).href);
  const publishedCss = await readFile(new URL(stylesheet, core));
  const readoutCss = await readFile(new URL('css/browser-placeholder.css', core));
  const floors = publishedCss.subarray(0, publishedCss.length - readoutCss.length);
  assert.match(floors.toString(), /awc-navigation-rail:not\(\.hydrated\)/);
  assert.doesNotMatch(floors.toString(), /data-awc-browser-pending/);
  assert.deepEqual(publishedCss.subarray(floors.length), readoutCss);
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    try {
      if (url.pathname === '/') {
        const markup = field() + field('outlined', -3) + field('filled', -2) + field('filled', 0, '');
        const content = markup + '<p>After the controls</p>';
        const fixture = url.searchParams.has('fresh') ? `<template>${content}</template>` : content;
        const styles = url.searchParams.has('reverse-css') ?
          ['pre-upgrade.css', 'tokens.css'] : ['tokens.css', 'pre-upgrade.css'];
        response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': csp });
        response.end(`<!doctype html><meta charset="utf-8">
          ${styles.map(name => `<link rel="stylesheet" href="/${name}">`).join('')}
          <link rel="stylesheet" href="/fixture.css"><script type="module" src="/client.mjs"></script>
          <main>${fixture}</main>`);
      } else if (url.pathname === '/client.mjs' || url.pathname === '/delayed.mjs') {
        const delayed = url.pathname === '/delayed.mjs';
        if (delayed) await new Promise(resolve => setTimeout(resolve, 3000));
        response.writeHead(200, { 'Content-Type': 'text/javascript' });
        response.end(delayed ? "import '/dist/components/awc-text-field.js';" : client);
      } else if (url.pathname === '/fixture.css') {
        response.writeHead(200, { 'Content-Type': 'text/css' }).end(stagingCss);
      } else {
        const file = files.get(url.pathname) ??
          (/^\/dist\/components\/[\w.-]+\.js$/.test(url.pathname) ? url.pathname.slice(1) : null);
        if (!file) return response.writeHead(url.pathname === '/favicon.ico' ? 204 : 404).end();
        const source = await readFile(new URL(file, core));
        response.writeHead(200, { 'Content-Type': file.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(source);
      }
    } catch {
      response.writeHead(500).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });

  const browser = await puppeteer.launch({
    headless: 'shell',
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH,
    args: ['--no-sandbox'],
  });
  t.after(() => browser.close());

  await Promise.all([
    { width: 220, fresh: false, attachFirst: true },
    { width: 720, fresh: false, attachFirst: false },
    { width: 220, fresh: true, attachFirst: false },
  ].map(async ({ width, fresh, attachFirst }) => {
    const page = await browser.newPage();
    try {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => {
        if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
      });
      await page.setViewport({ width, height: 480 });
      const origin = 'http://127.0.0.1:' + server.address().port;
      await page.goto(origin + (fresh ? '/?fresh&reverse-css' : '/'), { waitUntil: 'load' });
      await page.waitForFunction(() => window.run?.samples.length > 1);
      assert.deepEqual(await page.evaluate(() => {
        const placeholder = document.querySelector('[data-awc-browser-placeholder]');
        window.originalField = document.querySelector('awc-text-field');
        return [
          placeholder.getAttribute('aria-busy'),
          !!placeholder.querySelector('input,textarea,button,[tabindex],[contenteditable]'),
          getComputedStyle(placeholder).cursor,
          !!customElements.get('awc-text-field'),
          placeholder.parentElement === window.originalField &&
            window.originalField.hasAttribute('data-awc-browser-pending'),
        ];
      }), ['true', false, 'default', false, true]);

      if (attachFirst) await page.evaluate(() => { window.run.attach(); });
      await page.evaluate(() => { void window.run.upgrade(); });
      if (!attachFirst) {
        await page.waitForFunction(() => window.run.upgraded);
        assert.deepEqual(await page.evaluate(() => [
          !!document.querySelector('[data-awc-browser-placeholder]'),
          getComputedStyle(window.originalField.shadowRoot.querySelector('[part="container"]')).display,
          document.querySelector('[data-awc-browser-placeholder]').assignedSlot?.name,
        ]), [true, 'none', 'awc-browser-placeholder']);
        await page.evaluate(() => { window.run.attach(); });
      }
      await page.waitForFunction(() => window.run.finished);
      const result = await page.evaluate(() => ({
        ...window.run, sameHost: document.querySelector('awc-text-field') === window.originalField,
        placeholder: !!document.querySelector('[data-awc-browser-placeholder]'),
      }));
      const initial = result.samples[0];
      assert.deepEqual(initial.map(item => item.rect.slice(2)), [76, 62.5, 67, 76].map(height => [Math.min(width, 360), height]));
      assert.ok(initial.every(({ shown, label }) => shown && label === 'Contact name'));
      assert.deepEqual(initial.map(({ value }) => value), ['Ada & Bob <team>', 'Ada & Bob <team>', 'Ada & Bob <team>', '']);
      assert.ok(result.samples.every(sample => JSON.stringify(sample) === JSON.stringify(initial)), 'geometry and content changed during handoff');
      assert.equal(result.sameHost, true);
      assert.equal(result.placeholder, false);
      assert.deepEqual(result.shifts, []);
      assert.deepEqual(result.effects, []);
      assert.deepEqual(result.violations, []);
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }));
});

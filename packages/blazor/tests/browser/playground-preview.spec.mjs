import { createServer } from 'node:http';
import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const channel = 'awc-blazor-preview';
const host = (process.env.AWC_BLAZOR_URL || 'http://127.0.0.1:5189').replace(/\/+$/, '');
async function parentFixture(browser, tag, query = '') {
  const server = createServer((request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end('<!doctype html><html><body style="margin:0"><iframe id="preview" title="Blazor preview" style="width:800px;height:680px;border:0"></iframe><script>window.messages=[];addEventListener("message",e=>{if(e.source===document.querySelector("iframe").contentWindow)window.messages.push({origin:e.origin,...e.data});});</script></body></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(origin);
  const source = `${host}/playground/${tag}?parentOrigin=${encodeURIComponent(origin)}${query}`;
  return { page, context, origin, source,
    async load() {
      await page.locator('#preview').evaluate((frame, src) => { frame.src = src; }, source);
      await expect.poll(() => page.frames().find(frame => frame.url().startsWith(`${host}/playground/`))?.url()).toBe(source);
      return page.frames().find(frame => frame.url().startsWith(`${host}/playground/`));
    },
    async close() { await context.close(); await new Promise(resolve => server.close(resolve)); }
  };
}
const ready = frame => expect(frame.locator('[data-playground-root]')).toHaveAttribute('data-preview-state', 'ready', { timeout: 60_000 });

scenario('Playground uses real Blazor startup and managed action/input callbacks', engines, async ({ browser }) => {
  const fixture = await parentFixture(browser, 'awc-button');
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  try {
    await fixture.context.route(/\/_framework\/blazor\.web[^/]*\.js(?:\?|$)/, async route => { await gate; await route.continue(); });
    const frame = await fixture.load();
    await expect(frame.locator('[data-playground-root]')).toHaveAttribute('data-interactive', 'false');
    expect(await fixture.page.evaluate(() => window.messages.filter(m => m.type === 'ready'))).toEqual([]);
    release();
    await ready(frame);
    await frame.getByRole('button', { name: 'Save project', exact: true }).click();
    await expect(frame.getByTestId('managed-value')).toHaveText('C# model: 1');
    await expect.poll(() => fixture.page.evaluate(() => window.messages.filter(m => m.type === 'ready').length)).toBe(1);
    const message = await fixture.page.evaluate(() => window.messages.find(m => m.type === 'ready'));
    expect(message).toMatchObject({ channel, type: 'ready', tag: 'awc-button', origin: host });
    expect(message.version).toBeTruthy();
    await frame.goto(`${host}/playground/awc-text-field?parentOrigin=${encodeURIComponent(fixture.origin)}`);
    await ready(frame);
    await frame.getByRole('textbox', { name: 'Project name' }).fill('North star');
    await frame.getByRole('textbox', { name: 'Project name' }).press('Tab');
    await expect(frame.getByTestId('managed-value')).toHaveText('C# model: North star');
  } finally { release(); await fixture.close(); }
});

scenario('Playground validates parent messages and centers without a viewport height feedback loop', engines, async ({ browser }) => {
  const fixture = await parentFixture(browser, 'awc-button', '&mode=dark&direction=rtl');
  try {
    const frame = await fixture.load(); await ready(frame);
    const root = frame.locator('[data-playground-root]');
    await expect(root).toHaveAttribute('dir', 'rtl'); await expect(root).toHaveAttribute('data-mode', 'dark');
    const configure = { channel, type: 'configure', tag: 'awc-button', mode: 'light', direction: 'ltr', tokens: { '--md-sys-color-primary': '#123abc' } };
    await frame.evaluate(({ configure, origin }) => {
      // Same declared origin with a different Window is still untrusted.
      dispatchEvent(new MessageEvent('message', { data: configure, origin, source: window }));
    }, { configure, origin: fixture.origin });
    await expect(root).toHaveAttribute('data-mode', 'dark');
    await fixture.page.evaluate(({ configure, host }) => document.querySelector('iframe').contentWindow.postMessage(configure, host), { configure, host });
    await expect(root).toHaveAttribute('data-mode', 'light'); await expect(root).toHaveAttribute('dir', 'ltr');
    expect(await root.evaluate(e => getComputedStyle(e).getPropertyValue('--md-sys-color-primary').trim())).toBe('#123abc');
    for (const bad of [{ ...configure, tag: 'awc-checkbox', mode: 'dark' }, { ...configure, mode: 'dark', tokens: { '--md-sys-color-primary': 'url(https://example.com)' } }]) {
      await fixture.page.evaluate(({ bad, host }) => document.querySelector('iframe').contentWindow.postMessage(bad, host), { bad, host });
    }
    await expect(root).toHaveAttribute('data-mode', 'light');
    for (const viewport of [680, 800, 400]) {
      await fixture.page.locator('#preview').evaluate((iframe, height) => { iframe.style.height = `${height}px`; }, viewport);
      await expect.poll(() => root.evaluate(e => Math.round(e.getBoundingClientRect().height))).toBe(viewport);
      const center = await frame.locator('.example-content').evaluate(e => { const r = e.getBoundingClientRect(); return r.y + r.height / 2; });
      expect(Math.abs(center - viewport / 2)).toBeLessThanOrEqual(1);
    }
    const heights = await fixture.page.evaluate(() => window.messages.filter(m => m.type === 'ready' || m.type === 'resize').map(m => m.height));
    expect(heights.length).toBeGreaterThan(0); expect(heights.every(height => height === 360)).toBe(true);
    // An actual message from the same parent window at a different origin cannot be forged here;
    // the pure protocol tests separately exercise the exact-origin rejection.
  } finally { await fixture.close(); }
});

scenario('Playground unknown and unsupported tags are visible and report errors instead of ready', engines, async ({ browser }) => {
  for (const tag of ['awc-ripple', 'awc-chart-series', 'md-does-not-exist']) {
    const fixture = await parentFixture(browser, tag);
    try {
      const frame = await fixture.load();
      await expect(frame.getByRole('heading', { name: 'Blazor preview unavailable' })).toBeVisible();
      await expect.poll(() => fixture.page.evaluate(() => window.messages.filter(m => m.type === 'error').length)).toBe(1);
      expect(await fixture.page.evaluate(() => window.messages.some(m => m.type === 'ready'))).toBe(false);
    } finally { await fixture.close(); }
  }
});

scenario('Playground manifest entries attach every real target with required parent context', engines, async ({ browser }, testInfo) => {
  testInfo.setTimeout(360_000);
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const response = await context.request.get(`${host}/playground/manifest`);
    expect(response.ok()).toBe(true);
    const manifest = await response.json();
    expect(manifest.schema).toBe(1); expect(manifest.components).toHaveLength(80);
    for (const entry of manifest.components) {
      await page.goto(`${host}${entry.path}`, { waitUntil: 'domcontentloaded' });
      await ready(page);
      await expect(page.locator(entry.tag).first(), entry.tag).toBeAttached();
      await expect(page.locator('[data-preview-error]'), entry.tag).toHaveCount(0);
      expect(errors, entry.tag).toEqual([]);
    }
  } finally { await context.close(); }
});

// Source-CSS cascade regression; no Core build or application server required.
// node --test src/components/awc-skeleton/awc-skeleton.styles.spec.mjs
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer';

const css = await readFile(process.env.AWC_SKELETON_CSS_SOURCE || new URL('./awc-skeleton.css', import.meta.url), 'utf8');
let browser;
before(async () => { browser = await puppeteer.launch({ headless: 'shell', args: ['--no-sandbox'],
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH }); });
after(async () => { await browser?.close(); });

async function styles(t, { animation, reduced = false, ready = true, staticClass = false, prerendered = false }) {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }]);
  return page.evaluate(({ css, animation, ready, staticClass, prerendered }) => {
    const host = document.createElement('awc-skeleton');
    host.className = `md-skeleton--text md-skeleton--anim-${animation}`;
    host.classList.toggle('md-skeleton--anim-none', staticClass);
    host.classList.toggle('md-skeleton--prerendered', prerendered);
    host.toggleAttribute('data-awc-motion-ready', ready);
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style'); style.textContent = css;
    const line = document.createElement('span'); line.className = 'md-skeleton__line';
    shadow.append(style, line); document.body.append(host);
    const read = () => ({ opacity: getComputedStyle(host).opacity,
      host: getComputedStyle(host).animationName, line: getComputedStyle(line).animationName,
      wave: getComputedStyle(line, '::after').animationName });
    const initial = read(); host.remove(); document.body.append(host);
    return { initial, reconnected: read() };
  }, { css, animation, ready, staticClass, prerendered });
}

for (const animation of ['pulse', 'wave']) {
  test(`ready reduced-motion ${animation} stays visible with a stale animation class, including reconnect`, async t => {
    const result = await styles(t, { animation, reduced: true, staticClass: true });
    const expected = { opacity: '1', host: 'none', line: 'none', wave: 'none' };
    assert.deepEqual(result, { initial: expected, reconnected: expected });
  });
  test(`unready reduced-motion ${animation} is static before Core selects its class`, async t => {
    const result = await styles(t, { animation, reduced: true, ready: false });
    assert.deepEqual(result.initial, { opacity: '1', host: 'none', line: 'none', wave: 'none' });
  });
  test(`prerendered ${animation} stays visible without entrance motion and retains ambient animation`, async t => {
    const result = await styles(t, { animation, prerendered: true });
    for (const phase of Object.values(result)) {
      assert.equal(phase.opacity, '1'); assert.equal(phase.host, 'none');
      assert.equal(phase[animation === 'pulse' ? 'line' : 'wave'], `md-skeleton-${animation}`);
    }
  });
  test(`fresh ${animation} keeps its existing client entrance`, async t => {
    const result = await styles(t, { animation });
    assert.equal(result.initial.host, 'md-skeleton-bloom');
  });
}

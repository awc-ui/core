// After Core build: node --test scripts/soft-disabled-prerender.browser.test.mjs
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer';
import { renderToString } from '../hydrate/index.mjs';

const tags = ['awc-button', 'awc-checkbox', 'awc-icon-button', 'awc-list-item',
  'awc-segmented-button', 'awc-switch', 'awc-fab', 'awc-card', 'awc-fab-menu-item',
  'awc-chip', 'awc-split-button', 'awc-radio'];
let browser;
before(async () => { browser = await puppeteer.launch({ headless: 'shell', args: ['--no-sandbox'],
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH }); });
after(async () => { await browser?.close(); });

for (const tag of tags) test(`${tag}: false SSR soft-disabled is visibly enabled`, async () => {
  const rendered = await renderToString(`<${tag}${tag === 'awc-list-item' ? ' type="link" href="/preview"' : ''} soft-disabled="false" interactive="true" label="Preview">Preview</${tag}>`, {
    fullDocument: false, serializeShadowRoot: 'declarative-shadow-dom',
  });
  assert.equal(rendered.diagnostics.some(d => d.level === 'error'), false);
  const sourceCss = process.env.AWC_SSR_CSS_SOURCE === '1'
    ? await readFile(new URL(`../src/components/${tag}/${tag}.css`, import.meta.url), 'utf8') : null;
  const page = await browser.newPage();
  try {
    await page.setContent(`<style>:root{--md-sys-color-on-surface:rgb(24,24,24);--md-sys-color-on-surface-variant:rgb(40,40,40)}</style>${rendered.html}`);
    const result = await page.evaluate(({ tag, sourceCss }) => {
      const host = document.querySelector(tag), shadow = host.shadowRoot;
      if (!shadow) throw new Error('Expected actual Core declarative shadow tree');
      if (sourceCss !== null) {
        for (const style of shadow.querySelectorAll('style')) style.remove();
        const style = document.createElement('style'); style.textContent = sourceCss; shadow.prepend(style);
      }
      // Compare settled initial styling; interaction motion has its own gate.
      const fence = document.createElement('style');
      fence.textContent = ':host,*{transition:none!important;animation:none!important}'; shadow.append(fence);
      const inspect = () => [host,...shadow.querySelectorAll('*:not(style)')].map(e => {
        const css = getComputedStyle(e);
        return Object.fromEntries(['color','backgroundColor','opacity','cursor','display','pointerEvents','borderColor'].map(k => [k,css[k]]));
      });
      host.removeAttribute('soft-disabled'); const enabled = inspect();
      host.setAttribute('soft-disabled','false'); const falseState = inspect();
      host.setAttribute('soft-disabled','true'); const trueState = inspect();
      host.setAttribute('soft-disabled',''); const presentState = inspect();
      return { enabled, falseState, trueState, presentState };
    }, { tag, sourceCss });
    assert.deepEqual(result.falseState, result.enabled, 'Explicit false must not apply disabled styling');
    assert.deepEqual(result.presentState, result.trueState, 'Presence and true must retain soft-disabled styling');
    assert.notDeepEqual(result.trueState, result.enabled, 'The fixture must exercise the actual disabled CSS');
  } finally { await page.close(); }
});

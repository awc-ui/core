import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectedPackageVersion } from './expected-package-version.mjs';
import { scenario } from './scenario.mjs';

// Story 1.11 (FR-3, AD-8, AD-10): the Laboratory head is `<MdHead />`, so this runs MdHead on a
// real host with MapStaticAssets fingerprinting, without JavaScript. Core's tokens reach the
// field, the only stylesheets are MdHead's four and the app's own, and every MdHead URL and the
// font URL its font sheet loads are relative, versioned, and served. The origin is
// playwright.config.mjs `baseURL`.
const root = fileURLToPath(new URL('../../', import.meta.url));
const base = `_content/Awc.Blazor/v/${expectedPackageVersion}/`;
const tokens = readFileSync(join(root, 'node_modules/@awc-ui/core/dist/md3/md3.css'), 'utf8');
// The first value Core's token sheet gives the primary color (its light :root theme).
const primary = /--md-sys-color-primary\s*:\s*([^;}]+)/.exec(tokens)[1].trim();
const font = join(root, 'node_modules/material-symbols/material-symbols-outlined.woff2');

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// An asset key as Assets resolves it: the key itself, or with a fingerprint before its extension.
const asset = (file) => {
  const dot = file.lastIndexOf('.');
  return new RegExp(`^${escape(file.slice(0, dot))}(?:\\.[0-9a-z]+)?${escape(file.slice(dot))}$`);
};
const relative = (url) => !/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(url);

scenario('MdHead: tokens, stylesheets, and versioned relative URLs without JavaScript', ['chromium', 'firefox', 'webkit'], async ({ browser }, testInfo) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    const response = await page.goto('/server');
    assert.equal(response?.status(), 200);
    const origin = new URL(page.url()).origin;

    const field = page.locator('awc-text-field').first();
    await field.waitFor({ state: 'attached' });
    const color = await field.evaluate((element) => getComputedStyle(element).getPropertyValue('--md-sys-color-primary'));
    assert.equal(color.trim().toLowerCase(), primary.toLowerCase(), 'the field does not see Core\'s primary color token');

    // Relative URLs resolve against the document's base URI (the Laboratory's <base href="/">).
    const head = await page.evaluate(() => ({
      baseURI: document.baseURI,
      links: [...document.querySelectorAll('link[rel~="stylesheet"]')].map((link) => link.getAttribute('href')),
      sheets: [...document.styleSheets].map((sheet) => sheet.href),
      script: [...document.querySelectorAll('script[type="module"]')].map((script) => script.getAttribute('src')),
    }));

    // MdHead's four stylesheets in order, then app.css; no other sheet, inline ones included.
    const files = ['core/md3/md3.css', 'awc-fonts.css', 'core/md3/pre-upgrade.css', 'awc-blazor.css'];
    assert.equal(head.links.length, 5, `stylesheet links: ${head.links.join(', ')}`);
    files.forEach((file, index) => assert.match(head.links[index], asset(base + file)));
    assert.match(head.links[4], asset('app.css'));
    assert.deepEqual(head.sheets, head.links.map((href) => new URL(href, head.baseURI).href), 'a stylesheet other than the linked ones');

    const early = head.script.find((src) => asset(base + 'awc-early.js').test(src));
    assert.ok(early, `no early module among ${head.script.join(', ')}`);

    for (const url of [...head.links.slice(0, 4), early]) {
      assert.ok(relative(url), `${url} is not relative`);
      assert.ok(url.startsWith(base), `${url} is not under ${base}`);
      const served = await context.request.get(new URL(url, head.baseURI).href);
      assert.equal(served.status(), 200, `${url} returned ${served.status()}`);
    }

    // The font URL: relative in the font sheet, resolved against the sheet's own URL.
    const sheetUrl = new URL(head.links[1], head.baseURI).href;
    const sheet = await (await context.request.get(sheetUrl)).text();
    const urls = [...sheet.matchAll(/url\(\s*(['"]?)([^'")]*)\1\s*\)/g)].map((match) => match[2]);
    assert.deepEqual(urls, ['fonts/material-symbols-outlined.woff2']);
    assert.ok(relative(urls[0]), `${urls[0]} is not relative`);
    const fontUrl = new URL(urls[0], sheetUrl);
    assert.equal(fontUrl.origin, origin);
    assert.ok(fontUrl.pathname.slice(1).startsWith(base), `${fontUrl.pathname} is not under ${base}`);
    const served = await context.request.get(fontUrl.href);
    assert.equal(served.status(), 200, `${fontUrl.href} returned ${served.status()}`);
    assert.equal(served.headers()['content-type'], 'font/woff2');
    assert.equal((await served.body()).length, statSync(font).size, 'the served font is not the material-symbols font');

    // Review B6: the font sheet declares a face the browser loads under the family Core's icons use.
    // Firefox does not settle evaluated page promises when scripting is disabled.
    // Render a real glyph to trigger CSS font loading, then inspect state synchronously.
    await page.evaluate(() => {
      const glyph = document.createElement('span');
      glyph.textContent = 'close';
      glyph.style.fontFamily = '"Material Symbols Outlined"';
      glyph.style.fontSize = '24px';
      document.body.append(glyph);
      glyph.getBoundingClientRect();
    });
    await expect.poll(() => page.evaluate(() =>
      [...document.fonts].some((face) =>
        face.family.replace(/^(['"])(.*)\1$/, '$2') === 'Material Symbols Outlined'
        && face.status === 'loaded'),
    ), { message: 'the browser loads the Material Symbols Outlined face', timeout: 10_000 }).toBe(true);

  } catch (error) {
    try {
      await testInfo.attach('md-head-failure.png', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    } catch { /* the original error is what matters */ }
    throw error;
  } finally {
    await context.close();
  }
});

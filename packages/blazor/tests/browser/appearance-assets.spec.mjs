import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { parse } from 'parse5';
import { engines, scenario } from './scenario.mjs';

const tokens = url => /\/core\/md3\/md3(?:\.[^/.]+)?\.css$/.test(url.pathname);
const iconFont = url => /\/fonts\/material-symbols-outlined(?:\.[^/.]+)?\.woff2$/.test(url.pathname);
const route = '/md-text-field-binding/server/prerender-on?provider=browser';
const appStylesheet = url => /\/app(?:\.[^/.]+)?\.css$/.test(url.pathname);

function applicationLinks(node, base) {
  const href = node.attrs?.find(attribute => attribute.name === 'href')?.value;
  const current = node.nodeName === 'link' && href && appStylesheet(new URL(href, base)) ? [node] : [];
  return current.concat((node.childNodes ?? []).flatMap(child => applicationLinks(child, base)));
}

for (const delayedStyles of [false, true]) {
  scenario(`the WebAssembly lab keeps the TextField width from first display through attachment${delayedStyles ? ' with delayed application stylesheet' : ''}`, engines,
    async ({ browser }, testInfo) => {
      const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, viewport: { width: 820, height: 900 } });
      const directField = '.control-space > awc-shell > awc-text-field';
      const shell = page.locator('.control-space > awc-shell[data-awc-kind="awc-text-field"]');
      let enableBlazor;
      let enableStyles;
      let held = false;
      let stylesHeld = false;
      try {
        const gate = new Promise(resolve => { enableBlazor = resolve; });
        const stylesGate = new Promise(resolve => { enableStyles = resolve; });
        if (delayedStyles) {
          await page.route(appStylesheet, async request => {
            stylesHeld = true;
            await stylesGate;
            await request.continue();
          });
        }
        await page.route(url => /\/_framework\/blazor[.]web(?:[.][^/.]+)?[.]js$/.test(url.pathname), async request => {
          held = true;
          await gate;
          await request.continue();
        });
        await page.addInitScript(selector => {
          window.awcFieldWidths = [];
          window.awcFieldStylesReady = false;
          let attachedFrames = 0;
          function capture() {
            const field = document.querySelector(selector);
            const width = field?.getBoundingClientRect().width;
            if (width && getComputedStyle(field).visibility === 'visible') {
              const attached = field.parentElement.getAttribute('data-awc-ready')?.split(/\s+/).includes('attached') ?? false;
              if (attached) attachedFrames++;
              const previous = window.awcFieldWidths.at(-1);
              if (previous?.width !== width || previous?.attached !== attached) {
                window.awcFieldWidths.push({ width, attached });
              }
            }
            if (attachedFrames >= 8) window.awcFieldWidthCaptureComplete = true;
            else requestAnimationFrame(capture);
          }
          // The parser-created app stylesheet in <head> blocks painting. Firefox
          // can still run rAF and force an unstyled layout before it loads. Start
          // at stylesheet application, before Blazor is released, so those
          // unpainted measurements cannot masquerade as visible width changes.
          document.addEventListener('load', event => {
            const link = event.target;
            if (window.awcFieldStylesReady || !(link instanceof HTMLLinkElement) ||
                link.rel !== 'stylesheet' || !/\/app(?:\.[^/.]+)?\.css$/.test(new URL(link.href).pathname)) return;
            window.awcFieldStylesSource = {
              href: link.href,
              inHead: link.parentElement === document.head,
              active: !link.disabled && matchMedia(link.media || 'all').matches,
            };
            if (!window.awcFieldStylesSource.inHead || !window.awcFieldStylesSource.active) return;
            window.awcFieldStylesReady = true;
            requestAnimationFrame(capture);
          }, true);
        }, directField);

        const response = await page.goto('/wasm', { waitUntil: 'commit' });
        // Check the authored response, not only the live DOM: a print-to-screen
        // onload switch must not silently turn this into a nonblocking sheet.
        const links = applicationLinks(parse(await response.text()), response.url());
        expect(links).toHaveLength(1);
        const attributes = Object.fromEntries(links[0].attrs.map(({ name, value }) => [name, value]));
        expect(links[0].parentNode.nodeName).toBe('head');
        expect(attributes.rel).toBe('stylesheet');
        expect(Object.hasOwn(attributes, 'disabled')).toBe(false);
        expect(await page.evaluate(media => matchMedia(media || 'all').matches, attributes.media)).toBe(true);
        await expect.poll(() => held).toBe(true);
        await expect(page.getByTestId('text-model')).toHaveText('Hello from SSR');
        if (delayedStyles) {
          await expect.poll(() => stylesHeld).toBe(true);
          const unpainted = await page.evaluate(selector => ({
            width: document.querySelector(selector).getBoundingClientRect().width,
            stylesReady: window.awcFieldStylesReady,
            samples: window.awcFieldWidths.length,
          }), directField);
          await testInfo.attach('textfield-before-blocking-stylesheet', {
            body: JSON.stringify(unpainted), contentType: 'application/json',
          });
          expect(unpainted.stylesReady).toBe(false);
          expect(unpainted.samples).toBe(0);
          expect(Number.isFinite(unpainted.width) && unpainted.width > 0).toBe(true);
          expect(Math.abs(unpainted.width - 450)).toBeGreaterThanOrEqual(1);
          enableStyles();
        }
        await expect.poll(() => page.evaluate(() => window.awcFieldStylesReady)).toBe(true);
        expect(await page.evaluate(() => window.awcFieldStylesSource)).toEqual({
          href: new URL(attributes.href, response.url()).href, inHead: true, active: true,
        });
        await expect.poll(() => page.evaluate(() => window.awcFieldWidths.length)).toBeGreaterThan(0);
        await expect(shell).not.toHaveAttribute('data-awc-ready', /\battached\b/);
        enableBlazor();
        await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 20_000 });
        await expect.poll(() => page.evaluate(() => window.awcFieldWidthCaptureComplete)).toBe(true);

        const samples = await page.evaluate(() => window.awcFieldWidths);
        await testInfo.attach('textfield-width-frames', { body: JSON.stringify(samples), contentType: 'application/json' });
        expect(samples[0].attached).toBe(false);
        expect(samples.at(-1).width).toBeCloseTo(450, 0);
        expect(Math.max(...samples.map(frame => frame.width)) - Math.min(...samples.map(frame => frame.width))).toBeLessThan(1);
        const input = shell.locator('awc-text-field input');
        await expect(input).toHaveValue('Hello from SSR');
        await input.fill('Same width after activation');
        await expect(page.getByTestId('text-model')).toHaveText('Same width after activation');
      } finally {
        enableBlazor?.();
        enableStyles?.();
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await page.close();
      }
    });
}

scenario('held stylesheet exposes measured initial recovery frames', engines, async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const page = await context.newPage();
  const lab = page.locator('#md-text-field-binding-lab');
  const shell = lab.locator('awc-shell');
  const notice = shell.locator('[data-awc-appearance]');
  let unblock;
  try {
    const gate = new Promise(resolve => { unblock = resolve; });
    await page.route(tokens, async request => { await gate; await request.continue(); });
    await page.addInitScript(() => {
      window.awcAppearanceFrames = [];
      let continued = true;
      function frame(time) {
        const shell = document.querySelector('#md-text-field-binding-lab awc-shell');
        const host = shell?.querySelector('awc-text-field');
        if (host && host.getClientRects().length && getComputedStyle(host).visibility === 'visible') {
          const marker = shell.querySelector('[data-awc-appearance]');
          const editor = host.shadowRoot?.querySelector('input,textarea');
          const editorVisible = editor?.checkVisibility?.() ?? Boolean(editor?.getClientRects().length);
          const frame = {
            time, phase: marker?.getAttribute('data-awc-appearance') ?? null,
            styled: Boolean(getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim()),
            draftSafe: !editorVisible || host.inert || editor.readOnly || editor.disabled ||
              /\b(?:attached|capture-ready)\b/.test(shell.getAttribute('data-awc-ready') ?? ''),
          };
          const previous = window.awcAppearanceFrames.at(-1);
          if (!previous || previous.phase !== frame.phase || previous.styled !== frame.styled || previous.draftSafe !== frame.draftSafe) {
            window.awcAppearanceFrames.push(frame);
          }
          continued = !frame.styled;
        }
        if (continued) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    await page.goto(route, { waitUntil: 'commit' });
    await expect(notice).toHaveAttribute('data-awc-appearance', 'slow');
    await expect(notice.getByRole('status')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.awcAppearanceFrames.some(frame => frame.phase === 'slow' && !frame.styled))).toBe(true);
    await expect(page.getByTestId('text-model')).toHaveText('Initial display name');
    const host = shell.locator('awc-text-field');
    const retained = await host.elementHandle();

    unblock();
    await expect(notice).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.awcAppearanceFrames.some(frame => frame.styled))).toBe(true);
    const frames = await page.evaluate(() => window.awcAppearanceFrames);
    assert.ok(frames.filter(frame => !frame.styled).every(frame => frame.draftSafe));
    assert.ok(frames.find(frame => frame.styled).time > frames.find(frame => frame.phase === 'slow').time);
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    const input = host.locator('input');
    assert.ok(await host.evaluate((current, previous) => current === previous, retained));
    await expect(input).toHaveValue('Initial display name');
    await input.fill('Bound after fallback appearance');
    await expect(page.getByTestId('text-model')).toHaveText('Bound after fallback appearance');
    await testInfo.attach('appearance-frame-transitions', { body: JSON.stringify(frames, null, 2), contentType: 'application/json' });
  } finally {
    unblock?.();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

scenario('a stylesheet that stalls after attachment retries without remounting or dropping edits', engines, async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const page = await context.newPage();
  const shell = page.locator('#md-text-field-binding-lab awc-shell');
  const notice = shell.locator('[data-awc-appearance]');
  const input = shell.locator('awc-text-field input');
  let fail;
  let requests = 0;
  let retrying = false;
  try {
    const gate = new Promise(resolve => { fail = resolve; });
    await page.route(url => tokens(url) && url.searchParams.has('appearance-late-test'), async request => {
      requests++;
      if (retrying) return request.continue();
      await gate;
      // WebKit can restart a pending request when the fallback changes its media.
      await request.fulfill({ status: 404, contentType: 'text/css', body: '' }).catch(error => {
        if (!/route (?:is already handled|not found)|interception|closed/i.test(error.message)) throw error;
      });
    });
    await page.goto(route, { waitUntil: 'load' });
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    const retained = await input.elementHandle();
    await page.evaluate(() => {
      const existing = document.querySelector('link[data-awc-head-asset="tokens"]');
      const replacement = document.createElement('link');
      replacement.rel = 'stylesheet';
      replacement.setAttribute('data-awc-head-asset', 'tokens');
      const url = new URL(existing.href);
      url.searchParams.set('appearance-late-test', '1');
      replacement.href = url.href;
      document.head.append(replacement);
    });

    await expect.poll(() => requests).toBeGreaterThan(0);
    await expect(notice).toHaveAttribute('data-awc-appearance', 'slow');
    await input.fill('Bound with slow stylesheet');
    await expect(page.getByTestId('text-model')).toHaveText('Bound with slow stylesheet');
    fail();
    await expect(notice).toHaveAttribute('data-awc-appearance', 'degraded');
    await input.fill('Bound with failed stylesheet');
    await expect(page.getByTestId('text-model')).toHaveText('Bound with failed stylesheet');
    const failedRequests = requests;
    retrying = true;
    await notice.getByRole('button').click();
    await expect.poll(() => requests).toBeGreaterThan(failedRequests);
    await expect(notice).toHaveCount(0);
    assert.ok(await input.evaluate((current, previous) => current === previous, retained));
    await expect(input).toHaveValue('Bound with failed stylesheet');
  } finally {
    fail?.();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

scenario('optional icon font waits for glyph demand and retries without remounting a bound field', engines, async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const page = await context.newPage();
  const shell = page.getByTestId('first-field').locator('awc-shell');
  const notice = shell.locator('[data-awc-appearance]');
  const input = shell.locator('awc-text-field input');
  let fail;
  let requests = 0;
  try {
    const gate = new Promise(resolve => { fail = resolve; });
    await page.route(iconFont, async request => {
      if (++requests === 1) {
        await gate;
        await request.fulfill({ status: 404, contentType: 'font/woff2', body: '' });
      } else {
        await request.continue();
      }
    });
    await page.goto('/md-text-field-readiness?provider=browser', { waitUntil: 'commit' });
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(input).toBeEditable();
    assert.equal(requests, 0, 'the untouched field must not request the icon font');
    const retained = await input.elementHandle();
    await page.evaluate(() => {
      const glyph = document.createElement('span');
      glyph.id = 'appearance-test-glyph';
      glyph.textContent = 'close';
      glyph.style.cssText = 'font-family:"Material Symbols Outlined";font-size:24px;display:inline-block';
      document.querySelector('main').append(glyph);
    });
    await expect.poll(() => requests).toBe(1);
    await expect(notice).toHaveAttribute('data-awc-appearance', 'slow');
    await expect(notice.getByRole('status')).toBeVisible();
    fail();
    await expect(notice).toHaveAttribute('data-awc-appearance', 'degraded');
    await input.fill('Bound with fallback icon');
    await expect(page.getByTestId('first-model')).toHaveText('Bound with fallback icon');
    await notice.getByRole('button').click();
    await expect.poll(() => requests).toBe(2);
    await expect(notice).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => [...document.fonts].some(face =>
      face.family.replace(/^['"]|['"]$/g, '') === 'Material Symbols Outlined' && face.status === 'loaded',
    ))).toBe(true);
    // Linux WebKit reports 24 + 1/64 CSS px for this loaded glyph. Allow
    // bounded subpixel rounding, not a fallback text width.
    await expect.poll(() => page.locator('#appearance-test-glyph').evaluate(glyph =>
      Math.abs(glyph.getBoundingClientRect().width - 24),
    )).toBeLessThanOrEqual(1 / 32);
    assert.ok(await input.evaluate((current, previous) => current === previous, retained));
    await expect(input).toHaveValue('Bound with fallback icon');
  } finally {
    fail?.();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

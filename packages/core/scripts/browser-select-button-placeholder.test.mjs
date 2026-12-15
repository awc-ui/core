import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { chromium, firefox, webkit } from '@playwright/test';

const fixture = new URL('./fixtures/browser-select-button/', import.meta.url);
const core = process.env.AWC_PLACEHOLDER_CORE_DIR
  ? pathToFileURL(resolve(process.env.AWC_PLACEHOLDER_CORE_DIR) + '/')
  : new URL('../', import.meta.url);
const contentTypes = { html: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript' };

async function serve(t) {
  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url, 'http://localhost');
    if (pathname === '/favicon.ico') return response.writeHead(204).end();
    let asset;
    if (pathname === '/' || /^\/fixture\.(?:mjs|css)$/.test(pathname)) {
      asset = new URL(pathname === '/' ? 'index.html' : pathname.slice(1), fixture);
    } else if (/^\/(?:dist\/components\/[\w.-]+\.js|dist\/md3\/(?:md3|pre-upgrade)\.css|interaction-motion\.mjs)$/.test(pathname)) {
      asset = new URL(pathname.slice(1), core);
    }
    if (!asset) return response.writeHead(404).end();
    try {
      let body = await readFile(asset);
      if (pathname === '/' && searchParams.has('reverse')) {
        body = body.toString().replace(
          '<link rel="stylesheet" href="/dist/md3/md3.css">\n<link rel="stylesheet" href="/dist/md3/pre-upgrade.css">',
          '<link rel="stylesheet" href="/dist/md3/pre-upgrade.css">\n<link rel="stylesheet" href="/dist/md3/md3.css">',
        );
      }
      response.writeHead(200, {
        'Content-Type': contentTypes[asset.pathname.split('.').at(-1)],
        'Content-Security-Policy': "default-src 'none'; base-uri 'none'; script-src 'self'; style-src 'self'",
      }).end(body);
    } catch {
      response.writeHead(500).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  return 'http://127.0.0.1:' + server.address().port;
}

test('Core Select and Button keep their static readouts through both readiness orders', async t => {
  const origin = await serve(t);
  await Promise.all(Object.entries({ chromium, firefox, webkit }).map(([name, engine]) =>
    t.test(name, async t => {
      const browser = await engine.launch();
      t.after(() => browser.close());
      for (const attachFirst of [true, false]) {
        await t.test(attachFirst ? 'eligibility first' : 'Core first', async () => {
          const page = await browser.newPage({ viewport: { width: attachFirst ? 720 : 340, height: 920 } });
          page.setDefaultTimeout(10_000);
          try {
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('response', response => {
              if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
            });
            const paths = /\/dist\/components\/awc-(select|button)\.js$/;
            let openGate;
            const networkGate = new Promise(resolve => { openGate = resolve; });
            await page.route(paths, async route => {
              await networkGate;
              await route.continue();
            });
            await page.goto(origin + (attachFirst ? '/' : '/?reverse'));
            await page.waitForFunction(() => window.run?.frames.length >= 2);
            if (attachFirst) await page.evaluate(() => window.run.attach());
            const requests = ['select', 'button'].map(kind => page.waitForRequest('**/dist/components/awc-' + kind + '.js'));
            await page.evaluate(() => { void window.run.upgrade(); });
            await Promise.all(requests);
            await delay(3000);
            assert.deepEqual(await page.evaluate(() => [
              !!customElements.get('awc-select'), !!customElements.get('awc-button'),
              Array.from(document.querySelectorAll('[data-awc-browser-placeholder]')).every(readout =>
                readout.getAttribute('aria-busy') === 'true' && getComputedStyle(readout).cursor === 'default' &&
                !readout.querySelector('input,button,a,[contenteditable],[tabindex]')),
            ]), [false, false, true]);

            openGate();
            if (!attachFirst) {
              await page.waitForFunction(() => window.run.upgraded || window.run.errors.length);
              assert.deepEqual(await page.evaluate(() => window.run.errors), []);
              const pendingStates = await page.evaluate(() =>
                Array.from(document.querySelectorAll('awc-select, awc-button')).map(host => {
                  const readout = host.querySelector('[data-awc-browser-placeholder]');
                  const live = host.shadowRoot.querySelector('awc-text-field, [part="anchor"], [part="label"]');
                  live?.click();
                  host.click();
                  host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
                  host.focus();
                  return {
                    slotted: readout.assignedSlot?.name, liveDisplay: live ? getComputedStyle(live).display : null,
                    focused: host === document.activeElement, open: !!host.open,
                    claimsControl: host.hasAttribute('role') || host.hasAttribute('tabindex') || host.hasAttribute('aria-haspopup'),
                  };
                }));
              assert.deepEqual(pendingStates, ['none', 'none', 'none', null, null, null, null, null].map(liveDisplay => ({
                slotted: 'awc-browser-placeholder', liveDisplay, focused: false, open: false, claimsControl: false,
              })));
              assert.equal(await page.evaluate(() => window.run.clicks), 0);
              assert.ok(!page.url().endsWith('#details'));
              await page.evaluate(() => window.run.attach());
            }
            await page.waitForFunction(() => window.run.finished || window.run.errors.length);
            const result = await page.evaluate(() => window.run);
            assert.deepEqual(result.errors, []);
            assert.deepEqual(result.pendingButtonChildren, Array.from({ length: 5 }, () => ['awc-browser-placeholder']));
            assert.deepEqual(result.preparedButtons, [false, false, true, false, false].map(anchor => ({
              pending: true, prepared: true, label: true, ripple: true, anchor, liveHidden: true, readoutVisible: true,
            })));
            const [initial] = result.frames;
            assert.deepEqual(initial.rows.map(row => row.label), [
              'Region', 'Quarter', 'Country', 'Edit summary', 'Save project', 'View details', 'Download report', 'Continue',
            ]);
            assert.deepEqual(initial.rows.slice(0, 3).map(row => row.value), ['Europe & Central Asia', 'July to September', '']);
            assert.deepEqual(initial.rows.map(row => row.box[3]), [44, 76, 56, 28, 40, 44, 96, 136]);
            assert.ok(initial.rows.every(row => row.visible));
            for (const frame of result.frames) assert.deepEqual(frame, initial, 'visibility, geometry or content changed');
            assert.equal(result.sameHosts, true);
            assert.deepEqual(result.shifts, []);
            assert.deepEqual(result.effects, []);
            assert.deepEqual(result.violations, []);
            assert.deepEqual(errors, []);
            await page.getByRole('button', { name: 'Save project' }).press('Enter');
            await page.waitForFunction(() => window.run.clicks === 1);
            await page.getByRole('link', { name: 'View details' }).click();
            await page.waitForURL(url => url.hash === '#details');
            await page.locator('awc-select').first().locator('input').press('ArrowDown');
            await page.waitForFunction(() => document.querySelector('awc-select').open);
          } finally {
            await page.close();
          }
        });
      }
    })));
});

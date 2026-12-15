import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { chromium, firefox, webkit } from '@playwright/test';

const fixture = new URL('./fixtures/browser-checkbox/', import.meta.url);
const core = process.env.AWC_CHECKBOX_CORE_DIR
  ? pathToFileURL(resolve(process.env.AWC_CHECKBOX_CORE_DIR) + '/')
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

test('Core checkbox paints the static state at its final geometry through either readiness order', async t => {
  const origin = await serve(t);
  await Promise.all(Object.entries({ chromium, firefox, webkit }).map(([name, engine]) =>
    t.test(name, async t => {
      const browser = await engine.launch();
      t.after(() => browser.close());
      for (const attachFirst of [true, false]) {
        await t.test(attachFirst ? 'eligibility first' : 'Core first', async () => {
          const page = await browser.newPage({ viewport: { width: attachFirst ? 720 : 220, height: 480 } });
          try {
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('response', response => {
              if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
            });
            let openGate;
            const networkGate = new Promise(resolve => { openGate = resolve; });
            await page.route('**/dist/components/awc-checkbox.js', async route => {
              await networkGate;
              await route.continue();
            });
            await page.goto(origin + (attachFirst ? '/' : '/?reverse'));
            await page.waitForFunction(() => window.run?.samples.length >= 2);
            if (attachFirst) await page.evaluate(() => window.run.attach());
            const request = page.waitForRequest('**/dist/components/awc-checkbox.js');
            await page.evaluate(() => { void window.run.upgrade(); });
            await request;
            await delay(3000);
            assert.deepEqual(await page.evaluate(() => [
              !!customElements.get('awc-checkbox'),
              Array.from(document.querySelectorAll('[data-awc-browser-placeholder]')).map(readout => {
                const mark = readout.querySelector('[data-awc-placeholder-mark]');
                return [
                  readout.getAttribute('aria-busy'),
                  getComputedStyle(readout).cursor,
                  !!readout.querySelector('input,button,[tabindex],[contenteditable]'),
                  getComputedStyle(mark, '::before').inlineSize,
                  getComputedStyle(mark, '::after').content !== 'none',
                ];
              }),
            ]), [false, [
              ['true', 'default', false, '18px', false],
              ['true', 'default', false, '16px', true],
              ['true', 'default', false, '14px', true],
              ['true', 'default', false, '18px', true],
            ]]);

            openGate();
            if (!attachFirst) {
              await page.waitForFunction(() => window.run.upgraded);
              assert.deepEqual(await page.evaluate(() =>
                Array.from(document.querySelectorAll('awc-checkbox')).map(host => {
                  const readout = host.querySelector('[data-awc-browser-placeholder]');
                  host.click();
                  host.nextElementSibling.click();
                  host.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
                  host.focus();
                  return [
                    readout.assignedSlot?.name, getComputedStyle(host.shadowRoot.querySelector('[part="target"]')).display,
                    host.hasAttribute('role'), host.hasAttribute('tabindex'), document.activeElement === host,
                  ];
                })), new Array(4).fill(['awc-browser-placeholder', 'none', false, false, false]));
              assert.equal(await page.evaluate(() => window.run.changes), 0);
              await page.evaluate(() => window.run.attach());
            }
            await page.waitForFunction(() => window.run.finished &&
              Array.from(document.querySelectorAll('awc-checkbox')).every(host => host.getAttribute('role') === 'checkbox'));
            const result = await page.evaluate(() => ({
              ...window.run,
              states: Array.from(document.querySelectorAll('awc-checkbox'), host => host.getAttribute('aria-checked')),
              placeholder: !!document.querySelector('[data-awc-browser-placeholder]'),
            }));
            const [initial] = result.samples;
            assert.deepEqual(initial.rows.map(row => row.rect[2]), [48, 40, 32, 48]);
            assert.deepEqual(initial.rows.slice(0, 3).map(row => row.rect[3]), [48, 40, 32]);
            assert.ok(initial.rows[3].rect[3] > 48);
            assert.deepEqual(initial.rows.map(row => row.stateName), ['unchecked', 'checked', 'mixed', 'checked']);
            assert.deepEqual(initial.rows.map(row => row.labelText), [
              'Receive updates', 'Use this address', 'All permissions', 'Account activity',
            ]);
            assert.ok(initial.rows.every(row => row.shown));
            for (const sample of result.samples) assert.deepEqual(sample, initial, 'visibility, geometry or content changed');
            assert.equal(result.sameHosts, true);
            assert.equal(result.placeholder, false);
            assert.deepEqual(result.states, ['false', 'true', 'mixed', 'true']);
            assert.deepEqual(result.shifts, []);
            assert.deepEqual(result.effects, []);
            assert.deepEqual(result.violations, []);
            assert.deepEqual(errors, []);
            await page.locator('label[for="unchecked"]').click();
            await page.waitForFunction(() => window.run.changes === 1 && document.querySelector('#unchecked').checked);
          } finally {
            await page.close();
          }
        });
      }
    })));
});

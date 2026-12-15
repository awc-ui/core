import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { chromium, firefox, webkit } from '@playwright/test';

const core = new URL('../', import.meta.url);
const fixture = `<!doctype html><meta charset="utf-8">
<form>
  <awc-text-field name="text" label="Text field" value="initial"></awc-text-field>
  <awc-checkbox name="flag" value="yes" indeterminate aria-label="Flag"></awc-checkbox>
  <awc-select name="choice" label="Choice" value="alpha">
    <awc-select-option value="alpha" label="Alpha"></awc-select-option>
    <awc-select-option value="beta" label="Beta"></awc-select-option>
  </awc-select>
  <button type="reset">Reset</button>
</form>`;

async function serve(t) {
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (path === '/') return response.writeHead(200, { 'Content-Type': 'text/html' }).end(fixture);
    if (path === '/favicon.ico') return response.writeHead(204).end();
    if (!/^\/(?:dist|loader)\/(?:[\w-]+\/)*[\w.-]+\.(?:js|mjs)$/.test(path)) {
      return response.writeHead(404).end();
    }
    try {
      const bytes = await readFile(new URL(path.slice(1), core));
      response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(bytes);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return 'http://127.0.0.1:' + server.address().port;
}

const builds = [
  ['Chromium direct', chromium, '/dist/components'],
  ['Firefox direct', firefox, '/dist/components'],
  ['WebKit direct', webkit, '/dist/components'],
  ['Chromium CSR', chromium, '/dist/components-csr'],
  ['Chromium lazy', chromium, '/loader/index.mjs'],
];

test('Core native form lifecycle notices carry the current draft without emitting an edit', async t => {
  const origin = await serve(t);
  for (const [name, engine, entry] of builds) {
    // Browser launch and page creation share the harness deadline with the form exercise.
    await t.test(name, { timeout: 120_000 }, async t => {
      const browser = await engine.launch();
      t.after(() => browser.close());
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => {
        if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
      });
      await page.goto(origin);
      await page.evaluate(async entry => {
        if (entry.endsWith('.mjs')) {
          const { defineCustomElements } = await import(entry);
          await defineCustomElements(window);
        } else {
          for (const tag of ['awc-select-option', 'awc-text-field', 'awc-checkbox', 'awc-select']) {
            const { defineCustomElement } = await import(entry + '/' + tag + '.js');
            defineCustomElement();
          }
        }
      }, entry);
      await page.waitForFunction(() =>
        [...document.querySelector('form').children].slice(0, 3).every(host => host.classList.contains('hydrated')),
      null, { timeout: 20_000 });

      const read = () => page.evaluate(() => window.lifecycle);
      await page.evaluate(() => {
        const form = document.querySelector('form');
        const field = form.querySelector('awc-text-field');
        const checkbox = form.querySelector('awc-checkbox');
        const select = form.querySelector('awc-select');
        const state = window.lifecycle = { notices: [], edits: [], bubbled: 0 };
        form.addEventListener('awc-form-lifecycle', () => state.bubbled++);
        for (const host of [field, checkbox, select]) {
          host.addEventListener('awc-form-lifecycle', event => {
            state.notices.push({
              tag: host.localName,
              detail: event.detail,
              current: host === checkbox ? host.checked : host.value,
              ...(host === checkbox ? { mixed: host.indeterminate } : {}),
              local: event.target === host && !event.bubbles && !event.composed && !event.cancelable,
            });
          });
          for (const name of ['mdInput', 'mdChange']) {
            host.addEventListener(name, () => state.edits.push(name));
          }
        }
        field.value = 'draft';
        checkbox.checked = true;
        checkbox.indeterminate = false;
        select.value = 'beta';
        form.addEventListener('reset', event => event.preventDefault(), { once: true });
      });

      const reset = page.getByRole('button', { name: 'Reset' });
      await reset.click();
      assert.deepEqual(await read(), { notices: [], edits: [], bubbled: 0 });
      await reset.click();
      await page.waitForFunction(() => window.lifecycle.notices.length === 3);
      const resetNotices = [
        { tag: 'awc-text-field', detail: { source: 'formReset', value: 'initial' }, current: 'initial', local: true },
        { tag: 'awc-checkbox', detail: { source: 'formReset', value: false }, current: false, mixed: true, local: true },
        { tag: 'awc-select', detail: { source: 'formReset', value: 'alpha' }, current: 'alpha', local: true },
      ];
      assert.deepEqual(await read(), { notices: resetNotices, edits: [], bubbled: 0 });
      assert.deepEqual(await page.evaluate(() => [...new FormData(document.querySelector('form'))]), [
        ['text', 'initial'], ['choice', 'alpha'],
      ]);

      await reset.click();
      await page.waitForFunction(() => window.lifecycle.notices.length === 6);
      assert.deepEqual((await read()).notices.slice(3), resetNotices);

      // Invoke the browser callback with its native arguments. A forced
      // back/forward navigation cannot portably force form-state restoration.
      await page.evaluate(() => {
        const field = document.querySelector('awc-text-field');
        field.formStateRestoreCallback('history value', 'restore');
      });
      await page.waitForFunction(() => window.lifecycle.notices.length === 7);
      assert.deepEqual((await read()).notices.at(-1), {
        tag: 'awc-text-field', detail: { source: 'stateRestore', value: 'history value' },
        current: 'history value', local: true,
      });
      assert.equal(await page.evaluate(() => new FormData(document.querySelector('form')).get('text')), 'history value');
      await page.evaluate(() => {
        const field = document.querySelector('awc-text-field');
        field.formStateRestoreCallback(new FormData(), 'restore');
        field.formStateRestoreCallback('autofilled', 'autocomplete');
      });
      await page.waitForFunction(() => document.querySelector('awc-text-field').value === 'autofilled');
      assert.equal((await read()).notices.length, 7);
      assert.deepEqual((await read()).edits, ['mdInput']);

      await page.getByRole('textbox', { name: 'Text field' }).press('x');
      assert.deepEqual((await read()).edits, ['mdInput', 'mdInput']);
      assert.equal((await read()).notices.length, 7);
      await page.evaluate(() => {
        document.querySelector('awc-checkbox').formStateRestoreCallback('awc-checkbox:11', 'restore');
        document.querySelector('awc-select').formStateRestoreCallback('beta', 'restore');
      });
      await page.waitForFunction(() => window.lifecycle.notices.length === 9);
      assert.deepEqual((await read()).notices.slice(-2), [
        { tag: 'awc-checkbox', detail: { source: 'stateRestore', value: true }, current: true, mixed: true, local: true },
        { tag: 'awc-select', detail: { source: 'stateRestore', value: 'beta' }, current: 'beta', local: true },
      ]);
      assert.deepEqual((await read()).edits, ['mdInput', 'mdInput']);
      assert.deepEqual(await page.evaluate(() => [...new FormData(document.querySelector('form'))].slice(1)), [
        ['flag', 'yes'], ['choice', 'beta'],
      ]);
      assert.deepEqual(errors, []);
    });
  }
});

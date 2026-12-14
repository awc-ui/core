import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium, firefox, webkit } from '@playwright/test';

const core = new URL('../', import.meta.url);
const version = JSON.parse(await readFile(new URL('package.json', core), 'utf8')).version;
const manifest = JSON.parse(await readFile(new URL('custom-elements.json', core), 'utf8'));
const tags = manifest.modules.flatMap(module => module.declarations ?? [])
  .flatMap(member => member.tagName ? [member.tagName] : []).sort();
const marker = '@awc-ui/core:definition-version:v1';
const origin = 'http://awc-core.test';

const builds = [
  { name: 'direct', entry: '/dist/components' },
  { name: 'CSR', entry: '/dist/components-csr' },
  { name: 'lazy', entry: '/loader/index.mjs' },
];

async function openBuild(browser, t) {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route(`${origin}/**`, async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' });
    if (path === '/favicon.ico') return route.fulfill({ status: 204 });
    if (!/^\/(?:dist|loader)\/(?:[\w-]+\/)*[\w.-]+\.(?:m?js)$/.test(path)) return route.fulfill({ status: 404 });
    const asset = new URL(path.slice(1), core);
    const bytes = await readFile(asset).catch(() => undefined);
    if (!bytes) return route.fulfill({ status: 404 });
    await route.fulfill({ contentType: 'text/javascript', body: bytes });
  });
  await page.goto(origin);
  return page;
}

for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  test(`${name}: every Core browser registration exposes the package version`, { timeout: 180_000 }, async t => {
    const browser = await engine.launch();
    t.after(() => browser.close());
    for (const { name: build, entry } of builds) {
      await t.test(build, { timeout: 120_000 }, async t => {
        const page = await openBuild(browser, t);
        const mismatches = await page.evaluate(async ({ entry, marker, tags, version }) => {
          const symbol = Symbol.for(marker);
          const nativeDefine = customElements.define;
          const registered = new Map();
          for (const tag of tags) {
            customElements.whenDefined(tag).then(ctor => registered.set(tag, Object.getOwnPropertyDescriptor(ctor, symbol)));
          }
          if (entry.endsWith('.mjs')) {
            const { defineCustomElements } = await import(entry);
            await defineCustomElements(window);
          } else {
            for (const tag of tags) {
              const { defineCustomElement } = await import(`${entry}/${tag}.js`);
              defineCustomElement();
            }
          }
          const mismatches = [];
          if (nativeDefine !== customElements.define) mismatches.push('Registry method changed');
          for (const tag of tags) {
            const ctor = customElements.get(tag);
            const descriptor = registered.get(tag);
            if (!ctor || descriptor?.value !== version || descriptor.writable !== false ||
                descriptor.configurable !== false || descriptor.enumerable !== false ||
                Reflect.set(ctor, symbol, '0.0.0') || Reflect.deleteProperty(ctor, symbol) ||
                Object.hasOwn(class extends ctor {}, symbol)) mismatches.push(tag);
          }
          return mismatches;
        }, { entry, marker, tags, version });
        assert.deepEqual(mismatches, []);

        const incumbent = await openBuild(browser, t);
        const existingPreserved = await incumbent.evaluate(async ({ entry, marker }) => {
          class Existing extends HTMLElement {}
          customElements.define('awc-text-field', Existing);
          if (entry.endsWith('.mjs')) {
            const { defineCustomElements } = await import(entry);
            await defineCustomElements(window);
          } else {
            const { defineCustomElement } = await import(`${entry}/awc-text-field.js`);
            defineCustomElement();
          }
          return customElements.get('awc-text-field') === Existing && !Object.hasOwn(Existing, Symbol.for(marker));
        }, { entry, marker });
        assert.equal(existingPreserved, true);
      });
    }
  });
}

test('the marker covers every generated direct and CSR module', async () => {
  for (const directory of ['components', 'components-csr']) {
    const assets = await readdir(new URL(`dist/${directory}/`, core));
    const components = assets.filter(name => /^awc-[\w-]+\.js$/.test(name)).map(name => name.slice(0, -3)).sort();
    assert.deepEqual(components, tags);
  }
});

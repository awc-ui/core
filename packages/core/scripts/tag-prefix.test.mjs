/**
 * The awc-* tag prefix contract (major release).
 *
 * - The 84 public Core elements are exactly CORE_TAGS: declared once in source,
 *   listed once in custom-elements.json, emitted once per build.
 * - No md-* alias, opt-in or deprecation shim of any of them exists.
 * - Every registration path (direct dist/components, CSR, lazy loader and the
 *   public @awc-ui/core/define entry) defines exactly CORE_TAGS and leaves a
 *   foreign element already registered as `md-text-field` (for example Material
 *   Web's) untouched.
 * - Hydrated awc-button / awc-text-field keep keyboard, form, event,
 *   accessible-name, slot and styling behaviour.
 *
 * Run after a Core build: node --test scripts/tag-prefix.test.mjs
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { CORE_TAGS, CORE_TAG_SUFFIXES, LEGACY_TAGS } from './lib/core-tags.mjs';

const core = new URL('../', import.meta.url);
const coreRoot = fileURLToPath(core);
const origin = 'http://awc-core.test';
const marker = '@awc-ui/core:definition-version:v1';

function sourceTags() {
  const tags = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.tsx')) {
        for (const match of readFileSync(path, 'utf8').matchAll(/@Component\(\{[\s\S]*?\btag:\s*['"]([^'"]+)['"]/g)) tags.push(match[1]);
      }
    }
  };
  walk(join(coreRoot, 'src/components'));
  return tags.sort();
}

function duplicates(list) {
  return [...new Set(list.filter((item, index) => list.indexOf(item) !== index))];
}

test('the inventory is the 84 baseline suffixes with the awc- prefix', () => {
  assert.equal(CORE_TAGS.length, 84);
  assert.deepEqual(duplicates(CORE_TAGS), []);
  assert.ok(CORE_TAGS.every((tag) => /^awc-[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(tag)));
  assert.deepEqual(CORE_TAGS.map((tag) => tag.slice(4)), [...CORE_TAG_SUFFIXES]);
  assert.deepEqual(LEGACY_TAGS.map((tag) => tag.slice(3)), [...CORE_TAG_SUFFIXES]);
});

test('source declares exactly the inventory, once each, with no md-* tag', () => {
  const tags = sourceTags();
  assert.deepEqual(duplicates(tags), [], 'duplicate @Component tags');
  assert.deepEqual(tags.filter((tag) => !tag.startsWith('awc-')), [], 'non-awc tags');
  assert.deepEqual(tags, [...CORE_TAGS].sort());
});

test('custom-elements.json lists exactly the inventory and no legacy tag', () => {
  const manifest = JSON.parse(readFileSync(join(coreRoot, 'custom-elements.json'), 'utf8'));
  const tags = manifest.modules.flatMap((module) => module.declarations ?? []).flatMap((d) => (d.tagName ? [d.tagName] : []));
  assert.deepEqual(duplicates(tags), []);
  assert.deepEqual([...tags].sort(), [...CORE_TAGS].sort());
  const text = JSON.stringify(manifest);
  for (const legacy of LEGACY_TAGS) assert.ok(!text.includes(`"tagName":"${legacy}"`), legacy);
});

test('each build emits one tag-based entry per tag and no md-* entry', () => {
  for (const dir of ['dist/components', 'dist/components-csr']) {
    const path = join(coreRoot, dir);
    assert.ok(existsSync(path), `${dir} is missing; build Core first`);
    const files = readdirSync(path);
    for (const tag of CORE_TAGS) assert.ok(files.includes(`${tag}.js`), `${dir}/${tag}.js`);
    for (const legacy of LEGACY_TAGS) assert.ok(!files.includes(`${legacy}.js`), `${dir}/${legacy}.js must not exist`);
  }
});

const paths = [
  { name: 'direct', mode: 'per-tag', entry: '/dist/components' },
  { name: 'CSR', mode: 'per-tag', entry: '/dist/components-csr' },
  { name: 'lazy', mode: 'loader', entry: '/loader/index.mjs' },
  { name: '@awc-ui/core/define', mode: 'define', entry: '/define.mjs' },
];

async function openCore(browser, t, body = '') {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route(`${origin}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') {
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><body>${body}</body>` });
    }
    // define.mjs imports the token sheet as a side effect; a stylesheet cannot
    // be a module in the browser, so stand in an empty module for it.
    if (path.endsWith('.css')) return route.fulfill({ contentType: 'text/javascript', body: 'export {};' });
    if (!/^\/(?:(?:dist|loader)\/(?:[\w-]+\/)*[\w.-]+\.m?js|define\.mjs)$/.test(path)) return route.fulfill({ status: 404 });
    const bytes = await readFile(new URL(path.slice(1), core)).catch(() => undefined);
    if (!bytes) return route.fulfill({ status: 404 });
    return route.fulfill({ contentType: 'text/javascript', body: bytes });
  });
  await page.goto(origin);
  return page;
}

/** Register Core through one path, with a foreign md-text-field defined first. */
function registerWithForeign({ mode, entry, tags, legacy, marker }) {
  return (async () => {
    class ForeignTextField extends HTMLElement {
      static foreign = true;
    }
    customElements.define('md-text-field', ForeignTextField);
    const defined = [];
    const define = customElements.define.bind(customElements);
    customElements.define = (name, ctor, options) => {
      defined.push(name);
      return define(name, ctor, options);
    };
    if (mode === 'per-tag') {
      for (const tag of tags) (await import(`${entry}/${tag}.js`)).defineCustomElement();
    } else if (mode === 'loader') {
      await (await import(entry)).defineCustomElements(window);
    } else {
      await import(entry);
    }
    await Promise.all(tags.map((tag) => customElements.whenDefined(tag)));
    const symbol = Symbol.for(marker);
    const foreign = customElements.get('md-text-field');
    return {
      defined,
      unmarked: tags.filter((tag) => !Object.getOwnPropertyDescriptor(customElements.get(tag), symbol)),
      legacyDefined: legacy.filter((tag) => tag !== 'md-text-field' && customElements.get(tag)),
      foreignKept: foreign === ForeignTextField && foreign.foreign === true && !Object.getOwnPropertyDescriptor(foreign, symbol),
      foreignInstance: document.createElement('md-text-field') instanceof ForeignTextField,
    };
  })();
}

test('define registers all Core tags and no aliases in an empty registry', { timeout: 120_000 }, async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await openCore(browser, t);
  const result = await page.evaluate(async ({ current, legacy }) => {
    const before = [...current, ...legacy].filter(tag => customElements.get(tag));
    await import('/define.mjs');
    return {
      before,
      missing: current.filter(tag => !customElements.get(tag)),
      aliases: legacy.filter(tag => customElements.get(tag)),
    };
  }, { current: CORE_TAGS, legacy: LEGACY_TAGS });
  assert.deepEqual(result, { before: [], missing: [], aliases: [] });
});

test('every registration path defines exactly the awc-* inventory and keeps a foreign md-text-field', { timeout: 240_000 }, async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const path of paths) {
    await t.test(path.name, { timeout: 120_000 }, async (t) => {
      const page = await openCore(browser, t);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const result = await page.evaluate(registerWithForeign, { ...path, tags: CORE_TAGS, legacy: LEGACY_TAGS, marker });
      assert.deepEqual(errors, []);
      assert.deepEqual(duplicates(result.defined), [], 'a tag was defined twice');
      assert.deepEqual([...result.defined].filter((name) => name !== 'md-text-field').sort(), [...CORE_TAGS].sort(), 'registered names');
      assert.deepEqual(result.unmarked, [], 'every Core constructor carries the definition marker');
      assert.deepEqual(result.legacyDefined, [], 'no md-* alias is registered');
      assert.equal(result.foreignKept, true, 'the foreign md-text-field constructor is untouched');
      assert.equal(result.foreignInstance, true);
    });
  }
});

test('hydrated awc-button and awc-text-field keep keyboard, form, events, names, slots and styling', { timeout: 120_000 }, async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await openCore(browser, t, `
    <form id="form">
      <awc-text-field id="field" name="email" label="Email"></awc-text-field>
      <awc-button id="send" type="submit" variant="filled" style="--md-button-container-color: rgb(1, 2, 3)">
        Send <span id="slotted">now</span>
      </awc-button>
    </form>`);
  await page.evaluate(async () => {
    for (const tag of ['awc-text-field', 'awc-button']) (await import(`/dist/components/${tag}.js`)).defineCustomElement();
    await Promise.all(['awc-text-field', 'awc-button'].map((tag) => customElements.whenDefined(tag)));
    window.log = [];
    const field = document.getElementById('field');
    const button = document.getElementById('send');
    for (const type of ['mdInput', 'mdChange']) field.addEventListener(type, (e) => window.log.push([type, e.detail?.value ?? field.value]));
    button.addEventListener('mdClick', () => window.log.push(['mdClick']));
    document.getElementById('form').addEventListener('submit', (event) => {
      event.preventDefault();
      window.log.push(['submit', Object.fromEntries(new FormData(event.target))]);
    });
    await field.componentOnReady?.();
    await button.componentOnReady?.();
  });

  const state = await page.evaluate(() => {
    const field = document.getElementById('field');
    const button = document.getElementById('send');
    const painted = [button, ...button.shadowRoot.querySelectorAll('*')].some((el) => getComputedStyle(el).backgroundColor === 'rgb(1, 2, 3)');
    const slot = button.shadowRoot.querySelector('slot:not([name])');
    return {
      hydrated: field.classList.contains('hydrated') && button.classList.contains('hydrated'),
      hostClasses: field.classList.contains('md-text-field') && button.classList.contains('md-button'),
      shadow: Boolean(field.shadowRoot && button.shadowRoot),
      painted,
      slotted: slot?.assignedElements().map((el) => el.id) ?? [],
    };
  });
  assert.deepEqual(state, { hydrated: true, hostClasses: true, shadow: true, painted: true, slotted: ['slotted'] });

  // Accessible names, through the shadow roots.
  const textbox = page.getByRole('textbox', { name: 'Email' });
  const button = page.getByRole('button', { name: /Send\s+now/ });
  assert.equal(await textbox.count(), 1);
  assert.equal(await button.count(), 1);

  // Keyboard entry, events and form participation.
  await textbox.focus();
  await page.keyboard.type('a@b.co');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'send');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.log.some(([type]) => type === 'submit'));
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.log.filter(([type]) => type === 'submit').length === 2);

  const log = await page.evaluate(() => window.log);
  assert.ok(log.some(([type, value]) => type === 'mdInput' && value === 'a@b.co'), 'mdInput carries the typed value');
  assert.ok(log.some(([type]) => type === 'mdChange'), 'mdChange fires on commit');
  assert.equal(log.filter(([type]) => type === 'mdClick').length, 2, 'Enter and Space activate the button');
  assert.deepEqual(log.filter(([type]) => type === 'submit').map(([, data]) => data), [{ email: 'a@b.co' }, { email: 'a@b.co' }]);
});

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import { chromium, firefox, webkit } from '@playwright/test';
import { setAriaReferences } from '@awc-ui/core/aria-references';

const core = new URL('../', import.meta.url);
const fixture = `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="/dist/md3/md3.css">
<main>
  <span id="associated">External label</span>
  <span id="description">External help</span>
  <span id="error">External error</span>
  <span id="check-label">Checkbox label</span>
  <awc-text-field id="field" label="Core field" supporting-text="Field help" error></awc-text-field>
  <awc-checkbox id="checkbox" aria-labelledby="check-label" supporting-text="Checkbox help" error></awc-checkbox>
  <awc-select id="select" label="Core select" supporting-text="Select help" error></awc-select>
  <awc-button id="button">Core button</awc-button>
  <awc-button id="link" href="/details">Core link</awc-button>
</main>`;
const tags = ['awc-text-field', 'awc-checkbox', 'awc-select', 'awc-button'];
let server;
let origin;

async function serve() {
  if (origin) return;
  server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (path === '/') return response.writeHead(200, { 'Content-Type': 'text/html' }).end(fixture);
    if (path === '/favicon.ico') return response.writeHead(204).end();
    if (path !== '/aria-references.mjs' && !/^\/(?:dist|loader)\/(?:[\w-]+\/)*[\w.-]+\.(?:js|mjs|css)$/.test(path)) {
      return response.writeHead(404).end();
    }
    try {
      const bytes = await readFile(new URL(path.slice(1), core));
      response.writeHead(200, { 'Content-Type': path.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(bytes);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
}

after(() => {
  server?.closeAllConnections();
  server?.close();
});

test('the public ARIA module imports without a DOM', () => {
  assert.equal(import.meta.resolve('@awc-ui/core/aria-references'), new URL('aria-references.mjs', core).href);
  assert.equal(setAriaReferences(undefined), false);
});

const direct = '/dist/components';
const builds = [
  { name: 'Chromium direct', engine: chromium, entry: direct, nativeTree: true },
  { name: 'Firefox direct', engine: firefox, entry: direct },
  { name: 'WebKit direct', engine: webkit, entry: direct },
  { name: 'Chromium CSR', engine: chromium, entry: '/dist/components-csr' },
  { name: 'Chromium lazy', engine: chromium, entry: '/loader/index.mjs' },
];

for (const { name, engine, entry, nativeTree } of builds) {
  test(`${name}: references reach the live role-bearing elements and follow replacements`, { timeout: 20_000 }, async t => {
    await serve();
    const browser = await engine.launch();
    t.after(() => browser.close());
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    await page.goto(origin);
    const boot = await page.evaluate(async ({ tags, entry }) => {
      const { setAriaReferences } = await import('/aria-references.mjs');
      const associated = document.querySelector('#associated');
      const early = setAriaReferences(document.querySelector('#field'), { labelledBy: [associated] });
      const definedBeforeImport = tags.some(tag => customElements.get(tag));
      window.setCoreAria = setAriaReferences;
      if (entry.endsWith('.mjs')) {
        const { defineCustomElements } = await import(entry);
        await defineCustomElements(window);
      } else {
        await Promise.all(tags.map(tag => import(`${entry}/${tag}.js`)));
      }
      return { early, definedBeforeImport };
    }, { tags, entry });
    assert.deepEqual(boot, { early: false, definedBeforeImport: false });

    await page.waitForFunction(() => {
      const hosts = [...document.querySelectorAll('main > :is(awc-text-field,awc-checkbox,awc-select,awc-button)')];
      const input = document.querySelector('#select').shadowRoot?.querySelector('awc-text-field')?.shadowRoot?.querySelector('input');
      return hosts.every(host => host.classList.contains('hydrated') && host.shadowRoot) && !!input;
    });
    const actual = await page.evaluate(() => {
      const get = id => document.getElementById(id);
      const targets = () => ({
        field: get('field').shadowRoot.querySelector('[part="input"]'),
        checkbox: get('checkbox'),
        select: get('select').shadowRoot.querySelector('awc-text-field').shadowRoot.querySelector('[part="input"]'),
        button: get('button').shadowRoot.querySelector('[part="anchor"]') ?? get('button'),
        link: get('link').shadowRoot.querySelector('[part="anchor"]'),
      });
      const exposed = () => Object.fromEntries(Object.entries(targets()).map(([id, target]) => [id, {
        role: target.getAttribute('role') ?? target.localName,
        label: target.ariaLabelledByElements?.map(node => node.textContent),
        description: target.ariaDescribedByElements?.map(node => node.textContent),
        error: target.ariaErrorMessageElements?.map(node => node.textContent),
      }]));
      const references = { labelledBy: [get('associated')], describedBy: [get('description')], errorMessage: [get('error')] };
      const applied = Object.keys(targets()).map(id => window.setCoreAria(get(id), references));
      const outside = document.createElement('div');
      document.body.append(outside);
      const unrelated = outside.attachShadow({ mode: 'open' }).appendChild(document.createElement('span'));
      const rejected = window.setCoreAria(get('field'), { labelledBy: [unrelated] });
      window.ariaFixture = { get, targets, exposed, references };
      return { applied, rejected, state: exposed() };
    });

    assert.deepEqual(actual.applied, [true, true, true, true, true]);
    assert.equal(actual.rejected, false);
    assert.deepEqual(actual.state, {
      field: { role: 'input', label: ['External label'], description: ['Field help', 'External help'], error: ['External error'] },
      checkbox: { role: 'checkbox', label: ['Checkbox label', 'External label'], description: ['Checkbox help', 'External help'], error: ['External error'] },
      select: { role: 'input', label: ['External label'], description: ['Select help', 'External help'], error: ['External error'] },
      button: { role: 'button', label: ['External label'], description: ['External help'], error: ['External error'] },
      link: { role: 'link', label: ['External label'], description: ['External help'], error: ['External error'] },
    });

    // Playwright's cross-engine snapshot exposes the roles. Chromium's native
    // AX protocol additionally computes names and descriptions from DOM refs.
    const snapshot = await page.locator('main').ariaSnapshot();
    assert.match(snapshot, /textbox/);
    assert.match(snapshot, /checkbox/);
    assert.match(snapshot, /button/);
    assert.match(snapshot, /link/);
    if (nativeTree) {
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const named = nodes.filter(node => node.name?.value === 'External label');
      assert.ok(named.some(node => node.role?.value === 'textbox' &&
        node.description?.value === 'Field help External help' &&
        node.properties.some(property => property.name === 'errormessage' && property.value.relatedNodes.length === 1)));
      assert.ok(named.some(node => node.role?.value === 'textbox' && node.description?.value === 'Select help External help'));
      assert.ok(named.some(node => node.role?.value === 'button' && node.description?.value === 'External help'));
      assert.ok(named.some(node => node.role?.value === 'link' && node.description?.value === 'External help'));
      assert.ok(nodes.some(node => node.role?.value === 'checkbox' &&
        node.name?.value === 'Checkbox label External label' &&
        node.description?.value === 'Checkbox help External help'));
    }
    t.diagnostic(JSON.stringify({ roles: snapshot, reflected: actual.state, nativeTree: !!nativeTree }));

    await page.evaluate(() => {
      const { get, targets } = window.ariaFixture;
      window.initialFieldInput = targets().field;
      get('field').multiline = 'fixed';
      get('select').supportingText = 'Changed select help';
      get('checkbox').supportingText = 'Changed checkbox help';
      get('button').href = '/new-target';
      get('associated').textContent = 'Changed external label';
    });
    await page.waitForFunction(() => {
      const { targets, exposed } = window.ariaFixture;
      const next = exposed();
      return targets().field !== window.initialFieldInput && next.field.role === 'textarea' &&
        next.field.label?.includes('Changed external label') &&
        next.select.description?.includes('Changed select help') &&
        next.checkbox.description?.includes('Changed checkbox help') &&
        next.button.role === 'link' && next.button.label?.includes('Changed external label');
    });

    const updated = await page.evaluate(() => {
      const { get, exposed } = window.ariaFixture;
      const host = get('button');
      const parent = host.parentNode;
      host.remove();
      parent.append(host);
      const reapplied = window.setCoreAria(host, { describedBy: [get('error')] });
      return { reapplied, button: exposed().button };
    });
    assert.deepEqual(updated, {
      reapplied: true,
      button: { role: 'link', label: undefined, description: ['External error'], error: undefined },
    });

    const cleared = await page.evaluate(() => {
      const { get, exposed } = window.ariaFixture;
      for (const id of Object.keys(exposed())) window.setCoreAria(get(id), {});
      return {
        state: exposed(),
        checkLabel: get('checkbox').getAttribute('aria-labelledby'),
        checkboxLightChildren: get('checkbox').children.length,
        checkboxSupportSlot: get('checkbox').shadowRoot.querySelector('slot[name="awc-aria-support"]'),
      };
    });
    assert.equal(cleared.checkLabel, 'check-label');
    assert.equal(cleared.checkboxLightChildren, 0);
    assert.equal(cleared.checkboxSupportSlot, null);
    assert.deepEqual(cleared.state.field.description, ['Field help']);
    assert.deepEqual(cleared.state.select.description, ['Changed select help']);
    assert.equal(cleared.state.field.error, undefined);
    assert.equal(cleared.state.button.label, undefined);
    assert.deepEqual(errors, []);
  });
}

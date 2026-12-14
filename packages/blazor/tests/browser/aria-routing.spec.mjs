import { expect } from '@playwright/test';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { engines, scenario } from './scenario.mjs';

const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
const coreDist = process.env.AWC_ARIA_CORE_DIST
  ? resolve(process.env.AWC_ARIA_CORE_DIST)
  : fileURLToPath(new URL('../../../core/dist/', import.meta.url));
const origin = 'http://aria-routing.test';
const { outputFiles: [routing] } = await build({
  absWorkingDir: packageRoot,
  stdin: {
    contents: `
      import { createAriaRouting, isRoutedAriaAttribute } from './client/src/aria-routing.ts';
      import { setAriaReferences } from '@awc-ui/core/aria-references';
      const hosts = Array.from(document.querySelectorAll('awc-text-field,awc-select,awc-checkbox,awc-button'));
      const bindings = hosts.map(host => createAriaRouting(host, MutationObserver, setAriaReferences));
      const attributes = new Map([
        ['aria-labelledby', 'owned-name'],
        ['aria-describedby', 'help late future-help'],
        ['aria-errormessage', 'error'],
      ]);
      const target = host => host.localName === 'awc-text-field'
        ? host.shadowRoot.querySelector('[part="input"]')
        : host.localName === 'awc-select'
          ? host.shadowRoot.querySelector('[part="field"]').shadowRoot.querySelector('[part="input"]')
          : host.localName === 'awc-button' ? host.shadowRoot.querySelector('[part="anchor"]') ?? host : host;
      function apply() {
        for (const [index, host] of hosts.entries()) {
          // Model the handoff from a checked presentation to the host reconciler
          // and the ARIA router. Native Checkbox labels stay on the host.
          for (const [name, value] of attributes) {
            if (!isRoutedAriaAttribute(host.localName, name)) host.setAttribute(name, value);
          }
          bindings[index].apply(attributes);
        }
      }
      function reflected() {
        return Object.fromEntries(hosts.map(host => {
          const node = target(host);
          const read = name => node[name]?.map(reference => reference.textContent);
          return [host.id, Object.fromEntries([
            ['label', read('ariaLabelledByElements')],
            ['description', read('ariaDescribedByElements')],
            ['error', read('ariaErrorMessageElements')],
          ].filter(([, value]) => value?.length))];
        }));
      }
      window.fixture = { apply, reflected, attributes, hosts, target, bindings };
    `,
    resolveDir: packageRoot,
  },
  target: 'es2022',
  format: 'esm',
  bundle: true,
  write: false,
});

const html = `<!doctype html><meta charset="utf-8">
<title>Cross-shadow ARIA routing</title>
<link rel="stylesheet" href="/md3/md3.css">
<link rel="stylesheet" href="/md3/pre-upgrade.css">
<script type="module" src="/routing.mjs"></script>
<main>
  <span id="owned-name">Consumer label</span>
  <span id="help">Consumer help</span>
  <span id="error">Consumer error</span>
  <section>
    <label for="field">Field label</label>
    <awc-text-field id="field" label="Core field" required error supporting-text="Field help" data-awc-browser-pending>
      <span slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-text-field" aria-busy="true">
        <span data-awc-placeholder-label>Core field</span>
      </span>
    </awc-text-field>
    <awc-select id="select" label="Core select" required error supporting-text="Select help" data-awc-browser-pending>
      <span slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-select" aria-busy="true">
        <span data-awc-placeholder-label>Core select</span>
      </span>
      <awc-select-option value="option" label="First option"></awc-select-option>
    </awc-select>
    <label id="check-label" for="check">Default checkbox label</label>
    <awc-checkbox id="check" indeterminate required error supporting-text="Checkbox help" data-awc-browser-pending>
      <span slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-checkbox" aria-busy="true">
        <span data-awc-placeholder-mark="mixed" role="img" aria-label="Mixed"></span>
      </span>
    </awc-checkbox>
    <awc-button id="button" data-awc-browser-pending>
      <span>Core button</span><span slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-button" aria-busy="true">Core button</span>
    </awc-button>
  </section>
</main>`;

scenario('Story 4.12 routes ID references to live interactive surfaces across shadow roots', engines, async ({ browser, browserName }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.url() + ' ' + response.status());
    });

    await page.route(origin + '/**', async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
      if (pathname === '/routing.mjs') return route.fulfill({ contentType: 'text/javascript', body: routing.text });
      if (/^\/(?:md3\/[\w.-]+\.css|components\/[\w.-]+\.js)$/.test(pathname)) {
        return route.fulfill({ path: resolve(coreDist, pathname.slice(1)),
          contentType: pathname.endsWith('.css') ? 'text/css' : 'text/javascript' });
      }
      return route.fulfill({ status: pathname === '/favicon.ico' ? 204 : 404 });
    });

    await page.goto(origin);
    await page.waitForFunction(() => window.fixture);
    for (const id of ['field', 'select', 'check', 'button']) {
      await expect(page.locator('#' + id).locator('[data-awc-browser-placeholder]')).toBeVisible();
    }
    expect(await page.evaluate(() => window.fixture.hosts.every(host => !host.shadowRoot))).toBe(true);
    await expect(page.getByRole('img', { name: 'Mixed' })).toBeVisible();

    await page.evaluate(async () => {
      const { hosts } = window.fixture;
      await Promise.all(hosts.map(host => import('/components/' + host.localName + '.js')));
    });
    await page.waitForFunction(() => window.fixture.hosts.every(host => host.classList.contains('hydrated')));
    await page.evaluate(() => {
      for (const host of window.fixture.hosts) {
        host.querySelector('[data-awc-browser-placeholder]').remove();
        host.removeAttribute('data-awc-browser-pending');
      }
      window.fixture.apply();
    });
    const first = {
      field: { label: ['Consumer label'], description: ['Field help', 'Consumer help'], error: ['Consumer error'] },
      select: { label: ['Consumer label'], description: ['Select help', 'Consumer help'], error: ['Consumer error'] },
      check: { label: ['Consumer label'], description: ['Checkbox help', 'Consumer help'], error: ['Consumer error'] },
      button: { label: ['Consumer label'], description: ['Consumer help'], error: ['Consumer error'] },
    };
    await expect.poll(() => page.evaluate(() => window.fixture.reflected())).toEqual(first);
    // Element-reference routing can finish before WebKit publishes the
    // corresponding accessibility update. Wait for actual exposed roles;
    // substring matches could accept plain text such as "checkbox label".
    await expect(page.getByRole('textbox')).toHaveCount(2);
    await expect(page.getByRole('checkbox')).toBeVisible();
    await expect(page.getByRole('button')).toBeVisible();
    await expect(page.locator('#check')).toHaveAttribute('aria-checked', 'mixed');
    await expect(page.locator('#check')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#check')).toHaveAttribute('aria-required', 'true');
    for (const id of ['field', 'select']) {
      await expect(page.locator('#' + id).locator('input')).toHaveAttribute('aria-required', 'true');
      await expect(page.locator('#' + id).locator('input')).toHaveAttribute('aria-invalid', 'true');
    }

    const native = browserName === 'chromium' ? await context.newCDPSession(page) : null;
    async function assertNative(role, name, description, hasError = false) {
      if (!native) return;
      await expect.poll(async () => {
        const { nodes } = await native.send('Accessibility.getFullAXTree');
        return nodes.some(node => node.role?.value === role && node.name?.value === name &&
          node.description?.value === description && (!hasError ||
          node.properties?.some(property => property.name === 'errormessage' && property.value.relatedNodes.length > 0)));
      }).toBe(true);
    }
    await assertNative('textbox', 'Consumer label', 'Field help Consumer help', true);
    await assertNative('textbox', 'Consumer label', 'Select help Consumer help', true);
    await assertNative('checkbox', 'Consumer label', 'Checkbox help Consumer help', true);
    await assertNative('button', 'Consumer label', 'Consumer help');

    await page.keyboard.press('Tab');
    await expect(page.locator('#field').locator('input')).toBeFocused();
    expect(await page.evaluate(() => Array.from(document.querySelectorAll('label[for]')).every(label =>
      label.control === document.getElementById(label.htmlFor)))).toBe(true);
    await page.locator('#check').press('Space');
    await expect(page.locator('#check')).toHaveAttribute('aria-checked', 'true');
    await page.evaluate(() => {
      const button = document.getElementById('button');
      button.addEventListener('mdClick', () => { window.fixture.buttonActivated = true; }, { once: true });
    });
    await page.locator('#button').press('Enter');
    expect(await page.evaluate(() => window.fixture.buttonActivated)).toBe(true);
    await page.locator('#select').locator('input').press('ArrowDown');
    await expect.poll(() => page.locator('#select').evaluate(host => host.open)).toBe(true);
    await expect(page.getByRole('option', { name: 'First option' })).toBeVisible();
    // The open property precedes the menu's scheduled layout and focus.
    // Let the keyboard-opened popup render before issuing a second action.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.keyboard.press('Escape');
    await expect.poll(() => page.locator('#select').evaluate(host => host.open)).toBe(false);

    await page.evaluate(() => {
      const { hosts } = window.fixture;
      const name = document.getElementById('owned-name');
      name.textContent = 'Renamed consumer label';
      const stale = document.getElementById('help');
      const replacement = document.createElement('span');
      replacement.id = 'help';
      replacement.textContent = 'Replacement help';
      stale.replaceWith(replacement);
      const late = document.createElement('span');
      late.id = 'late';
      late.textContent = 'Late help';
      document.querySelector('main').append(late);
      const island = document.createElement('div');
      island.hidden = true;
      document.querySelector('main').append(island);
      const shadow = island.attachShadow({ mode: 'open' });
      const wrongTree = document.createElement('span');
      wrongTree.id = 'future-help';
      wrongTree.textContent = 'Wrong shadow tree';
      shadow.append(wrongTree);
      hosts[0].multiline = 'fixed';
      hosts[3].href = '/destination';
      document.getElementById('error').remove();
    });
    await expect.poll(() => page.evaluate(() => window.fixture.reflected())).toEqual({
      field: { label: ['Renamed consumer label'], description: ['Field help', 'Replacement help', 'Late help'] },
      select: { label: ['Renamed consumer label'], description: ['Select help', 'Replacement help', 'Late help'] },
      check: { label: ['Renamed consumer label'], description: ['Checkbox help', 'Replacement help', 'Late help'] },
      button: { label: ['Renamed consumer label'], description: ['Replacement help', 'Late help'] },
    });
    await expect(page.locator('#field').locator('textarea')).toBeVisible();
    await expect(page.locator('#button').locator('a')).toHaveAttribute('href', '/destination');
    await assertNative('link', 'Renamed consumer label', 'Replacement help Late help');

    await page.evaluate(() => {
      const { attributes, apply } = window.fixture;
      attributes.set('aria-describedby', 'late late');
      attributes.delete('aria-errormessage');
      apply();
    });
    await expect.poll(() => page.evaluate(() => Object.values(window.fixture.reflected()).map(value => value.description))).toEqual([
      ['Field help', 'Late help'], ['Select help', 'Late help'], ['Checkbox help', 'Late help'], ['Late help'],
    ]);

    await page.evaluate(() => {
      const { bindings, hosts } = window.fixture;
      bindings.forEach(binding => binding.release());
      for (const host of hosts) host.removeAttribute('aria-labelledby');
      // The Checkbox adapter writes the visible label's explicit IDREF.
      document.getElementById('check').setAttribute('aria-labelledby', 'check-label');
    });
    await expect.poll(() => page.evaluate(() => window.fixture.reflected())).toEqual({
      field: { description: ['Field help'] },
      select: { description: ['Select help'] },
      check: { label: ['Default checkbox label'] },
      button: {},
    });
    await expect(page.locator('#check')).toHaveAccessibleName('Default checkbox label');
    await expect(page.locator('#button').locator('a')).toHaveAccessibleName('Core button');
    await page.evaluate(() => {
      for (const host of window.fixture.hosts) host.disabled = true;
    });
    await expect(page.locator('#field').locator('textarea')).toBeDisabled();
    await expect(page.locator('#select').locator('input')).toBeDisabled();
    await expect(page.locator('#check')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#button')).toHaveAttribute('aria-disabled', 'true');
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

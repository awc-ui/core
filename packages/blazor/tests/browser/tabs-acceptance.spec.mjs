import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayTabsWasmStartup } from './tabs-startup-regression.mjs';

const origin = process.env.AWC_BLAZOR_URL ?? 'http://127.0.0.1:5189';
const shell = 'awc-shell[data-awc-kind="awc-tabs"]';
const attached = `${shell}[data-awc-ready~="attached"]`;
const framework = /\/_framework\/blazor\.web(?:\.[^/]+)?\.js(?:\?.*)?$/;
// Match the MdSelect ownership harness's .NET startup ceiling. Tabs adoption
// and every functional assertion keep the ordinary 5s budget after this barrier.
const runtimeTimeout = 30_000;
const expectedInitial = [['one', 'three', 'four'], ['alpha', 'beta', 'gamma']];

for (const [mode, runtime, warm, slowStartup = false] of [
  ['server', 'Server', false], ['wasm', 'WebAssembly', false],
  ['auto', 'Server', false], ['auto', 'WebAssembly', true],
  ['wasm', 'WebAssembly', false, true], ['auto', 'WebAssembly', true, true],
]) {
  scenario(`4.14 Tabs ${mode} ${warm ? 'warm' : 'cold'}${slowStartup ? ` with delayed WASM ${warm ? 'warm-up' : 'bootstrap'}` : ''} adopts and reconciles real Core children`, engines, async ({ browser }) => {
    const context = await browser.newContext({ baseURL: origin });
    let delayed;
    try {
      const page = await context.newPage();
      if (slowStartup) delayed = await delayTabsWasmStartup(page);
      const failures = [];
      page.on('pageerror', error => failures.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error' || /AWC2012|AWC.*ownership|unexpected DOM/i.test(message.text())) {
          failures.push(message.text());
        }
      });
      page.on('response', response => {
        if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
      });

      if (warm) {
        await page.goto('/tabs-acceptance/wasm');
        await expect(page.locator('#tabs-runtime')).toHaveText('WebAssembly', { timeout: runtimeTimeout });
        await expect(page.locator(attached)).toHaveCount(2);
        // Prove the cold warm-up delay before Auto uses the browser's real cache.
        if (delayed) {
          expect(delayed.deliveries).toHaveLength(1);
          expect(delayed.deliveries.every(delivery => delivery.heldMs > 5_000)).toBe(true);
          await delayed.dispose();
        }
      }

      let release;
      const gate = new Promise(resolve => { release = resolve; });
      await page.route(framework, async route => {
        await gate;
        await route.continue();
      });
      try {
        await page.goto(`/tabs-acceptance/${mode}`, { waitUntil: 'commit' });
        await expect(page.locator(`${shell} > awc-tabs > awc-tab`)).toHaveCount(6);
        await expect(page.locator('#tabs-runtime')).toHaveText('Static');
        const initial = await page.evaluate(selector => {
          const hosts = Array.from(document.querySelectorAll(`${selector} > awc-tabs`));
          window.tabsQualification = hosts.map(host => ({
            host, children: Array.from(host.querySelectorAll(':scope > awc-tab')),
          }));
          return window.tabsQualification.map(({ children }) => children.map(node => node.dataset.awcChildKey));
        }, shell);
        expect(initial).toEqual(expectedInitial);
      } finally {
        release();
      }

      // Bootstrap is independent of the following 5s component-adoption assertion.
      await expect(page.locator('#tabs-runtime')).toHaveText(runtime, { timeout: runtimeTimeout });
      await expect(page.locator(attached)).toHaveCount(2);
      if (delayed && !warm) {
        expect(delayed.deliveries).toHaveLength(1);
        expect(delayed.deliveries.every(delivery => delivery.heldMs > 5_000)).toBe(true);
      }
      const declared = page.locator('awc-tabs#declarative-tabs');
      const ordered = page.locator('awc-tabs#ordered-tabs');

      async function assertTabs(host, keys) {
        await expect.poll(() => host.evaluate(element => {
          const slot = element.shadowRoot?.querySelector('slot');
          return {
            keys: slot?.assignedElements().filter(tab => tab.localName === 'awc-tab')
              .map(tab => tab.dataset.awcChildKey),
            internalCount: element.tabCount,
          };
        })).toEqual({ keys, internalCount: keys.length });
        await expect(host.locator(':scope > awc-tab')).toHaveCount(keys.length);
      }

      await assertTabs(declared, expectedInitial[0]);
      await assertTabs(ordered, expectedInitial[1]);
      expect(await page.evaluate(() => window.tabsQualification.every(({ host, children }) =>
        host.isConnected && children.every((node, i) => host.children[i] === node)))).toBe(true);

      await page.locator('#tabs-prepend').click();
      await assertTabs(declared, ['zero', 'one', 'three', 'four']);
      await expect(page.locator('#tabs-active')).toHaveText('1');
      await page.locator('#tabs-append').click();
      await assertTabs(declared, ['zero', 'one', 'three', 'four', 'five']);
      await page.locator('#tabs-reset-ends').click();
      await assertTabs(declared, ['one', 'three', 'four']);
      await expect(page.locator('#tabs-active')).toHaveText('0');
      await page.locator('#tabs-insert').click();
      await assertTabs(declared, ['one', 'two', 'three', 'four']);
      await page.locator('#tabs-rename').click();
      await expect(declared.locator('[data-awc-child-key="three"]')).toHaveAttribute('label', 'Three updated');

      const four = declared.locator('[data-awc-child-key="four"]');
      await four.click();
      await expect(page.locator('#tabs-active')).toHaveText('3');
      await expect(four).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('#tabs-structure')).toHaveText('1,0');

      await page.locator('#tabs-remove-first').click();
      await assertTabs(declared, ['two', 'three', 'four']);
      await expect(four).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('#tabs-active')).toHaveText('2');
      await expect(page.locator('#tabs-structure')).toHaveText('1,0,2');
      await page.locator('#tabs-remove-inserted').click();
      await assertTabs(declared, ['three', 'four']);
      await expect(four).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('#tabs-active')).toHaveText('1');
      await expect(page.locator('#tabs-structure')).toHaveText('1,0,2,1');

      await page.locator('#tabs-reorder').click();
      await assertTabs(ordered, ['gamma', 'alpha', 'beta']);
      expect(await page.evaluate(() => {
        const [{ host: a, children: first }, { host: b, children: second }] = window.tabsQualification;
        return a.children[0] === first[1] && a.children[1] === first[2] &&
          b.children[0] === second[2] && b.children[1] === second[0] && b.children[2] === second[1];
      })).toBe(true);
      await expect(page.locator('#tabs-commands')).toHaveText('1');
      expect(failures).toEqual([]);
    } finally {
      try { await delayed?.dispose(); } finally { await context.close(); }
    }
  });
}

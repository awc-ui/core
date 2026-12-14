import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

const demo = '/awc-button/server/prerender-on';
const section = page => page.getByTestId('button-command');
const host = page => section(page).locator('awc-button');

async function clickAt(page, target) {
  const rect = await target.boundingBox();
  expect(rect).not.toBeNull();
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
}

scenario('MdButton exposes a static first display then delivers every command with slow callbacks', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await gateBlazor(page);
    await page.goto(demo, { waitUntil: 'commit' });
    await expect(host(page).getByText('Save', { exact: true })).toBeVisible();
    await expect(section(page).getByRole('button')).toHaveCount(0);
    await page.evaluate(() => window.awcStartBlazor());
    await expect(section(page).locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
    const save = section(page).getByRole('button', { name: 'Save' });
    await expect(save).toBeVisible();
    const rect = await save.boundingBox();
    expect(rect).not.toBeNull();
    for (let index = 0; index < 50; index++) {
      await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
    }
    await expect(page.getByTestId('commands')).toHaveText('50', { timeout: 15_000 });
    await expect(page.getByTestId('clicks')).toHaveText('50');
    await expect(page.getByTestId('native-clicks')).toHaveText('50');
    await page.getByRole('button', {name: 'Release commands'}).click();

    await page.getByRole('button', { name: 'Toggle disabled' }).click();
    await expect(host(page)).toHaveAttribute('aria-disabled', 'true');
    await clickAt(page, host(page));
    await expect(page.getByTestId('native-clicks')).toHaveText('50');
    // Test the event contract with a DOM event deliberately delivered to the host.
    await host(page).evaluate(element => element.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true })));
    await expect(page.getByTestId('native-clicks')).toHaveText('51');
    await page.getByRole('button', { name: 'Toggle disabled' }).click();
    await expect(host(page)).not.toHaveAttribute('aria-disabled', 'true');

    await page.getByRole('button', { name: 'Toggle loading' }).click();
    await expect(host(page)).toHaveAttribute('aria-busy', 'true');
    await host(page).evaluate(element => element.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true })));
    await expect(page.getByTestId('native-clicks')).toHaveText('52');
    await page.getByRole('button', { name: 'Toggle loading' }).click();
    await expect(host(page)).not.toHaveAttribute('aria-busy', 'true');

    await page.getByRole('button', { name: 'Toggle cancellation' }).click();
    await expect(host(page)).toHaveAttribute('data-cancel', 'true');
    await clickAt(page, host(page));
    await expect(page.getByTestId('native-clicks')).toHaveText('53');
    await expect(page.getByTestId('commands')).toHaveText('50');
    await expect(page.getByTestId('clicks')).toHaveText('50');
  } finally {
    await context.close();
  }
});

scenario('MdButton constructs a single link ripple while the first display readout stays visible', engines, async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      const attachShadow = Element.prototype.attachShadow;
      const probes = new WeakMap();
      Element.prototype.attachShadow = function (options) {
        const shadow = attachShadow.call(this, options);
        if (this.localName !== 'awc-button') return shadow;
        const ripples = new Set();
        function record(records) {
          for (const mutation of records) {
            for (const node of mutation.addedNodes) {
              if (!(node instanceof Element)) continue;
              if (node.localName === 'awc-ripple') ripples.add(node);
              for (const ripple of node.querySelectorAll('awc-ripple')) ripples.add(ripple);
            }
          }
        }
        const observer = new MutationObserver(record);
        observer.observe(shadow, { childList: true, subtree: true });
        probes.set(this, () => {
          record(observer.takeRecords());
          const final = shadow.querySelector('[part="anchor"] awc-ripple');
          return { count: ripples.size, finalWasObserved: ripples.has(final) };
        });
        return shadow;
      };
      window.awcButtonRipples = button => probes.get(button)();
    });
    await gateBlazor(page);
    await page.goto(demo, { waitUntil: 'commit' });
    const links = page.getByTestId('button-links');
    await expect(links.getByText('Open details', { exact: true })).toBeVisible();
    await expect(links.getByRole('link')).toHaveCount(0);
    const first = links.locator('awc-button').first();
    // Put the packed Core component ahead of the blocked Blazor initializer.
    await first.evaluate(async button => {
      const document = button.ownerDocument;
      const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
      const entry = new URL('_content/Awc.Blazor/v/' + library + '/core/components/awc-button.js', document.baseURI);
      (await import(entry.href)).defineCustomElement();
    });
    await expect(first).toHaveAttribute('data-awc-motion-ready', /.*/);
    await expect(first).toHaveAttribute('data-awc-browser-pending', '');
    expect(await first.evaluate(button => window.awcButtonRipples(button))).toEqual({ count: 0, finalWasObserved: false });

    await page.evaluate(() => window.awcStartBlazor());
    await expect(links.locator('awc-shell[data-awc-ready~="attached"]')).toHaveCount(3);
    await expect(links.getByRole('link', { name: 'Open details', exact: true })).toBeVisible();
    expect(await first.evaluate(button => window.awcButtonRipples(button))).toEqual({ count: 1, finalWasObserved: true });
  } finally {
    await context.close();
  }
});

for (const activation of ['pointer', 'keyboard', 'new tab', 'native']) {
  scenario(`MdButton preserves ${activation} link behavior`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await page.goto(demo);
      const links = page.getByTestId('button-links');
      await expect(links.locator('awc-shell[data-awc-ready~="attached"]')).toHaveCount(3);
      await page.evaluate(() => { window.awcOriginalDocument = true; });
      if (activation === 'new tab') {
        const result = context.waitForEvent('page');
        await clickAt(page, links.getByRole('link', { name: 'Open new tab' }));
        const tab = await result;
        await expect(tab.getByRole('heading', {name: 'MdButton destination'})).toBeVisible();
        await expect(page).toHaveURL(new RegExp(demo + '$'));
      } else {
        const name = activation === 'native' ? 'Open with native navigation' : 'Open details';
        const link = links.getByRole('link', { name, exact: true });
        if (activation === 'native') {
          await expect(links.locator('awc-button[data-enhance-nav="false"]')).toHaveCount(1);
        }
        if (activation === 'keyboard') await link.press('Enter');
        else await clickAt(page, link);
        await expect(page.getByRole('heading', { name: 'MdButton destination' })).toBeVisible();
        expect(await page.evaluate(() => window.awcOriginalDocument === true)).toBe(activation !== 'native');
        await expect(page).toHaveURL(/\/awc-button\/next$/);
      }
    } finally {
      await context.close();
    }
  });
}

for (const [mode, runtime, warm] of [
  ['server', 'Server', false], ['wasm', 'WebAssembly', false],
  ['auto', 'Server', false], ['auto', 'WebAssembly', true],
]) {
  for (const prerender of ['on', 'off']) {
    scenario(`MdButton command binding in ${mode}${warm ? ' warm' : ''} prerender ${prerender}`, engines,
      async ({ browser }) => {
        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          if (warm) {
            await page.goto('/awc-button/wasm/prerender-on');
            await expect(page.getByTestId('runtime')).toHaveText('WebAssembly', { timeout: 120_000 });
          }
          const path = `/awc-button/${mode}/prerender-${prerender}`;
          let original;
          if (prerender === 'on') {
            await gateBlazor(page);
            await page.goto(path, { waitUntil: 'commit' });
            await expect(host(page).getByText('Save', { exact: true })).toBeVisible();
            original = await host(page).elementHandle();
            await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
            await page.evaluate(() => window.awcStartBlazor());
          } else {
            await page.goto(path);
          }
          await expect(page.getByTestId('runtime')).toHaveText(runtime, { timeout: 120_000 });
          await expect(section(page).locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
          if (original) {
            expect(await host(page).evaluate((attached, prerendered) => attached === prerendered, original)).toBe(true);
          }
          await clickAt(page, section(page).getByRole('button', { name: 'Save' }));
          await expect(page.getByTestId('commands')).toHaveText('1');
          await expect(page.getByTestId('clicks')).toHaveText('1');
          await page.getByRole('button', { name: 'Release commands' }).click();
        } finally {
          await context.close();
        }
      });
  }
}

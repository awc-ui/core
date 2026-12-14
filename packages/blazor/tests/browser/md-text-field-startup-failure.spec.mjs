import { gateBlazor } from './startup-gates.mjs';
import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const coreEntry = url => /\/core\/components\/awc-text-field(?:\.[^/.]+)?\.js$/.test(url.pathname);

for (const prerender of ['on', 'off']) {
  for (const failure of ['missing entry', 'unready definition']) {
    scenario(`MdTextField: ${failure} is recoverable with prerender ${prerender}`, engines, async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const lab = page.locator('#md-text-field-binding-lab');
      const shell = lab.locator('awc-shell');
      try {
        await page.route(coreEntry, async route => {
          if (failure === 'missing entry') {
            await route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
          } else {
            await route.fulfill({
              contentType: 'text/javascript',
              body: 'export function defineCustomElement() { customElements.define("awc-text-field", class extends HTMLElement {}); }',
            });
          }
        });
        await page.goto(`/md-text-field-binding/server/prerender-${prerender}`);
        await expect(lab).toHaveAttribute('data-interactive', 'true');
        await expect(shell).toHaveAttribute('data-awc-ready', /\bfailed\b/, { timeout: 30_000 });
        await expect(shell).not.toHaveAttribute('data-awc-ready', /\b(?:mounting|attached)\b/);
        const status = shell.getByRole('alert');
        await expect(status).toBeVisible();
        await expect(status).not.toBeEmpty();
        await page.getByTestId('app-write').click();
        await expect(page.getByTestId('text-model')).toHaveText('Written from .NET 1');

        await page.unroute(coreEntry);
        const action = status.getByRole('button').or(status.getByRole('link'));
        await expect(action).toHaveCount(1);
        await action.click();
        await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
        await expect(shell).not.toHaveAttribute('data-awc-ready', /\bfailed\b/);
        await expect(status).toHaveCount(0);
        await shell.locator('awc-text-field input').fill('Recovered edit');
        await expect(page.getByTestId('text-model')).toHaveText('Recovered edit');
      } finally {
        await context.close();
      }
    });
  }
}

scenario('a Browser-only field failure leaves its sibling ready and bound', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  let releaseCore;
  try {
    await page.addInitScript(() => {
      const key = Symbol.for('@awc-ui/core/interaction-motion/v1');
      const define = Object.defineProperty;
      Object.defineProperty = function (target, property, descriptor) {
        if (property === key && target.localName === 'awc-text-field') {
          const capability = descriptor.value;
          const run = capability.run;
          return define(target, property, {
            ...descriptor,
            value: {
              ...capability,
              run(host, ...args) {
                return host.closest('[data-testid="first-field"]') ? false : run.call(capability, host, ...args);
              },
            },
          });
        }
        return define(target, property, descriptor);
      };
    });
    const gate = new Promise(resolve => { releaseCore = resolve; });
    await page.route(coreEntry, async route => { await gate; await route.continue(); });
    await page.goto('/md-text-field-readiness', { waitUntil: 'commit' });

    const first = page.getByTestId('first-field').locator('awc-shell');
    const second = page.getByTestId('second-field').locator('awc-shell');
    for (const shell of [first, second]) {
      await expect(shell).toHaveAttribute('data-awc-ready', /\bblazor-connected\b/);
      await expect(shell).toHaveAttribute('data-awc-ready', /\bmarkup-available\b/);
      await expect(shell).not.toHaveAttribute('data-awc-ready', /\bcore-upgraded\b/);
    }
    releaseCore();

    await expect(second).toHaveAttribute('data-awc-ready', /\bcore-upgraded\b/);
    await expect(second).toHaveAttribute('data-awc-ready', /\bcapture-ready\b/);
    await expect(second).toHaveAttribute('data-awc-ready', /(?:^|\s)attached(?:\s|$)/);
    await second.locator('awc-text-field input').fill('Healthy edit while the other field waits');
    await expect(page.getByTestId('second-model')).toHaveText('Healthy edit while the other field waits');
    await expect(first).toHaveAttribute('data-awc-ready', /\bfailed\b/, { timeout: 30_000 });
    await expect(first.getByRole('alert')).toBeVisible();
    await expect(second.getByRole('alert')).toHaveCount(0);
    await second.locator('awc-text-field input').fill('Healthy edit after failure');
    await expect(page.getByTestId('second-model')).toHaveText('Healthy edit after failure');
    await expect(page.getByTestId('first-model')).toHaveText('First value');
  } finally {
    releaseCore?.();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

const libraryEntry = url => /\/_content\/Awc\.Blazor\/v\/[^/]+\/awc-bridge(?:\.[^/.]+)?\.js$/.test(url.pathname);

for (const prerender of ['on', 'off']) {
  for (const late of [false, true]) {
    const outcome = late ? 'late registration' : 'failed download';
    scenario(`Library ${outcome} after startup with prerender ${prerender}`, engines, async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const lab = page.locator('#md-text-field-binding-lab');
      const shell = lab.locator('awc-shell');
      let releaseLibrary;
      try {
        const gate = new Promise(resolve => { releaseLibrary = resolve; });
        await page.route(libraryEntry, async route => {
          if (late) {
            await gate;
            await route.continue();
          } else {
            await route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
          }
        });

        await page.goto(`/md-text-field-binding/server/prerender-${prerender}?provider=browser`, { waitUntil: 'commit' });
        await expect(lab).toHaveAttribute('data-interactive', 'true');
        await expect(shell).toHaveAttribute('data-awc-ready', /\bfailed\b/, { timeout: 30_000 });
        const status = shell.getByRole('alert');
        await expect(status).toBeVisible();
        await page.getByTestId('app-write').click();
        await expect(page.getByTestId('text-model')).toHaveText('Written from .NET 1');

        if (late) {
          releaseLibrary();
        } else {
          await page.unroute(libraryEntry);
          await status.getByRole('button', { name: 'Retry' }).click();
        }
        await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
        await expect(status).toHaveCount(0);
        const input = shell.locator('awc-text-field input');
        await expect(input).toBeEditable();
        if (late) await expect(input).toHaveValue('Written from .NET 1');
        await input.fill('Edit after Library startup recovery');
        await expect(page.getByTestId('text-model')).toHaveText('Edit after Library startup recovery');
      } finally {
        releaseLibrary?.();
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await context.close();
      }
    });
  }
}

for (const timing of ['input', 'blur']) {
  scenario(`Reload restores only the eligible native draft after Library startup failure with ${timing} commitment`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const first = page.getByTestId('first-field').locator('awc-shell');
    const second = page.getByTestId('second-field').locator('awc-shell');
    const key = 'awc.blazor.drafts.v1';
    const writes = [];
    try {
      await page.exposeBinding('awcObserveDraftStorage', (_, value) => { writes.push(value); });
      await page.addInitScript(storageKey => {
        const setItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === storageKey) window.awcObserveDraftStorage(JSON.parse(value));
          return setItem.call(this, key, value);
        };
      }, key);
      await gateBlazor(page);
      await page.route(libraryEntry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
      await page.goto(`/md-text-field-readiness?DraftChangeOnBlur=${timing === 'blur'}`, { waitUntil: 'commit' });
      await page.evaluate(async () => {
        const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
        const asset = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-text-field.js`, document.baseURI);
        const { defineCustomElement } = await import(asset.href);
        if (!customElements.get('awc-text-field')) defineCustomElement();
      });
      await expect(first).toHaveAttribute('data-awc-ready', /\bcapture-ready\b/);
      await expect(first.locator('input')).toBeEditable();
      await expect(second.locator('input')).toBeEditable();
      await expect(first).toHaveAttribute('data-awc-draft-key', /^[a-f0-9]{64}$/);
      await expect(second).not.toHaveAttribute('data-awc-draft-key');
      await first.locator('input').fill('Recoverable draft');
      await second.locator('input').fill('Sensitive draft');
      await expect.poll(() => page.evaluate(() => typeof window.awcStartBlazor)).toBe('function');
      await page.evaluate(() => window.awcStartBlazor());
      await expect(first).toHaveAttribute('data-awc-ready', /\bfailed\b/, { timeout: 30_000 });

      await page.unrouteAll({ behavior: 'wait' });
      await first.getByRole('button', { name: 'Retry' }).click();
      await expect(first).toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(second).toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(first.locator('input')).toHaveValue('Recoverable draft');
      if (timing === 'blur') {
        await expect(page.getByTestId('first-model')).toHaveText('First value');
        expect(await page.evaluate(storageKey => sessionStorage.getItem(storageKey), key)).not.toBeNull();
        await first.locator('input').focus();
        await second.locator('input').focus();
      }
      await expect(page.getByTestId('first-model')).toHaveText('Recoverable draft');
      await expect(page.getByTestId('second-model')).toHaveText('Second value');
      expect(writes.map(records => records.map(record => record.text))).toEqual([['Recoverable draft']]);
      await expect.poll(() => page.evaluate(storageKey => sessionStorage.getItem(storageKey), key)).toBeNull();
    } finally {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await context.close();
    }
  });
}

for (const [asset, pattern] of [['Core', coreEntry], ['Library', libraryEntry]]) {
  scenario(`Slow ${asset} startup announces one scoped status and recovers before the deadline`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const shell = page.getByTestId('second-field').locator('awc-shell');
    let release;
    try {
      const gate = new Promise(resolve => { release = resolve; });
      await page.route(pattern, async route => { await gate; await route.continue(); });
      await page.goto('/md-text-field-readiness', { waitUntil: 'commit' });
      await expect(shell).toHaveAttribute('data-awc-ready', /\bslow\b/);
      await expect(shell.getByRole('status')).toHaveText('Still loading');
      await expect(shell.getByRole('status')).toHaveCount(1);
      if (asset === 'Core') {
        await expect(shell.getByText('Second value', { exact: true })).toBeVisible();
      } else {
        const native = shell.getByRole('textbox', { name: 'Second field' });
        await expect(native).toBeVisible();
        await expect(native).toHaveValue('Second value');
      }
      await expect(shell.getByRole('alert')).toHaveCount(0);

      release();
      await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(shell).not.toHaveAttribute('data-awc-ready', /\b(?:failed|slow)\b/);
      await expect(shell.getByRole('status')).toHaveCount(0);
      await expect(shell.locator('input')).toHaveValue('Second value');
    } finally {
      release?.();
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await context.close();
    }
  });
}

scenario('Compatibility reload does not mix assets and preserves the draft under its original address', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const requested = [];
  page.on('request', request => requested.push({ url: new URL(request.url()), document: request.isNavigationRequest() }));
  const original = '/md-text-field-readiness';
  const destination = '/md-text-field-readiness?deployment=changed';
  const first = page.getByTestId('first-field').locator('awc-shell');
  const model = page.getByTestId('first-model');
  let patches = 0;
  try {
    await gateBlazor(page);
    await page.route(libraryEntry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto(original, { waitUntil: 'commit' });
    await page.evaluate(async () => {
      const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
      const asset = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-text-field.js`, document.baseURI);
      const { defineCustomElement } = await import(asset.href);
      if (!customElements.get('awc-text-field')) defineCustomElement();
    });
    await expect(first).toHaveAttribute('data-awc-ready', /\bcapture-ready\b/);
    await first.locator('input').fill('Draft for the original address');
    await page.evaluate(() => window.awcStartBlazor());
    await expect(page.locator('#md-text-field-readiness')).toHaveAttribute('data-interactive', 'true');
    await expect(model).toHaveText('First value');
    await expect(first).not.toHaveAttribute('data-awc-ready', /\battached\b/);
    await page.evaluate(() => { window.awcStaleDocument = true; });

    await page.unrouteAll({ behavior: 'wait' });
    await page.route(url => url.pathname + url.search === destination, async route => {
      if (route.request().isNavigationRequest()) return route.continue();
      const response = await route.fetch();
      const originalHtml = await response.text();
      const changedHtml = originalHtml.replace(/(&quot;library&quot;:&quot;)[^&]+/, (_, field) => field + '9.9.9');
      expect(changedHtml).not.toBe(originalHtml);
      patches++;
      await route.fulfill({ response, body: changedHtml });
    });
    const reloaded = page.waitForResponse(response => {
      const url = new URL(response.url());
      return response.request().isNavigationRequest() && url.pathname + url.search === destination;
    });
    await page.evaluate(relative => Blazor.navigateTo(relative), destination);
    expect((await reloaded).ok()).toBe(true);
    await expect(first).toHaveAttribute('data-awc-ready', /\battached\b/);
    expect(await page.evaluate(() => Boolean(window.awcStaleDocument))).toBe(false);
    await expect(model).toHaveText('First value');
    expect(patches).toBe(1);
    expect(requested.filter(entry => entry.document && entry.url.pathname + entry.url.search === destination)).toHaveLength(1);
    expect(requested.filter(entry => entry.url.pathname.includes('/v/9.9.9/'))).toHaveLength(0);

    await page.goto(original);
    await expect(first).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(model).toHaveText('Draft for the original address');
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

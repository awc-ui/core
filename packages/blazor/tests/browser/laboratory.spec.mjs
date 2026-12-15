import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const hostTags = ['awc-text-field', 'awc-checkbox', 'awc-select'];
const controls = '#lab awc-shell';
const attached = /\battached\b/;
const initialText = 'Hello from SSR';
const legacyAsset = /^\/awc\/(?:bootstrap\.mjs$|bridge\.mjs$|esm\/)/;

async function waitForLab(page, runtime) {
  await expect(page.locator('#lab')).toHaveAttribute('data-renderer', runtime, { timeout: 120_000 });
  await expect(page.locator('#lab')).toHaveAttribute('data-interactive', 'true');
  await expect(page.locator(controls)).toHaveCount(3);
  await expect(page.locator('#lab awc-shell[data-awc-ready~="attached"]')).toHaveCount(3, { timeout: 30_000 });
}

scenario('Regular lab routes prerender public control readouts without JavaScript', engines, async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    for (const mode of ['server', 'wasm', 'auto']) {
      await page.goto('/' + mode);
      await expect(page.locator('#lab')).toHaveAttribute('data-interactive', 'false');
      await expect(page.locator(controls)).toHaveCount(3);
      await expect(page.locator('#lab awc-blazor-host')).toHaveCount(0);
      const textReadout = page.locator('[data-awc-browser-placeholder="awc-text-field"]');
      await expect(textReadout.getByText('Display name', { exact: true })).toBeVisible();
      await expect(textReadout.getByText(initialText, { exact: true })).toBeVisible();
      await expect(page.locator('[data-awc-browser-placeholder="awc-checkbox"]').getByRole('img', {
        name: 'Checked', exact: true,
      })).toBeVisible();
      await expect(page.getByText('Send notifications', { exact: true })).toBeVisible();
      await expect(page.locator('[data-awc-browser-placeholder="awc-select"]').getByText('Blue', {
        exact: true,
      })).toBeVisible();
    }
    const payload = { data: { kind: 'text' } };
    const unmatched = await page.request.post('/awc-retirement-unmapped', payload);
    // Static-asset or Blazor fallback routing can reject the method before
    // returning a missing-resource status. Neither response admits a render.
    expect([404, 405]).toContain(unmatched.status());
    for (const path of ['/api/awc/render', '/spike/ownership/render']) {
      expect((await page.request.get(path)).status()).toBe(404);
      const post = await page.request.post(path, payload);
      expect(post.status()).toBe(unmatched.status());
      expect(post.headers().allow ?? '').not.toMatch(/\bPOST\b/i);
    }
    for (const path of ['/spike/identity/server', '/awc/bootstrap.mjs', '/awc/bridge.mjs']) {
      expect((await page.request.get(path)).status()).toBe(404);
    }
  } finally {
    await context.close();
  }
});

scenario('Regular wasm lab keeps its form widths through activation', engines, async ({ browser }) => {
  for (const width of [390, 800]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    let releaseStartup;
    const startup = new Promise(resolve => { releaseStartup = resolve; });
    try {
      await page.route(/\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/, async intercepted => {
        await startup;
        await intercepted.continue();
      });
      await page.addInitScript(() => {
        const samples = [];
        window.awcLabFormWidths = samples;
        const selectors = ['#lab awc-shell > awc-text-field', '#lab awc-shell > awc-select'];
        function sample() {
          // Layout can be queried in a frame callback while the parser's
          // render-blocking lab stylesheet is still in flight.
          const labStyles = [...document.querySelectorAll('head link[rel="stylesheet"]')].find(link =>
            /\/app(?:\.[^/.]+)?\.css$/.test(new URL(link.href).pathname));
          if (labStyles?.sheet) {
            const widths = selectors.map(selector => document.querySelector(selector)?.getBoundingClientRect().width);
            if ((samples.length > 0 || widths.every(value => value > 0)) &&
                widths.some((value, index) => value !== samples.at(-1)?.[index])) {
              samples.push(widths);
            }
          }
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      await page.goto('/wasm', { waitUntil: 'commit' });
      await expect(page.locator('#lab')).toHaveAttribute('data-interactive', 'false');
      await expect(page.locator('[data-awc-browser-placeholder="awc-text-field"]').getByText(initialText)).toBeVisible();
      await expect(page.locator('[data-awc-browser-placeholder="awc-select"]').getByText('Blue')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.awcLabFormWidths.length)).toBeGreaterThan(0);
      const prerender = await page.evaluate(() => window.awcLabFormWidths.at(-1));
      releaseStartup();
      await waitForLab(page, 'WebAssembly');
      await expect(page.locator('#text-field input')).toHaveValue(initialText);
      const painted = await page.evaluate(() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.awcLabFormWidths))),
      ));
      for (const widths of painted) {
        for (const [index, observed] of widths.entries()) {
          expect(observed, `visible field ${index} at viewport ${width}`).toBeGreaterThan(0);
          expect(Math.abs(observed - prerender[index]), `viewport ${width}, field ${index}`).toBeLessThan(1);
        }
      }
      if (width === 800) {
        for (const observed of prerender) expect(observed).toBeCloseTo(450, 0);
      }
    } finally {
      releaseStartup();
      await page.close();
    }
  }
});

for (const [mode, route, runtime] of [
  ['server', 'server', 'Server'],
  ['wasm', 'wasm', 'WebAssembly'],
  ['auto cold', 'auto', 'Server'],
  ['auto warm', 'auto', 'WebAssembly'],
]) {
  scenario(`Regular ${mode} lab uses public binding, reset, and remount`, engines, async ({ browser }, testInfo) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const page = await context.newPage();
    const errors = [];
    const legacyRenders = [];
    const productBridges = [];
    const legacyScripts = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path === '/api/awc/render') legacyRenders.push(path);
      if (legacyAsset.test(path)) legacyScripts.push(path);
      if (/\/_content\/Awc\.Blazor\/v\/[^/]+\/awc-bridge(?:\.[^/.]+)?\.js$/.test(path)) productBridges.push(path);
    });

    try {
      if (mode === 'auto warm') {
        testInfo.setTimeout(420_000);
        await page.goto('/wasm');
        await waitForLab(page, 'WebAssembly');
      }
      if (mode === 'auto cold') {
        await page.route('**/_framework/**', async request => {
          const path = new URL(request.request().url()).pathname;
          if (path.endsWith('.wasm') || /\/dotnet[^/]*\.js$/.test(path)) {
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
          await request.continue();
        });
      }

      await page.addInitScript(tags => {
        const findHost = tag => document.querySelector(`#lab awc-shell > ${tag}`);
        const firstHosts = new Map();
        const observe = new MutationObserver(() => {
          for (const tag of tags) {
            const host = findHost(tag);
            if (host?.hasAttribute('data-awc-browser-pending') && !firstHosts.has(tag)) {
              firstHosts.set(tag, host);
            }
          }
        });
        observe.observe(document, { childList: true, subtree: true });
        window.awcLabOriginalHosts = () => {
          observe.disconnect();
          return tags.map(tag => firstHosts.has(tag) && firstHosts.get(tag) === findHost(tag));
        };
      }, hostTags);

      await page.goto('/' + route, { waitUntil: 'commit' });
      await waitForLab(page, runtime);
      expect(await page.evaluate(() => window.awcLabOriginalHosts())).toEqual([true, true, true]);
      await expect(page.locator('#lab awc-blazor-host')).toHaveCount(0);

      const input = page.locator('#text-field input');
      const checkbox = page.getByRole('checkbox', { name: 'Send notifications' });
      const select = page.locator('#select');
      const trigger = select.locator('awc-text-field[part="field"] input');
      await expect(input).toHaveValue(initialText);
      await expect(checkbox).toHaveAttribute('aria-checked', 'true');
      await expect(trigger).toHaveValue('Blue');

      await page.getByTestId('delay').fill('1500');
      await page.getByTestId('delay').press('Tab');
      await input.fill('First edit');
      await expect(page.getByTestId('text-pending')).toHaveText('1');
      await expect(page.getByTestId('text-model')).toHaveText(initialText);
      await input.fill('');
      await input.pressSequentially('Latest edit');
      await page.getByTestId('rerender').click();
      await page.getByTestId('class-toggle').click();
      await expect(input).toHaveValue('Latest edit');
      await expect(page.locator('#text-field')).toHaveClass(/\bconsumer-accent\b/);
      await expect(page.getByTestId('text-model')).toHaveText('Latest edit');
      await expect(input).toHaveValue('Latest edit');

      await checkbox.click();
      await expect(page.getByTestId('checkbox-model')).toHaveText('false');
      await expect(page.getByTestId('checkbox-accepted')).toHaveText('1');
      await trigger.press('ArrowDown');
      await select.locator('awc-menu-item').filter({ hasText: 'Green' }).click();
      await expect(page.getByTestId('select-model')).toHaveText('green');
      await expect(page.getByTestId('select-accepted')).toHaveText('1');

      await input.fill('Must not undo reset');
      await expect(page.getByTestId('text-pending')).toHaveText('1');
      const superseded = Number(await page.getByTestId('text-superseded').textContent());
      await page.getByTestId('reset').click();
      await expect(input).toHaveValue('Reset from .NET');
      await expect(page.getByTestId('text-revision')).toHaveText('1');
      await expect(page.getByTestId('text-pending')).toHaveText('0');
      await expect(page.getByTestId('text-superseded')).toHaveText(String(superseded + 1));
      await expect(page.getByTestId('text-model')).toHaveText('Reset from .NET');
      await expect(page.getByTestId('checkbox-pending')).toHaveText('0');
      await expect(page.getByTestId('select-pending')).toHaveText('0');

      await page.getByTestId('normalize').check();
      await input.fill('normalized');
      await expect(page.getByTestId('text-model')).toHaveText('NORMALIZED');
      await expect(input).toHaveValue('NORMALIZED');
      await page.getByTestId('external').click();
      await expect(input).toHaveValue('External 1');
      await expect(checkbox).toHaveAttribute('aria-checked', 'true');
      await expect(trigger).toHaveValue('Red');

      await page.getByTestId('disabled-toggle').click();
      await expect(input).toBeDisabled();
      await expect(page.locator('#checkbox')).toHaveJSProperty('disabled', true);
      await expect(select).toHaveJSProperty('disabled', true);
      await page.getByTestId('disabled-toggle').click();
      await expect(input).toBeEnabled();

      await page.getByTestId('mount-toggle').click();
      await expect(page.locator(controls)).toHaveCount(0);
      await page.getByTestId('mount-toggle').click();
      await expect(page.locator(controls)).toHaveCount(3);
      await expect(page.locator(controls).first()).toHaveAttribute('data-awc-ready', attached);
      await expect(input).toHaveValue('External 1');
      await input.fill('After remount');
      await expect(page.getByTestId('text-model')).toHaveText('AFTER REMOUNT');
      await expect(page.locator('#lab awc-shell[data-awc-ready~="attached"]')).toHaveCount(3);
      expect(productBridges.length).toBeGreaterThan(0);
      expect(legacyRenders).toEqual([]);
      expect(legacyScripts).toEqual([]);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
}

scenario('Regular lab navigation enters product startup from the landing page', engines, async ({ browser }, testInfo) => {
  testInfo.setTimeout(420_000);
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto('/');
    const documents = [];
    const legacyScripts = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents.push(path);
      if (legacyAsset.test(path)) legacyScripts.push(path);
    });
    for (const [link, path, runtime] of [
      ['Interactive Server', '/server', 'Server'],
      ['WebAssembly', '/wasm', 'WebAssembly'],
      ['Auto', '/auto', 'WebAssembly'],
      ['Server', '/server', 'Server'],
    ]) {
      await page.getByRole('link', { name: link, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(path + '$'));
      await waitForLab(page, runtime);
      await expect(page.locator(`#lab a[href="${path}"]`)).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('script[src="/awc/bootstrap.mjs"]')).toHaveCount(0);
      await page.getByTestId('rerender').click();
      await expect(page.getByTestId('parent-renders')).toContainText('Parent renders requested: 1');
    }
    expect(documents).toEqual(['/server', '/wasm', '/auto', '/server']);
    expect(legacyScripts).toEqual([]);
  } finally {
    await context.close();
  }
});

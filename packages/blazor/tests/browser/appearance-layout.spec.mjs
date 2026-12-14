import { expect } from '@playwright/test';
import { scenario, engines } from './scenario.mjs';

const iconFont = url => /\/fonts\/material-symbols-outlined(?:\.[^/.]+)?\.woff2$/.test(url.pathname);

scenario('the lab keeps field width and binding while its icon-font notice recovers', engines, async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL, viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  const host = page.locator('.control-space > awc-shell > awc-text-field');
  const shell = host.locator('..');
  const notice = shell.locator('[data-awc-appearance]');
  const input = host.locator('input');
  let startBlazor, failFont, releaseRetry;
  let bootstrapHeld = false;
  let bootstrapUrl;
  let fontRequests = 0;
  const stages = [];
  try {
    const bootstrap = new Promise(resolve => { startBlazor = resolve; });
    const initialFont = new Promise(resolve => { failFont = resolve; });
    const retryFont = new Promise(resolve => { releaseRetry = resolve; });
    await page.route(url => /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/.test(url.pathname), async route => {
      bootstrapHeld = true;
      bootstrapUrl = route.request().url();
      await bootstrap;
      await route.continue();
    });
    await page.route(iconFont, async route => {
      if (++fontRequests === 1) {
        await initialFont;
        await route.fulfill({ status: 404, contentType: 'font/woff2', body: '' });
      } else {
        await retryFont;
        await route.continue();
      }
    });
    await page.goto('/wasm', { waitUntil: 'commit' });
    // Measure rendered app geometry, not the DOM before its blocking CSS loads.
    await page.waitForFunction(() => [...document.querySelectorAll('head link[rel="stylesheet"]')]
      .some(link => /\/app(?:\.[^/]+)?\.css$/.test(new URL(link.href).pathname) && link.sheet));
    await expect.poll(() => bootstrapHeld).toBe(true);
    await expect(host).toBeVisible();
    await expect(shell).not.toHaveAttribute('data-awc-ready', /\battached\b/);
    const retained = await host.elementHandle();
    await page.evaluate(() => {
      const field = document.querySelector('.control-space > awc-shell > awc-text-field');
      const rect = element => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x, y, width, height };
      };
      const sample = () => {
        const marker = field.parentElement.querySelector('[data-awc-appearance]');
        return {
          time: performance.now(), host: rect(field), container: rect(field.closest('.control-space')),
          retained: field === document.querySelector('.control-space > awc-shell > awc-text-field'),
          attached: /\battached\b/.test(field.parentElement.getAttribute('data-awc-ready') ?? ''),
          phase: marker?.getAttribute('data-awc-appearance') ?? null,
          notice: marker ? rect(marker) : null,
        };
      };
      window.awcAppearanceLayout = { sample, frames: [], stopped: false };
      function record() {
        if (window.awcAppearanceLayout.stopped) return;
        window.awcAppearanceLayout.frames.push(sample());
        requestAnimationFrame(record);
      }
      record();
    });
    async function capture(stage) {
      const geometry = await page.evaluate(() => window.awcAppearanceLayout.sample());
      const visibleNoticeBounds = {};
      stages.push({ stage, ...geometry, visibleNoticeBounds });
      expect(geometry.host.width).toBeGreaterThan(0);
      expect(geometry.container.width).toBeGreaterThan(0);
      expect(geometry.retained).toBe(true);
      expect(Math.abs(geometry.host.width - stages[0].host.width)).toBeLessThan(1);
      expect(Math.abs(geometry.container.width - stages[0].container.width)).toBeLessThan(1);
      if (geometry.notice) {
        expect(geometry.notice.width).toBeGreaterThan(0);
        expect(geometry.notice.y).toBeGreaterThanOrEqual(geometry.host.y + geometry.host.height);
        expect(geometry.notice.y + geometry.notice.height).toBeLessThanOrEqual(
          geometry.container.y + geometry.container.height,
        );
        for (const [name, target] of [
          ['notice', notice], ['status', notice.getByRole('status')],
          ['retry', notice.getByRole('button', { name: 'Retry', exact: true })],
        ]) {
          if (name === 'retry' && !await target.isVisible()) continue;
          await expect(target).toBeVisible();
          const box = await target.boundingBox();
          visibleNoticeBounds[name] = box;
          expect(box).not.toBeNull();
          expect(box.width).toBeGreaterThan(0);
          expect(box.x).toBeGreaterThanOrEqual(geometry.container.x);
          expect(box.x + box.width).toBeLessThanOrEqual(geometry.container.x + geometry.container.width);
        }
      }
    }
    await capture('before');
    startBlazor();
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 20_000 });
    await expect(input).toBeEditable();
    // Demand the actual library font outside the control grid, even if the
    // current Select implementation no longer needs an icon at startup.
    await page.evaluate(() => {
      const glyph = document.createElement('span');
      glyph.id = 'appearance-layout-glyph';
      glyph.textContent = 'close';
      glyph.style.cssText = 'font-family:"Material Symbols Outlined";font-size:24px;display:inline-block';
      document.querySelector('main').append(glyph);
    });
    await expect.poll(() => fontRequests).toBe(1);
    await expect(notice).toHaveAttribute('data-awc-appearance', 'slow', { timeout: 10_000 });
    await expect(notice.getByRole('status')).toBeVisible();
    await expect(notice.getByRole('status')).toHaveText('Still loading styles or icons');
    await expect(notice.getByRole('button', { name: 'Retry' })).toBeHidden();
    await input.click({ trial: true });
    await input.fill('Bound while the icon font is pending');
    await expect(page.getByTestId('text-model')).toHaveText('Bound while the icon font is pending');
    await capture('slow');

    failFont();
    await expect(notice).toHaveAttribute('data-awc-appearance', 'degraded');
    await expect(notice.getByRole('status')).toBeVisible();
    await expect(notice.getByRole('status')).not.toBeEmpty();
    const retry = notice.getByRole('button', { name: 'Retry', exact: true });
    await expect(retry).toBeVisible();
    await expect(retry).toBeEnabled();
    await input.click({ trial: true });
    await capture('degraded');
    await retry.click();
    await expect.poll(() => fontRequests).toBe(2);
    await input.click({ trial: true });
    await input.fill('Bound while the icon font retries');
    await expect(page.getByTestId('text-model')).toHaveText('Bound while the icon font retries');
    await capture('retry-pending');

    releaseRetry();
    await expect(notice).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => [...document.fonts].some(face =>
      face.family.replace(/^['"]|['"]$/g, '') === 'Material Symbols Outlined' && face.status === 'loaded',
    ))).toBe(true);
    await expect.poll(() => page.locator('#appearance-layout-glyph').evaluate(glyph =>
      Math.abs(glyph.getBoundingClientRect().width - 24),
    )).toBeLessThanOrEqual(1 / 32);
    await expect(input).toHaveValue('Bound while the icon font retries');
    expect(await host.evaluate((current, previous) => current === previous, retained)).toBe(true);
    await capture('recovered');
    // Checkbox's library-owned label is another flex item, not part of its host.
    const checkbox = page.locator('.control-space > awc-shell > awc-checkbox');
    const label = checkbox.locator('..').locator('[data-awc-checkbox-label]');
    await expect(label).toBeVisible();
    const checkboxBox = await checkbox.boundingBox();
    const labelBox = await label.boundingBox();
    expect(labelBox.x).toBeGreaterThanOrEqual(checkboxBox.x + checkboxBox.width);
    expect(Math.abs(labelBox.y + labelBox.height / 2 - checkboxBox.y - checkboxBox.height / 2)).toBeLessThan(1);
    const frames = await page.evaluate(() => window.awcAppearanceLayout.frames);
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.every(frame => frame.retained && frame.host.width > 0 && frame.container.width > 0)).toBe(true);
    for (const key of ['host', 'container']) {
      const widths = frames.map(frame => frame[key].width);
      expect(Math.max(...widths) - Math.min(...widths), `${key} width spread`).toBeLessThan(1);
    }
  } finally {
    startBlazor?.();
    failFont?.();
    releaseRetry?.();
    const frames = await page.evaluate(() => {
      if (!window.awcAppearanceLayout) return [];
      window.awcAppearanceLayout.stopped = true;
      return window.awcAppearanceLayout.frames;
    }).catch(() => []);
    await testInfo.attach('appearance-layout-geometry', {
      body: JSON.stringify({ bootstrapHeld, bootstrapUrl, fontRequests, stages, frames }, null, 2), contentType: 'application/json',
    });
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

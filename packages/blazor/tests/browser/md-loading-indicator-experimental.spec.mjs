import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-loading-indicator-experimental';
const entry = url => /\/core\/components\/awc-loading-indicator(?:\.[^/.]+)?\.js$/.test(url.pathname);
const shellSelector = 'awc-shell[data-awc-kind="awc-loading-indicator"]';

scenario('Experimental MdLoadingIndicator updates its indeterminate state, labels, size and motion', engines, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 800 }, reducedMotion: 'no-preference' });
  try {
    const page = await context.newPage();
    await page.goto(path);
    const shell = page.locator(shellSelector);
    const indicator = shell.locator('awc-loading-indicator');
    const shape = indicator.locator('[part="shape"]');
    const press = name => page.getByRole('button', { name, exact: true }).click();

    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(page.getByRole('progressbar', { name: 'Loading results' })).toBeVisible();
    await expect(indicator).not.toHaveAttribute('aria-valuenow');
    await expect(indicator).toHaveAttribute('aria-live', 'polite');
    await expect(indicator).toHaveCSS('width', '48px');
    await expect(shape).toHaveCSS('animation-name', 'md-loading-morph');
    await expect(shape).toHaveCSS('animation-iteration-count', 'infinite');
    const original = await indicator.elementHandle();
    const animation = await shape.evaluateHandle(element => element.getAnimations()[0]);
    const motion = () => shape.evaluate(element => {
      const style = getComputedStyle(element);
      return { clip: style.clipPath, transform: style.transform, opacity: style.opacity };
    });
    const normal = await motion();
    await expect.poll(async () => {
      const next = await motion();
      return next.clip !== normal.clip && next.transform !== normal.transform;
    }).toBe(true);

    await press('Change label');
    await expect(page.getByRole('progressbar', { name: 'Refreshing results' })).toBeVisible();
    await expect(indicator.locator('[role="status"]')).toHaveText('Refreshing results');
    expect(await shape.evaluate((element, running) => element.getAnimations()[0] === running, animation)).toBe(true);
    await animation.dispose();
    await press('Clear label');
    await expect(page.getByRole('progressbar', { name: 'Loading', exact: true })).toBeVisible();
    await press('Clear label');
    await expect(page.getByRole('progressbar', { name: 'Refreshing results' })).toBeVisible();
    await press('Contained');
    await expect(indicator).toHaveClass(/md-loading-indicator--contained/);
    await expect(indicator).toHaveClass(/example-indicator/);
    await press('Compact');
    await expect(indicator).toHaveCSS('width', '40px');
    await press('Custom size');
    await expect(indicator).toHaveCSS('width', '64px');
    await expect.poll(() => shape.evaluate(element => Math.round(element.offsetWidth))).toBe(51);
    await press('Custom size');
    await expect(indicator).toHaveCSS('width', '40px');
    expect(await indicator.evaluate((element, previous) => element === previous, original)).toBe(true);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(shape).toHaveCSS('animation-name', 'md-loading-pulse');
    await expect(shape).toHaveCSS('clip-path', 'none');
    const reduced = await motion();
    await expect.poll(async () => {
      const next = await motion();
      return next.transform === reduced.transform && next.opacity !== reduced.opacity;
    }).toBe(true);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(shape).toHaveCSS('animation-name', 'md-loading-morph');

    await press('Loading');
    await expect(page.getByText('Results ready')).toBeVisible();
    await expect(shell).toHaveCount(0);
    expect(await original.evaluate(element => element.isConnected)).toBe(false);
    await press('Loading');
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(page.getByRole('progressbar', { name: 'Refreshing results' })).toBeVisible();
    expect(await indicator.evaluate((element, previous) => element !== previous, original)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await original.dispose();
  } finally {
    await context.close();
  }
});

scenario('Experimental MdLoadingIndicator shows the latest contained state on its first visible frame', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const requested = Promise.withResolvers();
  const release = Promise.withResolvers();
  try {
    await page.route(entry, async route => {
      requested.resolve();
      await release.promise;
      await route.continue();
    });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await requested.promise;
    const contained = page.getByRole('button', { name: 'Contained' });
    const label = page.getByRole('button', { name: 'Change label' });
    await contained.click();
    await label.click();
    await expect(contained).toHaveAttribute('aria-pressed', 'true');
    await expect(label).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await page.evaluate(() => {
      const sample = () => {
        const host = document.querySelector('awc-loading-indicator');
        const shape = host?.shadowRoot?.querySelector('[part="shape"]');
        if (!shape || getComputedStyle(host).visibility !== 'visible') {
          requestAnimationFrame(sample);
          return;
        }
        window.firstVisibleIndicator = {
          label: host.getAttribute('aria-label'),
          contained: host.classList.contains('md-loading-indicator--contained'),
          animation: getComputedStyle(shape).animationName,
          painted: shape.offsetWidth > 0 && shape.offsetHeight > 0 &&
            getComputedStyle(host).backgroundColor !== 'rgba(0, 0, 0, 0)',
        };
      };
      requestAnimationFrame(sample);
    });
    release.resolve();
    await expect.poll(() => page.evaluate(() => window.firstVisibleIndicator)).toEqual({
      label: 'Refreshing results', contained: true, animation: 'md-loading-pulse', painted: true,
    });
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

scenario('Experimental MdLoadingIndicator retries a failed module load', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const shell = page.locator(shellSelector);
    const notice = shell.getByRole('alert');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await page.unroute(entry);
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
    await expect(shell.getByRole('progressbar', { name: 'Loading results' })).toBeVisible();
    await expect(notice).toHaveCount(0);
  } finally {
    await context.close();
  }
});

scenario('Experimental MdLoadingIndicator cancels a pending mount before remounting', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const requested = Promise.withResolvers();
  const release = Promise.withResolvers();
  const settled = Promise.withResolvers();
  try {
    await page.route(entry, async route => {
      requested.resolve();
      await release.promise;
      try {
        await route.continue();
      } catch {
        // Removing the shell can cancel the request before release.
      } finally {
        settled.resolve();
      }
    });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await requested.promise;
    const shell = page.locator(shellSelector);
    const previous = await shell.elementHandle();
    const busy = page.getByRole('button', { name: 'Loading', exact: true });
    await busy.click();
    await expect(page.getByText('Results ready')).toBeVisible();
    await expect(shell).toHaveCount(0);
    release.resolve();
    await settled.promise;

    await page.getByRole('button', { name: 'Change label' }).click();
    await busy.click();
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(page.getByRole('progressbar', { name: 'Refreshing results' })).toHaveCount(1);
    await expect(shell.getByRole('alert')).toHaveCount(0);
    expect(await previous.evaluate(element => element.isConnected)).toBe(false);
    await previous.dispose();
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

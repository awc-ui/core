import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

scenario('Experimental MdDivider preserves layout, separator semantics and Core styling through updates', engines, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
  try {
    const page = await context.newPage();
    await page.goto('/md-divider-experimental');
    await expect(page.getByTestId('runtime')).toHaveText('Server');
    const shell = page.locator('awc-shell[data-awc-kind="awc-divider"]');
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    const divider = page.getByRole('separator');
    const line = divider.locator('[part="divider"]');
    const original = await divider.elementHandle();
    const click = name => page.getByRole('button', { name, exact: true }).click();
    const geometry = () => line.evaluate(element => {
      const rule = element.getBoundingClientRect();
      const host = element.getRootNode().host;
      const bounds = host.getBoundingClientRect();
      const preview = host.closest('.divider-example');
      const style = getComputedStyle(preview);
      const vertical = host.getAttribute('aria-orientation') === 'vertical';
      const span = vertical
        ? preview.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
        : preview.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return {
        stretched: Math.abs((vertical ? bounds.height : bounds.width) - span) < 1,
        painted: (vertical ? rule.height : rule.width) > 0,
        insets: [rule.left - bounds.left, bounds.right - rule.right, rule.top - bounds.top, bounds.bottom - rule.bottom].map(Math.round),
      };
    });
    const checkInsets = insets => expect.poll(geometry).toEqual({ stretched: true, painted: true, insets });

    await expect(divider).toHaveAttribute('aria-orientation', 'horizontal');
    await expect(divider).toHaveAttribute('title', 'Section divider');
    await expect(divider).toHaveAttribute('data-awc-motion-ready', '');
    expect(await divider.evaluate(element => element.shadowRoot.querySelector('[part="divider"]').getAnimations().length)).toBe(0);
    await expect(line).toHaveCSS('height', '2px');
    await checkInsets([0, 0, 0, 0]);

    await click('Both insets');
    await checkInsets([12, 20, 0, 0]);
    await click('Start inset');
    await checkInsets([12, 0, 0, 0]);
    await click('RTL');
    await checkInsets([0, 12, 0, 0]);
    await click('End inset');
    await checkInsets([20, 0, 0, 0]);
    await click('Vertical');
    await expect(divider).toHaveAttribute('aria-orientation', 'vertical');
    await expect(divider).toHaveClass(/md-divider--vertical/);
    await expect(divider).toHaveClass(/example-divider/);
    await expect(line).toHaveCSS('width', '2px');
    await checkInsets([0, 0, 0, 20]);
    await click('RTL');
    await checkInsets([0, 0, 0, 20]);
    await click('End inset');
    await checkInsets([0, 0, 12, 0]);
    await click('Start inset');
    await checkInsets([0, 0, 12, 20]);
    await click('Both insets');
    await checkInsets([0, 0, 0, 0]);
    await click('Vertical');
    await expect(divider).toHaveAttribute('aria-orientation', 'horizontal');
    await expect(line).toHaveCSS('height', '2px');

    const host = shell.locator('awc-divider');
    await click('Change metadata');
    await expect(divider).toHaveClass(/alternate-divider/);
    await expect(divider).not.toHaveClass(/example-divider/);
    await expect(divider).toHaveClass(/md-divider/);
    await expect(divider).not.toHaveAttribute('title');
    await click('Decorative');
    await expect(divider).toHaveCount(0);
    await expect(host.locator('[part="divider"]')).toBeVisible();
    await click('Decorative');
    await expect(divider).toBeVisible();

    await click('Hide separator');
    await expect(host).toHaveAttribute('hidden', '');
    await expect(host).toBeHidden();
    await expect(divider).toHaveCount(0);
    await click('Hide separator');
    await expect(host).not.toHaveAttribute('hidden');
    await expect(divider).toBeVisible();
    expect(await divider.evaluate((element, before) => element === before, original)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await original.dispose();
  } finally {
    await context.close();
  }
});

scenario('Experimental MdDivider recovers after the Core module fails to load', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const entry = url => /\/core\/components\/awc-divider(?:\.[^/.]+)?\.js$/.test(url.pathname);
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto('/md-divider-experimental', { waitUntil: 'domcontentloaded' });
    const notice = page.locator('awc-shell').getByRole('alert');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('separator')).toHaveCount(0);

    await page.unroute(entry);
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByRole('separator')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(page.getByRole('separator')).toHaveAttribute('data-awc-motion-ready', '');
    await expect(notice).toHaveCount(0);
  } finally {
    await context.close();
  }
});

scenario('Experimental MdDivider first appears with the requested vertical inset while loading Core', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const requested = Promise.withResolvers();
  const release = Promise.withResolvers();
  try {
    await page.route(url => /\/core\/components\/awc-divider(?:\.[^/.]+)?\.js$/.test(url.pathname), async route => {
      requested.resolve();
      await release.promise;
      await route.continue();
    });
    await page.goto('/md-divider-experimental', { waitUntil: 'domcontentloaded' });
    await requested.promise;
    const vertical = page.getByRole('button', { name: 'Vertical' });
    const inset = page.getByRole('button', { name: 'Both insets' });
    await vertical.click();
    await inset.click();
    await expect(vertical).toHaveAttribute('aria-pressed', 'true');
    await expect(inset).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('separator')).toHaveCount(0);
    await page.evaluate(() => {
      window.firstVisibleDivider = null;
      const sample = () => {
        const host = document.querySelector('awc-divider');
        const line = host?.shadowRoot?.querySelector('[part="divider"]');
        if (!line || getComputedStyle(host).visibility !== 'visible') {
          requestAnimationFrame(sample);
          return;
        }
        const style = getComputedStyle(line);
        window.firstVisibleDivider = {
          orientation: host.getAttribute('aria-orientation'),
          width: style.width,
          start: style.marginBlockStart,
          end: style.marginBlockEnd,
          animations: line.getAnimations().length,
        };
      };
      requestAnimationFrame(sample);
    });
    release.resolve();
    await expect.poll(() => page.evaluate(() => window.firstVisibleDivider)).toEqual({
      orientation: 'vertical', width: '2px', start: '12px', end: '20px', animations: 0,
    });
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

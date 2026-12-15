import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-skeleton-experimental';
const shellSelector = 'awc-shell[data-awc-kind="awc-skeleton"]';
const entry = url => /\/core\/components\/awc-skeleton(?:\.[^/.]+)?\.js$/.test(url.pathname);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const press = (page, name) => button(page, name).click();

scenario('Experimental MdSkeleton updates all variants, sizes and density in place', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const shell = page.locator(shellSelector);
    const host = shell.locator('awc-skeleton');
    const lines = host.locator('[part~="line"]');
    const shape = host.locator('[part="shape"]');
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(lines).toHaveCount(3);
    await expect(lines.first()).toHaveCSS('width', '220px');
    await expect(lines.first()).toHaveCSS('height', '14px');
    await expect(host.locator('[part~="line-last"]')).toHaveCSS('width', '132px');
    const original = await host.elementHandle();
    await press(page, 'More lines');
    await expect(lines).toHaveCount(4);
    await expect(host.locator('[part~="line-last"]')).toHaveCount(1);

    await press(page, 'Rectangular');
    await expect(shape).toHaveCSS('width', '160px');
    await expect(shape).toHaveCSS('height', '64px');
    await press(page, 'Full width');
    const fullWidth = await page.locator('.skeleton-frame').evaluate(element => getComputedStyle(element).width);
    await expect(shape).toHaveCSS('width', fullWidth);
    await press(page, 'Full height');
    await expect(shape).toHaveCSS('height', '126px');
    await press(page, 'Full width');
    await press(page, 'Full height');
    await expect(shape).toHaveCSS('width', '160px');
    await expect(shape).toHaveCSS('height', '64px');

    await press(page, 'Rounded');
    await expect(shape).toHaveCSS('border-top-left-radius', '12px');
    await press(page, 'Circular');
    await expect(shape).toHaveCSS('border-top-left-radius', '50%');
    await expect(shape).toHaveCSS('width', '40px');
    await expect(shape).toHaveCSS('height', '40px');
    await press(page, 'Full width');
    await expect(shape).toHaveCSS('width', fullWidth);
    await expect(shape).toHaveCSS('height', fullWidth);
    await press(page, 'Full height');
    await expect(shape).toHaveCSS('width', '126px');
    await expect(shape).toHaveCSS('height', '126px');
    await press(page, 'Full width');
    await expect(shape).toHaveCSS('width', '126px');
    await expect(shape).toHaveCSS('height', '126px');
    await press(page, 'Full height');
    await press(page, 'Compact');
    await expect(shape).toHaveCSS('width', '28px');
    await expect(shape).toHaveCSS('height', '28px');
    await press(page, 'Compact');
    await expect(shape).toHaveCSS('width', '40px');

    expect(await host.evaluate((element, previous) => element === previous, original)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await original.dispose();
  } finally { await page.close(); }
});

scenario('Experimental MdSkeleton toggles announcements and replaces the loading shell with content', engines, async ({ browser }) => {
  const page = await browser.newPage();
  try {
    await page.goto(path);
    const shell = page.locator(shellSelector);
    const host = shell.locator('awc-skeleton');
    const loading = page.getByRole('status', { name: 'Loading article' });
    await expect(loading).toBeVisible();
    await expect(host).toHaveAttribute('aria-live', 'polite');
    await expect(host).toHaveAttribute('aria-busy', 'true');
    const original = await host.elementHandle();
    await press(page, 'Announce');
    await expect(host).toHaveAttribute('aria-hidden', 'true');
    await expect(host).not.toHaveAttribute('role');
    await expect(host).not.toHaveAttribute('aria-live');
    await expect(host).not.toHaveAttribute('aria-busy');
    await expect(host).not.toHaveAttribute('aria-label');
    await expect(loading).toHaveCount(0);
    await expect(host.locator('[part~="line"]').first()).toBeVisible();
    await press(page, 'Announce');
    await expect(loading).toBeVisible();
    await press(page, 'Announce');
    await expect(host).toHaveAttribute('aria-hidden', 'true');
    await press(page, 'Change label');
    await expect(button(page, 'Change label')).toHaveAttribute('aria-pressed', 'true');
    await expect(host).not.toHaveAttribute('aria-label');
    await press(page, 'Announce');
    const refreshed = page.getByRole('status', { name: 'Refreshing article' });
    await expect(refreshed).toBeVisible();
    expect(await host.evaluate((element, previous) => element === previous, original)).toBe(true);

    await press(page, 'Loading');
    await expect(page.getByRole('heading', { name: 'Article ready' })).toBeVisible();
    await expect(shell).toHaveCount(0);
    expect(await original.evaluate(element => element.isConnected)).toBe(false);
    await original.dispose();
    await press(page, 'Loading');
    await expect(refreshed).toBeVisible();
    await expect(shell).toHaveCount(1);
  } finally { await page.close(); }
});

scenario('Experimental MdSkeleton keeps loading motion distinct from host entrance and respects reduced motion', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await page.goto(path);
    const host = page.locator(shellSelector).locator('awc-skeleton');
    const line = host.locator('[part~="line"]').first();
    const shimmer = () => line.evaluate(element => getComputedStyle(element, '::after').animationName);
    await expect(line).toHaveCSS('animation-name', 'md-skeleton-pulse');
    await expect(line).toHaveCSS('animation-iteration-count', 'infinite');
    await expect(host).toHaveCSS('animation-name', 'none');
    await press(page, 'Wave');
    await expect.poll(shimmer).toBe('md-skeleton-wave');
    await expect(host).toHaveCSS('animation-name', 'none');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(host).toHaveClass(/md-skeleton--anim-none/);
    await expect.poll(shimmer).toBe('none');
    await expect(line).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(shimmer).toBe('md-skeleton-wave');
    await press(page, 'Static');
    await expect(line).toHaveCSS('animation-name', 'none');
    await expect.poll(shimmer).toBe('none');
  } finally { await page.close(); }
});

scenario('Experimental MdSkeleton paints the current decorative shape at full opacity on the first frame', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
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
    await press(page, 'Rounded');
    await press(page, 'Announce');
    await press(page, 'Wave');
    await expect(button(page, 'Rounded')).toHaveAttribute('aria-pressed', 'true');
    await expect(button(page, 'Announce')).toHaveAttribute('aria-pressed', 'false');
    await expect(button(page, 'Wave')).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => {
      const sample = () => {
        const host = document.querySelector('awc-skeleton');
        const hostStyle = host && getComputedStyle(host);
        if (!hostStyle || hostStyle.visibility !== 'visible' || !host.getBoundingClientRect().width) {
          requestAnimationFrame(sample);
          return;
        }
        const shape = host.shadowRoot?.querySelector('[part="shape"]');
        const geometry = shape?.getBoundingClientRect();
        const shapeStyle = shape && getComputedStyle(shape);
        const canvas = document.createElement('canvas').getContext('2d');
        canvas.fillStyle = shapeStyle?.backgroundColor ?? 'transparent';
        canvas.fillRect(0, 0, 1, 1);
        const alpha = canvas.getImageData(0, 0, 1, 1).data[3];
        window.firstSkeletonFrame = {
          width: geometry?.width, height: geometry?.height,
          opacity: hostStyle.opacity,
          painted: shapeStyle?.visibility === 'visible' && Number(shapeStyle.opacity) > 0 && alpha > 0,
          entrance: hostStyle.animationName,
          wave: shape && getComputedStyle(shape, '::after').animationName,
          decorative: host.getAttribute('aria-hidden'),
        };
      };
      requestAnimationFrame(sample);
    });
    release.resolve();
    await expect.poll(() => page.evaluate(() => window.firstSkeletonFrame)).toEqual({
      width: 160, height: 64, opacity: '1', painted: true, entrance: 'none', wave: 'md-skeleton-wave', decorative: 'true',
    });
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
});

scenario('Packaged Core refreshes reduced motion when the same skeleton reconnects', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    await expect(page.locator(shellSelector)).toHaveAttribute('data-awc-ready', /\battached\b/);
    const probe = await page.evaluateHandle(() => {
      const host = document.createElement('awc-skeleton');
      host.animation = 'wave';
      host.announce = false;
      document.body.append(host);
      return host;
    });
    try {
      await expect.poll(() => probe.evaluate(host => host.classList.contains('md-skeleton--anim-none'))).toBe(true);
      await expect.poll(() => probe.evaluate(host => host.hasAttribute('data-awc-motion-ready'))).toBe(true);
      // Old SSR markup can retain the server's animation class on adoption.
      await probe.evaluate(host => host.classList.add('md-skeleton--anim-wave'));
      expect(await probe.evaluate(host => {
        const line = host.shadowRoot.querySelector('[part~="line"]');
        const style = getComputedStyle(host);
        return [style.opacity, style.animationName, getComputedStyle(line, '::after').animationName];
      })).toEqual(['1', 'none', 'none']);
      await probe.evaluate(host => host.classList.remove('md-skeleton--anim-wave'));
      await probe.evaluate(host => host.remove());
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect.poll(() => page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(false);
      await probe.evaluate(host => document.body.append(host));
      await expect.poll(() => probe.evaluate(host => {
        const line = host.shadowRoot.querySelector('[part~="line"]');
        return getComputedStyle(line, '::after').animationName;
      })).toBe('md-skeleton-wave');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(() => probe.evaluate(host => host.classList.contains('md-skeleton--anim-none'))).toBe(true);
    } finally {
      await probe.evaluate(host => host.remove());
      await probe.dispose();
    }
  } finally { await page.close(); }
});

scenario('Experimental MdSkeleton retries a failed module load', engines, async ({ browser }) => {
  const page = await browser.newPage();
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const shell = page.locator(shellSelector);
    const notice = shell.getByRole('alert');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await page.unroute(entry);
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
    await expect(shell.getByRole('status', { name: 'Loading article' })).toBeVisible();
    await expect(shell.locator('[part~="line"]')).toHaveCount(3);
    await expect(notice).toHaveCount(0);
  } finally { await page.close(); }
});

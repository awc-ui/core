import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-progress-indicator-experimental';
const entry = url => /\/core\/components\/awc-progress-indicator(?:\.[^/.]+)?\.js$/.test(url.pathname);
const shellSelector = 'awc-shell[data-awc-kind="awc-progress-indicator"]';

scenario('Experimental MdProgressIndicator updates the range, variant and indeterminate state', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const shell = page.locator(shellSelector);
    const host = shell.locator('awc-progress-indicator');
    const press = name => page.getByRole('button', { name, exact: true }).click();

    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(page.getByRole('progressbar', { name: 'File transfer' })).toBeVisible();
    await expect(host).toHaveAttribute('aria-valuemin', '0');
    await expect(host).toHaveAttribute('aria-valuemax', '200');
    await expect(host).toHaveAttribute('aria-valuenow', '50');
    const original = await host.elementHandle();

    await press('Advance');
    await expect(host).toHaveAttribute('aria-valuenow', '75');
    await press('Circular');
    const ring = host.locator('svg.md-progress-indicator__circular');
    await expect(ring).toHaveCSS('width', '34px');
    await press('Compact');
    await expect(ring).toHaveCSS('width', '28px');
    await expect(ring).toHaveAttribute('viewBox', '0 0 28 28');
    await press('Compact');
    await expect(ring).toHaveAttribute('viewBox', '0 0 34 34');
    await expect(ring).toHaveCSS('width', '34px');
    await press('Indeterminate');
    await expect(page.getByRole('progressbar', { name: 'Preparing transfer' })).toBeVisible();
    await expect(host).not.toHaveAttribute('aria-valuenow');
    await expect(host).toHaveClass(/md-progress-indicator--four-color/);
    const arc = host.locator('[part="active-indicator"]');
    await expect(arc).toHaveCSS('animation-name', 'md-circular-dash, md-four-color');
    await expect(arc).toHaveCSS('animation-duration', '3s, 16s');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(arc).toHaveCSS('animation-duration', '1.333s, 5.332s');
    await press('Advance');
    await expect(page.getByTestId('progress-value')).toHaveText('100 / 200');
    await expect(host).not.toHaveAttribute('aria-valuenow');
    await press('Indeterminate');
    await expect(host).toHaveAttribute('aria-valuenow', '100');
    await press('Wave');
    await expect(host).toHaveClass(/md-progress-indicator--wave/);
    await press('Circular');
    await expect.poll(() => host.evaluate(element => element.style.getPropertyValue('--_wave-duration'))).toBe('1000ms');
    await press('Faster wave');
    await expect.poll(() => host.evaluate(element => element.style.getPropertyValue('--_wave-duration'))).toBe('400ms');
    expect(await host.evaluate((element, previous) => element === previous, original)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await original.dispose();
  } finally {
    await page.close();
  }
});

scenario('Experimental MdProgressIndicator delivers each Core completion and resets the indicator', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await page.goto(path);
    const host = page.locator(shellSelector).locator('awc-progress-indicator');
    const indicator = page.getByRole('progressbar', { name: 'File transfer' });
    const completions = page.getByTestId('progress-completions');
    const press = name => page.getByRole('button', { name, exact: true }).click();

    await expect(indicator).toBeVisible();
    for (const count of [1, 2]) {
      const previous = await host.elementHandle();
      await press('Complete transfer');
      await expect(completions).toHaveText(`Completions: ${count}`);
      await expect(host).toHaveCSS('visibility', 'hidden');
      await press('Reset');
      await expect(indicator).toBeVisible();
      await expect(host).toHaveAttribute('aria-valuenow', '50');
      await expect(completions).toHaveText(`Completions: ${count}`);
      expect(await previous.evaluate(element => element.isConnected)).toBe(false);
      await previous.dispose();
    }
  } finally {
    await page.close();
  }
});

scenario('Experimental MdProgressIndicator completes a wavy transfer with reduced motion', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const host = page.locator(shellSelector).locator('awc-progress-indicator');
    await expect(page.getByRole('progressbar', { name: 'File transfer' })).toBeVisible();
    await page.getByRole('button', { name: 'Wave', exact: true }).click();
    await expect(host).toHaveClass(/md-progress-indicator--wave/);
    await page.getByRole('button', { name: 'Complete transfer' }).click();
    await expect(page.getByTestId('progress-completions')).toHaveText('Completions: 1');
    await expect(host).toHaveCSS('visibility', 'hidden');
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByRole('progressbar', { name: 'File transfer' })).toHaveAttribute('aria-valuenow', '50');
    await expect(page.getByTestId('progress-completions')).toHaveText('Completions: 1');
  } finally {
    await page.close();
  }
});

scenario('Experimental MdProgressIndicator completes a circular transfer when the total arrives', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const host = page.locator(shellSelector).locator('awc-progress-indicator');
    await expect(page.getByRole('progressbar', { name: 'File transfer' })).toBeVisible();
    await page.getByRole('button', { name: 'Circular' }).click();
    await page.getByRole('button', { name: 'Indeterminate' }).click();
    await expect(page.getByRole('progressbar', { name: 'Preparing transfer' })).toBeVisible();
    await expect(host).not.toHaveAttribute('aria-valuenow');
    await page.getByRole('button', { name: 'Complete transfer' }).click();
    await expect(page.getByTestId('progress-completions')).toHaveText('Completions: 1');
    await expect(page.getByRole('progressbar', { name: 'File transfer' })).toBeVisible();
    await expect(host).toHaveAttribute('aria-valuenow', '200');
    await expect(host.locator('[part="track"]')).toHaveCSS('opacity', '1');
    await expect(host.locator('[part="active-indicator"]')).toHaveCSS('opacity', '0');
  } finally {
    await page.close();
  }
});

scenario('Experimental MdProgressIndicator restores the empty circular track after reaching 100%', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const indicator = page.getByRole('progressbar', { name: 'File transfer' });
    await expect(indicator).toBeVisible();
    await page.getByRole('button', { name: 'Circular' }).click();
    const advance = page.getByRole('button', { name: 'Advance' });
    for (let value = 75; value <= 200; value += 25) {
      await advance.click();
      await expect(indicator).toHaveAttribute('aria-valuenow', String(value));
    }
    const track = indicator.locator('[part="track"]');
    await expect(track).toHaveCSS('opacity', '0');
    await page.getByRole('button', { name: 'Complete transfer' }).click();
    await expect(page.getByTestId('progress-completions')).toHaveText('Completions: 1');
    await expect(track).toHaveCSS('opacity', '1');
    await expect(track).not.toHaveAttribute('stroke-dasharray');
    await expect(indicator.locator('[part="active-indicator"]')).toHaveCSS('opacity', '0');
  } finally {
    await page.close();
  }
});

for (const variant of ['linear', 'circular']) {
  scenario(`Experimental MdProgressIndicator paints the newest fraction on its first visible ${variant} frame`, engines, async ({ browser }) => {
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
      if (variant === 'circular') {
        const circular = page.getByRole('button', { name: 'Circular' });
        await circular.click();
        await expect(circular).toHaveAttribute('aria-pressed', 'true');
      }
      await page.getByRole('button', { name: 'Advance' }).click();
      await page.getByRole('button', { name: 'Advance' }).click();
      await expect(page.getByTestId('progress-value')).toHaveText('100 / 200');
      await expect(page.getByRole('progressbar')).toHaveCount(0);
      await page.evaluate(variant => {
        const sample = () => {
          const host = document.querySelector('awc-progress-indicator');
          const fill = host?.shadowRoot?.querySelector('[part="active-indicator"]');
          const track = host?.shadowRoot?.querySelector(variant === 'circular' ? 'svg' : '.md-progress-indicator__linear');
          if (!fill || !track || getComputedStyle(fill).visibility !== 'visible' || !track.getBoundingClientRect().width) {
            requestAnimationFrame(sample);
            return;
          }
          window.firstProgressFrame = {
            value: host.getAttribute('aria-valuenow'),
            max: host.getAttribute('aria-valuemax'),
            percent: variant === 'circular'
              ? Math.round(Number(fill.getAttribute('stroke-dasharray')?.split(' ')[0]) * 100)
              : Math.round(fill.getBoundingClientRect().width / track.getBoundingClientRect().width * 100),
            transitioning: fill.getAnimations().some(animation => animation instanceof CSSTransition),
          };
        };
        requestAnimationFrame(sample);
      }, variant);
      release.resolve();
      await expect.poll(() => page.evaluate(() => window.firstProgressFrame)).toEqual({
        value: '100', max: '200', percent: 50, transitioning: false,
      });
    } finally {
      release.resolve();
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await page.close();
    }
  });
}

scenario('Experimental MdProgressIndicator retries a failed module load', engines, async ({ browser }) => {
  const page = await browser.newPage();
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
    await expect(shell.getByRole('progressbar', { name: 'File transfer' })).toHaveAttribute('aria-valuenow', '50');
    await expect(notice).toHaveCount(0);
  } finally {
    await page.close();
  }
});

import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-meter-experimental';
const entry = url => /\/core\/components\/awc-meter(?:\.[^/.]+)?\.js$/.test(url.pathname);
const shellSelector = 'awc-shell[data-awc-kind="awc-meter"]';
const part = name => `[part="${name}"]`;
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();

scenario('Experimental MdMeter exposes a named clamped range and the matching visible value', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const shell = page.locator(shellSelector);
    const meter = page.getByRole('meter', { name: 'Storage used' });
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(meter).toBeVisible();
    await expect(meter).toHaveAttribute('aria-valuemin', '20');
    await expect(meter).toHaveAttribute('aria-valuemax', '120');
    await expect(meter).toHaveAttribute('aria-valuenow', '45');
    await expect(meter).toHaveAttribute('aria-valuetext', '25%');
    await expect(meter.locator(part('label'))).toHaveText('Storage used');
    await expect(meter.locator(part('value'))).toHaveText('25%');

    await press(page, 'Set to 95');
    await expect(meter).toHaveAttribute('aria-valuenow', '95');
    await expect(meter.locator(part('value'))).toHaveText('75%');
    await press(page, 'Exceed maximum');
    await expect(meter).toHaveAttribute('aria-valuenow', '120');
    await expect(meter).toHaveAttribute('aria-valuetext', '100%');
    await press(page, 'Invert range');
    await expect(meter).toHaveAttribute('aria-valuemax', '20');
    await expect(meter).toHaveAttribute('aria-valuenow', '20');
    await expect(meter).toHaveAttribute('aria-valuetext', '0%');
    await press(page, 'Invert range');
    await expect(meter).toHaveAttribute('aria-valuenow', '120');
    await expect(meter.locator(part('value'))).toHaveText('100%');

    await press(page, 'Clear label');
    await expect(page.getByRole('meter', { name: 'Meter', exact: true })).toBeVisible();
  } finally {
    await page.close();
  }
});

scenario('Experimental MdMeter changes ring geometry, density and theme color on the same host', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const host = page.getByRole('meter', { name: 'Storage used' });
    await expect(host).toBeVisible();
    const original = await host.elementHandle();
    const track = host.locator(part('track'));
    await expect(track).toHaveCSS('height', '4px');
    await press(page, 'Thick track');
    await expect(track).toHaveCSS('height', '8px');
    await press(page, 'Compact');
    await expect(track).toHaveCSS('height', '6px');
    await press(page, 'Compact');
    await expect(track).toHaveCSS('height', '8px');
    await press(page, 'Thick track');
    await expect(track).toHaveCSS('height', '4px');

    const defaultColor = await host.locator(part('indicator')).evaluate(element => getComputedStyle(element).backgroundColor);
    await press(page, 'Brand color');
    await expect(host.locator(part('indicator'))).toHaveCSS('background-color', 'rgb(51, 102, 85)');
    await expect(track).toHaveCSS('background-color', 'rgb(211, 238, 227)');
    await press(page, 'Circular');
    const ring = host.locator('svg');
    await expect(ring).toHaveCSS('width', '72px');
    await expect(ring).toHaveAttribute('viewBox', '0 0 72 72');
    await expect(host.locator(part('indicator'))).toHaveCSS('stroke', 'rgb(51, 102, 85)');
    await expect(host.locator(part('indicator'))).toHaveCSS('transition-property', 'none');
    await expect(host.locator(part('indicator'))).toHaveAttribute('stroke-dashoffset', '0.75');
    await expect(host.locator(part('value'))).toHaveText('25%');
    await press(page, 'Compact');
    await expect(ring).toHaveCSS('width', '64px');
    await press(page, 'Compact');
    await expect(ring).toHaveCSS('width', '72px');
    await press(page, 'Brand color');
    await expect(host.locator(part('indicator'))).toHaveCSS('stroke', defaultColor);
    expect(await host.evaluate((element, previous) => element === previous, original)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await original.dispose();
  } finally {
    await page.close();
  }
});

scenario('Experimental MdMeter uses locale-aware formatting and restores it after explicit value text', engines, async ({ browser }) => {
  const page = await browser.newPage();
  try {
    await page.goto(`${path}?max=120.125`);
    const meter = page.getByRole('meter', { name: 'Storage used' });
    const check = async text => {
      await expect(meter).toHaveAttribute('aria-valuetext', text);
      await expect.poll(() => meter.locator(part('value')).textContent()).toBe(text);
    };
    await check('25%');
    await press(page, 'German format');
    const percentage = fraction => page.evaluate(fraction => new Intl.NumberFormat('de-DE', { style: 'percent' }).format(fraction), fraction);
    await check(await percentage(0.25));

    await press(page, 'Exceed maximum');
    await check(await percentage(1));
    await expect(meter).toHaveAttribute('aria-valuenow', '120.125');
    await press(page, 'Gigabytes');
    const units = await page.evaluate(() => new Intl.NumberFormat('de-DE', {
      style: 'unit', unit: 'gigabyte', minimumFractionDigits: 1, maximumFractionDigits: 1,
    }).format(120.125));
    await check(units);
    await press(page, 'Custom reading');
    await check('Storage nearly full');
    await press(page, 'Custom reading');
    await check(units);
    await press(page, 'Gigabytes');
    await check(await percentage(1));
  } finally {
    await page.close();
  }
});

for (const variant of ['linear', 'circular']) {
  scenario(`Experimental MdMeter shows current geometry on its first visible ${variant} frame`, engines, async ({ browser }) => {
    const page = await browser.newPage({ reducedMotion: 'no-preference' });
    const requested = Promise.withResolvers();
    const release = Promise.withResolvers();
    try {
      await page.route(entry, async route => {
        requested.resolve();
        await release.promise;
        await route.continue();
      });
      const initiallyFormatted = variant === 'circular';
      await page.goto(`${path}?units=${initiallyFormatted}`, { waitUntil: 'domcontentloaded' });
      await requested.promise;
      if (variant === 'circular') {
        await press(page, 'Circular');
        await expect(page.getByRole('button', { name: 'Circular' })).toHaveAttribute('aria-pressed', 'true');
      }
      const units = page.getByRole('button', { name: 'Gigabytes' });
      await expect(units).toHaveAttribute('aria-pressed', String(initiallyFormatted));
      await units.click();
      await expect(units).toHaveAttribute('aria-pressed', String(!initiallyFormatted));
      await press(page, 'Set to 95');
      await expect(page.getByTestId('meter-value')).toHaveText('95');
      await expect(page.getByRole('meter')).toHaveCount(0);

      const reading = initiallyFormatted ? '75%' : await page.evaluate(() => new Intl.NumberFormat('en-US', {
        style: 'unit', unit: 'gigabyte', minimumFractionDigits: 1, maximumFractionDigits: 1,
      }).format(95));
      await page.evaluate(observeFirstMeterFrame, variant);
      release.resolve();
      await expect.poll(() => page.evaluate(() => window.firstMeterFrame)).toEqual({
        value: '95', shown: reading, percent: 75, painted: true, transitioning: false,
      });
      await expect(page.getByRole('meter')).toHaveAttribute('aria-valuetext', reading);
    } finally {
      release.resolve();
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await page.close();
    }
  });
}

scenario('Experimental MdMeter recovers after the Core module fails to load', engines, async ({ browser }) => {
  const page = await browser.newPage();
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.addInitScript(observeFirstMeterFrame, 'linear');
    await page.goto(`${path}?reading=95`, { waitUntil: 'domcontentloaded' });
    const shell = page.locator(shellSelector);
    const notice = shell.getByRole('alert');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('meter')).toHaveCount(0);
    await page.unroute(entry);
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
    await expect(shell.getByRole('meter', { name: 'Storage used' })).toHaveAttribute('aria-valuetext', '75%');
    await expect.poll(() => page.evaluate(() => window.firstMeterFrame)).toEqual({
      value: '95', shown: '75%', percent: 75, painted: true, transitioning: false,
    });
    await expect(notice).toHaveCount(0);
  } finally {
    await page.close();
  }
});

function observeFirstMeterFrame(variant) {
  const sample = () => {
    const host = document.querySelector('awc-meter');
    const track = host?.shadowRoot?.querySelector('[part="track"]');
    const trackWidth = track?.getBoundingClientRect().width;
    if (!trackWidth || getComputedStyle(track).visibility !== 'visible') {
      requestAnimationFrame(sample);
      return;
    }
    const fill = host.shadowRoot.querySelector('[part="indicator"]');
    const style = fill && getComputedStyle(fill);
    const color = variant === 'circular' ? style?.stroke : style?.backgroundColor;
    const painted = Boolean(style && style.visibility === 'visible' && Number(style.opacity) > 0 &&
      color && !['transparent', 'rgba(0, 0, 0, 0)', 'none'].includes(color));
    window.firstMeterFrame = {
      value: host.getAttribute('aria-valuenow'),
      shown: host.shadowRoot.querySelector('[part="value"]')?.textContent,
      percent: !fill ? null : variant === 'circular'
        ? Math.round((1 - parseFloat(style.strokeDashoffset)) * 100)
        : Math.round(fill.getBoundingClientRect().width / trackWidth * 100),
      painted,
      transitioning: Boolean(fill?.getAnimations().length),
    };
  };
  requestAnimationFrame(sample);
}

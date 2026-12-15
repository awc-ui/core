import { test, expect } from '@playwright/test';
import { allEngineOptions } from './scenario.mjs';

const path = '/md-navigation-bar-experimental';
const shell = page => page.locator('awc-shell[data-awc-kind=awc-navigation-bar]');
const bar = page => page.getByRole('navigation', { name: 'Preview destinations' });
const link = (page, name) => bar(page).getByRole('link', { name, exact: true });

async function ready(page) {
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(bar(page).locator(':scope > awc-navigation-tab')).toHaveCount(7);
}

test('matches current routes exactly and preserves native modifiers and router history', allEngineOptions, async ({ page }) => {
  const html = await page.request.get(path);
  expect(await html.text()).not.toMatch(/<md-navigation-(?:bar|tab)\b/i);
  await page.goto(path);
  await ready(page);
  await expect(link(page, 'Overview')).toHaveAttribute('aria-current', 'page');
  await page.evaluate(() => {
    window.navigationDocument = 'original';
    window.nativeTabActivations = 0;
    document.addEventListener('mdTabClick', () => window.nativeTabActivations++, true);
  });

  const modified = await link(page, 'Orders').evaluate(anchor => [
    ['click', { ctrlKey: true }], ['click', { metaKey: true }],
    ['click', { shiftKey: true }], ['click', { altKey: true }], ['auxclick', { button: 1 }],
  ].map(([type, modifiers]) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...modifiers });
    let intercepted;
    window.addEventListener(type, delivered => {
      if (delivered !== event) return;
      intercepted = delivered.defaultPrevented;
      delivered.preventDefault(); // Keep the synthetic default inside this test.
    }, { once: true });
    anchor.dispatchEvent(event);
    return intercepted;
  }));
  expect(modified).toEqual([false, false, false, false, false]);
  await expect(page.getByTestId('activations')).toHaveText('0');
  await expect(link(page, 'Overview')).toHaveAttribute('aria-current', 'page');

  await link(page, 'Overview').focus();
  await page.keyboard.press('ArrowRight');
  await expect(link(page, 'Orders')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(link(page, 'Coming soon')).toBeFocused();
  await expect(link(page, 'Overview')).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(path + '/orders$'));
  await expect(link(page, 'Orders')).toHaveAttribute('aria-current', 'page');
  expect(await page.evaluate(() => window.navigationDocument)).toBe('original');
  expect(await page.evaluate(() => window.nativeTabActivations)).toBe(1);

  await page.getByRole('button', { name: 'Programmatically open recent orders' }).click();
  await expect(link(page, 'Recent orders')).toHaveAttribute('aria-current', 'page');
  await expect(link(page, 'Orders')).not.toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Open unmatched route' }).click();
  await expect(page).toHaveURL(new RegExp(path + '/history$'));
  await expect(bar(page).locator('[aria-current=page]')).toHaveCount(0);
  await page.goBack();
  await expect(link(page, 'Recent orders')).toHaveAttribute('aria-current', 'page');
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(path + '/history$'));
  await expect(bar(page).locator('[aria-current=page]')).toHaveCount(0);
  expect(await page.evaluate(() => window.nativeTabActivations)).toBe(1);
  expect(await page.evaluate(() => window.navigationDocument)).toBe('original');
});

test('retains keyed direct nodes on reorder, wraps at narrow width, and honors native target and opt-out', allEngineOptions, async ({ page }) => {
  await page.setViewportSize({ width: 238, height: 900 });
  await page.goto(path + '/orders');
  await ready(page);
  const items = bar(page).locator(':scope > awc-navigation-tab');
  const orders = bar(page).locator('#nav-orders');
  await expect(link(page, 'Orders')).toHaveAttribute('aria-current', 'page');
  await orders.evaluate(node => { window.retainedOrder = node; });

  const layout = await bar(page).evaluate(host => {
    const edges = Array.from(host.children, child => child.getBoundingClientRect());
    const frame = host.getBoundingClientRect();
    return {
      rows: new Set(edges.map(edge => Math.round(edge.top))).size,
      fits: edges.every(edge => edge.left >= frame.left - 1 && edge.right <= frame.right + 1),
    };
  });
  expect(layout.rows).toBeGreaterThan(1);
  expect(layout.fits).toBe(true);

  await link(page, 'Open report in a new tab').focus();
  await page.keyboard.press('ArrowRight');
  await expect(link(page, 'Overview')).toBeFocused();
  await expect(link(page, 'Orders')).toHaveAttribute('aria-current', 'page');
  await link(page, 'Orders').focus();
  await page.getByRole('button', { name: 'Reverse destinations' }).evaluate(button => button.click());
  await expect(items.first()).toHaveAttribute('id', 'nav-window');
  expect(await orders.evaluate(node => window.retainedOrder === node)).toBe(true);
  await expect(link(page, 'Orders')).toBeFocused();
  await expect(link(page, 'Orders')).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Toggle Orders' }).click();
  await expect(orders).toHaveCount(0);
  await expect(bar(page).locator('[aria-current=page]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle Orders' }).click();
  await expect(link(page, 'Orders')).toHaveAttribute('aria-current', 'page');
  expect(await orders.evaluate(node => window.retainedOrder !== node)).toBe(true);

  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    link(page, 'Open report in a new tab').click(),
  ]);
  await expect(popup).toHaveURL(new RegExp(path + '/report$'));
  expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  await popup.close();
  await expect(page).toHaveURL(new RegExp(path + '/orders$'));
  await expect(page.getByTestId('activations')).toHaveText('1');

  await page.evaluate(() => { window.navigationDocument = 'old'; });
  await link(page, 'Native profile').click();
  await expect(page).toHaveURL(new RegExp(path + '/profile$'));
  expect(await page.evaluate(() => window.navigationDocument)).toBeUndefined();
  await expect(link(page, 'Native profile')).toHaveAttribute('aria-current', 'page');
});

for (const activation of ['pointer', 'keyboard']) {
  test(`keeps the original route current after a ${activation} activation opens a new tab`, allEngineOptions, async ({ page }) => {
    await page.goto(path + '/orders');
    await ready(page);
    const orders = link(page, 'Orders');
    const report = link(page, 'Open report in a new tab');
    await expect(orders).toHaveAttribute('aria-current', 'page');
    let popups = 0;
    page.on('popup', () => popups++);
    await bar(page).evaluate(host => {
      window.backgroundTabActivations = 0;
      host.addEventListener('mdTabClick', () => window.backgroundTabActivations++, true);
    });

    for (const count of [1, 2]) {
      const [popup] = await Promise.all([
        page.waitForEvent('popup'),
        activation === 'pointer' ? report.click() : report.press('Enter'),
      ]);
      await expect(popup).toHaveURL(new RegExp(path + '/report$'));
      await expect(page).toHaveURL(new RegExp(path + '/orders$'));
      await expect(orders).toHaveAttribute('aria-current', 'page');
      await expect(report).not.toHaveAttribute('aria-current', 'page');
      await expect(bar(page).locator('[aria-current=page]')).toHaveCount(1);
      await popup.close();
      await expect(page.getByTestId('activations')).toHaveText(String(count));
      await expect(page.getByTestId('changes')).toHaveText('0');
      expect(popups).toBe(count);
      expect(await page.evaluate(() => window.backgroundTabActivations)).toBe(count);
    }
  });
}

test('removing the focused destination repairs focus without stealing focus moved elsewhere', allEngineOptions, async ({ page }) => {
  await page.goto(path + '/orders');
  await ready(page);
  const toggle = page.getByRole('button', { name: 'Toggle Orders' });
  const external = page.getByRole('button', { name: 'Open unmatched route' });
  const orders = link(page, 'Orders');
  await orders.focus();
  await toggle.evaluate(element => element.click());
  await expect(orders).toHaveCount(0);
  // The hard-disabled sibling is skipped. Core keeps soft-disabled links arrow-focusable.
  await expect(link(page, 'Coming soon')).toBeFocused();
  await expect(bar(page).locator('[aria-current=page]')).toHaveCount(0);

  await toggle.evaluate(element => element.click());
  await expect(orders).toHaveAttribute('aria-current', 'page');
  await orders.focus();
  const externalButton = await external.elementHandle();
  await bar(page).evaluate((host, button) => {
    const observer = new MutationObserver(() => {
      if (host.querySelector('#nav-orders')) return;
      observer.disconnect();
      button.focus();
    });
    observer.observe(host, { childList: true });
  }, externalButton);
  await toggle.evaluate(element => element.click());
  await expect(orders).toHaveCount(0);
  await expect(external).toBeFocused();
  await expect(bar(page).locator('[aria-current=page]')).toHaveCount(0);
  await expect(page.getByTestId('activations')).toHaveText('0');
  await expect(page.getByTestId('changes')).toHaveText('0');
});

test('installs Core property changes on the actual native anchor', allEngineOptions, async ({ page }) => {
  await page.goto(path);
  await ready(page);
  await page.evaluate(() => {
    const tab = document.body.appendChild(document.createElement('awc-navigation-tab'));
    tab.id = 'independent-core-navigation-tab';
    tab.label = 'Independent Core destination';
    tab.href = '/native-route';
  });
  const tab = page.locator('#independent-core-navigation-tab');
  const native = tab.getByRole('link', { name: 'Independent Core destination' });
  await expect(native).toHaveAttribute('href', '/native-route');
  await tab.evaluate(element => element.focusEl());
  await expect(native).toBeFocused();
  await expect(tab).toHaveAttribute('role', 'presentation');
});

test('exposes visible Retry when the child Core module fails', allEngineOptions, async ({ page }) => {
  const entry = /\/core\/components\/awc-navigation-tab(?:\.[^/.]+)?\.js$/;
  const reject = route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
  await page.route(entry, reject);
  await Promise.all([
    page.waitForResponse(response => entry.test(new URL(response.url()).pathname) && response.status() === 404),
    page.goto(path),
  ]);
  const failure = shell(page).locator('[data-awc-startup-failure]');
  await expect(failure).toHaveAttribute('role', 'alert');
  const retry = failure.getByRole('button', { name: 'Retry' });
  await expect(retry).toBeVisible();
  await page.unroute(entry, reject);
  await retry.click();
  await ready(page);
  await expect(failure).toHaveCount(0);
});

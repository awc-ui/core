import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-card-experimental';
const entries = /\/core\/components\/awc-card(?:[.][^/.]+)?[.]js$/;
const button = (page, name) => page.getByRole('button', { name, exact: true });

scenario('Experimental MdCard keeps literal slot text and handles keyboard activation on one host', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const card = button(page, 'Open collection');
    await expect(card).toBeVisible();
    await card.evaluate(host => {
      window.cardHost = host;
      window.cardContent = host.querySelector('[data-awc-card-content]');
    });
    await card.press('Enter');
    await card.press('Space');
    await expect(page.getByTestId('card-activations')).toHaveText('2');
    await button(page, 'Change card text').click();
    await expect(button(page, '<em>Staff picks</em>')).toBeVisible();
    expect(await page.locator('awc-card').evaluate(host =>
      host === window.cardHost && host.querySelector('[data-awc-card-content]') === window.cardContent &&
      host.querySelector('em') === null)).toBe(true);
    await button(page, 'Cancel activation').click();
    await expect(page.locator('awc-card')).toHaveClass(/\bmd-card--filled\b/);
    await button(page, '<em>Staff picks</em>').press('Enter');
    await button(page, 'Clear card text').click();
    await expect(page.locator('awc-card [data-awc-card-content]')).toHaveCount(0);
    await expect(page.getByTestId('card-activations')).toHaveText('2');
  } finally { await page.close(); }
});

scenario('Experimental MdCard recovers from a failed Core module', engines, async ({ browser }) => {
  const page = await browser.newPage();
  try {
    await page.route(entries, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const error = page.locator('awc-shell[data-awc-kind="awc-card"] [data-awc-startup-failure]');
    await expect(error).toBeVisible({ timeout: 30_000 });
    await expect(button(page, 'Open collection')).toHaveCount(0);
    await page.unroute(entries);
    await error.getByRole('button', { name: 'Retry' }).click();
    await expect(button(page, 'Open collection')).toBeVisible();
    await button(page, 'Open collection').click();
    await expect(page.getByTestId('card-activations')).toHaveText('1');
  } finally { await page.close(); }
});

scenario('Experimental MdCard shows the latest assigned content on its first visible frame', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 900 }, reducedMotion: 'reduce' });
  const held = Promise.withResolvers();
  try {
    await page.addInitScript(() => {
      const sample = () => {
        const card = document.querySelector('awc-card');
        if (card?.shadowRoot?.querySelector('slot') && !card.inert && card.getClientRects().length &&
            getComputedStyle(card).visibility === 'visible') {
          window.firstCardText = card.querySelector('[data-awc-card-content]')?.textContent;
          return;
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.route(entries, async route => { await held.promise; await route.continue(); });
    const requested = page.waitForRequest(entries);
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await requested;
    await button(page, 'Change card text').click();
    await expect(page.getByRole('region', { name: 'Book collection' })).toHaveAttribute('data-sample-content', '<em>Staff picks</em>');
    held.resolve();
    await expect(button(page, '<em>Staff picks</em>')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.firstCardText)).toBe('<em>Staff picks</em>');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);
  } finally {
    held.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
});

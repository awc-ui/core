import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayServerTransport } from './transport-latency.mjs';

const path = '/md-rating-experimental';
const score = (page, name = 'Science fiction rating') => page.getByRole('slider', { name, exact: true });
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();

async function open(page) {
  await page.goto(path);
  const slider = score(page);
  await expect(slider).toHaveAttribute('aria-valuenow', '0');
  await expect(slider).toHaveAttribute('aria-valuemax', '5');
  return slider;
}

scenario('Experimental MdRating uses Core keyboard and pointer ratings with a nullable double model', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 850 }, reducedMotion: 'reduce' });
  try {
    const slider = await open(page);
    await expect(page.getByTestId('rating-score')).toHaveText('none');
    await press(page, 'Focus first rating');
    await expect(slider).toBeFocused();
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuenow', '0.5');
    await expect(page.getByTestId('rating-score')).toHaveText('0.5');
    const third = slider.locator('[part~="item"]').nth(2);
    await third.click({ position: { x: 2, y: 10 } });
    await expect(page.getByTestId('rating-score')).toHaveText('2.5');
    await press(page, 'Save ratings');
    await expect(page.getByTestId('rating-saved')).toHaveText('2.5');

    await page.locator('awc-rating').first().evaluate(host => host.closest('form').reset());
    await expect(slider).toHaveAttribute('aria-valuenow', '2.5');
    await expect(page.getByTestId('rating-score')).toHaveText('2.5');
    await press(page, 'Reset first rating');
    await expect(slider).toHaveAttribute('aria-valuenow', '0');
    await expect(page.getByTestId('rating-score')).toHaveText('none');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);
  } finally { await page.close(); }
});

scenario('Experimental MdRating rejects a fractional int edit and accepts a subsequent whole value', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const whole = score(page, 'Poetry rating');
    await whole.press('ArrowRight');
    await expect(page.locator('.validation-message')).toBeVisible();
    await expect(page.getByTestId('rating-whole')).toHaveText('none');
    await whole.press('1');
    await expect(page.getByTestId('rating-whole')).toHaveText('1');
    await expect(page.locator('.validation-message')).toHaveCount(0);
    await expect(whole).toHaveAttribute('aria-valuenow', '1');
  } finally { await page.close(); }
});

scenario('Experimental MdRating keeps soft-disabled focus and flushes an in-flight score before submit', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let transport;
  try {
    transport = await delayServerTransport(page);
    const slider = await open(page);
    const before = transport.measure();
    await slider.evaluate(element => {
      element.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true, cancelable: true }));
      document.querySelector('awc-rating').closest('form').requestSubmit();
    });
    await expect(page.getByTestId('rating-saved')).toHaveText('2');
    transport.assertUsed(before);
    await press(page, 'Soft disable first rating');
    await expect(slider).toHaveAttribute('aria-disabled', 'true');
    await press(page, 'Focus first rating');
    await expect(slider).toBeFocused();
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuenow', '2');
    await expect(page.getByTestId('rating-score')).toHaveText('2');
  } finally {
    transport?.stop();
    await page.close();
  }
});

scenario('Experimental MdRating retains its named initial value after a failed Core module', engines, async ({ browser }) => {
  const page = await browser.newPage();
  const entry = /\/core\/components\/awc-rating(?:[.][^/.]+)?[.]js$/;
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const notices = page.locator('awc-shell[data-awc-kind="awc-rating"] [data-awc-startup-failure]');
    await expect(notices).toHaveCount(2, { timeout: 30_000 });
    await expect(score(page)).toHaveCount(0);
    await page.unroute(entry);
    await notices.first().getByRole('button', { name: 'Retry' }).click();
    await expect(score(page)).toHaveAttribute('aria-valuenow', '0');
    await expect(notices).toHaveCount(0);
  } finally { await page.close(); }
});

scenario('Experimental MdRating releases a form after native reset discards a rejected draft', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page);
    const whole = score(page, 'Poetry rating');
    await whole.press('ArrowRight');
    await expect(page.locator('.validation-message')).toBeVisible();
    await page.locator('awc-rating').first().evaluate(host => host.closest('form').reset());
    await expect(whole).toHaveAttribute('aria-valuenow', '0');
    await expect(page.locator('.validation-message')).toHaveCount(0);
    await press(page, 'Save ratings');
    await expect(page.getByTestId('rating-saved')).toHaveText('none');
  } finally { await page.close(); }
});

scenario('Experimental MdRating applies the matching managed acknowledgement after a native repair', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    const slider = await open(page);
    await slider.press('1');
    await expect(page.getByTestId('rating-score')).toHaveText('1');
    await press(page, 'Hold next rating');
    await slider.press('2');
    await expect(page.getByTestId('rating-pending')).toHaveText('true');
    await expect(slider).toHaveAttribute('aria-valuenow', '2');
    await page.locator('awc-rating').first().evaluate(host => host.closest('form').reset());
    await expect(slider).toHaveAttribute('aria-valuenow', '1');
    await press(page, 'Release rating');
    await expect(page.getByTestId('rating-score')).toHaveText('2');
    await expect(slider).toHaveAttribute('aria-valuenow', '2');
  } finally { await page.close(); }
});

scenario('Experimental MdRating refreshes and restores its accessible name without changing value', engines, async ({ browser }) => {
  const page = await browser.newPage();
  try {
    const slider = await open(page);
    await slider.press('3');
    await expect(page.getByTestId('rating-score')).toHaveText('3');
    await press(page, 'Rename first rating');
    await expect(score(page, 'New accessible rating')).toHaveAttribute('aria-valuenow', '3');
    await press(page, 'Rename first rating');
    await expect(slider).toHaveAttribute('aria-valuenow', '3');
  } finally { await page.close(); }
});

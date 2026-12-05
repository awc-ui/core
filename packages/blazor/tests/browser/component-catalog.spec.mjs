import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

// A checked-in inventory makes removed or renamed catalog links explicit.
const expectedLinks = JSON.parse(readFileSync(new URL('./catalog-routes.json', import.meta.url), 'utf8'));

scenario('Blazor component laboratory stays contained and links to a functional preview', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 900 }, reducedMotion: 'reduce' });
  const faults = [];
  page.on('pageerror', error => faults.push(error.message));
  page.on('console', message => { if (message.type() === 'error') faults.push(message.text()); });
  try {
    await page.goto('/component-catalog');
    await expect(page.getByRole('heading', { name: 'Blazor component laboratory' })).toBeVisible();
    await expect.poll(() => page.locator('.catalog-group a').evaluateAll(nodes => nodes.map(node => ({
      href: node.getAttribute('href'), name: node.textContent.trim(),
    })))).toEqual(expectedLinks);
    await page.evaluate(() => document.fonts.ready.then(() => null));
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);
    await Promise.all([
      page.waitForURL('**/numeric-controls-experimental'),
      page.getByRole('link', { name: 'MdNumberField and MdSlider' }).click(),
    ]);
    const shells = page.locator('awc-shell[data-awc-attach]');
    await expect(shells).toHaveCount(3);
    for (const shell of await shells.all()) await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await page.evaluate(() => document.fonts.ready.then(() => null));
    const field = page.getByRole('textbox', { name: 'Target measurement' });
    const volume = page.getByRole('slider', { name: 'Volume', exact: true });
    await expect(field).toHaveValue('1,5');
    await expect(volume).toHaveAttribute('aria-valuenow', '5');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);

    await field.fill('2,5');
    await field.press('Tab');
    await expect(page.getByTestId('target-model')).toHaveText('2.5');
    await volume.press('ArrowRight');
    await expect(volume).toHaveAttribute('aria-valuenow', '5.5');
    await expect(page.getByTestId('volume-model')).toHaveText('5.5');
    await page.getByRole('button', { name: 'Save measurements' }).click();
    await expect(page.getByTestId('target-saved')).toHaveText('2.5');
    await expect(page.getByTestId('volume-saved')).toHaveText('5.5');
  } finally { await page.close(); }
  expect(faults).toEqual([]);
});

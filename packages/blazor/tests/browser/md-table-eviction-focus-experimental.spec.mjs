import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/table-window-review-probe';
const shellFor = page => page.locator('awc-shell[data-awc-kind="awc-table-container"]');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const row = (page, key) => shellFor(page).locator(`awc-table-row[data-awc-child-key="${key}"]`);
const checkbox = (page, key) => row(page, key).getByRole('checkbox', { name: `Select ${key}` });
const disclosure = (page, key) => row(page, key).getByRole('button', { name: `Details for ${key}` });

async function start(page) {
  await page.goto(path);
  await expect(shellFor(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(row(page, 'r3')).toHaveAttribute('aria-rowindex', '5');
}

async function reset(page) {
  await button(page, 'Reset window and count').dispatchEvent('click');
  await expect(row(page, 'r3')).toHaveCount(0);
  await expect(row(page, 'r0')).toHaveAttribute('aria-rowindex', '2');
}

scenario('Experimental table restores the same kind of control after a focused row is evicted', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      await start(page);
      for (const control of [disclosure, checkbox]) {
        await control(page, 'r3').focus();
        await reset(page);
        await expect(control(page, 'r0')).toBeFocused();
        await page.keyboard.press('Tab');
        if (control === checkbox) await expect(disclosure(page, 'r0')).toBeFocused();
        else await expect(page.getByRole('textbox', { name: 'Rows per page:' })).toBeFocused();

        await button(page, 'Restore original window').dispatchEvent('click');
        await expect(row(page, 'r3')).toHaveCount(1);
      }
    } finally { await page.close(); }
  });

scenario('Experimental table leaves external focus alone when an update evicts a row', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      await start(page);
      const outside = page.getByRole('textbox', { name: 'After table' });
      await outside.focus();
      await reset(page);
      await expect(outside).toBeFocused();

      await button(page, 'Restore original window').dispatchEvent('click');
      await expect(row(page, 'r3')).toHaveCount(1);
      await disclosure(page, 'r3').focus();
      await shellFor(page).evaluate(shell => {
        const observer = new MutationObserver(() => {
          if (shell.querySelector('[data-awc-child-key="r3"]')) return;
          observer.disconnect();
          document.querySelector('input[aria-label="After table"]').focus();
        });
        observer.observe(shell, { childList: true, subtree: true });
      });
      await reset(page);
      await expect(outside).toBeFocused();
    } finally { await page.close(); }
  });

scenario('Experimental table uses an enabled pager button if the evicted row has no matching replacement', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      await start(page);
      await button(page, 'Omit disclosure from reset rows').dispatchEvent('click');
      await disclosure(page, 'r3').focus();
      await reset(page);
      await expect(disclosure(page, 'r0')).toHaveCount(0);
      await expect(button(page, 'Previous page')).toBeDisabled();
      await expect(button(page, 'Next page')).toBeFocused();
    } finally { await page.close(); }
  });

import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-fab-menu-experimental';
const menuFor = page => page.locator('awc-shell[data-awc-kind="awc-fab-menu"] > awc-fab-menu');

for (const moveFocus of [false, true]) {
  const title = moveFocus
    ? 'Experimental MdFabMenu early Tab respects focus moved outside before the open render'
    : 'Experimental MdFabMenu early Tab enters after the open render';
  scenario(title, engines, async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    try {
      await page.goto(path);
      await expect(page.locator('awc-shell[data-awc-kind="awc-fab-menu"]')).toHaveAttribute('data-awc-ready', /\battached\b/);
      const trigger = page.locator('awc-fab#quick-actions');
      const menu = menuFor(page);
      const item = menu.locator('awc-fab-menu-item[data-awc-child-key="edit"]');
      const outside = page.getByRole('textbox', { name: 'Before menu' });
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
      // Let the first (closed) render baseline finish before pausing scheduled updates.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await outside.focus();
      const bounds = await trigger.boundingBox();

      await page.evaluate(() => {
        const raf = window.requestAnimationFrame.bind(window);
        const original = window.requestAnimationFrame;
        const held = [];
        let paused = true;
        window.requestAnimationFrame = callback => raf(timestamp => {
          if (paused) held.push(callback);
          else callback(timestamp);
        });
        window.releaseFabMenuFrame = () => {
          paused = false;
          window.requestAnimationFrame = original;
          held.forEach(callback => raf(callback));
        };
      });
      try {
        await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true');
        await expect.poll(() => menu.evaluate(el => [el.open, getComputedStyle(el).display])).toEqual([true, 'none']);
        await trigger.focus();
        await expect(trigger).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(trigger).toBeFocused();
        if (moveFocus) await outside.focus();
      } finally {
        await page.evaluate(() => window.releaseFabMenuFrame());
      }

      await expect(menu).toBeVisible();
      if (moveFocus) {
        await expect(item).toHaveAttribute('tabindex', '0');
        await expect(outside).toBeFocused();
      } else {
        await expect(item).toBeFocused();
        await expect(menu.locator(':scope > [tabindex="0"]')).toHaveCount(1);
        await page.keyboard.press('Shift+Tab');
        await expect(trigger).toBeFocused();
      }
    } finally { await page.close(); }
  });
}

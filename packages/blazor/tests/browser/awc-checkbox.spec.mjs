import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

function form(page) {
  return page.getByTestId('checkbox-form');
}

async function expectAttached(page) {
  await expect(form(page).locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
}

scenario('MdCheckbox presents a named noninteractive mixed state before Blazor and activates the same host', engines,
  async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await gateBlazor(page);
      await page.goto('/awc-checkbox/server/prerender-on', { waitUntil: 'commit' });
      const host = form(page).locator('awc-checkbox');
      await expect(form(page).locator('label')).toHaveText('Accept terms');
      await expect(form(page).getByRole('img', { name: 'Mixed' })).toBeVisible();
      await expect(form(page).getByRole('checkbox')).toHaveCount(0);
      const handle = await host.elementHandle();
      await page.evaluate(() => window.awcStartBlazor());
      await expectAttached(page);
      await expect(form(page).getByRole('checkbox', { name: 'Accept terms' })).toHaveAttribute('aria-checked', 'mixed');
      expect(await host.evaluate((element, original) => element === original, handle)).toBe(true);
      await handle.dispose();
    } finally {
      await context.close();
    }
  });

for (const [mode, runtime, warm] of [
  ['server', 'Server', false], ['wasm', 'WebAssembly', false],
  ['auto', 'Server', false], ['auto', 'WebAssembly', true],
]) {
  for (const prerender of ['prerender-on', 'prerender-off']) {
    scenario(`MdCheckbox binds, labels, and updates forms on ${mode}${warm ? " warm" : ""} ${prerender}`, engines, async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        if (warm) {
          await page.goto('/awc-checkbox/wasm/prerender-on');
          await expect(page.getByTestId('runtime')).toHaveText('WebAssembly', { timeout: 20_000 });
        }
        await page.goto(`/awc-checkbox/${mode}/${prerender}`);
        await expect(page.getByTestId('runtime')).toHaveText(runtime, { timeout: 20_000 });
        await expectAttached(page);
        const checkbox = form(page).getByRole('checkbox', { name: 'Accept terms' });
        await expect(checkbox).toHaveAttribute('aria-checked', 'mixed');
        await expect(checkbox).toHaveAttribute('aria-required', 'true');
        await form(page).locator('label').click();
        await expect(page.getByTestId('accepted')).toHaveText('True');
        await expect(page.getByTestId('mixed')).toHaveText('False');
        await expect(page.getByTestId('modified')).toHaveText('True');
        await expect(page.getByTestId('commands')).toHaveText('1');
        await expect(checkbox).toHaveAttribute('aria-checked', 'true');
        await form(page).getByRole('button', { name: 'Submit' }).click();
        await expect(page.getByTestId('submitted')).toHaveText('True');

        await page.getByRole('button', { name: 'Rename and change ID' }).click();
        const renamed = form(page).getByRole('checkbox', { name: 'Confirm terms' });
        await expect(renamed).toHaveAttribute('id', 'confirm-terms');
        await expect(form(page).locator('label')).toHaveAttribute('for', 'confirm-terms');

        await page.getByRole('button', { name: 'Replace model' }).click();
        await expectAttached(page);
        await expect(renamed).toHaveAttribute('aria-checked', 'mixed');
        await expect(page.getByTestId('modified')).toHaveText('False');
        await renamed.focus();
        await renamed.press('Space');
        await expect(page.getByTestId('accepted')).toHaveText('True');
        await expect(page.getByTestId('commands')).toHaveText('2');
      } finally {
        await context.close();
      }
    });
  }
}

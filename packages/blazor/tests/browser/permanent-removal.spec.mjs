import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

for (const removal of ['Shell', 'ancestor']) {
  scenario(`FR-43 removing the ${removal} preserves an unsaved edit without a .NET disconnect`, engines,
    async ({ browser }) => {
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        const lateDiagnostics = [];
        page.on('console', entry => {
          if (/AWC200[34]/.test(entry.text())) lateDiagnostics.push(entry.text());
        });

        await page.goto('/md-text-field-retry/server?behavior=pending');
        const shell = page.locator('awc-shell[data-awc-ready~="attached"]');
        const editor = shell.locator('awc-text-field input');
        const attempts = page.getByTestId('acceptance-attempts');
        const model = page.getByTestId('value');
        await expect(shell).toHaveCount(1);
        const oldControl = await shell.getAttribute('data-awc-id');
        await editor.fill('Still pending');
        await expect(attempts).toHaveText('1');
        await expect(model).toHaveText('Initial');

        // Remove DOM directly. The Server component stays in the circuit and does
        // not initiate interop disconnect for this removal.
        const field = await shell.locator('awc-text-field').elementHandle();
        try {
          await shell.evaluate((element, kind) => {
            (kind === 'Shell' ? element : element.closest('main')).remove();
          }, removal);
          await expect.poll(() => page.evaluate(id =>
            window[Symbol.for('awc.blazor.ownership')].controlIds().includes(id), oldControl)).toBe(false);
          const saved = await page.evaluate(() => sessionStorage.getItem('awc.blazor.drafts.v1'));
          expect(saved).toContain('Still pending');
          await field.evaluate(element => {
            element.value = 'Detached input';
            element.dispatchEvent(new Event('mdInput', { bubbles: true, composed: true }));
          });
          expect(await page.evaluate(() => sessionStorage.getItem('awc.blazor.drafts.v1'))).toBe(saved);
        } finally {
          await field.dispose();
        }

        await page.reload();
        await expect(shell).toHaveCount(1);
        await expect(shell).not.toHaveAttribute('data-awc-id', oldControl);
        const recovery = page.locator('[data-awc-draft-recovery]');
        await expect(recovery.getByRole('status')).toContainText('Unsaved input');
        await expect(editor).toHaveValue('Initial');
        await expect(attempts).toHaveText('0');

        await page.getByRole('button', { name: 'Allow validation' }).click();
        await recovery.getByRole('button', { name: 'Retry' }).click();
        await expect(model).toHaveText('STILL PENDING');
        await expect(attempts).toHaveText('1');
        await expect(recovery).toHaveCount(0);
        expect(lateDiagnostics).toEqual([]);
      } finally {
        await context.close();
      }
    });
}

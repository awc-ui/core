import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayServerTransport } from './transport-latency.mjs';

const cases = [
  { controls: 'checkbox', gate: 'checkbox', saved: 'Initial | True | False | west' },
  { controls: 'select', gate: 'select', saved: 'Initial | False | True | east' },
  { controls: 'mixed', gate: 'checkbox', saved: 'Latest | True | False | east' },
];

for (const { controls, gate, saved } of cases) {
  scenario('FR-19 waits for a held ' + gate + ' edit in a ' + controls + ' form', engines, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    let held;
    let id;
    let released = false;
    const transport = await delayServerTransport(page, 150, (direction, frame, forward) => {
      const payload = frame.toString().replaceAll('\\u0022', '"').replaceAll('\\"', '"');
      if (!released && id && direction === 'toServer' &&
          payload.includes('"type":"edit"') && payload.includes('"controlId":"' + id + '"')) {
        held = forward;
        return;
      }
      forward();
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto('/discrete-submit-lab?controls=' + controls, { waitUntil: 'commit' });
      const form = page.locator('#discrete-submit-lab');
      await expect(form.locator('awc-shell[data-awc-ready~="attached"]')).toHaveCount(controls === 'mixed' ? 3 : 1);
      id = await form.locator('awc-shell[data-awc-kind="awc-' + gate + '"]').getAttribute('data-awc-id');

      if (controls === 'mixed') await form.getByRole('textbox', { name: 'Name' }).fill('Latest');
      if (controls !== 'checkbox') {
        const select = form.locator('awc-select');
        await select.locator('awc-text-field[part="field"] input').press('ArrowDown');
        await select.getByRole('option', { name: 'Eastern region' }).click();
      }
      if (controls !== 'select') await form.getByRole('checkbox', { name: 'Confirm' }).press('Space');
      await expect.poll(() => typeof held).toBe('function');

      await form.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(form.locator('[data-awc-submit-pending]')).toBeVisible();
      await page.getByRole('button', { name: 'Read managed pending' }).click();
      await expect(page.getByTestId('managed-pending')).toHaveText('pending');
      await expect(page.getByTestId('save-count')).toHaveText('0');

      released = true;
      held();
      await expect(page.getByTestId('saved')).toHaveText(saved);
      await expect(page.getByTestId('save-count')).toHaveText('1');
      await expect(page.getByTestId('managed-pending')).toHaveText('idle');
      await expect(form.locator('[data-awc-submit-pending]')).toHaveCount(0);
      transport.assertUsed(0);
      expect(errors).toEqual([]);
    } finally {
      transport.stop();
      await context.close();
    }
  });
}

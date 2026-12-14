import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

for (const [profile, mode, renderer, warm = false] of [
  ['server', 'server', 'Server'],
  ['wasm', 'wasm', 'WebAssembly'],
  ['auto cold', 'auto', 'Server'],
  ['auto warm', 'auto', 'WebAssembly', true],
]) {
  for (const kind of ['checkbox', 'select']) {
    for (const failure of ['before', 'after']) {
      scenario(`FR-24 Md${kind === 'checkbox' ? 'Checkbox' : 'Select'} reconciles a failed edit ${failure} managed admission in ${profile}`, engines, async ({ browser }) => {
        const context = await browser.newContext();
        try {
          const page = await context.newPage();
          if (warm) {
            await page.goto(`/awc-${kind}/wasm/prerender-on`);
            await expect(page.getByTestId('runtime')).toHaveText('WebAssembly', { timeout: 120_000 });
          }
          const channel = await observeControlChannel(page, 0);
          await page.goto(`/awc-${kind}/${mode}/prerender-on`);
          await expect(page.getByTestId('runtime')).toHaveText(renderer, { timeout: 120_000 });
          const shell = kind === 'checkbox' ? page.locator('form awc-shell').first() : page.getByTestId('ordered-select').locator('awc-shell');
          await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
          const draft = kind === 'checkbox' ? 1 : 'High';
          await page.evaluate(({ draft, failure }) => window.__awcLatency.editFailures.set(draft, failure), { draft, failure });
          if (kind === 'checkbox') {
            await shell.locator('awc-checkbox').press('Space');
            await expect(page.getByTestId('accepted')).toHaveText(failure === 'before' ? 'False' : 'True');
            await expect(shell.locator('awc-checkbox')).toHaveAttribute('aria-checked', 'true');
          } else {
            const select = shell.locator('awc-select');
            const trigger = select.locator('input').first();
            await trigger.press('ArrowDown');
            await select.locator('awc-menu-item').filter({ hasText: 'Eastern region' }).click();
            await expect(page.getByTestId('ordered-model')).toHaveText(failure === 'before' ? 'Normal' : 'High');
            await expect(trigger).toHaveValue('Eastern region');
          }
          await expect.poll(async () => (await channel.calls()).some(call => call.transportFailure === failure)).toBe(true);
          const retry = shell.getByRole('button', { name: 'Retry' });
          await expect(retry).toBeVisible();
          await retry.click();
          await expect(retry).toHaveCount(0);
          const unresolved = shell.locator('[data-awc-edit-unresolved]');
          if (failure === 'before') await expect(unresolved).toContainText('Unsaved input');
          else await expect(unresolved).toHaveCount(0);
          const edits = (await channel.calls()).filter(call => call.message.type === 'edit');
          expect(edits).toHaveLength(2);
          expect(edits[1].message).toEqual({ ...edits[0].message, intent: 'retry' });
          expect(edits[1].reply.kind).toBe(failure === 'before' ? 'superseded' : 'accepted');
          if (kind === 'checkbox') {
            await expect(page.getByTestId('commands')).toHaveText(failure === 'before' ? '0' : '1');
            await expect(page.getByTestId('mixed')).toHaveText(failure === 'before' ? 'True' : 'False');
            if (failure === 'after') {
              await page.getByRole('button', { name: 'Submit' }).click();
              await expect(page.getByTestId('submitted')).toHaveText('True');
            }
          }
        } finally {
          await context.close();
        }
      });
    }
  }
}

scenario('FR-24 MdSelect stays active when a pre-reset edit rejects late', engines, async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const channel = await observeControlChannel(page, 0);
    await page.goto('/awc-select/server/prerender-on');
    const shell = page.getByTestId('ordered-select').locator('awc-shell');
    const select = shell.locator('awc-select');
    const trigger = select.locator('input').first();
    const model = page.getByTestId('ordered-model');
    const chooseEast = async () => {
      await trigger.press('ArrowDown');
      await select.locator('awc-menu-item').filter({ hasText: 'Eastern region' }).click();
    };
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await page.evaluate(() => window.__awcLatency.holds.set('High', null));
    await chooseEast();
    await expect.poll(async () => (await channel.calls()).some(call => call.held)).toBe(true);
    await expect(trigger).toHaveValue('Eastern region');
    await expect(model).toHaveText('Normal');

    await page.getByRole('button', { name: 'Reset region' }).click();
    await expect(trigger).toHaveValue('Western region');
    await page.evaluate(() => {
      const resolve = window.__awcLatency.holds.get('High');
      window.__awcLatency.holds.delete('High');
      resolve('reject');
    });
    await expect.poll(async () => (await channel.calls()).some(call => call.transportFailure === 'held-before')).toBe(true);

    await chooseEast();
    await expect(model).toHaveText('High');
    await expect(shell.getByRole('button', { name: 'Retry' })).toHaveCount(0);
    const edits = (await channel.calls()).filter(call => call.message.type === 'edit');
    expect(edits).toHaveLength(2);
    expect(edits[1].message).toMatchObject({
      value: 'High', baseRevision: edits[0].message.baseRevision + 1, sequence: edits[0].message.sequence + 1,
    });
    expect(edits[1].message.intent).toBeUndefined();
  } finally {
    await context.close();
  }
});

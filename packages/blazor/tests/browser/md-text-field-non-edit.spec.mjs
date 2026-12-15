import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

for (const [mode, renderer] of [['server', 'Server'], ['wasm', 'WebAssembly'], ['auto', 'Server']]) {
  scenario(`MdTextField reconciles native reset and browser restoration in ${mode}`, engines, async ({ browser }, testInfo) => {
    const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    const page = await context.newPage();
    const endpoint = await observeControlChannel(page, 225);
    try {
      await page.goto(`/md-text-field-binding/${mode}/prerender-on?provider=browser`);
      await expect(page.locator('#md-text-field-binding-lab')).toHaveAttribute('data-renderer', renderer);
      await expect(page.getByTestId('text-draft').locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
      const host = page.getByTestId('text-draft').locator('awc-text-field');
      const editor = host.locator('input');
      const model = page.getByTestId('text-model');
      const count = page.getByTestId('commit-count');
      await page.evaluate(() => {
        const button = document.createElement('button');
        button.type = 'reset';
        button.textContent = 'Native reset';
        document.querySelector('#md-text-field-binding-lab form').append(button);
      });

      await page.getByTestId('app-write').click();
      const committed = 'Written from .NET 1';
      await expect(model).toHaveText(committed);
      await expect(editor).toHaveValue(committed);
      const baseline = await endpoint.calls();
      const reset = page.getByRole('button', { name: 'Native reset' });
      await reset.click();
      const progressed = async (source, from = baseline.length) => {
        await expect.poll(async () => (await endpoint.calls()).slice(from).find(call =>
          call.message.type === 'nonEdit' && call.message.source === source)?.reply?.value).toBe(committed);
      };
      await progressed('formReset');
      await expect(editor).toHaveValue(committed);
      await expect(model).toHaveText(committed);
      await expect(count).toHaveText('0');

      await host.evaluate(element => element.formStateRestoreCallback('history value from an older page', 'restore'));
      await progressed('stateRestore');
      await expect(editor).toHaveValue(committed);
      await expect(model).toHaveText(committed);
      await expect(count).toHaveText('0');
      expect((await endpoint.calls()).slice(baseline.length).filter(call => call.message.type === 'edit')).toEqual([]);

      // Observe the real reset packet before entering the next draft. The
      // delayed transport makes its response reach the browser after typing.
      const previous = (await endpoint.calls()).length;
      await reset.click();
      await expect.poll(async () => (await endpoint.calls()).slice(previous).some(call =>
        call.message.type === 'nonEdit' && call.message.source === 'formReset')).toBe(true);
      await editor.evaluate(element => {
        element.addEventListener('input', () => { window.nonEditDraftAt = performance.now(); }, { once: true });
      });
      await editor.press('ControlOrMeta+a');
      await editor.press('N');
      const enteredAt = await page.evaluate(() => window.nonEditDraftAt);
      await progressed('formReset', previous);
      await expect(model).toHaveText('N');
      await expect(editor).toHaveValue('N');
      await expect(count).toHaveText('1');
      const raced = (await endpoint.calls()).slice(previous);
      const resetCall = raced.find(call => call.message.type === 'nonEdit');
      const editCall = raced.find(call => call.message.type === 'edit');
      expect(resetCall.requestedAt).toBeLessThan(enteredAt);
      expect(enteredAt).toBeLessThan(resetCall.acknowledgedAt);
      expect(editCall.requestedAt).toBeGreaterThanOrEqual(resetCall.acknowledgedAt);

      await host.evaluate(element => element.formStateRestoreCallback('Autocomplete value', 'autocomplete'));
      await expect(editor).toHaveValue('Autocomplete value');
      await expect(model).toHaveText('Autocomplete value');
      await expect(count).toHaveText('2');
      const autofill = (await endpoint.calls()).filter(call => call.message.value === 'Autocomplete value');
      expect(autofill.filter(call => call.message.type !== 'notification').map(call => call.message.type)).toEqual(['edit']);
      await endpoint.assertUsed();
    } finally {
      try {
        await testInfo.attach('non-edit-wire', {
          body: JSON.stringify(await endpoint.calls(), null, 2), contentType: 'application/json',
        });
      } finally {
        await context.close();
      }
    }
  });
}

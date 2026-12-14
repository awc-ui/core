import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

async function withForm(browser, testInfo, kind, mode, renderer, warm, inspect) {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  try {
    const page = await context.newPage();
    if (warm) {
      await page.goto(`/awc-${kind}/wasm/prerender-on`);
      await expect(page.getByTestId('runtime')).toHaveText('WebAssembly', { timeout: 120_000 });
    }
    const channel = await observeControlChannel(page, 100);
    await page.goto(`/awc-${kind}/${mode}/prerender-on`);
    await expect(page.getByTestId('runtime')).toHaveText(renderer, { timeout: 120_000 });
    await expect(page.locator('form awc-shell').first()).toHaveAttribute('data-awc-ready', /\battached\b/);
    await page.evaluate(() => {
      const button = document.createElement('button');
      button.type = 'reset';
      button.textContent = 'Native reset';
      document.querySelector('form').append(button);
    });
    try {
      await inspect(page, channel);
      await channel.assertUsed();
    } finally {
      await testInfo.attach('discrete-non-edit-wire', {
        body: JSON.stringify(await channel.calls(), null, 2), contentType: 'application/json',
      });
    }
  } finally {
    await context.close();
  }
}

async function repair(channel, from, source, matches) {
  await expect.poll(async () => (await channel.calls()).slice(from).some(call =>
    call.message.type === 'nonEdit' && call.message.source === source && call.acknowledgedAt !== undefined &&
    matches(call.reply))).toBe(true);
  const calls = (await channel.calls()).slice(from);
  expect(calls.filter(call => call.message.type === 'edit')).toEqual([]);
}

for (const [mode, renderer, warm = false] of [
  ['server', 'Server'], ['wasm', 'WebAssembly'], ['auto', 'Server'], ['auto', 'WebAssembly', true],
]) {
  const profile = warm ? 'auto warm' : mode;
  scenario(`MdCheckbox reconciles native reset and restore as a single checked/mixed pair in ${profile}`, engines,
    async ({ browser }, testInfo) => withForm(browser, testInfo, 'checkbox', mode, renderer, warm, async (page, channel) => {
      const host = page.locator('form awc-checkbox');
      const checked = page.getByTestId('accepted');
      const mixed = page.getByTestId('mixed');
      const commands = page.getByTestId('commands');
      await host.evaluate(element => element.setAttribute('name', 'discrete-checkbox'));
      const displayed = async (state, checkedText, mixedText, count) => {
        await expect(host).toHaveAttribute('aria-checked', state);
        await expect(checked).toHaveText(checkedText);
        await expect(mixed).toHaveText(mixedText);
        await expect(commands).toHaveText(count);
      };
      const match = (value, flag) => reply => reply?.type === 'snapshot' &&
        reply.presentation?.checkboxRepair?.checked === value &&
        reply.presentation?.checkboxRepair?.indeterminate === flag;

      await displayed('mixed', 'False', 'True', '0');
      let before = (await channel.calls()).length;
      await page.getByRole('button', { name: 'Native reset' }).click();
      await repair(channel, before, 'formReset', match(false, true));
      await displayed('mixed', 'False', 'True', '0');

      before = (await channel.calls()).length;
      await host.evaluate(element => element.formStateRestoreCallback('awc-checkbox:10', 'restore'));
      await repair(channel, before, 'stateRestore', match(false, true));
      await displayed('mixed', 'False', 'True', '0');

      await host.press('Space');
      await displayed('true', 'True', 'False', '1');
      before = (await channel.calls()).length;
      await page.getByRole('button', { name: 'Native reset' }).click();
      await repair(channel, before, 'formReset', match(true, false));
      await displayed('true', 'True', 'False', '1');
      await expect.poll(() => host.evaluate(element => new FormData(element.closest('form')).get('discrete-checkbox'))).toBe('on');
    }));

  scenario(`MdSelect reconciles native reset and restore while preserving ordered options in ${profile}`, engines,
    async ({ browser }, testInfo) => withForm(browser, testInfo, 'select', mode, renderer, warm, async (page, channel) => {
      const host = page.getByTestId('ordered-select').locator('awc-select');
      const trigger = host.locator('input').first();
      const model = page.getByTestId('ordered-model');
      const events = page.getByTestId('ordered-events');
      const reset = page.getByRole('button', { name: 'Native reset' });
      const match = expected => reply => reply?.type === 'value' && reply.directive === 'apply' && reply.value === expected;
      await expect(trigger).toHaveValue('Western region');
      await page.getByRole('button', { name: 'Toggle current option' }).click();
      await expect(trigger).toHaveValue('');
      let before = (await channel.calls()).length;
      await reset.click();
      await repair(channel, before, 'formReset', match('Normal'));
      await expect(trigger).toHaveValue('');
      await expect(model).toHaveText('Normal');
      await expect(events).toHaveText('0');

      await page.getByRole('button', { name: 'Toggle current option' }).click();
      await expect(trigger).toHaveValue('Western region');
      const ordered = ':scope > awc-select-option';
      await host.evaluate((element, selector) => { window.discreteOptions = [...element.querySelectorAll(selector)]; }, ordered);
      await expect(host.locator(ordered)).toHaveCount(2);
      await trigger.press('ArrowDown');
      await host.locator('awc-menu-item').filter({ hasText: 'Eastern region' }).click();
      await expect(model).toHaveText('High');
      await expect(events).toHaveText('1');

      before = (await channel.calls()).length;
      await reset.click();
      await repair(channel, before, 'formReset', match('High'));
      await expect(trigger).toHaveValue('Eastern region');
      before = (await channel.calls()).length;
      await host.evaluate(element => element.formStateRestoreCallback('Normal', 'restore'));
      await repair(channel, before, 'stateRestore', match('High'));
      await expect(trigger).toHaveValue('Eastern region');
      await expect(model).toHaveText('High');
      await expect(events).toHaveText('1');
      expect(await host.evaluate((element, selector) => [...element.querySelectorAll(selector)].map((node, index) =>
        [node.getAttribute('value'), node === window.discreteOptions[index]]), ordered)).toEqual([['Normal', true], ['High', true]]);
    }));
}

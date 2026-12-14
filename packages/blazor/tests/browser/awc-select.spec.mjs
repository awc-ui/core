import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

const ordered = page => page.getByTestId('ordered-select');
const authored = page => page.getByTestId('razor-select');
const host = section => section.locator('awc-select');
const trigger = section => host(section).locator('awc-text-field[part="field"] input');

async function select(section, option) {
  await trigger(section).press("ArrowDown");
  await host(section).locator('awc-menu-item').filter({ hasText: option }).click({ timeout: 5000 });
}

scenario('MdSelect prereenders declarative options and keeps the same direct nodes on activation', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await gateBlazor(page);
    await page.goto('/awc-select/server/prerender-on', { waitUntil: 'commit' });
    const section = authored(page);
    const options = host(section).locator(':scope > awc-select-option');
    await expect(host(section).getByText('Normal priority', { exact: true })).toBeVisible();
    await expect(options).toHaveCount(3);
    const original = await options.first().elementHandle();
    await page.evaluate(() => window.awcStartBlazor());
    await expect(section.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(trigger(section)).toHaveValue('Normal priority');
    expect(await options.first().evaluate((node, first) => node === first, original)).toBe(true);
    await original.dispose();
    await page.getByRole('button', { name: 'Add declarative option' }).click();
    await expect(options).toHaveCount(4);
    expect(await options.evaluateAll(nodes => nodes.map(node => node.getAttribute('value'))))
      .toEqual(['Normal', 'Low', 'High', 'invalid']);
    await select(section, 'Invalid priority');
    await expect(section.locator('.validation-message')).toHaveText('The Declared field is not valid.');
    await expect(page.getByTestId('declared-model')).toHaveText('Normal');
    await select(section, 'Low priority');
    await expect(page.getByTestId('declared-model')).toHaveText('Low');
    await expect(section.locator('.validation-message')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

for (const [mode, runtime, warm] of [
  ['server', 'Server', false], ['wasm', 'WebAssembly', false],
  ['auto', 'Server', false], ['auto', 'WebAssembly', true],
]) {
  for (const prerender of ['on', 'off']) {
    scenario(`MdSelect retains the model on option loss in ${mode}${warm ? ' warm' : ''} prerender ${prerender}`, engines,
      async ({ browser }) => {
        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          if (warm) {
            await page.goto('/awc-select/wasm/prerender-on');
            await expect(page.getByTestId('runtime')).toHaveText('WebAssembly', { timeout: 20_000 });
          }
          await page.goto(`/awc-select/${mode}/prerender-${prerender}`);
          const section = ordered(page);
          await expect(page.getByTestId('runtime')).toHaveText(runtime, { timeout: 20_000 });
          await expect(section.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
          await expect(trigger(section)).toHaveValue('Western region');
          await page.getByRole('button', { name: 'Toggle current option' }).click();
          await expect(trigger(section)).toHaveValue('');
          await expect(page.getByTestId('ordered-model')).toHaveText('Normal');
          await expect(section.locator('.validation-message')).toHaveText('The selected option is unavailable.');
          await expect(page.getByTestId('ordered-events')).toHaveText('0');
          await page.getByRole('button', { name: 'Toggle current option' }).click();
          await expect(trigger(section)).toHaveValue('Western region');
          await expect(section.locator('.validation-message')).toHaveCount(0);
          await select(section, 'Eastern region');
          await expect(page.getByTestId('ordered-model')).toHaveText('High');
          await expect(page.getByTestId('ordered-events')).toHaveText('1');
          await expect(trigger(section)).toHaveValue('Eastern region');
        } finally {
          await context.close();
        }
      });
  }
}

scenario('MdSelect opens with a real pointer hit, supports focus, and resets without a user edit', engines,
  async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await page.goto('/awc-select/server/prerender-on');
      const section = ordered(page);
      await expect(section.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
      await page.getByRole('button', { name: 'Focus region' }).click();
      await expect(trigger(section)).toBeFocused();
      const box = await trigger(section).boundingBox();
      expect(box).not.toBeNull();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(host(section)).toHaveClass(/\bmd-select--open\b/);
      await host(section).locator('awc-menu-item').filter({ hasText: 'Eastern region' }).click({ timeout: 5000 });
      await expect(page.getByTestId('ordered-model')).toHaveText('High');
      await page.getByRole('button', { name: 'Reset region' }).click();
      await expect(page.getByTestId('ordered-model')).toHaveText('Normal');
      await expect(trigger(section)).toHaveValue('Western region');
      await expect(page.getByTestId('ordered-events')).toHaveText('1');
    } finally {
      await context.close();
    }
  });

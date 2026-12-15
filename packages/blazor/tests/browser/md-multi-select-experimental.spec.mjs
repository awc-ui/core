import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';
import { delayServerTransport } from './transport-latency.mjs';

scenario('Experimental MdMultiSelect projects keyed options and submits through the Server edit cut', engines, async ({ browser }, testInfo) => {
  testInfo.setTimeout(60_000);
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const transport = await delayServerTransport(page);
  try {
    await gateBlazor(page);
    await page.goto('/md-multi-select-experimental');
    await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
    const control = page.locator('awc-shell > awc-multi-select');
    const shell = page.locator('awc-shell[data-awc-kind="awc-multi-select"]');
    await expect(shell).toHaveCount(0);
    await page.evaluate(() => window.awcStartBlazor());
    await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 30_000 });
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
    await expect(control).toHaveRole('group');
    await expect(control).toHaveAccessibleName('Tag selection');

    const button = name => page.getByRole('button', { name, exact: true });
    const output = (id, value) => expect(page.getByTestId(id)).toHaveText(JSON.stringify(value));
    const nativeData = () => control.evaluate(host => new FormData(host.closest('form')).getAll('tags'));
    await expect(control).toHaveJSProperty('value', ['one']);
    await expect.poll(nativeData).toEqual(['one']);
    await output('selection', ['late', 'one']);
    await expect(page.getByTestId('validation')).toContainText('no longer available');

    await button('Toggle late option').click();
    await expect(control).toHaveJSProperty('value', ['late', 'one']);
    await expect(page.getByTestId('validation')).toBeEmpty();
    const retained = control.locator('awc-select-option[value="two"]');
    const original = await retained.elementHandle();
    await control.evaluate(host => { host.__initialValue = host.value; });
    await button('Reorder options').click();
    await expect.poll(() => control.locator('awc-select-option').evaluateAll(nodes => nodes.map(node => node.value)))
      .toEqual(['locked', 'two', 'one', 'late']);
    expect(await retained.evaluate((node, previous) => node === previous, original)).toBe(true);
    await button('Rerender parent').click();
    await expect(page.getByTestId('render-count')).toHaveText('1');
    expect(await control.evaluate(host => host.value === host.__initialValue)).toBe(true);

    await button('Toggle late option').click();
    await expect(control).toHaveJSProperty('value', ['one']);
    await output('selection', ['late', 'one']);
    await output('changes', []);
    await expect(page.getByTestId('modified')).toHaveText('False');

    // Keep the missing key visible in EditContext until the next real edit.
    await button('Toggle late option').click();
    await expect(control).toHaveJSProperty('value', ['late', 'one']);
    const trigger = control.locator('awc-text-field[part~=field] input');
    await trigger.press('ArrowDown');
    await expect(control.getByRole('option', { name: 'Locked' })).toHaveAttribute('aria-disabled', 'true');
    const two = control.getByRole('option', { name: /^Two/ });
    await expect(two).toBeVisible();
    await expect(two.getByText('Secondary tag', { exact: true })).toBeVisible();
    const icon = two.locator('[part~=option-icon]');
    await expect(icon).toHaveText('label');
    await expect(icon).toHaveCSS('color', 'rgb(255, 0, 0)');

    const before = transport.measure();
    // Dispatch a native option click and request submission in the same browser turn.
    await two.evaluate(option => {
      option.click();
      option.getRootNode().host.closest('form').requestSubmit();
    });
    await output('submitted', [['late', 'one', 'two']]);
    await output('changes', [['late', 'one', 'two']]);
    await expect(page.getByTestId('modified')).toHaveText('True');
    transport.assertUsed(before);

    await page.keyboard.press('Escape');
    await button('Native reset').click();
    await expect(control).toHaveJSProperty('value', ['late', 'one', 'two']);
    await expect.poll(nativeData).toEqual(['late', 'one', 'two']);
    await output('changes', [['late', 'one', 'two']]);
    await button('Reset model').click();
    await output('selection', ['one']);
    await expect(control).toHaveJSProperty('value', ['one']);
    await control.locator('[part~=clear]').click();
    await output('selection', []);
    await expect(page.getByTestId('validation')).toContainText('Please select');
  } finally {
    transport.stop();
    await context.close();
  }
});

scenario('Experimental MdMultiSelect recovers after a failed Core module', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const entry = /\/core\/components\/awc-multi-select(?:[.][^/.]+)?[.]js$/;
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto('/md-multi-select-experimental', { waitUntil: 'domcontentloaded' });
    const shell = page.locator('awc-shell[data-awc-kind="awc-multi-select"]');
    const failure = shell.locator('[data-awc-startup-failure]');
    await expect(failure).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('selection')).toHaveText('["late","one"]');
    await page.unroute(entry);
    await failure.getByRole('button', { name: 'Retry' }).click();
    await expect(failure).toHaveCount(0);
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(shell.locator('awc-multi-select')).toHaveJSProperty('value', ['one']);
  } finally { await page.close(); }
});

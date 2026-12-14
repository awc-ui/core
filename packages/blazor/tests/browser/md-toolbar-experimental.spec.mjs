import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

const path = '/md-toolbar-experimental';
const shellFor = page => page.locator('awc-shell[data-awc-kind="awc-toolbar"]');
const toolbarFor = page => shellFor(page).locator(':scope > awc-toolbar');
const action = (toolbar, name) => toolbar.getByRole('button', { name, exact: true });
const model = (page, commands) => expect(page.getByTestId('commands')).toHaveText(JSON.stringify(commands));

scenario('Experimental MdToolbar keeps Core roving focus and forwards keyed commands after reorder', engines, async ({ browser }, testInfo) => {
  testInfo.setTimeout(60_000);
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await gateBlazor(page);
    await page.goto(path);
    await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
    const shell = shellFor(page);
    await expect(shell).toHaveCount(0);
    await page.evaluate(() => window.awcStartBlazor());
    await expect(page.getByTestId('runtime')).toHaveText('Server');
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);

    const toolbar = toolbarFor(page);
    await expect(toolbar).toHaveRole('toolbar');
    await expect(toolbar).toHaveAccessibleName('Editing controls');
    await expect(toolbar).toHaveAttribute('aria-orientation', 'horizontal');
    const start = action(toolbar, 'Start');
    const write = action(toolbar, 'Write');
    const blocked = action(toolbar, 'Blocked');
    const tools = action(toolbar, 'Tools');
    const finish = action(toolbar, 'Finish');
    const button = name => page.getByRole('button', { name, exact: true });
    const boundary = name => page.getByRole('textbox', { name, exact: true });

    const slots = () => toolbar.evaluate(host => Array.from(host.shadowRoot.querySelectorAll('slot'),
      slot => [slot.name, slot.assignedElements().map(child => [child.value, child.localName, child.parentElement === host])]));
    await expect.poll(slots).toEqual([
      ['leading', [['start', 'awc-icon-button', true]]],
      ['', [['write', 'awc-button', true], ['blocked', 'awc-button', true], ['tools', 'awc-icon-button', true]]],
      ['trailing', [['finish', 'awc-button', true]]],
      ['fab', []],
    ]);
    await expect(blocked).toBeDisabled();
    await expect(start).toHaveAttribute('tabindex', '0');
    await expect(write).toHaveAttribute('tabindex', '-1');
    await boundary('Before toolbar').focus();
    await page.keyboard.press('Tab');
    await expect(start).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(write).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(tools).toBeFocused();
    await expect(tools).toHaveAttribute('tabindex', '0');
    await page.keyboard.press('Tab');
    await expect(boundary('After toolbar')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(tools).toBeFocused();
    await page.keyboard.press('Enter');
    await model(page, ['tools']);

    const oldTools = await tools.elementHandle();
    await button('Reverse actions').dispatchEvent('click');
    await expect.poll(async () => (await slots())[1][1].map(([key]) => key)).toEqual(['tools', 'blocked', 'write']);
    expect(await tools.evaluate((element, old) => element === old, oldTools)).toBe(true);
    await expect(tools).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(write).toBeFocused();
    await page.keyboard.press('End');
    await expect(finish).toBeFocused();
    await page.keyboard.press('Home');
    await expect(start).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(tools).toBeFocused();

    await button('Toggle tools disabled').dispatchEvent('click');
    await expect(tools).toBeDisabled();
    await expect(start).toHaveAttribute('tabindex', '0');
    await expect(start).toBeFocused();
    await button('Toggle vertical').dispatchEvent('click');
    await expect(toolbar).toHaveAttribute('aria-orientation', 'vertical');
    await page.keyboard.press('ArrowDown');
    await expect(write).toBeFocused();
    await toolbar.evaluate(host => host.addEventListener('mdClick', e => e.preventDefault(), { once: true }));
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await expect(finish).toBeFocused();
    await page.keyboard.press('Enter');
    await model(page, ['tools', 'finish']);
  } finally {
    await page.close();
  }
});

for (const missing of ['awc-toolbar', 'awc-icon-button']) {
  scenario(`Experimental MdToolbar recovers after a failed ${missing} module`, engines, async ({ browser }, testInfo) => {
    testInfo.setTimeout(60_000);
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const asset = new RegExp(`/core/components/${missing}(?:[.][^/.]+)?[.]js$`);
    try {
      let failures = 0;
      await page.route(asset, route => {
        failures++;
        return route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
      });
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      const shell = shellFor(page);
      const failure = shell.locator('[data-awc-startup-failure]');
      await expect(failure).toBeVisible({ timeout: 30_000 });
      expect(failures).toBeGreaterThan(0);
      await model(page, []);
      await page.unroute(asset);
      await failure.getByRole('button', { name: 'Retry' }).click();
      await expect(failure).toHaveCount(0);
      await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
      const start = action(toolbarFor(page), 'Start');
      await expect(start).toHaveAttribute('tabindex', '0');
      await start.press('Enter');
      await model(page, ['start']);
    } finally { await page.close(); }
  });
}

for (const semantics of ['toolbar', 'generic']) {
  scenario(`Experimental MdToolbar restores a replaced keyed action in ${semantics} semantics`, engines,
    async ({ browser }, testInfo) => {
      testInfo.setTimeout(60_000);
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      try {
        await page.goto(path);
        await expect(shellFor(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
        const toolbar = toolbarFor(page);
        const button = name => page.getByRole('button', { name, exact: true });
        if (semantics === 'generic') await button('Toggle generic').dispatchEvent('click');
        await expect(toolbar).toHaveAttribute('container-semantics', semantics);
        const write = action(toolbar, 'Write');
        const assertRoving = async key => {
          if (semantics === 'toolbar') {
            const stops = toolbar.locator(':scope > [tabindex="0"]');
            await expect(stops).toHaveCount(1);
            await expect(stops).toHaveAttribute('data-awc-child-key', key);
          }
        };
        await write.focus();
        await assertRoving('write');
        const commands = [];
        for (const tag of ['awc-icon-button', 'awc-button']) {
          await button('Toggle write icon').dispatchEvent('click');
          await expect(write).toHaveJSProperty('localName', tag);
          await expect(write).toBeFocused();
          await assertRoving('write');
          await page.keyboard.press('Enter');
          commands.push('write');
          await model(page, commands);
        }

        await button('Toggle write action').dispatchEvent('click');
        await expect(write).toHaveCount(0);
        if (semantics === 'toolbar') {
          await expect(action(toolbar, 'Start')).toBeFocused();
          await assertRoving('start');
        } else {
          await expect(page.locator('body')).toBeFocused();
        }
      } finally {
        await page.close();
      }
    });
}

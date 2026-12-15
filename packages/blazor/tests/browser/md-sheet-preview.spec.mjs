import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-sheet-preview';
const root = (page, id) => page.getByTestId(id);
const shell = (page, id) => root(page, id).locator('awc-shell');
const host = (page, id) => shell(page, id).locator(':scope > [data-awc-motion-ready]');
const control = (page, name) => page.getByRole('button', { name, exact: true });
const model = (page, id, value) => expect(page.getByTestId(id)).toHaveText(JSON.stringify(value));
const attached = (page, id) => expect(shell(page, id)).toHaveAttribute('data-awc-ready', /\battached\b/);
const commands = (page, value) => model(page, 'sheet-commands', value);
const completed = (page, value) => model(page, 'sheet-completed', value);

async function start(page) {
  await page.goto(path);
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  for (const id of ['side-sheet', 'bottom-sheet', 'top-dialog']) await attached(page, id);
}

scenario('Modal SideSheet, BottomSheet and Dialog share focus and scroll ownership', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await start(page);
    const side = host(page, 'side-sheet');
    const bottom = host(page, 'bottom-sheet');
    const dialog = host(page, 'top-dialog');
    const trigger = control(page, 'Open side sheet');
    const bottomTrigger = control(page, 'Open bottom above side');
    const dialogTrigger = control(page, 'Open dialog above bottom');
    const overflow = () => page.evaluate(() => [document.body.style.overflowX, document.body.style.overflowY]);
    await page.evaluate(() => {
      document.body.style.overflowX = 'auto';
      document.body.style.overflowY = 'scroll';
    });

    await trigger.press('Enter');
    await expect(side.getByRole('dialog')).toHaveAccessibleName('Side sheet');
    await bottomTrigger.press('Enter');
    await expect(side).toHaveAttribute('data-awc-overlay-covered', '');
    await expect(bottom.getByRole('dialog')).toHaveAccessibleName('Bottom sheet');
    await dialogTrigger.press('Enter');
    await expect(bottom).toHaveAttribute('data-awc-overlay-covered', '');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    expect(await overflow()).toEqual(['hidden', 'hidden']);
    await page.keyboard.press('Escape');
    await expect(dialogTrigger).toBeFocused();
    await expect(page.getByTestId('bottom-state')).toHaveText('open');
    await completed(page, ['dialog']);
    expect(await overflow()).toEqual(['hidden', 'hidden']);

    await page.keyboard.press('Escape');
    await expect(bottomTrigger).toBeFocused();
    await expect(page.getByTestId('side-state')).toHaveText('open');
    await completed(page, ['dialog', 'bottom']);
    expect(await overflow()).toEqual(['hidden', 'hidden']);

    await page.keyboard.press('Escape');
    await completed(page, ['dialog', 'bottom', 'side']);
    await expect(trigger).toBeFocused();
    expect(await overflow()).toEqual(['auto', 'scroll']);
    await commands(page, ['dialog:Escape', 'bottom:Escape', 'side:Escape']);
  } finally { await page.close(); }
});

scenario('Standard SideSheet stays inline and honors native cancellation before the managed reason', engines,
  async ({ browser }) => {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    try {
      await start(page);
      const side = host(page, 'side-sheet');
      const trigger = control(page, 'Open side sheet');
      const close = side.getByRole('button', { name: 'Close side sheet' });
      await page.getByRole('checkbox', { name: 'Modal side sheet' }).uncheck();
      await trigger.press('Enter');
      await expect(side.getByRole('region')).toHaveAccessibleName('Side sheet');
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(side).toHaveJSProperty('open', true);
      await side.evaluate(element => element.addEventListener('mdCancel', event => event.preventDefault(), { once: true }));
      await close.press('Enter');
      await expect(side).toHaveJSProperty('open', true);
      await commands(page, []);
      await close.press('Enter');
      await commands(page, ['side:CloseButton']);
      await completed(page, ['side']);
    } finally { await page.close(); }
  });

scenario('BottomSheet cancels a guarded drag, then completes detached drag dismissal', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await start(page);
    const bottom = host(page, 'bottom-sheet');
    const trigger = control(page, 'Open bottom sheet');
    const guard = page.getByRole('checkbox', { name: 'Block bottom sheet dismissal' });
    const handle = bottom.locator('[part=drag-handle]');
    const drag = async () => {
      const bounds = await handle.boundingBox();
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      expect(y + 115).toBeLessThan(await page.evaluate(() => innerHeight));
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 115, { steps: 5 });
      await page.mouse.up();
    };

    await page.getByRole('checkbox', { name: 'Detached bottom sheet' }).check();
    await guard.check();
    await trigger.press('Enter');
    await expect(bottom).toHaveAttribute('variant', 'detached');
    await expect(handle).toBeVisible();
    await drag();
    await expect(bottom).toHaveJSProperty('open', true);
    await expect(bottom.locator('[part=container]')).not.toHaveAttribute('style', /translateY/);
    await commands(page, []);

    // The guard is outside the modal. Update the app control without moving modal focus.
    await guard.evaluate(element => {
      element.checked = false;
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(guard).not.toBeChecked();
    await drag();
    await commands(page, ['bottom:Drag']);
    await completed(page, ['bottom']);
    await expect(trigger).toBeFocused();
  } finally { await page.close(); }
});

for (const kind of ['side', 'bottom']) {
  scenario(`Experimental ${kind} sheet exposes Retry after its Core module is missing`, engines,
    async ({ browser }, testInfo) => {
      testInfo.setTimeout(60_000);
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      const asset = new RegExp(`/core/components/awc-${kind}-sheet(?:[.][^/.]+)?[.]js$`);
      try {
        await page.route(asset, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
        await page.goto(path);
        const notice = root(page, `${kind}-sheet`).locator('[data-awc-startup-failure]');
        await expect(notice).toBeVisible({ timeout: 30_000 });
        await page.unroute(asset);
        await notice.getByRole('button', { name: 'Retry' }).click();
        await attached(page, `${kind}-sheet`);
        await expect(notice).toHaveCount(0);
        await control(page, `Open ${kind} sheet`).press('Enter');
        await expect(host(page, `${kind}-sheet`).getByRole('dialog')).toBeVisible();
      } finally { await page.close(); }
    },
  );
}

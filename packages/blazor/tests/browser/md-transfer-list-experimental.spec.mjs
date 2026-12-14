import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayServerTransport } from './transport-latency.mjs';

const path = '/md-transfer-list-experimental';
const shell = page => page.locator('awc-shell[data-awc-kind="awc-transfer-list"]');
const listbox = (page, name) => page.getByRole('listbox', { name, exact: true });
const option = (page, side, name) => listbox(page, side).getByRole('option', { name, exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const model = page => page.getByTestId('transfer-model');
const saved = page => page.getByTestId('transfer-saved');
const nativeFieldNames = page => shell(page).evaluate(host =>
  Array.from(new FormData(host.closest('form')).keys()));

async function open(page) {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 30_000 });
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
  await expect(page.getByRole('group', { name: 'Team roster', exact: true })).toBeVisible();
  await expect(option(page, 'Assigned', 'Beta')).toBeVisible();
  await expect(model(page)).toHaveText('beta');
}

scenario('Experimental MdTransferList flushes a keyboard-selected move into EditForm as one ordered array', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    let transport;
    try {
      transport = await delayServerTransport(page);
      await open(page);
      await expect(option(page, 'Available', 'Gamma')).toHaveAttribute('aria-disabled', 'true');
      for (const name of ['Delta', 'Alpha']) {
        const row = option(page, 'Available', name);
        await row.press('Space');
        await expect(row).toHaveAttribute('aria-selected', 'true');
      }
      await expect(model(page)).toHaveText('beta');

      const originalFieldNames = await nativeFieldNames(page);
      const before = transport.measure();
      // Start submit in the same task as the native mover's activation.
      const moveRight = button(page, 'Move selected to target');
      await expect(moveRight).toBeEnabled();
      await moveRight.evaluate(mover => {
        mover.click();
        document.querySelector('awc-shell[data-awc-kind="awc-transfer-list"]').closest('form').requestSubmit();
      });
      await expect(saved(page)).toHaveText('beta, delta, alpha');
      await expect(model(page)).toHaveText('beta, delta, alpha');
      transport.assertUsed(before);
      expect(await nativeFieldNames(page)).toEqual(originalFieldNames);

      await option(page, 'Assigned', 'Delta').press('Space');
      const moveLeft = button(page, 'Move selected to source');
      await expect(moveLeft).toBeEnabled();
      await moveLeft.press('Enter');
      await expect(option(page, 'Available', 'Delta')).toBeVisible();
      await expect(model(page)).toHaveText('beta, alpha');
    } finally {
      transport?.stop();
      await page.close();
    }
  });

scenario('Experimental MdTransferList keeps checks keyed during reorder and retains unavailable model keys', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    try {
      await open(page);
      const alpha = option(page, 'Available', 'Alpha');
      await alpha.press('Space');
      await button(page, 'Reverse choices').click();
      await expect(listbox(page, 'Available').getByRole('option').first()).toHaveAccessibleName('Delta');
      await expect(alpha).toHaveAttribute('aria-selected', 'true');
      await expect(model(page)).toHaveText('beta');

      await button(page, 'Hide Beta').click();
      await expect(page.getByRole('option', { name: 'Beta', exact: true })).toHaveCount(0);
      await expect(model(page)).toHaveText('beta');
      const moveRight = button(page, 'Move selected to target');
      await expect(moveRight).toBeEnabled();
      await moveRight.press('Enter');
      await expect(model(page)).toHaveText('beta, alpha');

      await button(page, 'Show Beta').click();
      await expect(option(page, 'Assigned', 'Beta')).toHaveAttribute('aria-selected', 'false');
      await expect(option(page, 'Assigned', 'Alpha')).toHaveAttribute('aria-selected', 'false');
      await button(page, 'Clear from model').click();
      await expect(model(page)).toHaveText('none');
      await expect(option(page, 'Available', 'Beta')).toBeVisible();
    } finally {
      await page.close();
    }
  });

scenario('Experimental MdTransferList recovers from a failed Core module', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const entry = /\/core\/components\/awc-transfer-list(?:[.][^/.]+)?[.]js$/;
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto('/md-transfer-list-experimental', { waitUntil: 'domcontentloaded' });
    const wrapper = page.locator('awc-shell[data-awc-kind="awc-transfer-list"]');
    const failure = wrapper.locator('[data-awc-startup-failure]');
    await expect(failure).toBeVisible({ timeout: 30_000 });
    await page.unroute(entry);
    await failure.getByRole('button', { name: 'Retry' }).click();
    await expect(failure).toHaveCount(0);
    await expect(wrapper).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
    await expect(wrapper.locator('awc-transfer-list')).toHaveJSProperty('value', ['beta']);
  } finally { await page.close(); }
});

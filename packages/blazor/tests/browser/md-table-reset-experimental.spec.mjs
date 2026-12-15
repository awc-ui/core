import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/table-window-review-probe';
const shellFor = page => page.locator('awc-shell[data-awc-kind="awc-table-container"]');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const model = page => page.getByTestId('events');
const row = (page, key) => shellFor(page).locator(`awc-table-row[data-awc-child-key="${key}"]`);

function holdOneCommand() {
  const send = WebSocket.prototype.send;
  const decoder = new TextDecoder();
  let armed;
  let holding;

  WebSocket.prototype.send = function(data) {
    const frame = typeof data === 'string' ? data
      : data instanceof ArrayBuffer || ArrayBuffer.isView(data) ? decoder.decode(data) : '';
    if (armed && frame.includes('command') && frame.includes(armed)) {
      holding = { name: armed, send: () => send.call(this, data) };
      armed = undefined;
      return;
    }
    return send.call(this, data);
  };

  window.tableCommandDelay = {
    arm(name) { armed = name; },
    holding() { return holding?.name; },
    release() {
      const pending = holding;
      holding = undefined;
      pending.send();
    },
  };
}

async function start(page) {
  await page.addInitScript(holdOneCommand);
  await page.goto(path);
  await expect(shellFor(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(row(page, 'r3')).toHaveAttribute('aria-rowindex', '5');
}

async function hold(page, name, gesture) {
  await page.evaluate(name => window.tableCommandDelay.arm(name), name);
  await gesture();
  await expect.poll(() => page.evaluate(() => window.tableCommandDelay.holding())).toBe(name);
}

async function reset(page) {
  const attachment = await shellFor(page).getAttribute('data-awc-attach');
  await button(page, 'Reset window and count').dispatchEvent('click');
  await expect(page.getByTestId('state')).toHaveText('0:2:0:1:True');
  await expect(row(page, 'r3')).toHaveCount(0);
  await expect(row(page, 'r0')).toHaveAttribute('aria-rowindex', '2');
  await expect(shellFor(page).locator('awc-table-pagination')).toHaveAttribute('page', '0');
  await expect(shellFor(page)).toHaveAttribute('data-awc-attach', attachment);
}

for (const name of ['mdPageChange', 'mdExpandRequest', 'mdSelectionChange', 'mdSortChange']) {
  scenario(`Experimental table rejects delayed ${name} after a connected window reset`, engines,
    async ({ browser }, testInfo) => {
      const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
      try {
        await start(page);
        const sort = shellFor(page).locator('awc-table-sort-label[column=name]');
        const sortHeader = sort.locator('..');
        const before = [];
        if (name === 'mdPageChange') {
          // A normal accepting callback writes the proposed value to the pager.
          await button(page, 'Apply page proposals').dispatchEvent('click');
        }
        if (name === 'mdSortChange') {
          await sort.press('Enter');
          before.push('sort:name:Ascending;offset:3');
          await expect(sortHeader).toHaveAttribute('aria-sort', 'ascending');
        }
        await hold(page, name, () => {
          if (name === 'mdPageChange') return button(page, 'Next page').press('Enter');
          if (name === 'mdExpandRequest') return button(page, 'Details for r3').press('Enter');
          if (name === 'mdSortChange') return sort.press('Enter');
          return page.getByRole('checkbox', { name: 'Select r3', exact: true }).press('Space');
        });
        await expect(model(page)).toHaveText(JSON.stringify(before));
        await reset(page);

        // A fresh command on the same connection confirms delivery progressed
        // past the held command, without a timing-based absence assertion.
        await page.evaluate(() => window.tableCommandDelay.release());
        await page.getByRole('checkbox', { name: 'Select r0', exact: true }).press('Space');
        await expect(model(page)).toHaveText(JSON.stringify([...before, 'selection:r0;offset:0']));
        await expect(sortHeader).toHaveAttribute('aria-sort', 'none');
        if (name === 'mdExpandRequest') {
          await button(page, 'Restore original window').dispatchEvent('click');
          await expect(button(page, 'Details for r3')).toHaveAttribute('aria-expanded', 'false');
        }
      } finally { await page.close(); }
    });
}

scenario('Experimental table delivers a held disclosure command for a retained row after reorder', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      await start(page);
      await button(page, 'Show two retained rows').dispatchEvent('click');
      await expect(row(page, 'r4')).toHaveCount(1);
      const original = await row(page, 'r3').elementHandle();
      await hold(page, 'mdExpandRequest', () => button(page, 'Details for r3').press('Enter'));
      await button(page, 'Reverse retained rows').dispatchEvent('click');
      await expect(row(page, 'r3')).toHaveAttribute('aria-rowindex', '6');
      expect(await row(page, 'r3').evaluate((node, old) => node === old, original)).toBe(true);
      await page.evaluate(() => window.tableCommandDelay.release());
      await expect(model(page)).toHaveText('["expand:r3:True;offset:3"]');
      await expect(button(page, 'Details for r3')).toHaveAttribute('aria-expanded', 'true');
    } finally { await page.close(); }
  });

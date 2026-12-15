import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

const modes = [
  { path: 'server', runtime: 'Server' },
  { path: 'wasm', runtime: 'WebAssembly' },
  { path: 'auto', runtime: 'Server' },
  { path: 'auto', runtime: 'WebAssembly', warm: true },
];

for (const { path, runtime, warm } of modes) {
  scenario(`FR-25 record replacement and keyed reorder on ${path} (${runtime})`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      const probe = page.getByTestId('replacement');
      const channels = await observeControlChannel(page, 0);
      if (warm) {
        await page.goto('/md-text-field-replacement/wasm');
        await expect(probe).toHaveAttribute('data-renderer', 'WebAssembly', { timeout: 30_000 });
      }
      await page.goto('/md-text-field-replacement/' + path);
      await expect(probe).toHaveAttribute('data-renderer', runtime, { timeout: 30_000 });
      await expect(page.locator('awc-shell[data-awc-ready~="attached"]')).toHaveCount(3);
      const attached = page.getByRole('textbox', { name: 'Record name' });
      const original = page.getByTestId('old-record');
      const current = page.getByTestId('current-record');
      const state = page.getByTestId('old-state');

      await attached.fill('Before replacement');
      await expect(state).toHaveText('pending');
      await expect(original).toHaveText('Record A');
      await page.getByRole('button', { name: 'Replace record' }).click();
      await expect(attached).toHaveValue('Record B');
      await page.getByRole('button', { name: 'Finish old validation' }).click();
      await expect(state).toHaveText('released');
      await attached.fill('After replacement');
      await expect(current).toHaveText('After replacement');
      await expect(attached).toHaveValue('After replacement');
      await expect(original).toHaveText('Record A');
      const edits = (await channels.calls()).map(call => call.message).filter(message => message.type === 'edit');
      const issuedBefore = edits.find(message => message.value === 'Before replacement');
      const issuedAfter = edits.find(message => message.value === 'After replacement');
      expect(issuedAfter.bindingGeneration).toBeGreaterThan(issuedBefore.bindingGeneration);
      expect(issuedAfter.baseRevision).toBe(issuedBefore.baseRevision);

      const north = page.getByRole('textbox', { name: 'north' });
      const south = page.getByRole('textbox', { name: 'south' });
      const rowOrder = page.locator('awc-shell:has(> awc-text-field:is(#north, #south))');
      const identities = () => rowOrder.evaluateAll(elements => elements.map(element => element.getAttribute('data-awc-id')));
      await north.fill('Edited north');
      await expect(north).toHaveValue('Edited north');
      const before = await identities();
      expect(before).toHaveLength(2);
      await page.getByRole('button', { name: 'Reverse rows' }).click();
      await expect.poll(identities).toEqual([...before].reverse());
      await expect(north).toHaveValue('Edited north');
      await expect(south).toHaveValue('South');
    } finally {
      await context.close();
    }
  });
}

for (const { path, runtime, warm } of modes) {
  scenario(`FR-25 replacing EditContext while validation is pending on ${path} (${runtime})`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      const probe = page.getByTestId('replacement');
      if (warm) {
        await page.goto('/md-text-field-replacement/wasm?form=true');
        await expect(probe).toHaveAttribute('data-renderer', 'WebAssembly', { timeout: 30_000 });
      }
      await page.goto('/md-text-field-replacement/' + path + '?form=true');
      await expect(probe).toHaveAttribute('data-renderer', runtime, { timeout: 30_000 });
      const shell = probe.locator('form awc-shell[data-awc-ready~="attached"]');
      const editor = shell.getByRole('textbox', { name: 'Record name' });
      await expect(shell).toHaveCount(1);
      const original = await shell.getAttribute('data-awc-id');
      await editor.fill('Old context draft');
      await expect(probe.getByTestId('old-state')).toHaveText('pending');

      await probe.getByRole('button', { name: 'Replace record' }).click();
      await expect(editor).toHaveValue('Record B');
      await expect(shell).not.toHaveAttribute('data-awc-id', original);
      await probe.getByRole('button', { name: 'Finish old validation' }).click();
      await expect(probe.getByTestId('old-state')).toHaveText('released');

      await editor.fill('New context draft');
      await expect(probe.getByTestId('current-record')).toHaveText('New context draft');
      await expect(probe.getByTestId('old-record')).toHaveText('Record A');
      await expect(probe.locator('form .validation-message')).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
}

for (const virtualized of [true, false]) {
  const layout = virtualized ? 'offscreen virtualized' : 'unkeyed';
  scenario(`FR-25 an ${layout} replacement cannot receive pending validation for the old row`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      const query = virtualized ? 'virtual=true' : 'unkeyed=true';
      await page.goto('/md-text-field-replacement/server?' + query);
      const probe = page.getByTestId('virtual-replacement');
      const viewport = probe.getByTestId('virtual-window');
      const editor = viewport.getByRole('textbox', { name: 'Record 0', exact: true });
      const otherRow = virtualized ? 25 : 1;
      const untouched = viewport.getByRole('textbox', { name: `Record ${otherRow}`, exact: true });
      await expect(probe).toHaveAttribute('data-renderer', 'Server');
      await expect(editor).toHaveValue('Record A');
      await editor.fill('Pending old row');
      await expect(probe.getByTestId('virtual-old-state')).toHaveText('pending');

      if (virtualized) {
        await viewport.evaluate(element => { element.scrollTop = 2000; });
        await expect(editor).toHaveCount(0);
      }
      await expect(untouched).toHaveValue(`Row ${otherRow}`);
      await probe.getByRole('button', { name: 'Replace first record' }).click();
      if (!virtualized) await expect(editor).toHaveValue('Record B');
      await probe.getByRole('button', { name: 'Finish old validation' }).click();
      await expect(probe.getByTestId('virtual-old-state')).toHaveText('released');
      await expect(untouched).toHaveValue(`Row ${otherRow}`);

      if (virtualized) await viewport.evaluate(element => { element.scrollTop = 0; });
      await expect(editor).toHaveValue('Record B');
      await editor.fill('Saved new row');
      await expect(probe.getByTestId('virtual-first-record')).toHaveText('Saved new row');
      await expect(probe.getByTestId('virtual-old-record')).toHaveText('Record A');
    } finally {
      await context.close();
    }
  });
}

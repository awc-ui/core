import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

scenario('FR-35 separate Server and WebAssembly roots keep isolated models through mounts and history', engines,
  async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const unexpectedRenders = [];
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('request', request => {
      if (/\/(?:api\/awc|spike\/ownership)\/render\b/.test(new URL(request.url()).pathname)) {
        unexpectedRenders.push(request.url());
      }
    });
    const server = page.getByTestId('server');
    const wasm = page.getByTestId('wasm');
    const editor = root => root.getByRole('textbox', { name: /name/ });
    const shell = root => root.locator('awc-shell[data-awc-ready~="attached"]');
    const typeAtEnd = async (root, key) => {
      const input = editor(root);
      await input.focus();
      await input.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
      await input.press(key);
    };
    try {
      await page.goto('/control-roots/alpha');
      await expect(server).toHaveAttribute('data-renderer', 'Server');
      await expect(wasm).toHaveAttribute('data-renderer', 'WebAssembly', { timeout: 30_000 });
      await expect(shell(server)).toHaveCount(1);
      await expect(shell(wasm)).toHaveCount(1);
      const initialServerId = await shell(server).getAttribute('data-awc-id');
      const initialWasmId = await shell(wasm).getAttribute('data-awc-id');
      expect(initialWasmId).not.toBe(initialServerId);

      await typeAtEnd(server, 'x');
      await expect(server.getByTestId('model')).toHaveText('alpha serverx');
      await expect(wasm.getByTestId('model')).toHaveText('alpha wasm');
      await typeAtEnd(wasm, 'y');
      await expect(wasm.getByTestId('model')).toHaveText('alpha wasmy');
      await expect(server.getByTestId('edits')).toHaveText('1');
      await expect(wasm.getByTestId('edits')).toHaveText('1');

      await wasm.getByRole('button', { name: 'Toggle extra' }).click();
      await expect(shell(wasm)).toHaveCount(2);
      await expect(wasm.getByRole('textbox', { name: 'wasm extra' })).toHaveValue('alpha extra');
      await wasm.getByRole('button', { name: 'Toggle extra' }).click();
      await expect(shell(wasm)).toHaveCount(1);
      await expect(shell(wasm)).toHaveAttribute('data-awc-id', initialWasmId);
      await expect(shell(server)).toHaveAttribute('data-awc-id', initialServerId);

      await page.getByRole('link', { name: 'Record beta' }).click();
      await expect(editor(server)).toHaveValue('beta server');
      await expect(editor(wasm)).toHaveValue('beta wasm');
      await page.goBack();
      await expect(editor(server)).toHaveValue('alpha server');
      await expect(editor(wasm)).toHaveValue('alpha wasm');
      await page.goForward();
      await expect(editor(server)).toHaveValue('beta server');
      await expect(editor(wasm)).toHaveValue('beta wasm');
      const ids = await page.locator('awc-shell').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-awc-id')));
      expect(ids).toHaveLength(2);
      expect(new Set(ids).size).toBe(2);
      expect(unexpectedRenders).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

scenario('FR-35 virtualization disposes offscreen leases and restores the correct record on remount', engines,
  async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto('/control-virtualization');
      const viewport = page.getByTestId('window');
      const firstRow = viewport.locator('[data-record="0"]');
      const firstInput = firstRow.getByRole('textbox', { name: 'Record 0', exact: true });
      const firstShell = firstRow.locator('awc-shell[data-awc-ready~="attached"]');
      await expect(firstShell).toHaveCount(1);
      const firstId = await firstShell.getAttribute('data-awc-id');
      await firstInput.focus();
      await firstInput.evaluate(input => input.setSelectionRange(input.value.length, input.value.length));
      await firstInput.press('x');
      await expect(page.getByTestId('edits')).toHaveText('1');
      await expect(firstInput).toHaveValue('Value 0x');

      await viewport.evaluate(element => { element.scrollTop = 2_000; });
      await expect(firstRow).toHaveCount(0);
      await expect(viewport.getByRole('textbox', { name: 'Record 25', exact: true })).toHaveValue('Value 25');
      await expect.poll(() => page.evaluate(id =>
        window[Symbol.for('awc.blazor.ownership')].controlIds().includes(id), firstId)).toBe(false);

      await viewport.evaluate(element => { element.scrollTop = 0; });
      await expect(firstShell).toHaveCount(1);
      await expect(firstInput).toHaveValue('Value 0x');
      const active = await viewport.locator('awc-shell').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-awc-id')));
      expect(active.length).toBeLessThan(15);
      expect(new Set(active).size).toBe(active.length);
      await expect(page.getByTestId('edits')).toHaveText('1');
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

scenario('FR-26 two fields with the same ordinary binding keep independent edit sequences', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto('/md-text-field-shared-value');
    await expect(page.locator('awc-shell[data-awc-ready~="attached"]')).toHaveCount(2);
    const primary = page.getByRole('textbox', { name: 'Primary' });
    const secondary = page.getByRole('textbox', { name: 'Secondary' });
    const edits = [[primary, secondary, 'A', 'SharedA'], [secondary, primary, 'B', 'SharedAB']];
    for (const [editor, mirror, key, expected] of edits) {
      await editor.focus();
      await editor.evaluate(element => element.setSelectionRange(element.value.length, element.value.length));
      await editor.press(key);
      await expect(page.getByTestId('shared-value')).toHaveText(expected);
      await expect(mirror).toHaveValue(expected);
    }
    await expect(page.getByTestId('shared-edits')).toHaveText('2');
    const identities = await page.locator('awc-shell').evaluateAll(elements => elements.map(element => element.getAttribute('data-awc-id')));
    expect(new Set(identities).size).toBe(2);
  } finally {
    await context.close();
  }
});

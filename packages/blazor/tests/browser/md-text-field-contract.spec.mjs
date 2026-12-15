import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

async function allowCore(page) {
  await page.evaluate(async () => {
    const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
    const asset = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-text-field.js`, document.baseURI);
    const { defineCustomElement } = await import(asset.href);
    if (!customElements.get('awc-text-field')) defineCustomElement();
  });
}

for (const [reset, expected] of [['same', 'Initial name'], ['different', 'Name from the app']]) {
  scenario(`An authoritative ${reset}-value reset before attach supersedes the native draft`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await gateBlazor(page);
      await page.goto(`/md-text-field-contract?ResetAtActivation=${reset}`, { waitUntil: 'commit' });
      await allowCore(page);
      const input = page.getByRole('textbox', { name: 'Display name' });
      await expect(input).toBeEditable();
      await expect(input).toHaveValue('Initial name');
      await input.fill('Draft made before Blazor');
      await expect(page.getByTestId('model-revision')).toHaveText('0');
      await expect(page.getByTestId('accepted-count')).toHaveText('0');

      await page.evaluate(() => window.awcStartBlazor());
      const shell = page.getByTestId('contract-lab').locator('awc-shell');
      await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(input).toHaveValue(expected);
      await expect(input).toBeFocused();
      await expect(page.getByTestId('model-value')).toHaveText(expected);
      await expect(page.getByTestId('model-revision')).toHaveText('1');
      await expect(page.getByTestId('accepted-count')).toHaveText('0');

      await input.evaluate(editor => {
        window.awcContractInputs = [];
        editor.addEventListener('input', event => {
          if (event.isTrusted) window.awcContractInputs.push(event.target.value);
        });
      });
      await input.press('End');
      await input.press('Space');
      await expect(page.getByTestId('accepted-count')).toHaveText('1');
      await expect(page.getByTestId('model-value')).toHaveText(expected);
      await expect(input).toHaveValue(expected);
      expect(await page.evaluate(() => window.awcContractInputs)).toEqual([expected + ' ']);
    } finally {
      await context.close();
    }
  });
}

scenario('Same-value reset supersedes an async edit whose acceptance continues after reset', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto('/md-text-field-contract');
    const input = page.getByRole('textbox', { name: 'Display name' });
    await expect(page.getByTestId('contract-lab').locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await page.getByTestId('hold-acceptance').check();
    await input.evaluate(editor => {
      editor.focus();
      editor.setSelectionRange(editor.value.length, editor.value.length);
    });
    await input.press('x');
    await expect(page.getByTestId('held-edits')).toHaveText('1');
    await expect(page.getByTestId('model-value')).toHaveText('Initial name');

    await page.getByTestId('same-reset').click();
    await expect(input).toHaveValue('Initial name');
    await expect(page.getByTestId('last-outcome')).toHaveText('Superseded');
    await page.getByTestId('hold-acceptance').uncheck();
    await input.evaluate(editor => {
      editor.focus();
      editor.setSelectionRange(editor.value.length, editor.value.length);
    });
    await input.press('y');
    await expect(page.getByTestId('model-value')).toHaveText('Initial namey');

    await page.getByTestId('release-acceptance').click();
    await expect(page.getByTestId('held-edits')).toHaveText('0');
    await expect(page.getByTestId('accepted-count')).toHaveText('1');
    await expect(page.getByTestId('model-value')).toHaveText('Initial namey');
    await expect(input).toHaveValue('Initial namey');
  } finally {
    await context.close();
  }
});

scenario('Rejected acceptance keeps the model and clears its EditForm message on the next commit', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto('/md-text-field-contract');
    const validationMessage = page.locator("#text-field-acceptance .validation-message");
    const input = page.getByRole('textbox', { name: 'Display name' });
    await expect(page.getByTestId('contract-lab').locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await input.fill('invalid');
    await expect(page.getByTestId('last-outcome')).toHaveText('Rejected');
    await expect(page.getByTestId('model-value')).toHaveText('Initial name');
    await expect(validationMessage).toHaveText('Enter a display name.');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('accepted-count')).toHaveText('0');

    await expect(input).toHaveValue('invalid');
    await input.evaluate(editor => editor.setSelectionRange(editor.value.length, editor.value.length));
    await input.press('s');
    await expect(page.getByTestId('last-outcome')).toHaveText('Accepted');
    await expect(page.getByTestId('model-value')).toHaveText('invalids');
    await expect(validationMessage).toHaveCount(0);
    await expect(input).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('accepted-count')).toHaveText('1');
  } finally {
    await context.close();
  }
});

scenario('An authoritative reset supersedes a native composition before attachment without leaving the field unfocused',
  ['chromium'], async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    try {
      await gateBlazor(page);
      await page.goto('/md-text-field-contract?ResetAtActivation=different', { waitUntil: 'commit' });
      await allowCore(page);
      const input = page.getByRole('textbox', { name: 'Display name' });
      await expect(input).toBeEditable();
      await input.press('ControlOrMeta+a');
      await session.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
      await expect(input).toHaveValue('に');
      await expect(page.getByTestId('accepted-count')).toHaveText('0');

      await page.evaluate(() => window.awcStartBlazor());
      await expect(page.getByTestId('contract-lab').locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(input).toHaveValue('Name from the app');
      await expect(input).toBeFocused();
      await expect(page.getByTestId('accepted-count')).toHaveText('0');

      await input.press('ControlOrMeta+a');
      await session.send('Input.imeSetComposition', { text: '日本', selectionStart: 2, selectionEnd: 2 });
      await session.send('Input.insertText', { text: '日本' });
      await expect(input).toHaveValue('日本');
      await expect(page.getByTestId('model-value')).toHaveText('日本');
      await expect(page.getByTestId('accepted-count')).toHaveText('1');
    } finally {
      await session.detach();
      await context.close();
    }
  }, {
    omitted: {
      firefox: { failure: 'Firefox does not expose Chromium’s native composition commands.', story: '3.2' },
      webkit: { failure: 'WebKit does not expose Chromium’s native composition commands. Safari/iOS keyboard behavior requires a device test.', story: '3.2' },
    },
  });

import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const large = 'à漢 Ω \\"'.repeat(5000);
const oversized = '語'.repeat(100_000);
const unsafeEditNotice = '[data-awc-edit-too-large]';

scenario('MdTextField commits a large Server paste through the bounded Edit stream', engines, async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto('/md-text-field-binding/server/prerender-on?provider=browser');
    const lab = page.locator('#md-text-field-binding-lab');
    await expect(lab).toHaveAttribute('data-renderer', 'Server');
    const shell = lab.locator('awc-shell');
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    const input = shell.locator('awc-text-field input');
    await input.fill(large);
    await expect(page.getByTestId('commit-count')).toHaveText('1');
    expect(await page.getByTestId('text-model').evaluate((model, expected) => model.textContent === expected, large)).toBe(true);

    await input.fill(oversized);
    await expect(shell.getByRole('alert')).toHaveText(/too large to save/i);
    await expect(page.getByTestId('commit-count')).toHaveText('1');
    expect(await input.evaluate((element, expected) => element.value === expected, oversized)).toBe(true);
    expect(await page.getByTestId('text-model').evaluate((model, expected) => model.textContent === expected, large)).toBe(true);

    await input.fill('Shortened draft');
    await expect(page.getByTestId('commit-count')).toHaveText('2');
    await expect(page.getByTestId('text-model')).toHaveText('Shortened draft');
    await expect(shell.locator(unsafeEditNotice)).toHaveCount(0);
  } finally {
    await context.close();
  }
});

scenario('FR-19 an oversized Server draft holds the form until the user can correct it', engines, async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto('/submit-flush-lab?ordinary=true');
    const form = page.locator('#submit-flush-lab');
    const input = form.getByRole('textbox', { name: 'Name', exact: true });
    const requests = page.getByTestId('submit-count');
    await expect(form.locator('awc-shell[data-awc-kind="awc-text-field"]').first()).toHaveAttribute('data-awc-ready', /\battached\b/);
    await input.fill(oversized);
    await expect(form.locator(unsafeEditNotice)).toBeVisible();
    await form.evaluate(element => element.requestSubmit());
    await expect(form.locator('[data-awc-submit-pending]')).toBeVisible();
    await expect(requests).toHaveText('0');
    expect(await input.evaluate(element => element.value.length)).toBe(oversized.length);
  } finally {
    await context.close();
  }
});

for (const failure of ['before admission', 'after commitment']) {
  scenario(`MdTextField reconciles the same large Edit after failure ${failure}`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto('/md-text-field-binding/server/prerender-on?provider=browser');
      const shell = page.locator('#md-text-field-binding-lab awc-shell');
      await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
      await page.evaluate(failure => {
        const runtime = window.DotNet;
        const prototype = runtime.DotNetObject.prototype;
        const invoke = prototype.invokeMethodAsync;
        prototype.invokeMethodAsync = async function (name, ...args) {
          if (name !== 'ReceiveEditStream') return invoke.call(this, name, ...args);
          prototype.invokeMethodAsync = invoke;
          if (failure === 'before admission') {
            const corrupted = runtime.createJSStreamReference(new Blob(['incomplete Edit JSON']));
            try {
              return await invoke.call(this, name, corrupted, args[1]);
            } finally {
              runtime.disposeJSObjectReference(corrupted);
            }
          }
          await invoke.call(this, name, ...args);
          throw new Error('Test withheld the result after the .NET callback');
        };
      }, failure);

      const input = shell.locator('awc-text-field input');
      const commits = page.getByTestId('commit-count');
      await input.fill(large);
      const retry = shell.getByRole('button', { name: 'Retry' });
      await expect(retry).toBeVisible();
      await expect(commits).toHaveText(failure === 'before admission' ? '0' : '1');
      await retry.click();
      await expect(retry).toHaveCount(0);
      await expect(commits).toHaveText('1');
      expect(await page.getByTestId('text-model').evaluate((model, expected) => model.textContent === expected, large)).toBe(true);
      await expect(shell.locator('[data-awc-edit-unresolved]')).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
}

scenario('FR-19 submit releases once after a streamed Server draft commits', engines, async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto('/submit-flush-lab?ordinary=true');
    const form = page.locator('#submit-flush-lab');
    await expect(form.locator('awc-shell[data-awc-kind="awc-text-field"]').first()).toHaveAttribute('data-awc-ready', /\battached\b/);
    await form.getByRole('textbox', { name: 'Name', exact: true }).fill(large);
    await form.evaluate(element => element.requestSubmit());
    await expect(page.getByTestId('submit-count')).toHaveText('1');
    expect(await page.getByTestId('saved-value').evaluate((model, expected) => model.textContent === expected, large)).toBe(true);
  } finally {
    await context.close();
  }
});

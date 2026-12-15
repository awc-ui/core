import { expect } from '@playwright/test';
import { scenario } from './scenario.mjs';
import { delayServerTransport, observeControlChannel as delayWebAssemblyChannel } from './transport-latency.mjs';

const engines = ['chromium', 'firefox', 'webkit'];
for (const mode of ['server', 'wasm', 'auto-cold', 'auto-warm']) {
  scenario(`MdTextField: ${mode} command observes committed value at 300 ms RTT`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const route = mode.startsWith('auto') ? 'auto' : mode;
    const runtime = mode === 'server' || mode === 'auto-cold' ? 'Server' : 'WebAssembly';
    const lab = page.locator('#md-text-field-binding-lab');
    let latency;
    try {
      if (mode === 'auto-warm') {
        await page.goto('/md-text-field-binding/wasm/prerender-on');
        await expect(lab.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
        await expect(lab).toHaveAttribute('data-renderer', 'WebAssembly');
      }
      if (mode === 'auto-cold') {
        await page.route('**/_framework/**', async intercepted => {
          const path = new URL(intercepted.request().url()).pathname;
          if (path.endsWith('.wasm') || /\/dotnet[^/]*\.js$/.test(path)) {
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
          await intercepted.continue();
        });
      }
      latency = runtime === 'Server' ? await delayServerTransport(page) : await delayWebAssemblyChannel(page);
      await page.goto(`/md-text-field-binding/${route}/prerender-on`);
      await expect(lab).toHaveAttribute('data-renderer', runtime, { timeout: 120_000 });
      await expect(lab.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });

      const input = lab.locator('awc-text-field input');
      const value = 'Edit followed immediately by blur';
      const before = latency.measure();
      const started = performance.now();
      await input.fill(value);
      await input.press('Tab');
      await expect(page.getByTestId('change-event-value')).toHaveText(value);
      await expect(page.getByTestId('change-model-value')).toHaveText(value);
      await expect(page.getByTestId('text-model')).toHaveText(value);
      expect(performance.now() - started).toBeGreaterThanOrEqual(295);
      await latency.assertUsed(before, value);
    } finally {
      latency?.stop();
      await context.close();
    }
  });
}

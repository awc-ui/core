import { expect } from '@playwright/test';
import { scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

const engines = ['chromium', 'firefox', 'webkit'];
const field = page => page.locator('[data-testid="text-draft"] awc-text-field input');
const model = page => page.getByTestId('text-model');
const lab = page => page.locator('#md-text-field-binding-lab');

function gateStartup(page) {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const route = url => /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/.test(url.pathname);
  const ready = page.route(route, async request => {
    await gate;
    await request.continue();
  });
  return { ready, release };
}

async function prepareRuntime(page, mode) {
  if (mode === 'auto-warm') {
    await page.goto('/md-text-field-binding/wasm/prerender-on');
    await expect(lab(page)).toHaveAttribute('data-interactive', 'true', { timeout: 120_000 });
    await expect(lab(page)).toHaveAttribute('data-renderer', 'WebAssembly');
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
}

for (const mode of ['server', 'wasm', 'auto-cold', 'auto-warm']) {
  for (const prerender of ['on', 'off']) {
    scenario(`MdTextField: ${mode} binding with prerender ${prerender}`, engines, async ({ browser }, testInfo) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', error => pageErrors.push(error.message));
      if (prerender === 'on') {
        await page.addInitScript(() => {
          window.awcFocusEvidence = [];
          for (const type of ['focusin', 'focusout']) {
            document.addEventListener(type, event => window.awcFocusEvidence.push({
              type,
              target: event.composedPath()[0]?.localName,
              related: event.relatedTarget?.localName,
              hostConnected: event.composedPath().find(node => node.localName === 'awc-shell')?.isConnected,
              time: performance.now(),
            }), true);
          }
        });
      }
      const route = mode.startsWith('auto') ? 'auto' : mode;
      const runtime = mode === 'server' || mode === 'auto-cold' ? 'Server' : 'WebAssembly';
      let startup;
      try {
        await prepareRuntime(page, mode);
        await observeControlChannel(page, 0);
        startup = gateStartup(page);
        await startup.ready;
        await page.goto(`/md-text-field-binding/${route}/prerender-${prerender}`, { waitUntil: 'commit' });
        if (prerender === 'on') {
          await expect(lab(page)).toHaveAttribute('data-interactive', 'false');
          await expect(field(page)).toBeVisible();
          await expect(field(page)).toHaveValue('Initial display name');
          await field(page).evaluate(input => {
            input.focus();
            input.setSelectionRange(2, 7, 'backward');
            const root = input.getRootNode();
            const host = root.host;
            const rect = host.getBoundingClientRect();
            window.awcBindingInitial = { input, root, host, width: rect.width, height: rect.height };
          });
        } else {
          // Read the initial response instead of waiting for an absence during streaming.
          const html = await (await page.request.get(page.url())).text();
          expect(html).not.toMatch(/<awc-shell\b/);
        }
        startup.release();
        await expect(lab(page)).toHaveAttribute('data-interactive', 'true', { timeout: 120_000 });
        await expect(lab(page)).toHaveAttribute('data-renderer', runtime);
        await expect(lab(page).locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 15_000 });
        await expect(field(page)).toHaveValue('Initial display name', { timeout: 15_000 });
        await expect(lab(page).locator('awc-shell > awc-text-field')).toHaveCount(1);
        await expect(page.locator('awc-blazor-host')).toHaveCount(0);
        const scripts = await page.evaluate(() => performance.getEntriesByType('resource')
          .map(entry => new URL(entry.name))
          .filter(url => url.searchParams.has('latencyOriginal'))
          .map(url => url.pathname)
          .filter(path => /\/_content\/Awc\.Blazor\/v\/[^/]+\/awc-bridge(?:\.[^/.]+)?\.js$/.test(path)));
        expect(scripts).toHaveLength(1);

        if (prerender === 'on') {
          const preserved = await field(page).evaluate(input => {
            const saved = window.awcBindingInitial;
            const root = input.getRootNode();
            const host = root.host;
            const rect = host.getBoundingClientRect();
            return {
              sameNodes: input === saved.input && root === saved.root && host === saved.host,
              focused: root.activeElement === input && document.activeElement === host,
              selection: [input.selectionStart, input.selectionEnd, input.selectionDirection],
              widthDelta: Math.abs(rect.width - saved.width),
              heightDelta: Math.abs(rect.height - saved.height),
            };
          });
          expect(preserved.sameNodes).toBe(true);
          expect(preserved.focused).toBe(true);
          expect(preserved.selection).toEqual([2, 7, 'backward']);
          expect(preserved.widthDelta).toBeLessThanOrEqual(1);
          expect(preserved.heightDelta).toBeLessThanOrEqual(1);
          await expect(page.getByTestId('commit-count')).toHaveText('0');
        } else {
          await expect(field(page)).not.toBeFocused();
        }

        await page.getByTestId('callback-delay').selectOption('2000');
        await field(page).fill('A');
        await expect(page.getByTestId('pending-commits')).not.toHaveText('0');
        await field(page).press('End');
        for (const key of ['B', 'C', 'D']) {
          await field(page).press(key);
        }
        await expect(field(page)).toHaveValue('ABCD');
        await expect(model(page)).toHaveText('ABCD');
        await expect(page.getByTestId('input-event-value')).toHaveText('ABCD');
        const icon = lab(page).locator('awc-text-field > [slot="leading-icon"]');
        const trailing = lab(page).locator('awc-text-field > [slot="trailing-icon"]');
        await page.getByTestId('icon-toggle').click();
        await expect(icon).toHaveText('search');
        await expect(trailing).toHaveText('info');
        await icon.evaluate(node => { window.awcBindingIcon = node; });
        await page.getByTestId('icon-toggle').click();
        await expect(icon).toHaveText('person');
        await expect(trailing).toHaveText('check');
        expect(await icon.evaluate(node => node === window.awcBindingIcon)).toBe(true);
        await page.getByTestId('icon-toggle').click();
        await expect(icon).toHaveCount(0);
        await expect(trailing).toHaveCount(0);
        await page.getByTestId('class-toggle').click();
        await expect(field(page)).toHaveValue('ABCD');
        await expect(page.getByTestId('change-event-value')).toHaveText('ABCD');
        await expect(page.getByTestId('change-model-value')).toHaveText('ABCD');
        await page.getByTestId('callback-delay').selectOption('0');
        await page.getByTestId('app-write').click();
        await expect(model(page)).toHaveText('Written from .NET 1');
        await expect(field(page)).toHaveValue('Written from .NET 1');
        await page.getByTestId('app-null').click();
        await expect(model(page)).toHaveAttribute('data-is-null', 'true');
        await expect(field(page)).toHaveValue('');
        await field(page).fill('Clear me');
        await expect(model(page)).toHaveText('Clear me');
        await field(page).fill('');
        await expect(model(page)).toHaveText('');
        await expect(model(page)).toHaveAttribute('data-is-null', 'false');
        await page.getByTestId('empty-commits-null').check();
        await field(page).fill('Clear to null');
        await expect(model(page)).toHaveText('Clear to null');
        await field(page).fill('');
        await expect(model(page)).toHaveAttribute('data-is-null', 'true');

        await page.getByTestId('update-on').selectOption('Change');
        // A Server render can arrive after selectOption has dispatched the browser event.
        const controlId = await lab(page).locator('awc-shell').getAttribute('data-awc-id');
        expect(controlId).toBeTruthy();
        await expect.poll(() => page.evaluate(id => window.__awcLatency?.appliedTiming.get(id), controlId)).toBe('change');
        await field(page).fill('Commit on blur');
        await expect(field(page)).toHaveValue('Commit on blur');
        await expect(model(page)).toHaveAttribute('data-is-null', 'true');
        // Core renders the next tab stop asynchronously after the empty-to-text edit.
        // Firefox can retain focus when that Clear button is still disabled/hidden.
        const clearButton = lab(page).getByRole('button', { name: 'Clear', exact: true });
        await expect(clearButton).toBeVisible();
        await expect(clearButton).toBeEnabled();
        const beforeBlur = Number(await page.getByTestId('commit-count').textContent());
        await field(page).press('Tab');
        await expect(field(page)).not.toBeFocused();
        await expect(model(page)).toHaveText('Commit on blur');
        await expect(page.getByTestId('commit-count')).toHaveText(String(beforeBlur + 1));
        await field(page).fill('Commit on Enter');
        await expect(model(page)).toHaveText('Commit on blur');
        const beforeEnter = Number(await page.getByTestId('commit-count').textContent());
        await field(page).press('Enter');
        await expect(model(page)).toHaveText('Commit on Enter');
        await expect(clearButton).toBeVisible();
        await expect(clearButton).toBeEnabled();
        await field(page).press('Tab');
        await expect(field(page)).not.toBeFocused();
        await expect(page.getByTestId('commit-count')).toHaveText(String(beforeEnter + 1));
        expect(pageErrors).toEqual([]);
      } catch (error) {
        const focus = await page.evaluate(() => window.awcFocusEvidence).catch(() => []);
        await testInfo.attach('binding-browser-evidence.json', {
          body: JSON.stringify({ pageErrors, focus }, null, 2), contentType: 'application/json',
        });
        throw error;
      } finally {
        startup?.release();
        await context.close();
      }
    });
  }
}

for (const mode of ['server', 'wasm', 'auto-cold', 'auto-warm']) {
  scenario(`MdTextField keeps the native collapsed caret through ${mode} activation`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    let startup;
    try {
      await prepareRuntime(page, mode);
      startup = gateStartup(page);
      await startup.ready;
      const route = mode.startsWith('auto') ? 'auto' : mode;
      await page.goto(`/md-text-field-binding/${route}/prerender-on`, { waitUntil: 'commit' });
      await expect(field(page)).toHaveValue('Initial display name');
      await field(page).evaluate(editor => {
        editor.focus();
        editor.setSelectionRange(7, 7);
        window.awcCollapsedCaret = { editor, direction: editor.selectionDirection };
      });

      startup.release();
      const runtime = mode === 'server' || mode === 'auto-cold' ? 'Server' : 'WebAssembly';
      await expect(lab(page)).toHaveAttribute('data-renderer', runtime, { timeout: 120_000 });
      await expect(lab(page).locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);
      const evidence = await field(page).evaluate(editor => {
        const saved = window.awcCollapsedCaret;
        return {
          same: editor === saved.editor,
          focused: editor.getRootNode().activeElement === editor,
          directionPreserved: editor.selectionDirection === saved.direction,
          selection: [editor.selectionStart, editor.selectionEnd],
        };
      });
      expect(evidence).toEqual({ same: true, focused: true, directionPreserved: true, selection: [7, 7] });
      await expect(page.getByTestId('commit-count')).toHaveText('0');
    } finally {
      startup?.release();
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await context.close();
    }
  });
}

for (const [mode, runtime] of [
  ['server', 'Server'], ['wasm', 'WebAssembly'], ['auto-cold', 'Server'], ['auto-warm', 'WebAssembly'],
]) {
  scenario(`MdTextField preserves ordinary metadata with Blazor reviver names in ${mode}`, engines, async ({ browser }) => {
    const page = await browser.newPage();
    try {
      await prepareRuntime(page, mode);
      const route = mode.startsWith('auto') ? 'auto' : mode;
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`/md-text-field-binding/${route}/prerender-on?ReviverMetadata=true`);
      const host = page.locator('[data-testid="text-draft"] awc-text-field');
      await expect(lab(page)).toHaveAttribute('data-renderer', runtime, { timeout: 30_000 });
      await expect(host.locator('..')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
      await expect(host).toHaveAttribute('hasownproperty', 'ordinary attribute');
      await expect(host).toHaveAttribute('__jsobjectid', 'ordinary reference text');
      await field(page).fill('Changed after transport fallback');
      await expect(model(page)).toHaveText('Changed after transport fallback');
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  });
}

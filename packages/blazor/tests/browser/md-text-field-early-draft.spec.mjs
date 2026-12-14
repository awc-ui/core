import { chromium, expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

const earlyAsset = /\/awc-early(?:\.[^/.]+)?\.js$/;
const lab = '#md-text-field-binding-lab';

async function gateAsset(page, pattern) {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route(url => pattern.test(url.pathname), async route => {
    await gate;
    await route.continue();
  });
  return release;
}

for (const mode of ['server', 'wasm', 'auto-cold', 'auto-warm']) {
  for (const [beforeCore, browserOnly] of [[true, false], [false, false], [false, true]]) {
    const phase = beforeCore ? 'before capture and Core'
      : browserOnly ? 'after Core in Browser-only mode and before Blazor' : 'after Core and before Blazor';
    scenario(`MdTextField preserves the native draft typed ${phase} in ${mode}`, engines, async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const main = page.locator(lab);
      const host = main.locator('awc-shell > awc-text-field');
      const input = host.locator('input');
      let releaseEarly;
      try {
        if (mode === 'auto-warm') {
          await page.goto('/md-text-field-binding/wasm/prerender-on');
          await expect(main.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
        }
        if (mode === 'auto-cold') {
          await page.route('**/_framework/**', async resource => {
            const path = new URL(resource.request().url()).pathname;
            if (path.endsWith('.wasm') || /\/dotnet[^/]*\.js$/.test(path)) {
              await new Promise(resolve => setTimeout(resolve, 2000));
            }
            await resource.continue();
          });
        }
        await gateBlazor(page);
        if (beforeCore) releaseEarly = await gateAsset(page, earlyAsset);
        const route = mode.startsWith('auto') ? 'auto' : mode;
        const provider = browserOnly ? '?provider=browser' : '';
        await page.goto(`/md-text-field-binding/${route}/prerender-on${provider}`, { waitUntil: 'commit' });
        await expect(main).toHaveAttribute('data-interactive', 'false');
        if (browserOnly) {
          await expect(host.getByText('Initial display name', { exact: true })).toBeVisible();
          await expect(input).toHaveCount(0);
        } else {
          await expect(input).toBeEditable();
          await expect(input).toHaveValue('Initial display name');
        }
        if (beforeCore) {
          expect(await page.evaluate(() => ({
            core: Boolean(customElements.get('awc-text-field')),
            early: Boolean(window[Symbol.for('awc.blazor.ownership')]),
          }))).toEqual({ core: false, early: false });
        } else {
          // Order Core before Blazor without replacing the production entry or
          // the early owner. The component module itself is unmodified.
          await page.evaluate(async () => {
            const meta = document.querySelector('meta[name="awc-compat"]');
            const { library } = JSON.parse(meta.content);
            const asset = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-text-field.js`, document.baseURI);
            const { defineCustomElement } = await import(asset.href);
            if (!customElements.get('awc-text-field')) defineCustomElement();
          });
          await expect(host).toHaveAttribute('data-awc-motion-ready', '');
          await expect.poll(() => page.evaluate(() => window[Symbol.for('awc.blazor.ownership')]?.installedBy)).toBe('early');
        }

        await expect(input).toBeEditable();
        await expect(input).toHaveValue('Initial display name');
        await input.fill('Native draft');
        await input.press('End');
        await input.pressSequentially(' XY');
        await input.press('Backspace');
        const expected = 'Native draft X';
        await expect(input).toHaveValue(expected);
        await input.evaluate(editor => {
          editor.setSelectionRange(2, 8, 'backward');
          window.awcEarlyDraftNodes = { editor, root: editor.getRootNode() };
        });
        await expect(page.getByTestId('commit-count')).toHaveText('0');

        releaseEarly?.();
        await expect.poll(() => page.evaluate(() => window[Symbol.for('awc.blazor.ownership')]?.installedBy)).toBe('early');
        await expect.poll(() => page.evaluate(() => typeof window.awcStartBlazor)).toBe("function");
        await page.evaluate(() => window.awcStartBlazor());
        await expect(main).toHaveAttribute('data-interactive', 'true', { timeout: 120_000 });
        await expect(main).toHaveAttribute('data-renderer',
          mode === 'server' || mode === 'auto-cold' ? 'Server' : 'WebAssembly');
        await expect(host.locator('..')).toHaveAttribute('data-awc-ready', /\battached\b/);
        await expect(input).toHaveValue(expected);
        await expect(page.getByTestId('text-model')).toHaveText(expected);
        await expect(page.getByTestId('commit-count')).toHaveText('1');
        const retained = await input.evaluate(editor => {
          const old = window.awcEarlyDraftNodes;
          return {
            original: old.editor === editor && old.root === editor.getRootNode(),
            focused: old.root.activeElement === editor,
            selection: [editor.selectionStart, editor.selectionEnd, editor.selectionDirection],
          };
        });
        expect(retained).toEqual({ original: true, focused: true, selection: [2, 8, 'backward'] });
      } finally {
        releaseEarly?.();
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await context.close();
      }
    });
  }
}

scenario('MdTextField restores two early drafts and keeps change timing scoped to the second field', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await gateBlazor(page);
    await page.goto('/md-text-field-readiness?provider=browser&ChangeOnBlur=true');
    await page.evaluate(async () => {
      const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
      const asset = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-text-field.js`, document.baseURI);
      const { defineCustomElement } = await import(asset.href);
      if (!customElements.get('awc-text-field')) defineCustomElement();
    });

    const first = page.getByTestId('first-field').locator('awc-shell');
    const second = page.getByTestId('second-field').locator('awc-shell');
    const firstInput = first.locator('input');
    const secondInput = second.locator('input');
    const firstModel = page.getByTestId('first-model');
    const secondModel = page.getByTestId('second-model');
    await expect(first).toHaveAttribute('data-awc-ready', /\bcapture-ready\b/);
    await expect(second).toHaveAttribute('data-awc-ready', /\bcapture-ready\b/);
    await firstInput.fill('First draft');
    await secondInput.fill('Second draft');
    await expect(firstModel).toHaveText('First value');
    await expect(secondModel).toHaveText('Second value');

    await page.evaluate(() => window.awcStartBlazor());
    await expect(first).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(second).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(firstModel).toHaveText('First draft');
    await expect(secondInput).toHaveValue('Second draft');
    await expect(secondInput).toBeFocused();
    await expect(secondModel).toHaveText('Second value');
    await firstInput.focus();
    await expect(secondModel).toHaveText('Second draft');
  } finally {
    await context.close();
  }
});

scenario('MdTextField commits one native clipboard paste made before Core and Blazor', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  let releaseEarly;
  try {
    await gateBlazor(page);
    releaseEarly = await gateAsset(page, earlyAsset);
    await page.goto('/md-text-field-binding/server/prerender-on', { waitUntil: 'commit' });
    const host = page.locator(lab).locator('awc-shell > awc-text-field');
    const input = host.locator('input');
    await expect(input).toBeEditable();
    await page.evaluate(() => {
      const source = document.createElement('input');
      source.id = 'awc-paste-source';
      source.value = 'Pasted draft';
      document.body.prepend(source);
      window.awcPasteWasNative = false;
      document.addEventListener('input', event => {
        if (event.isTrusted && event.inputType === 'insertFromPaste') window.awcPasteWasNative = true;
      }, true);
    });
    const source = page.locator('#awc-paste-source');
    await source.press('ControlOrMeta+a');
    await source.press('ControlOrMeta+c');
    await input.press('ControlOrMeta+a');
    expect(await page.evaluate(() => Boolean(customElements.get('awc-text-field')))).toBe(false);
    await input.press('ControlOrMeta+v');
    await expect(input).toHaveValue('Pasted draft');
    expect(await page.evaluate(() => window.awcPasteWasNative)).toBe(true);

    releaseEarly();
    await expect.poll(() => page.evaluate(() => window[Symbol.for('awc.blazor.ownership')]?.installedBy)).toBe('early');
    await page.evaluate(() => window.awcStartBlazor());
    await expect(page.getByTestId('text-model')).toHaveText('Pasted draft');
    await expect(page.getByTestId('commit-count')).toHaveText('1');
  } finally {
    releaseEarly?.();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

scenario('MdTextField does not commit an ongoing native IME composition during attachment', ['chromium'], async ({ browser }, testInfo) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  const main = page.locator(lab);
  const host = main.locator('awc-shell > awc-text-field');
  const input = host.locator('input');
  try {
    await gateBlazor(page);
    await page.addInitScript(() => {
      window.awcCompositionRanges = [];
      const setRange = HTMLInputElement.prototype.setSelectionRange;
      HTMLInputElement.prototype.setSelectionRange = function (...args) {
        const result = setRange.apply(this, args);
        if (this.getRootNode().host?.localName === 'awc-text-field') {
          window.awcCompositionRanges.push({ args, applied: [this.selectionStart, this.selectionEnd], value: this.value });
        }
        return result;
      };
    });
    await page.goto('/md-text-field-binding/server/prerender-on');
    await page.evaluate(async () => {
      const meta = document.querySelector('meta[name="awc-compat"]');
      const { library } = JSON.parse(meta.content);
      const asset = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-text-field.js`, document.baseURI);
      const { defineCustomElement } = await import(asset.href);
      if (!customElements.get('awc-text-field')) defineCustomElement();
      window.awcCompositionEvents = [];
      for (const type of ['compositionstart', 'compositionend']) {
        document.addEventListener(type, event => window.awcCompositionEvents.push({ type, trusted: event.isTrusted }), true);
      }
    });
    await expect(host).toHaveAttribute('data-awc-motion-ready', '');
    await input.focus();
    await input.press('ControlOrMeta+a');
    await session.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
    await expect(input).toHaveValue('に');
    await expect.poll(() => page.evaluate(() => window.awcCompositionEvents)).toEqual([{ type: 'compositionstart', trusted: true }]);
    const before = await host.evaluate(field => {
      const draft = window[Symbol.for('awc.blazor.draft-capture.v1')]?.read(field);
      window.awcCompositionShell = field.parentElement;
      return { text: draft?.text, composing: draft?.composing,
        range: draft?.composition && [draft.composition.start, draft.composition.end] };
    });

    await page.evaluate(() => window.awcStartBlazor());
    await expect(host.locator('..')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(input).toHaveValue('に');
    await expect(input).toBeFocused();
    await expect(page.getByTestId('commit-count')).toHaveText('0');
    const after = await input.evaluate(editor => ({
      selection: [editor.selectionStart, editor.selectionEnd],
      events: window.awcCompositionEvents,
      ranges: window.awcCompositionRanges,
      sameShell: editor.getRootNode().host?.parentElement === window.awcCompositionShell,
    }));
    await testInfo.attach('native-composition-evidence', {
      body: JSON.stringify({ before, after }, null, 2), contentType: 'application/json',
    });
    expect(before).toEqual({ text: 'に', composing: true, range: [0, 1] });
    expect(after.selection).toEqual([0, 1]);

    await session.send('Input.imeSetComposition', { text: '日本', selectionStart: 2, selectionEnd: 2 });
    await expect(input).toHaveValue('日本');
    await session.send('Input.insertText', { text: '日本' });
    await expect(page.getByTestId('text-model')).toHaveText('日本');
    await expect(page.getByTestId('commit-count')).toHaveText('1');
  } finally {
    await session.detach();
    await context.close();
  }
}, {
  omitted: {
    firefox: { failure: 'Playwright does not expose the Chromium DevTools native IME command for Firefox.', story: '2.5' },
    webkit: { failure: 'Playwright does not expose the Chromium DevTools native IME command for WebKit. Native Safari and iOS require a separate smoke test.', story: '2.5' },
  },
});

scenario('MdTextField preserves browser address autofill before Blazor attaches', ['chromium'], async (_, testInfo) => {
  // The default Chromium headless shell does not include the Autofill domain.
  const browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext();
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  try {
    await gateBlazor(page);
    await page.goto('/md-text-field-autofill', { waitUntil: 'commit' });
    await page.evaluate(async () => {
      const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
      const url = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-text-field.js`, document.baseURI);
      const { defineCustomElement } = await import(url.href);
      if (!customElements.get('awc-text-field')) defineCustomElement();
    });
    const firstName = page.getByRole('textbox', { name: 'Given name' });
    await expect(firstName).toBeEditable();
    await expect(firstName).toHaveAttribute('autocomplete', 'given-name');
    await firstName.focus();
    const found = await session.send('DOM.getDocument', { depth: -1, pierce: true });
    function findNameField(node) {
      const autocomplete = node.attributes?.indexOf('autocomplete');
      if (node.nodeName === 'INPUT' && autocomplete >= 0 && node.attributes[autocomplete + 1] === 'given-name') {
        return node.backendNodeId;
      }
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) {
        const id = findNameField(child);
        if (id !== undefined) return id;
      }
    }
    const fieldId = findNameField(found.root);
    expect(fieldId).toBeDefined();

    await session.send('Autofill.enable');
    const fills = [];
    session.on('Autofill.addressFormFilled', payload => fills.push(payload));
    const fields = Object.entries({
      NAME_FIRST: 'Avery',
      NAME_LAST: 'Example',
      ADDRESS_HOME_LINE1: '27 Example Street',
      ADDRESS_HOME_CITY: 'Boston',
      ADDRESS_HOME_STATE: 'MA',
      ADDRESS_HOME_ZIP: '02110',
      ADDRESS_HOME_COUNTRY: 'US',
    }).map(([name, value]) => ({ name, value }));
    await session.send('Autofill.trigger', { fieldId, address: { fields } });
    await expect.poll(() => fills.length).toBe(1);
    await testInfo.attach('native-address-autofill', { body: JSON.stringify(fills), contentType: 'application/json' });
    await expect(firstName).toHaveValue('Avery');
    await expect(page.getByRole('textbox', { name: 'Family name' })).toHaveValue('Example');
    await expect(page.getByTestId('address-model')).not.toContainText('Avery');

    await page.evaluate(() => window.awcStartBlazor());
    await expect(page.getByTestId('address-model')).toHaveText('Avery, Example, 27 Example Street, Boston, 02110');
    await expect(firstName).toHaveValue('Avery');
  } finally {
    await session.detach();
    await browser.close();
  }
}, {
  omitted: {
    firefox: { failure: 'The test uses the Chromium DevTools Autofill.trigger command, which Firefox does not provide.', story: '2.5' },
    webkit: { failure: 'The test uses the Chromium DevTools Autofill.trigger command. WebKit requires a separate real-device autofill check.', story: '2.5' },
  },
});

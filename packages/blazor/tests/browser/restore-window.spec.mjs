import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

scenario('the early restore window preserves the prerendered host across tasks and isolates a duplicate channel', engines,
  async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      const app = '/md-text-field-binding/';
      const [server, auto] = await Promise.all([
        page.request.get(app + 'server/prerender-on'),
        page.request.get(app + 'auto/prerender-on'),
      ]);
      const [html, autoHtml] = await Promise.all([server.text(), auto.text()]);
      const serverHint = html.match(/data-awc-restore="(server:[1-9][0-9]*)"/)?.[1];
      const autoHint = autoHtml.match(/data-awc-restore="(auto:[1-9][0-9]*)"/)?.[1];
      expect(serverHint).toBeTruthy();
      expect(autoHint).toBeTruthy();
      const compat = html.match(/<meta name="awc-compat"[^>]*>/)?.[0];
      const early = html.match(/<script[^>]+src="([^"]*awc-early[^"]*)"[^>]*>/)?.[1];
      expect(compat).toBeTruthy();
      expect(early).toBeTruthy();
      await observeControlChannel(page, 0);
      await page.route('**/restore-window-fixture', route => route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><head>${compat}<script type="module" src="${early}"></script></head>
          <awc-shell id="original" data-awc-id="${'a'.repeat(32)}" data-awc-kind="awc-text-field"
              data-awc-mode="shell" data-awc-restore="${autoHint}"><label>Retained label</label><awc-text-field value="retained"></awc-text-field></awc-shell>
          <awc-shell id="unclaimed" data-awc-id="${'b'.repeat(32)}" data-awc-kind="awc-text-field"
              data-awc-mode="shell" data-awc-restore="${serverHint}"><awc-text-field></awc-text-field></awc-shell>`,
      }));
      await page.goto('/restore-window-fixture');
      await page.waitForFunction(() => customElements.get('awc-shell'), undefined, { timeout: 10_000 });
      await page.evaluate(async () => {
        const compatibility = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
        await import(new URL(`_content/Awc.Blazor/v/${compatibility.library}/core/components/awc-text-field.js`, document.baseURI).href);
      });
      await expect(page.locator('#original awc-text-field input')).toHaveValue('retained');
      // Keep async work separate from CDP result collection: Chromium can lose
      // the evaluation promise even after the restore completed successfully.
      await page.evaluate(() => {
        const restore = async () => {
          const ownerId = 'a'.repeat(32);
          const unclaimedId = 'b'.repeat(32);
          const ownerConnection = 'c'.repeat(32);
          const duplicateConnection = 'd'.repeat(32);
          const firstLocator = 'e'.repeat(32);
          const duplicateLocator = 'f'.repeat(32);
          const compatibility = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
          const assets = new URL(`_content/Awc.Blazor/v/${compatibility.library}/`, document.baseURI);
          const first = document.getElementById('original');
          const unclaimed = document.getElementById('unclaimed');
          const originalHost = first.querySelector('awc-text-field');
          const originalLabel = first.querySelector('label');
          const unclaimedHost = unclaimed.querySelector('awc-text-field');
          const originalRoot = originalHost.shadowRoot;
          const originalEditor = originalRoot.querySelector('input');
          originalEditor.focus();
          originalEditor.setSelectionRange(1, 3, 'backward');
          first.remove();
          unclaimed.remove();
          // The disconnect cleanup already ran before the product is imported.
          await new Promise(resolve => setTimeout(resolve, 0));
          const product = await import(new URL('awc-bridge.js', assets).href);
          const release = (runtime, controlIds) => product.releaseRestoreWindow(
            JSON.stringify({ protocol: compatibility.protocol, runtime, controlIds }));
          release('webAssembly', [ownerId, unclaimedId]);
          release('server', [unclaimedId]);

          function destination(id, locator) {
            const shell = document.createElement('awc-shell');
            shell.setAttribute('data-awc-id', id);
            shell.setAttribute('data-awc-kind', 'awc-text-field');
            shell.setAttribute('data-awc-mode', 'shell');
            shell.setAttribute('data-awc-attach', locator);
            document.body.append(shell);
            return shell;
          }
          const owner = destination(ownerId, firstLocator);
          const duplicate = destination(ownerId, duplicateLocator);
          const abandonedDestination = destination(unclaimedId, '1'.repeat(32));
          const abandonedReleased = abandonedDestination.querySelector('awc-text-field') !== unclaimedHost;
          const messages = [];
          const dotnet = { async invokeMethodAsync(method, json) { messages.push([method, JSON.parse(json)]); } };
          const connected = JSON.stringify({
            type: 'connected', stateVersion: 1, environment: 'Development', verbosity: 'none',
          });
          const primary = product.connect(ownerId, ownerConnection, dotnet, connected, 'server', firstLocator);
          const rejected = product.connect(ownerId, duplicateConnection, {
            invokeMethodAsync() { throw new Error('the duplicate received channel traffic'); },
          }, connected, 'webAssembly', duplicateLocator);
          product.disconnect(ownerId, duplicateConnection);
          release('server', [ownerId]);
          const traffic = product.receive(ownerId, ownerConnection, JSON.stringify({
            type: 'snapshot', stateVersion: 2, generation: 1, revision: 0, presentation: {},
          }));
          product.receive(ownerId, ownerConnection, JSON.stringify({
            type: 'value', stateVersion: 3, generation: 1, revision: 0, directive: 'apply', value: 'retained',
          }));

          return {
            primary, rejected, traffic, abandonedReleased,
            sameHost: owner.querySelector('awc-text-field') === originalHost,
            sameRoot: !!originalRoot && originalHost.shadowRoot === originalRoot,
            sameLabel: owner.querySelector('label') === originalLabel,
            duplicateStayedEmpty: duplicate.childNodes.length === 0,
          };
        };
        void restore().then(
          outcome => { window.__restoreWindowResult = { outcome }; },
          error => { window.__restoreWindowResult = { error: String(error?.stack ?? error) }; },
        );
      });
      const completed = await page.waitForFunction(() => window.__restoreWindowResult);
      const { outcome, error } = await completed.jsonValue();
      await completed.dispose();
      await page.evaluate(() => { delete window.__restoreWindowResult; });
      if (error !== undefined) throw new Error(error);
      expect(outcome).toEqual({
        primary: 'connected', rejected: 'duplicate', traffic: 'applied', abandonedReleased: true,
        sameHost: true, sameRoot: true, sameLabel: true, duplicateStayedEmpty: true,
      });
      const current = page.locator(`awc-shell[data-awc-attach="${'e'.repeat(32)}"]`);
      await expect(current).toHaveAttribute('data-awc-ready', /\battached\b/);
      const editor = current.locator('awc-text-field input');
      await expect(editor).toBeFocused();
      expect(await editor.evaluate(node => [node.selectionStart, node.selectionEnd, node.selectionDirection]))
        .toEqual([1, 3, 'backward']);
    } finally {
      await context.close();
    }
  });

for (const [mode, runtime] of [['server', 'server'], ['wasm', 'webAssembly']]) {
  scenario(`the ${mode} renderer closes its persisted window through the product export`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      const observed = await observeControlChannel(page, 0);

      const response = await page.goto(`/md-text-field-binding/${mode}/prerender-on`);
      const html = await response.text();
      const id = html.match(/data-awc-id="([a-f0-9]{32})"/)?.[1];
      expect(id).toBeTruthy();
      const shell = page.locator('#md-text-field-binding-lab awc-shell');
      await expect(shell).toHaveAttribute('data-awc-id', id);
      const protocol = await page.locator('meta[name="awc-compat"]').evaluate(meta => JSON.parse(meta.content).protocol);
      await expect.poll(async () => (await observed.restoreNotices())
        .some(notice => notice.protocol === protocol && notice.runtime === runtime && notice.controlIds.includes(id)),
      { timeout: 30_000 }).toBe(true);
    } finally {
      await context.close();
    }
  });
}

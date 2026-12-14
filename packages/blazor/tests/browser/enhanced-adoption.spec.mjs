import { expect } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expectedPackageVersion } from './expected-package-version.mjs';
import { engines, scenario } from './scenario.mjs';

const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
const { outputFiles: [script] } = await build({
  absWorkingDir: packageRoot,
  stdin: {
    contents: `
      import { installOwnership } from './client/src/ownership.ts';
      window.adoptionSpec = { installOwnership };
    `,
    resolveDir: packageRoot,
  },
  bundle: true,
  format: 'iife',
  write: false,
});
const { protocol } = JSON.parse(readFileSync(new URL('../../protocol/fixtures/catalog.json', import.meta.url), 'utf8'));

const prefix = '/__awc-enhanced-adoption';
const keptId = 'a'.repeat(32);
const newId = 'b'.repeat(32);
const movingId = 'c'.repeat(32);
const attachId = 'd'.repeat(32);
const compat = JSON.stringify({ library: expectedPackageVersion, core: expectedPackageVersion, protocol });

function shell(id, contents, extra = '') {
  return `<awc-shell data-awc-id="${id}" data-awc-mode="shell" data-awc-kind="awc-text-field" ${extra}>${contents}</awc-shell>`;
}

function pageHtml(destination) {
  const kept = destination
    ? '<awc-text-field id="kept" class="consumer"><template shadowrootmode="open"><input value="incoming SSR"></template></awc-text-field>'
    : '<awc-text-field id="kept" class="consumer hydrated" data-awc-motion-ready><template shadowrootmode="open"><input value="original editor"></template></awc-text-field>';
  const inserted = destination
    ? shell(newId, '<awc-text-field id="inserted"><template shadowrootmode="open" shadowrootdelegatesfocus><input value="fresh SSR"><div><template shadowrootmode="open"><span>nested SSR</span></template></div></template></awc-text-field>')
    : '';
  const handover = destination
    ? `<aside>${shell(movingId, '', `data-awc-attach="${attachId}"`)}</aside>`
    : `<section>${shell(movingId, '<awc-text-field id="moving" class="hydrated" data-awc-motion-ready><template shadowrootmode="open"><input value="preserved draft"></template></awc-text-field>')}</section>`;
  return `<!doctype html><html><head>
    <base href="/"><meta name="awc-compat" content='${compat}'>
    <style>awc-shell {display: contents} awc-text-field {display: block}</style>
    <script src="${prefix}/ownership.js"></script>
  </head><body>
    <main data-destination="${destination}">
      ${shell(keptId, kept)}
      <article>${inserted}</article>
      ${handover}
    </main>
    <script src="/_framework/blazor.web.js" autostart="false"></script>
    <script>window.adoptionSpec.store = window.adoptionSpec.installOwnership(window, 'early');
      Blazor.start().then(() => { window.adoptionSpec.started = true; });</script>
  </body></html>`;
}

scenario('Enhanced navigation re-adopts new SSR and preserves live MdTextField editors', engines, async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  try {
    const page = await context.newPage();
    const navigations = [];
    page.on('request', request => {
      if (new URL(request.url()).pathname.startsWith(prefix) && request.isNavigationRequest()) navigations.push(request.url());
    });
    await page.route('**/_blazor/initializers', route => route.fulfill({ json: [] }));
    await page.route(`**${prefix}/ownership.js`, route =>
      route.fulfill({ contentType: 'text/javascript', body: script.text }));
    await page.route(`**${prefix}/source`, route =>
      route.fulfill({ contentType: 'text/html', body: pageHtml(false) }));
    await page.route(`**${prefix}/destination`, route => {
      expect(route.request().headers().accept).toContain('blazor-enhanced-nav=on');
      return route.fulfill({ headers: { 'blazor-enhanced-nav': 'allow' }, contentType: 'text/html', body: pageHtml(true) });
    });

    await page.goto(`${prefix}/source`);
    await page.waitForFunction(() => window.adoptionSpec.started);
    await page.evaluate(({ keptId, movingId, prefix }) => {
      const spec = window.adoptionSpec;
      spec.repairs = 0;
      spec.removals = 0;
      spec.inputs = 0;
      const kept = document.getElementById('kept');
      const moving = document.getElementById('moving');
      for (const host of [kept, moving]) {
        Object.defineProperty(host, Symbol.for('@awc-ui/core/interaction-motion/v1'), {
          value: {
            run(node) {
              spec.repairs++;
              node.classList.add('hydrated');
              node.setAttribute('data-awc-motion-ready', '');
              return true;
            },
          },
        });
      }
      const lease = spec.store.claimShell(movingId, 'awc-text-field', () => { spec.removals++; });
      lease.markAttached();
      const input = moving.shadowRoot.querySelector('input');
      input.addEventListener('input', () => { spec.inputs++; });
      input.focus();
      input.setSelectionRange(1, 5, 'backward');

      function sample() {
        if (document.querySelector('main[data-destination="true"]')) {
          const installed = document.getElementById('inserted');
          const adoptedRoot = installed?.shadowRoot;
          const currentMoving = spec.store.host(movingId);
          spec.firstFrame = {
            newValue: adoptedRoot?.querySelector('input')?.value,
            nestedValue: adoptedRoot?.querySelector('div')?.shadowRoot?.textContent,
            delegatesFocus: adoptedRoot?.delegatesFocus,
            inert: Boolean(installed?.querySelector('template[shadowrootmode]')),
            kept: spec.store.host(keptId) === kept && kept.shadowRoot.querySelector('input').value,
            repaired: kept.classList.contains('hydrated') && kept.hasAttribute('data-awc-motion-ready'),
            consumer: kept.classList.contains('consumer'),
            handover: currentMoving === moving && moving.shadowRoot.querySelector('input') === input,
            visible: Boolean(input.getClientRects().length) && getComputedStyle(input).visibility === 'visible',
            focused: moving.shadowRoot.activeElement === input,
            selection: [input.selectionStart, input.selectionEnd, input.selectionDirection],
            attached: moving.parentElement.getAttribute('data-awc-ready'),
          };
        } else {
          requestAnimationFrame(sample);
        }
      }
      requestAnimationFrame(sample);
      Blazor.navigateTo(prefix + '/destination');
    }, { keptId, movingId, prefix });
    await expect.poll(() => page.evaluate(() => window.adoptionSpec.firstFrame)).toEqual({
      newValue: 'fresh SSR', nestedValue: 'nested SSR', delegatesFocus: true,
      inert: false, kept: 'original editor', repaired: true, consumer: true,
      handover: true, visible: true, focused: true, selection: [1, 5, 'backward'], attached: 'attached',
    });
    await page.locator('#moving input').fill('still subscribed');
    expect(await page.evaluate(() => ({
      repairs: window.adoptionSpec.repairs, removals: window.adoptionSpec.removals, inputs: window.adoptionSpec.inputs,
    }))).toEqual({ repairs: 1, removals: 0, inputs: 1 });
    expect(navigations).toHaveLength(1);
  } finally {
    await context.close();
  }
});

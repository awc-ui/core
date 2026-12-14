import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const framework = /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/;

const lab = '#md-text-field-binding-lab';
const path = mode => `/md-text-field-binding/${mode}/prerender-on?provider=browser`;
const modes = [
  { route: 'server', runtime: 'Server' },
  { route: 'wasm', runtime: 'WebAssembly' },
  { route: 'auto', runtime: 'Server', visit: 'cold' },
  { route: 'auto', runtime: 'WebAssembly', visit: 'warm' },
];

for (const { route, runtime, visit } of modes) {
  for (const identity of ['unverified', 'matching', 'mismatched']) {
    scenario(`FR-61 preserves pre-registered Core with ${identity} package identity in ${route} ${visit ?? ''} (${runtime})`, engines, async ({ browser }) => {
      const context = await browser.newContext();
      let releaseFramework;
      let releaseDownloads;
      const frameworkGate = new Promise(resolve => { releaseFramework = resolve; });
      try {
        const page = await context.newPage();
        if (visit === 'warm') {
          await page.goto(path('wasm'));
          await expect(page.locator(lab)).toHaveAttribute('data-renderer', 'WebAssembly', { timeout: 30_000 });
          await expect(page.locator(lab)).toHaveAttribute('data-interactive', 'true');
          await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('blazor-resource-hash:')));
        }
        if (visit === 'cold') {
          const downloads = new Promise(resolve => { releaseDownloads = resolve; });
          await page.route(url => url.pathname.includes('/_framework/') && url.pathname.endsWith('.wasm'), async request => {
            await downloads;
            await request.continue();
          });
        }
        const warnings = [];
        const errors = [];
        page.on('console', message => { if (message.type() === 'warning') warnings.push(message.text()); });
        page.on('pageerror', error => errors.push(error.message));
        await page.route(url => framework.test(url.pathname), async route => {
          await frameworkGate;
          await route.continue();
        });
        await page.goto(path(route), { waitUntil: 'commit' });
        const shell = page.locator('[data-testid="text-draft"] awc-shell');
        await expect(shell).toHaveCount(1);
        await page.evaluate(async identity => {
          const meta = document.querySelector('meta[name="awc-compat"]');
          const compatibility = JSON.parse(meta.content);
          const url = new URL('_content/Awc.Blazor/v/' + compatibility.library + '/core/components/awc-text-field.js', document.baseURI);
          const tag = 'awc-text-field';
          const marker = Symbol.for('@awc-ui/core:definition-version:v1');
          const registry = customElements;
          const ownDefine = Object.getOwnPropertyDescriptor(registry, 'define');
          const nativeDefine = registry.define;
          if (identity !== 'matching') {
            // Load the real implementation without registering its marked
            // constructor. The fixture supplies a compatible incumbent.
            Object.defineProperty(registry, 'define', { configurable: true, value(name, constructor, options) {
              if (name !== tag) return nativeDefine.call(this, name, constructor, options);
            } });
          }
          let constructor;
          try {
            const core = await import(url.href);
            if (identity === 'matching') core.defineCustomElement();
            constructor = core.AwcTextField;
          } finally {
            if (identity !== 'matching') {
              if (ownDefine) Object.defineProperty(registry, 'define', ownDefine);
              else delete registry.define;
            }
          }
          if (identity === 'matching') {
            if (registry.get(tag) !== constructor || Object.getOwnPropertyDescriptor(constructor, marker)?.value !== compatibility.core) {
              throw new Error('The packaged Core did not register its own versioned constructor');
            }
          } else {
            class PreloadedTextField extends constructor {}
            if (identity === 'mismatched') Object.defineProperty(PreloadedTextField, marker, { value: '0.0.0' });
            registry.define(tag, PreloadedTextField);
          }
          window.preloadedTextFieldDefinition = registry.get(tag);
        }, identity);
        releaseFramework();
        await expect(page.locator(lab)).toHaveAttribute('data-renderer', runtime, { timeout: 30_000 });
        await expect(page.locator(lab)).toHaveAttribute('data-interactive', 'true');
        releaseDownloads?.();

        if (identity === 'mismatched') {
          await expect(shell).toHaveAttribute('data-awc-ready', /\bfailed\b/);
          await expect(shell.getByRole('button', { name: 'Retry' })).toBeVisible();
          await expect(shell.locator('awc-text-field')).toHaveJSProperty('inert', true);
          const toggle = page.getByTestId('class-toggle');
          await toggle.click();
          await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        } else {
          await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
          await shell.locator('awc-text-field input').fill('Retained Core constructor');
          await expect(page.getByTestId('text-model')).toHaveText('Retained Core constructor');
        }
        expect(await page.evaluate(() => customElements.get('awc-text-field') === window.preloadedTextFieldDefinition)).toBe(true);
        expect(warnings.filter(message => message.includes('AWC2013'))).toHaveLength(identity === 'unverified' ? 1 : 0);
        expect(warnings.filter(message => message.includes('AWC2001'))).toHaveLength(identity === 'mismatched' ? 1 : 0);
        expect(errors).toEqual([]);
      } finally {
        releaseFramework();
        releaseDownloads?.();
        await context.close();
      }
    });
  }
}

import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

function recordMotion() {
  const events = [];
  const seen = new WeakSet();
  const roots = new Set();
  window.awcReadinessMotion = { events, phase: 'activation' };
  const original = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (...args) {
    const root = original.apply(this, args);
    if (this.localName !== 'awc-text-field') return root;
    roots.add(root);
    for (const type of ['transitionrun', 'animationstart']) {
      root.addEventListener(type, event => {
        const name = event.animationName ?? event.propertyName;
        if (!/^md-tf-autofill-(?:start|cancel)$/.test(name)) {
          events.push({ name, phase: window.awcReadinessMotion.phase });
        }
      }, true);
    }
    return root;
  };
  function sample() {
    for (const root of roots) {
      for (const animation of root.getAnimations?.() ?? []) {
        if (seen.has(animation)) continue;
        seen.add(animation);
        const name = animation.animationName ?? animation.transitionProperty;
        if (name && !/^md-tf-autofill-(?:start|cancel)$/.test(name)) {
          events.push({ name, phase: window.awcReadinessMotion.phase });
        }
      }
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}

for (const coreFirst of [true, false]) {
  scenario(`MdTextField applies a different baseline without motion with ${coreFirst ? 'Core' : 'Blazor'} first`,
    engines, async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const shell = page.getByTestId('second-field').locator('awc-shell');
      let releaseCore;
      try {
        await page.addInitScript(recordMotion);
        if (coreFirst) {
          await gateBlazor(page);
        } else {
          const gate = new Promise(resolve => { releaseCore = resolve; });
          await page.route(url => /\/core\/components\/awc-text-field(?:\.[^/.]+)?\.js$/.test(url.pathname),
            async route => { await gate; await route.continue(); });
        }
        await page.goto('/md-text-field-readiness?ChangeAtAttach=true', { waitUntil: 'commit' });
        await expect(shell.getByText('Second value', { exact: true })).toBeVisible();

        if (coreFirst) {
          // Use the actual published Core definition while withholding Blazor.
          await page.evaluate(async () => {
            const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
            const url = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-text-field.js`, document.baseURI);
            const { defineCustomElement } = await import(url.href);
            if (!customElements.get('awc-text-field')) defineCustomElement();
          });
          await expect(shell).toHaveAttribute('data-awc-ready', /\bcore-upgraded\b/);
          await expect(shell).not.toHaveAttribute('data-awc-ready', /\bblazor-connected\b/);
          await expect(shell).toHaveAttribute('data-awc-ready', /\bcapture-ready\b/);
          await expect(shell.locator('awc-text-field input')).toHaveValue('Second value');
          await new Promise(resolve => setTimeout(resolve, 3000));
          await expect.poll(() => page.evaluate(() => typeof window.awcStartBlazor)).toBe('function');
          await page.evaluate(() => window.awcStartBlazor());
        } else {
          await expect(shell).toHaveAttribute('data-awc-ready', /\bblazor-connected\b/);
          await expect(shell).not.toHaveAttribute('data-awc-ready', /\bcore-upgraded\b/);
          releaseCore();
        }

        await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
        const input = shell.locator('awc-text-field input');
        await expect(input).toHaveValue('Interactive value');
        await expect(shell.getByText('Interactive label', { exact: true })).toBeVisible();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        expect(await page.evaluate(() => window.awcReadinessMotion.events)).toEqual([]);

        await page.evaluate(() => { window.awcReadinessMotion.phase = 'user'; });
        await input.click();
        await input.pressSequentially('!');
        await expect(page.getByTestId('second-model')).toContainText('!');
        await expect.poll(() => page.evaluate(() =>
          window.awcReadinessMotion.events.some(event => event.phase === 'user'))).toBe(true);
      } finally {
        releaseCore?.();
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await context.close();
      }
    });
}

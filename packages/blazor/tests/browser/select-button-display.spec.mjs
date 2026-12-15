import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

function watch(selector) {
  const frames = [];
  const motion = [];
  const attachment = [];
  const writeAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    writeAttribute.call(this, name, value);
    if (name !== 'data-awc-ready' || !String(value).split(/\s+/).includes('attached')) return;
    const control = document.querySelector(selector);
    if (control?.parentElement !== this) return;
    attachment.push(control.localName === 'awc-button' ? {
      role: control.getAttribute('role'), disabled: control.getAttribute('aria-disabled'),
      tabindex: control.getAttribute('tabindex'),
    } : {
      popup: control.getAttribute('aria-haspopup'),
      input: Boolean(control.shadowRoot?.querySelector('awc-text-field[part="field"]')?.shadowRoot?.querySelector('input')),
    });
  };
  const seen = new WeakSet();
  const roots = new WeakSet();
  const shifts = [];
  const observer = PerformanceObserver.supportedEntryTypes.includes('layout-shift')
    ? new PerformanceObserver(list => shifts.push(...list.getEntries()))
    : undefined;
  observer?.observe({ type: 'layout-shift', buffered: true });
  let stopped = false;
  window.awcFamilyFrames = {
    frames, motion, attachment,
    stop() {
      stopped = true;
      Element.prototype.setAttribute = writeAttribute;
      if (!observer) return null;
      shifts.push(...observer.takeRecords());
      observer.disconnect();
      const host = document.querySelector(selector);
      const scope = host?.parentElement.parentElement;
      return shifts.filter(entry => !entry.hadRecentInput && entry.sources.some(source => scope?.contains(source.node)))
        .reduce((sum, entry) => sum + entry.value, 0);
    },
  };

  function sample() {
    if (stopped) return;
    const host = document.querySelector(selector);
    const root = host?.shadowRoot;
    const trigger = root?.querySelector('awc-text-field')?.shadowRoot;
    for (const shadow of [root, trigger]) {
      if (!shadow || roots.has(shadow)) continue;
      roots.add(shadow);
      for (const type of ['animationstart', 'transitionrun']) {
        shadow.addEventListener(type, event => motion.push(event.animationName ?? event.propertyName), true);
      }
    }
    for (const animation of host?.getAnimations({ subtree: true }) ?? []) {
      if (seen.has(animation)) continue;
      seen.add(animation);
      motion.push(animation.animationName ?? animation.transitionProperty ?? 'unnamed');
    }

    const styles = document.head?.querySelectorAll('link[rel="stylesheet"]');
    if (host && styles?.length && Array.from(styles).every(link => link.sheet)) {
      const bounds = host.getBoundingClientRect();
      const readout = host.querySelector('[data-awc-browser-placeholder]');
      const button = host.localName === 'awc-button';
      const rendered = button ? root?.querySelector('[part="label"]') : trigger?.querySelector('input');
      const visible = target => target && getComputedStyle(target).visibility === 'visible' &&
        target.getBoundingClientRect().height > 0;
      const fromReadout = visible(readout);
      const label = button
        ? fromReadout ? readout.textContent.trim() : host.querySelector('[data-awc-button-text]')?.textContent
        : fromReadout ? readout.querySelector('[data-awc-placeholder-label]')?.textContent
          : trigger?.querySelector('[part="label"]')?.textContent;
      const value = button ? null : fromReadout
        ? readout.querySelector('[data-awc-placeholder-value]')?.textContent
        : rendered?.value;
      frames.push({ visible: Boolean(visible(host) && (fromReadout || visible(rendered))),
        width: bounds.width, height: bounds.height, label, value });
    } else if (frames.length) {
      frames.push({ visible: false });
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}

for (const [tag, name, label, value] of [
  ['awc-select', 'ordered-select', 'Region', 'Western region'],
  ['awc-button', 'button-command', 'Save', null],
]) {
  for (const [mode, runtime, warm] of [
    ['server', 'Server', false], ['wasm', 'WebAssembly', false],
    ['auto', 'Server', false], ['auto', 'WebAssembly', true],
  ]) {
    for (const coreFirst of [true, false]) {
      scenario(`${tag} first display in ${mode}${warm ? ' warm' : ''}, ${coreFirst ? 'Core' : 'Blazor'} first`,
        engines, async ({ browser }) => {
          const context = await browser.newContext();
          const page = await context.newPage();
          const selector = `[data-testid="${name}"] ${tag}`;
          let releaseCore;
          try {
            if (warm) {
              await page.goto(`/${tag}/wasm/prerender-on`);
              await expect(page.getByTestId('runtime')).toHaveText('WebAssembly', { timeout: 20_000 });
              await expect(page.locator(selector).locator('..')).toHaveAttribute('data-awc-ready', /\battached\b/);
            }

            await page.addInitScript(watch, selector);
            await gateBlazor(page);
            const pending = new Promise(resolve => { releaseCore = resolve; });
            const corePattern = new RegExp(`/core/components/${tag}(?:\\.[^/.]+)?\\.js$`);
            let observeRequest;
            const request = new Promise(resolve => { observeRequest = resolve; });
            await page.route(candidate => corePattern.test(candidate.pathname), async route => {
              observeRequest();
              await pending;
              await route.continue();
            });

            await page.goto(`/${tag}/${mode}/prerender-on`, { waitUntil: 'commit' });
            const host = page.locator(selector);
            const shell = host.locator('..');
            const firstDisplay = host.locator('[data-awc-browser-placeholder]');
            await expect(firstDisplay.getByText(value ?? label, { exact: true })).toBeVisible();
            await expect.poll(() => page.evaluate(() => window.awcFamilyFrames.frames.length)).toBeGreaterThan(1);

            if (coreFirst) {
              await page.evaluate(controlTag => {
                const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
                const asset = new URL(`_content/Awc.Blazor/v/${library}/core/components/${controlTag}.js`, document.baseURI);
                void import(asset.href).then(module => module.defineCustomElement());
              }, tag);
            } else {
              await page.evaluate(() => window.awcStartBlazor());
              await expect(shell).toHaveAttribute('data-awc-ready', /\bblazor-connected\b/, { timeout: 20_000 });
            }
            await request;
            await new Promise(resolve => setTimeout(resolve, 3000));
            await expect(firstDisplay).toBeVisible();
            await expect(host.locator('input:visible')).toHaveCount(0);
            await expect(shell.getByRole('button')).toHaveCount(0);
            releaseCore();

            if (coreFirst) {
              await expect(host).toHaveAttribute('data-awc-motion-ready', '');
              await expect(firstDisplay).toBeVisible();
              await page.evaluate(() => window.awcStartBlazor());
            }

            await expect(page.getByTestId('runtime')).toHaveText(runtime, { timeout: 20_000 });
            await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
            await expect(firstDisplay).toHaveCount(0);
            const evidence = await page.evaluate(async () => {
              await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
              const { frames, motion, attachment, stop } = window.awcFamilyFrames;
              return { frames, motion, attachment, layoutShift: stop() };
            });
            expect(evidence.attachment[0]).toEqual(tag === 'awc-button'
              ? { role: 'button', disabled: 'false', tabindex: '0' }
              : { popup: 'listbox', input: true });
            const first = evidence.frames[0];
            expect(first).toMatchObject({ visible: true, label, value });
            expect(evidence.frames.find(frame => !frame.visible || frame.label !== label || frame.value !== value ||
              Math.abs(frame.width - first.width) > 1 || frame.height !== first.height)).toBeUndefined();
            expect(evidence.motion.filter(name => !/^md-tf-autofill-(?:start|cancel)$/.test(name))).toEqual([]);
            if (evidence.layoutShift !== null) expect(evidence.layoutShift).toBe(0);
          } finally {
            releaseCore?.();
            await context.close();
          }
        });
    }
  }
}

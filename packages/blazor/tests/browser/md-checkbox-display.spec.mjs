import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

const selector = '[data-testid="checkbox-form"] awc-checkbox';

function watchCheckbox(selector) {
  const frames = [];
  const motion = [];
  const attachment = [];
  const writeAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    writeAttribute.call(this, name, value);
    if (name !== 'data-awc-ready' || !String(value).split(/\s+/).includes('attached')) return;
    const control = document.querySelector(selector);
    if (control?.parentElement !== this) return;
    attachment.push({
      role: control.getAttribute('role'),
      checked: control.getAttribute('aria-checked'),
      tabindex: control.getAttribute('tabindex'),
    });
  };
  const recorded = new WeakSet();
  let stopped = false;
  const shifts = [];
  const layoutObserver = PerformanceObserver.supportedEntryTypes.includes('layout-shift')
    ? new PerformanceObserver(list => shifts.push(...list.getEntries()))
    : undefined;
  layoutObserver?.observe({ type: 'layout-shift', buffered: true });
  window.awcCheckboxFrames = {
    frames, motion, attachment,
    stop() {
      stopped = true;
      Element.prototype.setAttribute = writeAttribute;
      if (!layoutObserver) return null;
      shifts.push(...layoutObserver.takeRecords());
      layoutObserver.disconnect();
      const form = document.querySelector(selector)?.closest('form');
      return shifts.filter(entry => !entry.hadRecentInput && entry.sources.some(source => form?.contains(source.node)))
        .reduce((sum, entry) => sum + entry.value, 0);
    },
  };

  function sample() {
    if (stopped) return;
    const host = document.querySelector(selector);
    const root = host?.shadowRoot;
    if (root && !recorded.has(root)) {
      recorded.add(root);
      for (const event of ['animationstart', 'transitionrun']) {
        root.addEventListener(event, change => motion.push(change.animationName ?? change.propertyName), true);
      }
    }

    const styles = document.head?.querySelectorAll('link[rel="stylesheet"]');
    if (host && styles?.length && Array.from(styles).every(link => link.sheet)) {
      const style = getComputedStyle(host);
      const rect = host.getBoundingClientRect();
      const mark = host.querySelector('[data-awc-placeholder-mark]');
      const label = host.parentElement.querySelector('label');
      const labelStyle = label && getComputedStyle(label);
      const markStyle = mark && getComputedStyle(mark);
      const target = root?.querySelector('[part="target"]');
      const targetStyle = target && getComputedStyle(target);
      const targetVisible = targetStyle?.display !== 'none' && (target?.getBoundingClientRect().height ?? 0) > 0;
      const markVisible = markStyle?.display !== 'none' && (mark?.getBoundingClientRect().height ?? 0) > 0;
      frames.push({
        width: rect.width,
        height: rect.height,
        visible: style.visibility === 'visible' && rect.width > 0 && rect.height > 0 && (markVisible || targetVisible),
        label: labelStyle?.visibility === 'visible' && label?.textContent,
        state: markVisible ? mark.getAttribute('data-awc-placeholder-mark')
          : host.classList.contains('md-checkbox--checked') ? 'checked' : 'unchecked',
      });
    } else if (frames.length) {
      frames.push({ visible: false });
    }
    requestAnimationFrame(sample);
  }

  requestAnimationFrame(sample);
}

for (const [mode, runtime, warm] of [
  ['server', 'Server', false], ['wasm', 'WebAssembly', false],
  ['auto', 'Server', false], ['auto', 'WebAssembly', true],
]) {
  for (const coreFirst of [true, false]) {
    scenario(`MdCheckbox first display in ${mode}${warm ? ' warm' : ''}, ${coreFirst ? 'Core' : 'Blazor'} first`,
      engines, async ({ browser }) => {
        const context = await browser.newContext();
        const page = await context.newPage();
        let releaseCore;
        try {
          if (warm) {
            await page.goto('/awc-checkbox/wasm/prerender-on');
            await expect(page.getByTestId('runtime')).toHaveText('WebAssembly', { timeout: 20_000 });
            await expect(page.locator(selector).locator('..')).toHaveAttribute('data-awc-ready', /\battached\b/);
          }
          await page.addInitScript(watchCheckbox, selector);
          await gateBlazor(page);
          const coreDelay = new Promise(resolve => { releaseCore = resolve; });
          const coreAsset = /\/core\/components\/awc-checkbox(?:\.[^/.]+)?\.js$/;
          let observeRequest;
          const request = new Promise(resolve => { observeRequest = resolve; });
          await page.route(url => coreAsset.test(url.pathname), async route => {
            observeRequest();
            await coreDelay;
            await route.continue();
          });

          await page.goto(`/awc-checkbox/${mode}/prerender-on?ChangeAtActivation=true`, { waitUntil: 'commit' });
          const host = page.locator(selector);
          const shell = host.locator('..');
          await expect(host.getByRole('img', { name: 'Unchecked' })).toBeVisible();
          await expect.poll(() => page.evaluate(() => window.awcCheckboxFrames.frames.length)).toBeGreaterThan(1);
          if (coreFirst) {
            await page.evaluate(() => {
              const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
              const url = new URL(`_content/Awc.Blazor/v/${library}/core/components/awc-checkbox.js`, document.baseURI);
              void import(url.href).then(module => module.defineCustomElement());
            });
          } else {
            await page.evaluate(() => window.awcStartBlazor());
            await expect(shell).toHaveAttribute('data-awc-ready', /\bblazor-connected\b/, { timeout: 20_000 });
          }
          await request;
          await new Promise(resolve => setTimeout(resolve, 3000));
          await expect(host.getByRole('img', { name: 'Unchecked' })).toBeVisible();
          await expect(shell.getByRole('checkbox')).toHaveCount(0);
          releaseCore();

          if (coreFirst) {
            await expect(host).toHaveAttribute('data-awc-motion-ready', '');
            await expect(shell.getByRole('checkbox')).toHaveCount(0);
            await page.evaluate(() => window.awcStartBlazor());
          }

          await expect(page.getByTestId('runtime')).toHaveText(runtime, { timeout: 20_000 });
          await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
          await expect(shell.getByRole('checkbox', { name: 'Accept terms' })).toHaveAttribute('aria-checked', 'true');
          await expect(page.getByTestId('commands')).toHaveText('0');
          const evidence = await page.evaluate(async () => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const { frames, motion, attachment, stop } = window.awcCheckboxFrames;
            return { frames, motion, attachment, layoutShift: stop() };
          });
          expect(evidence.attachment[0]).toEqual({ role: 'checkbox', checked: 'true', tabindex: '0' });
          const first = evidence.frames[0];
          expect(first).toMatchObject({ visible: true, label: 'Accept terms', state: 'unchecked' });
          expect(evidence.frames.at(-1)).toMatchObject({ visible: true, label: 'Accept terms', state: 'checked' });
          expect(evidence.frames.find(frame => !frame.visible || frame.label !== 'Accept terms' ||
            frame.width !== first.width || frame.height !== first.height)).toBeUndefined();
          expect(evidence.motion).toEqual([]);
          if (evidence.layoutShift !== null) expect(evidence.layoutShift).toBe(0);
        } finally {
          releaseCore?.();
          await context.close();
        }
      });
  }
}

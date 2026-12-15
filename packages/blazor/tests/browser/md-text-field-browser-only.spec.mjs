import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const shell = '[data-testid="text-draft"] awc-shell';
const host = `${shell} > awc-text-field`;
const value = 'Initial display name';
const label = 'Display name';
const coreEntry = /\/core\/components\/awc-text-field(?:\.[^/.]+)?\.js$/;

function monitor({ host, label, value }) {
  const frames = [];
  const motion = [];
  const observed = new WeakSet();
  const layoutShifts = PerformanceObserver.supportedEntryTypes.includes('layout-shift') ? [] : null;
  let observer;
  if (layoutShifts) {
    observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) layoutShifts.push(entry.value);
      }
    });
    observer.observe({ type: 'layout-shift', buffered: true });
  }
  const hasBox = element => {
    if (!element) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && style.visibility === 'visible' && Number(style.opacity) > 0;
  };
  let stopped = false;
  window.awcBrowserOnlyFrames = {
    frames, motion, layoutShifts,
    stop() { stopped = true; observer?.disconnect(); },
  };
  function sample() {
    if (stopped) return;
    const field = document.querySelector(host);
    const styles = [...document.querySelectorAll('head link[rel="stylesheet"]')];
    if (field && (frames.length || styles.length && styles.every(link => link.sheet))) {
      const shadow = field.shadowRoot;
      if (shadow && !observed.has(shadow)) {
        observed.add(shadow);
        for (const type of ['animationstart', 'transitionrun']) {
          shadow.addEventListener(type, event => motion.push(event.animationName ?? event.propertyName), true);
        }
      }
      const native = shadow?.querySelector('input');
      const coreLabel = shadow?.querySelector('[part="label"]');
      const visibleText = [...field.querySelectorAll('*')].filter(hasBox)
        .map(element => element.textContent.trim());
      const rect = field.getBoundingClientRect();
      const flags = field.parentElement.getAttribute('data-awc-ready')?.split(/\s+/) ?? [];
      const attached = flags.includes('attached');
      const captureReady = flags.includes('capture-ready');
      frames.push({
        time: performance.now(),
        visible: hasBox(field),
        attached,
        captureReady,
        liveInput: hasBox(native) && !native.disabled && !native.inert && !field.inert,
        busy: !!field.matches('[aria-busy="true"]') || !!field.querySelector('[aria-busy="true"]') ||
          field.parentElement.matches('[aria-busy="true"]'),
        label: hasBox(coreLabel) && coreLabel.textContent.trim() === label || visibleText.includes(label),
        value: hasBox(native) && native.value === value || visibleText.includes(value),
        height: rect.height,
        width: rect.width,
      });
    } else if (frames.length) {
      frames.push({ time: performance.now(), visible: false });
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}

for (const mode of ['server', 'wasm', 'auto-cold', 'auto-warm']) {
  scenario(`Browser-only MdTextField has continuous first display in ${mode}`, engines, async ({ browser }, testInfo) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const lab = page.locator('#md-text-field-binding-lab');
    try {
      if (mode === 'auto-warm') {
        await page.goto('/md-text-field-binding/wasm/prerender-on');
        await expect(lab.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
      }
      if (mode === 'auto-cold') {
        await page.route('**/_framework/**', async route => {
          const path = new URL(route.request().url()).pathname;
          if (path.endsWith('.wasm') || /\/dotnet[^/]*\.js$/.test(path)) {
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
          await route.continue();
        });
      }
      await page.addInitScript(monitor, { host, label, value });
      let delayedRequests = 0;
      let delayedMs = 0;
      await page.route(url => coreEntry.test(url.pathname), async route => {
        delayedRequests++;
        const started = performance.now();
        await new Promise(resolve => setTimeout(resolve, 3000));
        delayedMs = performance.now() - started;
        await route.continue();
      });

      const route = mode.startsWith('auto') ? 'auto' : mode;
      const runtime = mode === 'server' || mode === 'auto-cold' ? 'Server' : 'WebAssembly';
      await page.goto(`/md-text-field-binding/${route}/prerender-on?provider=browser`, { waitUntil: 'commit' });
      await expect(page.locator(host).getByText(label, { exact: true })).toBeVisible();
      await expect(page.locator(host).getByText(value, { exact: true })).toBeVisible();
      await expect(page.locator(shell)).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
      await expect(lab).toHaveAttribute('data-renderer', runtime);
      await expect(page.locator(host).locator('input')).toHaveValue(value);
      await expect(page.locator(host).locator('input')).not.toBeFocused();
      await expect(page.getByTestId('commit-count')).toHaveText('0');

      const evidence = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const { frames, motion, layoutShifts, stop } = window.awcBrowserOnlyFrames;
        stop();
        return { frames, motion, layoutShifts };
      });
      await testInfo.attach('browser-only-first-display', {
        body: JSON.stringify({ delayedRequests, delayedMs, ...evidence }, null, 2), contentType: 'application/json',
      });
      expect(delayedRequests).toBe(1);
      expect(delayedMs).toBeGreaterThanOrEqual(2950);
      const first = evidence.frames[0];
      expect(first).toMatchObject({ visible: true, label: true, value: true, busy: true, liveInput: false });
      expect(evidence.frames.find(frame => !frame.visible || !frame.label || !frame.value ||
        Math.abs(frame.width - first.width) > 1 || frame.height !== first.height)).toBeUndefined();
      expect(evidence.frames.find(frame => !frame.captureReady && frame.liveInput)).toBeUndefined();
      if (evidence.layoutShifts !== null) {
        expect(evidence.layoutShifts.reduce((total, shift) => total + shift, 0)).toBe(0);
      }
      expect(evidence.frames.at(-1)).toMatchObject({ attached: true, liveInput: true, busy: false });
      expect(evidence.motion.filter(name => !/^md-tf-autofill-(?:start|cancel)$/.test(name))).toEqual([]);
    } finally {
      await context.close();
    }
  });
}

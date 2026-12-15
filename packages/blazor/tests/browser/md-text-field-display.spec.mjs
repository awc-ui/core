import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const selector = '[data-testid="text-draft"] awc-shell > awc-text-field';

function intercept(page, pattern) {
  let open;
  let sawRequest;
  const gate = new Promise(resolve => { open = resolve; });
  const requested = new Promise(resolve => { sawRequest = resolve; });
  const ready = page.route(url => pattern.test(url.pathname), async route => {
    sawRequest();
    await gate;
    await route.continue();
  });
  return { open, requested, ready };
}

function watchFirstDisplay(selector) {
  const frames = [];
  const motion = [];
  const observed = new WeakSet();
  const animationSeen = new WeakSet();
  let stopped = false;
  window.awcFirstDisplay = { frames, motion, stop() { stopped = true; } };

  function sample() {
    if (stopped) return;
    const host = document.querySelector(selector);
    const root = host?.shadowRoot;
    if (root && !observed.has(root)) {
      observed.add(root);
      for (const event of ['animationstart', 'transitionrun']) {
        root.addEventListener(event, e => motion.push(e.animationName ?? e.propertyName), { capture: true });
      }
    }
    // Firefox may run requestAnimationFrame while head stylesheets still
    // block painting. Sample once the document's render-blocking CSS applies.
    const headStyles = document.head?.querySelectorAll('link[rel="stylesheet"]');
    const stylesReady = !!headStyles?.length && Array.from(headStyles).every(link => link.sheet !== null);
    if (host && (stylesReady || frames.length)) {
      const style = getComputedStyle(host);
      const rect = host.getBoundingClientRect();
      const input = root?.querySelector('input');
      const label = root?.querySelector('[part="label"]');
      frames.push({
        visible: style.display !== 'none' && style.visibility === 'visible' &&
          Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0,
        width: rect.width,
        height: rect.height,
        value: input?.value,
        label: label?.textContent?.trim(),
      });
    } else if (frames.length) {
      frames.push({ visible: false });
    }
    for (const animation of root?.getAnimations?.() ?? []) {
      if (animationSeen.has(animation)) continue;
      animationSeen.add(animation);
      const name = animation.animationName ?? animation.transitionProperty;
      if (name) motion.push(name);
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}

for (const mode of ['server', 'wasm', 'auto-cold', 'auto-warm']) {
  scenario(`MdTextField first display stays stable through ${mode} activation`, engines, async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const host = page.locator(selector);
    let boot;
    try {
      if (mode === 'auto-warm') {
        await page.goto('/md-text-field-binding/wasm/prerender-on');
        await expect(host.locator('..')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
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
      await page.addInitScript(watchFirstDisplay, selector);
      boot = intercept(page, /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/);
      await boot.ready;
      const route = mode.startsWith('auto') ? 'auto' : mode;
      await page.goto(`/md-text-field-binding/${route}/prerender-on`, { waitUntil: 'commit' });
      await boot.requested;
      await expect(host.locator('input')).toHaveValue('Initial display name');
      await expect.poll(() => page.evaluate(() => window.awcFirstDisplay.frames.length)).toBeGreaterThan(1);
      boot.open();
      await expect(host.locator('..')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
      await expect(page.locator('#md-text-field-binding-lab')).toHaveAttribute('data-renderer',
        mode === 'server' || mode === 'auto-cold' ? 'Server' : 'WebAssembly');
      const evidence = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const { frames, motion, stop } = window.awcFirstDisplay;
        stop();
        return { frames, motion };
      });
      const first = evidence.frames[0];
      expect(first).toMatchObject({ visible: true, label: 'Display name', value: 'Initial display name' });
      expect(evidence.frames.find(frame => !frame.visible ||
        frame.value !== first.value || frame.label !== first.label ||
        Math.abs(frame.width - first.width) > 1 || Math.abs(frame.height - first.height) > 1)).toBeUndefined();
      // Core uses these no-op keyframes to report browser autofill state.
      const interactionMotion = evidence.motion.filter(name => !/^md-tf-autofill-(?:start|cancel)$/.test(name));
      expect(interactionMotion).toEqual([]);
      await expect(host.locator('input')).not.toBeFocused();
      const coreClasses = (await host.getAttribute('class')).split(/\s+/).filter(token => token && token !== 'lab-control');
      expect(coreClasses.length).toBeGreaterThan(0);
      await page.getByTestId('class-toggle').click();
      await expect(host).toHaveClass(/\bconsumer-accent\b/);
      const updatedClasses = (await host.getAttribute('class')).split(/\s+/);
      expect(updatedClasses).toEqual(expect.arrayContaining(coreClasses));
    } finally {
      boot?.open();
      await context.close();
    }
  });
}

scenario('MdTextField buffers the first snapshot while its Core entry is delayed', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const host = page.locator(selector);
  const core = intercept(page, /\/core\/components\/awc-text-field(?:\.[^/.]+)?\.js$/);
  try {
    await core.ready;
    await page.goto('/md-text-field-binding/server/prerender-off', { waitUntil: 'commit' });
    await expect(page.locator('#md-text-field-binding-lab')).toHaveAttribute('data-interactive', 'true');
    await core.requested;
    await expect(host.locator('..')).not.toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(host.getByText('Display name', { exact: true })).toBeVisible();
    await expect(host.getByText('Initial display name', { exact: true })).toBeVisible();
    await expect(host.locator('[aria-busy="true"]')).toBeVisible();
    await expect(host.locator('input:visible')).toHaveCount(0);
    await page.getByTestId('app-write').click();
    await expect(page.getByTestId('text-model')).toHaveText('Written from .NET 1');
    core.open();
    await expect(host.locator('..')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(host.locator('input')).toHaveValue('Written from .NET 1');
    await expect(host.locator('input')).toBeEditable();
    await expect(host.locator('input')).not.toBeFocused();
    await expect(page.getByTestId('commit-count')).toHaveText('0');
  } finally {
    core.open();
    await context.close();
  }
});

scenario('MdTextField keeps the fresh readout visible until the real Core motion fence', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const host = page.locator(selector);
  try {
    await page.addInitScript(() => {
      const write = Element.prototype.setAttribute;
      let blocked;
      Element.prototype.setAttribute = function (name, value) {
        if (name === 'data-awc-motion-ready' && this.localName === 'awc-text-field' && this.closest('#md-text-field-binding-lab')) {
          blocked = this;
          return;
        }
        return write.call(this, name, value);
      };
      window.awcReleaseMotionFence = () => {
        Element.prototype.setAttribute = write;
        if (blocked) write.call(blocked, 'data-awc-motion-ready', '');
      };
    });
    await page.goto('/md-text-field-binding/server/prerender-off');
    await expect(host.locator('input')).toHaveValue('Initial display name');
    await expect(host.getByText('Initial display name', { exact: true })).toBeVisible();
    await expect(host.locator('input:visible')).toHaveCount(0);
    await expect(host.locator('..')).not.toHaveAttribute('data-awc-ready', /\battached\b/);
    await page.evaluate(() => window.awcReleaseMotionFence());
    await expect(host.locator('..')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(host.locator('input')).toBeEditable();
    await expect(host.locator('[data-awc-browser-placeholder]')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

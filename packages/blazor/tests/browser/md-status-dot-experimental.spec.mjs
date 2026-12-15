import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-status-dot-experimental';
const entry = url => /\/core\/components\/awc-status-dot(?:\.[^/.]+)?\.js$/.test(url.pathname);
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();
const inlineDot = page => page.getByTestId('inline-status').locator('awc-status-dot');

scenario('Experimental MdStatusDot updates all states and sizes on the same host', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const dot = inlineDot(page);
    await expect(page.getByRole('img', { name: 'Presence: Online' })).toBeVisible();
    await expect(dot).toHaveCSS('background-color', 'rgb(45, 198, 83)');
    const original = await dot.elementHandle();
    for (const [state, color] of [
      ['Away', 'rgb(244, 180, 0)'], ['Busy', 'rgb(219, 68, 55)'],
      ['Offline', 'var(--md-sys-color-outline, #79747E)'],
      ['Invisible', 'var(--md-sys-color-surface, #FEF7FF)'],
      ['Neutral', 'var(--md-sys-color-on-surface-variant, #49454F)'], ['Online', 'rgb(45, 198, 83)'],
    ]) {
      await press(page, state);
      await expect(dot).toHaveAttribute('state', state.toLowerCase());
      await expect(page.getByRole('img', { name: `Presence: ${state}`, exact: true })).toBeVisible();
      const expected = color.startsWith('var(') ? await dot.evaluate((host, token) => {
        const sample = document.createElement('span');
        sample.style.backgroundColor = token;
        host.closest('[data-testid="inline-status"]').append(sample);
        const resolved = getComputedStyle(sample).backgroundColor;
        sample.remove();
        return resolved;
      }, color) : color;
      await expect(dot).toHaveCSS('background-color', expected);
      if (state === 'Invisible') await expect(dot).toHaveCSS('box-shadow', /inset/);
      else await expect(dot).toHaveCSS('box-shadow', 'none');
    }
    await expect(dot).toHaveCSS('width', '12px');
    await press(page, 'Large');
    await expect(dot).toHaveCSS('width', '16px');
    await press(page, 'Compact');
    await expect(dot).toHaveCSS('width', '8px');
    await press(page, 'Custom diameter');
    await expect(dot).toHaveCSS('width', '20px');
    await expect(dot).toHaveCSS('height', '20px');
    await press(page, 'Custom diameter');
    await expect(dot).toHaveCSS('width', '8px');
    expect(await dot.evaluate((host, previous) => host === previous, original)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await original.dispose();
  } finally { await page.close(); }
});

scenario('Experimental MdStatusDot preserves accessible roles and functional pulse as live and label change', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await page.goto(path);
    const dot = inlineDot(page);
    await expect(page.getByRole('img', { name: 'Presence: Online' })).toBeVisible();
    await expect(dot).toHaveCSS('animation-name', 'none');
    await press(page, 'Live');
    const status = page.getByRole('status', { name: 'Presence: Online' });
    await expect(status).toBeVisible();
    await expect(dot).toHaveCSS('animation-name', 'md-status-dot-pulse');
    await expect(dot).toHaveCSS('animation-iteration-count', 'infinite');
    await expect.poll(() => dot.evaluate(host =>
      host.getAnimations().some(animation => animation.animationName === 'md-status-dot-pulse' &&
        animation.currentTime > 0 && animation.effect.getKeyframes().some(frame => frame.boxShadow)))).toBe(true);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(dot).toHaveCSS('animation-name', 'none');
    await expect(status).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(dot).toHaveCSS('animation-name', 'md-status-dot-pulse');
    await press(page, 'Name dot');
    await expect(dot).toHaveAttribute('aria-hidden', 'true');
    await expect(dot).toHaveAttribute('role', 'presentation');
    await expect(dot).not.toHaveAttribute('aria-label');
    await expect(status).toHaveCount(0);
    await expect(dot).toBeVisible();
    await press(page, 'Name dot');
    await expect(status).toBeVisible();
    await press(page, 'Busy');
    const changed = page.getByRole('status', { name: 'Presence: Busy' });
    await expect(changed).toBeVisible();
    await press(page, 'Live');
    await expect(changed).toHaveCount(0);
    await expect(page.getByRole('img', { name: 'Presence: Busy' })).toBeVisible();
    await expect(dot).toHaveCSS('animation-name', 'none');
  } finally { await page.close(); }
});

scenario('Experimental MdStatusDot anchors to the avatar rim or corner and remains inline with text', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    const anchor = page.getByTestId('status-anchor');
    const pip = anchor.locator('awc-status-dot');
    await expect(pip).toHaveAttribute('aria-hidden', 'true');
    const avatar = anchor.locator('awc-avatar');
    await expect(avatar).toHaveCSS('width', '48px');
    const point = () => pip.evaluate(dot => {
      const pipBox = dot.getBoundingClientRect();
      const avatar = dot.closest('[data-testid="status-anchor"]').querySelector('awc-avatar');
      const bounds = avatar.getBoundingClientRect();
      const centerX = pipBox.left + pipBox.width / 2 - bounds.left;
      const centerY = pipBox.top + pipBox.height / 2 - bounds.top;
      return [Math.round(centerX), Math.round(centerY)];
    });
    await expect.poll(point).toEqual([41, 41]);
    await press(page, 'Larger avatar');
    await expect(avatar).toHaveCSS('width', '72px');
    await press(page, 'Custom diameter');
    await expect.poll(point).toEqual([61, 61]);
    await press(page, 'RTL');
    await expect.poll(point).toEqual([11, 61]);
    await press(page, 'Square anchor');
    await expect.poll(point).toEqual([8, 64]);
    await press(page, 'RTL');
    await expect.poll(point).toEqual([64, 64]);

    const dot = inlineDot(page);
    await expect(dot).toHaveCSS('display', 'inline-block');
    await expect(dot).toHaveCSS('position', 'relative');
    await expect(dot).toHaveCSS('outline-width', '0px');
    await expect(dot.locator('..')).toHaveCSS('display', 'contents');
    for (const rtl of [false, true]) {
      if (rtl) await press(page, 'RTL');
      await expect.poll(() => dot.evaluate((element, rtl) => {
        const pip = element.getBoundingClientRect();
        const text = element.closest('[data-testid="inline-status"]').querySelector('span').getBoundingClientRect();
        return (rtl ? text.right < pip.left : pip.right < text.left) &&
          Math.abs((pip.top + pip.bottom - text.top - text.bottom) / 2) <= 3;
      }, rtl)).toBe(true);
    }
  } finally { await page.close(); }
});

scenario('Experimental MdStatusDot paints the latest state color on its first visible frame', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  const requested = Promise.withResolvers();
  const release = Promise.withResolvers();
  try {
    await page.addInitScript(recordDotFrames);
    await page.route(entry, async route => {
      requested.resolve();
      await release.promise;
      await route.continue();
    });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await requested.promise;
    await press(page, 'Busy');
    await expect(page.getByTestId('current-status')).toHaveText('Busy');
    await press(page, 'Live');
    await expect(page.getByRole('button', { name: 'Live', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const previous = await page.evaluate(() => window.firstDotFrames);
    expect(previous).toEqual({ inline: [], anchor: [], transitions: [] });
    release.resolve();
    await expect.poll(() => page.evaluate(() =>
      Math.min(window.firstDotFrames.inline.length, window.firstDotFrames.anchor.length))).toBeGreaterThan(2);
    const frames = await page.evaluate(() => window.firstDotFrames);
    const expected = { color: 'rgb(219, 68, 55)', width: 12, opacity: '1', pulse: 'md-status-dot-pulse', transitioning: false };
    for (const frame of frames.inline) expect(frame).toEqual({
      ...expected, role: 'status', label: 'Presence: Busy', hidden: null,
    });
    for (const frame of frames.anchor) expect(frame).toEqual({
      ...expected, role: 'presentation', label: null, hidden: 'true',
    });
    expect(frames.transitions).toEqual([]);
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
});

scenario('Packaged Core updates the status pulse when the same host reconnects', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    await expect(inlineDot(page)).toBeVisible();
    const probe = await page.evaluateHandle(() => {
      const host = document.createElement('awc-status-dot');
      host.inline = true;
      host.state = 'online';
      host.live = true;
      document.body.append(host);
      return host;
    });
    try {
      const animation = () => probe.evaluate(host => getComputedStyle(host).animationName);
      await expect.poll(animation).toBe('none');
      await expect.poll(() => probe.evaluate(host => host.hasAttribute('data-awc-motion-ready'))).toBe(true);
      for (const [mode, expected] of [['no-preference', 'md-status-dot-pulse'], ['reduce', 'none']]) {
        await probe.evaluate(host => host.remove());
        await page.emulateMedia({ reducedMotion: mode });
        await expect.poll(() => page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(mode === 'reduce');
        await probe.evaluate(host => document.body.append(host));
        await expect.poll(animation).toBe(expected);
      }
    } finally { await probe.dispose(); }
  } finally { await page.close(); }
});

scenario('Experimental MdStatusDot recovers after the Core module fails to load', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.addInitScript(recordDotFrames);
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto(`${path}?recoverBusy=true`, { waitUntil: 'domcontentloaded' });
    const row = page.getByTestId('inline-status');
    const notice = row.getByRole('alert');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(row.getByRole('status', { name: 'Presence: Busy' })).toHaveCount(0);
    await page.unroute(entry);
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(row.getByRole('status', { name: 'Presence: Busy' })).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => page.evaluate(() => window.firstDotFrames.inline[0])).toEqual({
      width: 12, color: 'rgb(219, 68, 55)', opacity: '1', role: 'status', label: 'Presence: Busy',
      hidden: null, pulse: 'none', transitioning: false,
    });
    await expect(notice).toHaveCount(0);
  } finally { await page.close(); }
});

function recordDotFrames() {
  const frames = window.firstDotFrames = { inline: [], anchor: [], transitions: [] };
  document.addEventListener('transitionrun', event => {
    if (event.target.localName === 'awc-status-dot') frames.transitions.push(event.propertyName);
  }, true);
  const sample = () => {
    for (const [kind, testId] of [['inline', 'inline-status'], ['anchor', 'status-anchor']]) {
      if (frames[kind].length >= 5) continue;
      const dot = document.querySelector(`[data-testid="${testId}"] awc-status-dot`);
      const style = dot && getComputedStyle(dot);
      const width = dot?.getBoundingClientRect().width;
      if (!style || style.visibility !== 'visible' || !width) continue;
      frames[kind].push({
        width, color: style.backgroundColor, opacity: style.opacity, role: dot.getAttribute('role'),
        label: dot.getAttribute('aria-label'), hidden: dot.getAttribute('aria-hidden'), pulse: style.animationName,
        transitioning: dot.getAnimations().some(animation => animation instanceof CSSTransition),
      });
    }
    if (frames.inline.length < 5 || frames.anchor.length < 5) requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
}

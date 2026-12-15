import { readFileSync } from 'node:fs';
import { parse } from 'parse5';
import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

// Each expectation comes from a real lab fixture. An empty interactive marker,
// a catalog diagnostic placeholder, or client-created content cannot satisfy this matrix.
// Unchanged baseline controls have only the explicit placeholder exceptions below.
const baselineTags = new Set(['awc-button', 'awc-checkbox', 'awc-select', 'awc-text-field']);
const pages = JSON.parse(readFileSync(new URL('./catalog-prerender-pages.json', import.meta.url), 'utf8'));
expect(pages).toHaveLength(49);
expect(new Set(pages.map(page => page.path)).size).toBe(49);

function htmlInventory(html) {
  const all = [];
  function visit(node) {
    all.push(node);
    for (const child of node.childNodes ?? []) visit(child);
    if (node.content) visit(node.content);
  }
  visit(parse(html));
  const attribute = (node, name) => node.attrs?.find(attr => attr.name === name)?.value;
  function plainText(node) { return node.nodeName === '#text' ? node.value : (node.childNodes ?? []).filter(child => !['style', 'script'].includes(child.tagName)).map(plainText).join(' ').replace(/\s+/g, ' ').trim(); }
  const shadows = host => (host.childNodes ?? []).filter(node => node.tagName === 'template' &&
    attribute(node, 'shadowrootmode') === 'open' && node.content?.childNodes.some(child => child.tagName)).length;
  const shells = all.filter(node => node.tagName === 'awc-shell').map(shell => {
    const kind = attribute(shell, 'data-awc-kind');
    const hosts = (shell.childNodes ?? []).filter(node => node.tagName === kind);
    return { kind, id: attribute(shell, 'data-awc-id'), hosts: hosts.map(host => ({
      tag: host.tagName,
      ...(kind === 'div' ? { group: {
        role: attribute(host, 'role'), id: attribute(host, 'data-awc-radio-group-id'),
        name: attribute(host, 'data-awc-radio-group-name'), label: attribute(host, 'aria-label'),
        inert: attribute(host, 'inert'), pending: attribute(host, 'data-awc-catalog-pending'),
        radios: (host.childNodes ?? []).filter(node => node.tagName === 'awc-radio').map(node => ({
          key: attribute(node, 'data-awc-child-key'), id: attribute(node, 'id'),
          checked: attribute(node, 'aria-checked'), shadows: shadows(node),
        })),
      } } : {}),
      placeholder: (host.childNodes ?? []).filter(node => attribute(node, 'data-awc-browser-placeholder') === kind && attribute(node, 'slot') === 'awc-browser-placeholder').map(node => ({ text: plainText(node), busy: attribute(node, 'aria-busy') })),
      shadows: shadows(host),
    })) };
  });
  const tags = {};
  for (const node of all) if (node.tagName) tags[node.tagName] = (tags[node.tagName] ?? 0) + 1;
  const runtime = all.filter(node => ['runtime', 'tabs-runtime'].includes(attribute(node, 'data-testid')))
    .map(node => (node.childNodes ?? []).filter(child => child.nodeName === '#text').map(child => child.value).join('').trim());
  return { shells, tags, runtime };
}

async function checkResponse(response, fixture, testInfo) {
  expect(response, 'The fixture must return a document response').not.toBeNull();
  const html = await response.text();
  const inventory = htmlInventory(html);
  await testInfo.attach('initial-response.html', { body: html, contentType: 'text/html' });
  await testInfo.attach('initial-response.json', { body: JSON.stringify({ status: response.status(), ...inventory }, null, 2), contentType: 'application/json' });
  expect(response.status(), 'A fixed no-prerender boundary must not be overridden illegally').toBe(200);
  expect(inventory.shells.length, 'Server HTML must contain actual controls, not only an interactive boundary').toBeGreaterThan(0);
  for (const tag of fixture.tags) expect(inventory.shells.some(shell => shell.kind === tag), `Server HTML contains ${tag}`).toBe(true);
  expect(inventory.shells.filter(shell => shell.kind === 'div').map(shell => shell.hosts[0]?.group?.name))
    .toEqual((fixture.nativeRadioGroups ?? []).map(group => group.name));
  for (const shell of inventory.shells) {
    expect(shell.hosts, `${shell.kind}: exactly one server-owned host`).toHaveLength(1);
    const host = shell.hosts[0];
    if (shell.kind === 'div') {
      const expected = fixture.nativeRadioGroups?.find(group => group.name === host.group.name);
      expect(expected, 'Only explicitly declared native radio-group containers are supported').toBeTruthy();
      expect(host.shadows, 'A native radio-group container must not acquire a synthetic shadow root').toBe(0);
      expect(host.group).toEqual({ role: 'radiogroup', id: shell.id, name: expected.name, label: expected.label,
        inert: 'awc-catalog', pending: '', radios: expected.members.map(member => ({ ...member, shadows: 1 })) });
      expect(new Set(host.group.radios.map(radio => radio.key)).size).toBe(host.group.radios.length);
    } else if (baselineTags.has(shell.kind) && host.shadows === 0) {
      const expected = fixture.baseline?.[shell.kind];
      expect(expected, `${shell.kind}: a baseline fallback must be explicitly classified`).toBeTruthy();
      expect(host.placeholder, `${shell.kind}: documented server placeholder, not an empty shell`).toHaveLength(1);
      expect(host.placeholder[0]).toEqual({ text: expected, busy: 'true' });
    } else expect(host.shadows, `${shell.kind}: Core declarative shadow HTML must exist before any script`).toBe(1);
  }
  for (const [tag, minimum] of Object.entries(fixture.children)) {
    expect(inventory.tags[tag] ?? 0, `Server HTML contains the declared ${tag} children`).toBeGreaterThanOrEqual(minimum);
  }
  for (const runtime of inventory.runtime) expect(runtime, 'The initial HTML must be the Static render').toBe('Static');
  return inventory;
}

async function stylesReady(page) {
  await expect.poll(() => page.evaluate(() => {
    const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')];
    return sheets.length > 0 && sheets.every(sheet => sheet.sheet !== null);
  }), { message: 'Published styles must load before measuring the first styled frame' }).toBe(true);
  // Firefox with page JavaScript disabled can report loaded fonts while
  // never settling a page-world FontFaceSet promise. Keep this evaluation
  // entirely synchronous, including checks of the fonts used by actual text.
  await expect.poll(() => page.evaluate(() => {
    const roots = [document];
    const required = new Map();
    for (let index = 0; index < roots.length; index++) {
      for (const element of roots[index].querySelectorAll('*')) {
        if (element.shadowRoot) roots.push(element.shadowRoot);
        if (['STYLE', 'SCRIPT', 'TEMPLATE'].includes(element.tagName)) continue;
        let content = '';
        for (const node of element.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
          const range = document.createRange();
          range.selectNode(node);
          if ([...range.getClientRects()].some(rect => rect.width > 0 && rect.height > 0)) content += node.textContent;
        }
        if (element.matches('input,textarea') && element.getBoundingClientRect().width > 0) content += element.value || element.placeholder;
        if (!content.trim()) continue;
        const css = getComputedStyle(element);
        if (css.display === 'none' || css.visibility === 'hidden') continue;
        const font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
        required.set(font, (required.get(font) ?? '') + content);
      }
    }
    return {
      status: document.fonts.status,
      pending: [...required].filter(([font, content]) => !document.fonts.check(font, content)).map(([font]) => font),
    };
  }), { message: 'FontFaceSet and fonts used by rendered text must be loaded before sampling' })
    .toEqual({ status: 'loaded', pending: [] });
}

for (const fixture of pages) {
  scenario(`Catalog prerender static HTML ${fixture.path}`, engines, async ({ browser }, testInfo) => {
    const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'no-preference', viewport: { width: 1280, height: 900 } });
    try {
      const page = await context.newPage();
      const response = await page.goto(fixture.path, { waitUntil: 'domcontentloaded' });
      await checkResponse(response, fixture, testInfo);
      await stylesReady(page);
      for (const tag of fixture.tags) {
        const host = page.locator(`awc-shell > ${tag}`).first();
        if (baselineTags.has(tag) && !await host.evaluate(node => Boolean(node.shadowRoot))) {
          await expect(host.locator(`[data-awc-browser-placeholder="${tag}"]`)).toHaveText(fixture.baseline[tag]);
          await expect(host.locator(`[data-awc-browser-placeholder="${tag}"]`)).toBeVisible();
        } else expect(await host.evaluate(node => Boolean(node.shadowRoot)), `${tag}: browser parsed the server's DSD`).toBe(true);
      }
      await checkNativeRadioGroups(page, fixture);
      await testInfo.attach('before-bootstrap.png', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
      const samples = await takeStaticSamples(page, fixture);
      await testInfo.attach('static-samples.json', { body: JSON.stringify(samples), contentType: 'application/json' });
    } finally { await context.close(); }
  });
}

async function checkNativeRadioGroups(page, fixture) {
  const groups = await page.locator('awc-shell[data-awc-kind="div"] > div').evaluateAll(nodes => nodes.map(node => ({
    role: node.getAttribute('role'), label: node.getAttribute('aria-label'),
    name: node.getAttribute('data-awc-radio-group-name'),
    owned: Boolean(node.getAttribute('data-awc-radio-group-id')) && node.getAttribute('data-awc-radio-group-id') === node.parentElement.getAttribute('data-awc-id'),
    shadow: Boolean(node.shadowRoot),
    members: [...node.children].filter(child => child.localName === 'awc-radio').map(child => ({
      id: child.id, key: child.getAttribute('data-awc-child-key'), checked: child.getAttribute('aria-checked'), shadow: Boolean(child.shadowRoot),
    })),
  })));
  expect(groups, 'Native group semantics, ordered keyed members and selected radio survive startup').toEqual(
    (fixture.nativeRadioGroups ?? []).map(group => ({ role: 'radiogroup', label: group.label, name: group.name,
      owned: true, shadow: false, members: group.members.map(member => ({ ...member, shadow: true })) })));
}

// Runs in the browser, including with JS disabled via Playwright evaluation.
// This observes real Core DOM; it neither synthesizes HTML nor modifies controls.
function installProbe(samples) {
  const deep = (root, selector) => {
    const found = [...root.querySelectorAll(selector)];
    if (root.shadowRoot) found.push(...deep(root.shadowRoot, selector));
    for (const element of root.querySelectorAll('*')) if (element.shadowRoot) found.push(...deep(element.shadowRoot, selector));
    return found;
  };
  const select = (root, selector) => {
    let roots = [root];
    for (const token of selector.match(/(?:\[[^\]]+\]|[^\s])+/g) ?? []) roots = roots.flatMap(parent => deep(parent, token));
    return roots[0];
  };
  const parent = node => node.assignedSlot ?? node.parentElement ?? node.getRootNode()?.host;
  const visibleChain = element => {
    for (let node = element; node; node = parent(node)) {
      const css = getComputedStyle(node);
      if (css.display === 'none' || css.visibility === 'hidden' || Number(css.opacity) === 0 || node.hidden) return false;
    }
    return Boolean(element);
  };
  const painted = element => {
    if (!visibleChain(element)) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  function clippedRect(element) {
    if (!painted(element)) return null;
    const rect = element.getBoundingClientRect();
    let left = rect.left, top = rect.top, right = rect.right, bottom = rect.bottom;
    for (let ancestor = parent(element); ancestor; ancestor = parent(ancestor)) {
      const css = getComputedStyle(ancestor);
      const clipX = /^(hidden|clip|auto|scroll)$/.test(css.overflowX);
      const clipY = /^(hidden|clip|auto|scroll)$/.test(css.overflowY);
      if ((!clipX && !clipY) || css.display === 'contents') continue;
      const clip = ancestor.getBoundingClientRect();
      if (clipX) { left = Math.max(left, clip.left); right = Math.min(right, clip.right); }
      if (clipY) { top = Math.max(top, clip.top); bottom = Math.min(bottom, clip.bottom); }
    }
    return right > left && bottom > top ? { left, top, right, bottom } : null;
  }
  function box(element) {
    if (!element || !visibleChain(element)) return null;
    const own = element.getBoundingClientRect();
    const serialize = rect => rect ? { x: rect.left + scrollX, y: rect.top + scrollY,
      width: rect.right - rect.left, height: rect.bottom - rect.top } : null;
    // Measure allocated layout, not the geometric union of an intentionally
    // rotating child extending outside overflow:hidden. Content has separate
    // visible-text/surface/pixel checks below; animations remain enabled.
    if (own.width > 0 && own.height > 0) return serialize(clippedRect(element));
    if (getComputedStyle(element).display !== 'contents' && element.localName !== 'slot') return null;
    const rects = deep(element, '*').filter(node => !['STYLE', 'SCRIPT', 'TEMPLATE', 'SLOT'].includes(node.tagName))
      .map(clippedRect).filter(Boolean);
    if (!rects.length) return null;
    return serialize({ left: Math.min(...rects.map(rect => rect.left)), top: Math.min(...rects.map(rect => rect.top)),
      right: Math.max(...rects.map(rect => rect.right)), bottom: Math.max(...rects.map(rect => rect.bottom)) });
  }
  function text(root, visible = false) {
    let value = '';
    for (const node of root.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const range = document.createRange();
        range.selectNode(node);
        // SLOT/display:contents parents have no box; their rendered glyphs do.
        if (!visible || (visibleChain(node.parentElement ?? root.host) && [...range.getClientRects()].some(rect => rect.width > 0 && rect.height > 0))) value += node.textContent + ' ';
      }
      else if (node.nodeType === Node.ELEMENT_NODE && !['STYLE', 'SCRIPT', 'TEMPLATE'].includes(node.tagName)) {
        value += text(node, visible) + ' ';
      }
    }
    if (root.shadowRoot) value += text(root.shadowRoot, visible);
    return value.replace(/\s+/g, ' ').trim();
  }
  const colorVisible = color => color !== 'transparent' && color !== 'none' &&
    !/^rgba\(.*?,\s*0(?:\.0+)?\s*\)$/.test(color) && !/\/\s*0(?:\.0+)?\s*\)$/.test(color);
  function surface(element) {
    if (!element || !painted(element)) return false;
    const css = getComputedStyle(element);
    return colorVisible(css.backgroundColor) || css.backgroundImage !== 'none' ||
      ['Top', 'Right', 'Bottom', 'Left'].some(side => parseFloat(css[`border${side}Width`]) > 0 &&
        css[`border${side}Style`] !== 'none' && colorVisible(css[`border${side}Color`]));
  }
  const colorBytes = new Map();
  function rgba(color) {
    if (!color || !CSS.supports('color', color)) return null;
    if (!colorBytes.has(color)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const context = canvas.getContext('2d');
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      colorBytes.set(color, [...context.getImageData(0, 0, 1, 1).data]);
    }
    return colorBytes.get(color);
  }
  function graphic(root, ink) {
    const proof = { visible: false, ink: null, marks: [], dataPixels: 0 };
    if (!root) return proof;
    // These real fixtures have a first data series using the theme's primary
    // colour. Axis/grid strokes and a nonempty frame cannot qualify as data.
    const expected = rgba(getComputedStyle(root).getPropertyValue(ink).trim());
    proof.ink = expected;
    if (!expected || expected[3] <= 16) return proof;
    const matches = (bytes, offset = 0) => bytes && bytes[offset + 3] > 16 &&
      Math.abs(bytes[offset] - expected[0]) <= 12 &&
      Math.abs(bytes[offset + 1] - expected[1]) <= 12 &&
      Math.abs(bytes[offset + 2] - expected[2]) <= 12;
    for (const node of deep(root, 'canvas,svg path,svg rect,svg circle,svg polygon,svg polyline,img,[data-md-chart-rect]')) {
      if (!painted(node) || !clippedRect(node)) continue;
      if (node.localName === 'canvas' || node.localName === 'img') {
        if (node.localName === 'img' && (!node.complete || !node.naturalWidth)) continue;
        // Sample actual pixels from a separate canvas, never mutate Core's.
        // Keep enough resolution to retain its thin data strokes.
        const width = node.naturalWidth ?? node.width;
        const height = node.naturalHeight ?? node.height;
        if (!width || !height) continue;
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 512 / Math.max(width, height));
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext('2d');
        try {
          context.drawImage(node, 0, 0, canvas.width, canvas.height);
          const bytes = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let count = 0;
          for (let index = 0; index < bytes.length; index += 4) {
            if (matches(bytes, index)) count++;
          }
          if (count) {
            proof.dataPixels += count;
            proof.marks.push({ type: node.localName, pixels: count });
          }
        } catch { /* An unreadable/empty canvas is not evidence of plotted data. */ }
      } else {
        const css = getComputedStyle(node);
        // Core's responsive SSR bars are real painted HTML rectangles. Other
        // series use SVG paths; only series-coloured fill/stroke counts here.
        const data = node.hasAttribute('data-md-chart-rect')
          ? matches(rgba(css.backgroundColor))
          : (Number(css.fillOpacity) > 0 && matches(rgba(css.fill))) ||
            (Number(css.strokeOpacity) > 0 && parseFloat(css.strokeWidth) > 0 && matches(rgba(css.stroke)));
        if (data) proof.marks.push({ type: node.hasAttribute('data-md-chart-rect') ? 'Core SSR bar' : node.localName, box: box(node) });
      }
    }
    proof.visible = proof.marks.length > 0;
    return proof;
  }
  function read(sample) {
    const host = document.querySelector(sample.host);
    const scope = sample.scope === 'shell' ? host?.parentElement : host;
    const target = host && (sample.selector ? select(scope, sample.selector) : host);
    // Closed overlays intentionally retain their content but have no painted surface.
    const closedHost = target && !sample.visible && target === host && host.shadowRoot;
    const bounds = closedHost
      ? [...host.shadowRoot.children].flatMap(child => box(child) ?? []).reduce((result, rect) => result ?? rect, null)
      : box(target);
    const graphicEvidence = sample.graphic ? graphic(select(host, sample.graphic), sample.graphicInk) : null;
    return { exists: Boolean(target), shadow: Boolean(host?.shadowRoot),
      placeholder: host?.querySelector('[data-awc-browser-placeholder]')?.getAttribute('data-awc-browser-placeholder') ?? null, box: bounds,
      text: target ? text(target, sample.visible) : null,
      rawText: target ? text(target, false) : null,
      lightChildren: host ? [...host.children].map(node => ({ tag: node.localName, key: node.getAttribute('data-awc-child-key') })) : [],
      surface: sample.surface ? surface(sample.surface === ':host' ? host : select(host, sample.surface)) : null,
      graphic: graphicEvidence?.visible ?? null, graphicEvidence, value: target && 'value' in target ? target.value : null,
      attributes: Object.fromEntries(Object.keys(sample.attributes ?? {}).map(name => [name, target?.getAttribute(name) ?? null])) };
  }
  const state = { frames: [], motion: [], replacements: [], phase: 'initial', stopped: false, identities: null };
  const roots = new WeakSet();
  const animations = new WeakSet();
  // Only documented ongoing loading animations are ambient. Finite bloom,
  // completion, indicator travel and interaction transitions remain failures.
  const ambient = {
    'awc-loading-indicator': ['md-loading-morph', 'md-loading-pulse'],
    'awc-skeleton': ['md-skeleton-pulse', 'md-skeleton-wave'],
    'awc-progress-indicator': ['md-wave-travel', 'md-linear-primary-translate', 'md-linear-primary-scale',
      'md-linear-secondary-translate', 'md-linear-secondary-scale', 'md-circular-rotate',
      'md-circular-dash', 'md-circular-dash-track', 'md-four-color'],
  };
  function allowed(target, name, animation) {
    if (/^md-tf-autofill-(start|cancel)$/.test(name)) return true; // CSS autofill notification, no visual motion.
    for (let node = target; node; node = parent(node)) {
      if (ambient[node.localName]?.includes(name)) {
        if (animation) return animation.effect?.getTiming().iterations === Infinity;
        const css = getComputedStyle(target);
        const index = css.animationName.split(',').map(value => value.trim()).indexOf(name);
        const iterations = css.animationIterationCount.split(',').map(value => value.trim());
        return index >= 0 && iterations[index % iterations.length] === 'infinite';
      }
    }
    return false;
  }
  function observe(root) {
    if (roots.has(root)) return;
    roots.add(root);
    for (const type of ['transitionrun', 'animationstart']) root.addEventListener(type, event => {
      const name = event.animationName ?? event.propertyName;
      if (!allowed(event.target, name)) state.motion.push({ phase: state.phase, type, name, tag: event.target.localName });
    }, true);
  }
  function hostInventory() {
    const owned = [...document.querySelectorAll('awc-shell[data-awc-kind]')].map(shell => ({
      shell, host: [...shell.children].find(child => child.localName === shell.getAttribute('data-awc-kind')),
    }));
    for (const host of document.querySelectorAll('[data-awc-radio-group-id] > awc-radio')) owned.push({ shell: host.parentElement, host });
    return owned;
  }
  function captureIdentity() {
    state.identities = hostInventory().map(({ shell, host }) => ({ shell, host, root: host?.shadowRoot,
      nativeGroup: host?.matches('div[role="radiogroup"][data-awc-radio-group-id]') && shell.getAttribute('data-awc-kind') === 'div',
      selected: host?.localName === 'awc-radio' ? host.getAttribute('aria-checked') : undefined,
      children: host ? deep(shell, '[data-awc-child-key]').map(node => ({ node, key: node.getAttribute('data-awc-child-key') })) : [] }));
    return state.identities.map(({ host, children }) => ({ tag: host?.localName, keys: children.map(child => child.key) }));
  }
  function identityErrors(checkSelection = true) {
    const errors = [];
    for (const saved of state.identities ?? []) {
      const { host, root, children, nativeGroup, selected } = saved;
      if (checkSelection && selected !== undefined && host?.getAttribute('aria-checked') !== selected) errors.push(`${host?.id}: initial radio selection changed`);
      if (!host?.isConnected || (root !== null && host.shadowRoot !== root) ||
          (nativeGroup && (host.shadowRoot !== null || !host.matches('div[role="radiogroup"][data-awc-radio-group-id]'))) ||
          (root === null && !nativeGroup && !['awc-button', 'awc-checkbox', 'awc-select', 'awc-text-field'].includes(host?.localName))) errors.push(`${host?.localName}: host/shadow root replaced`);
      // Ownership moves the retained host and siblings into the interactive
      // shell. Compare the original nodes in their current owner, not the
      // discarded prerender shell; the keyed nodes themselves must be identical.
      const current = host?.parentElement ? deep(host.parentElement, '[data-awc-child-key]') : [];
      if (current.length !== children.length || current.some((node, index) => node !== children[index]?.node || node.getAttribute('data-awc-child-key') !== children[index]?.key)) {
        errors.push(`${host?.localName}: ordered keyed children replaced/reordered`);
      }
    }
    return errors;
  }
  function tick() {
    if (state.stopped) return;
    for (const { host } of hostInventory()) {
      if (!host) continue;
      for (const node of [host, ...deep(host, '*')]) {
        if (node.shadowRoot) observe(node.shadowRoot);
        for (const animation of node.getAnimations?.() ?? []) {
          if (animations.has(animation)) continue;
          animations.add(animation);
          const name = animation.animationName ?? animation.transitionProperty ?? 'web-animation';
          if (!allowed(animation.effect?.target ?? node, name, animation)) state.motion.push({ phase: state.phase, type: 'animation', name, tag: node.localName });
        }
      }
    }
    const ready = document.readyState !== 'loading' && [...document.querySelectorAll('link[rel="stylesheet"]')].every(link => link.sheet);
    if (ready && samples.every(sample => document.querySelector(sample.host))) {
      state.frames.push({ phase: state.phase, readyState: document.readyState, sheetsReady: true, samples: samples.map(read) });
      const errors = identityErrors();
      if (errors.length) state.replacements.push(...errors);
    } else if (state.frames.length) state.frames.push({ phase: state.phase, readyState: document.readyState, sheetsReady: ready, samples: [] });
    requestAnimationFrame(tick);
  }
  window.catalogPrerenderProbe = {
    state, read: () => samples.map(read), captureIdentity, identityErrors,
    phase: value => { state.phase = value; },
    stop: () => { state.stopped = true; return { frames: state.frames, motion: state.motion, replacements: state.replacements, identity: identityErrors() }; },
  };
  requestAnimationFrame(tick);
}

function assertSamples(actual, fixture, label) {
  expect(actual, `${label}: every explicit sample is present`).toHaveLength(fixture.samples.length);
  for (const [index, sample] of fixture.samples.entries()) {
    const row = actual[index];
    const name = `${label}: ${sample.host} ${sample.selector ?? ''}`;
    expect(row.exists, `${name}: actual Core content exists`).toBe(true);
    if (!row.shadow && sample.baseline) expect(row.placeholder, `${name}: documented baseline placeholder`).toBe(sample.baseline);
    else expect(row.shadow, `${name}: actual Core shadow exists`).toBe(true);
    if (sample.visible) {
      expect(row.box, `${name}: no blank control`).not.toBeNull();
      expect(row.box.width, name).toBeGreaterThan(0);
      expect(row.box.height, name).toBeGreaterThan(0);
    } else expect(row.box, `${name}: initially closed surface stays unpainted`).toBeNull();
    if (sample.surface) expect(row.surface, `${name}: actual painted surface`).toBe(true);
    if (sample.graphic) expect(row.graphic, `${name}: chart data must be visible, not just an empty plot or accessibility label`).toBe(true);
    if ('text' in sample) expect(row.text, name).toContain(sample.text);
    if ('value' in sample) expect(row.value, name).toBe(sample.value);
    expect(row.attributes, name).toEqual(sample.attributes ?? {});
  }
}

async function takeStaticSamples(page, fixture) {
  await page.evaluate(installProbe, fixture.samples);
  const samples = await page.evaluate(() => window.catalogPrerenderProbe.read());
  assertSamples(samples, fixture, 'before bootstrap');
  await page.evaluate(() => window.catalogPrerenderProbe.stop());
  return samples;
}

const componentAsset = /\/core\/components\/[^/]+\.js$/;
async function delayedStartup(page, fixture, testInfo, observe = true) {
  await gateBlazor(page);
  let release;
  let requested = 0;
  const pending = new Promise(resolve => { release = resolve; });
  page.once('close', () => release());
  await page.route(url => componentAsset.test(url.pathname), async route => {
    requested++;
    await pending;
    await route.continue();
  });
  if (observe) await page.addInitScript(installProbe, fixture.samples);
  const response = await page.goto(fixture.path, { waitUntil: 'commit' });
  await checkResponse(response, fixture, testInfo);
  await stylesReady(page);
  await expect.poll(() => page.evaluate(() => typeof window.awcStartBlazor)).toBe('function');
  const shells = page.locator('awc-shell[data-awc-kind]');
  expect(await shells.count()).toBeGreaterThan(0);
  for (const shell of await shells.all()) await expect(shell).not.toHaveAttribute('data-awc-ready', /\battached\b/);
  for (const shell of await page.locator('awc-shell[data-awc-kind="div"]').all()) {
    await expect(shell, 'The static native group has no interactive attachment token').not.toHaveAttribute('data-awc-attach');
    const members = shell.locator(':scope > div[role="radiogroup"] > awc-radio');
    expect(await members.count()).toBeGreaterThan(0);
    for (const member of await members.all()) await expect(member).toHaveAttribute('data-awc-catalog-pending', '');
  }
  if (observe) {
    await expect.poll(() => page.evaluate(() => window.catalogPrerenderProbe.state.frames.length)).toBeGreaterThanOrEqual(2);
    assertSamples(await page.evaluate(() => window.catalogPrerenderProbe.read()), fixture, 'both bootstraps withheld');
    const identity = await page.evaluate(() => window.catalogPrerenderProbe.captureIdentity());
    await testInfo.attach('server-identities.json', { body: JSON.stringify(identity), contentType: 'application/json' });
  }
  return {
    release,
    async coreFirst() {
      // Load unchanged published Core entries, not mocks or synthetic events.
      await page.evaluate(tags => {
        const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
        window.catalogCoreError = null;
        window.catalogCoreReady = false;
        void Promise.all(tags.map(async tag => {
          const url = new URL(`_content/Awc.Blazor/v/${library}/core/components/${tag}.js`, document.baseURI);
          const module = await import(url.href);
          if (!customElements.get(tag)) module.defineCustomElement();
          await customElements.whenDefined(tag);
        })).then(() => { window.catalogCoreReady = true; }, error => { window.catalogCoreError = String(error); });
      }, await page.evaluate(() => [...new Set([
        ...[...document.querySelectorAll('awc-shell[data-awc-kind]')].map(shell => shell.getAttribute('data-awc-kind')).filter(kind => kind !== 'div'),
        ...[...document.querySelectorAll('awc-shell[data-awc-kind="div"] > div[role="radiogroup"] > awc-radio')].map(node => node.localName),
      ])]));
      await expect.poll(() => requested, { message: 'A real Core entry request reached the gate' }).toBeGreaterThan(0);
      release();
      await expect.poll(() => page.evaluate(() => window.catalogCoreError ?? window.catalogCoreReady)).toBe(true);
      for (const shell of await shells.all()) {
        await expect(shell).not.toHaveAttribute('data-awc-ready', /\bblazor-connected\b/);
        if (await shell.getAttribute('data-awc-kind') === 'div') {
          const radios = shell.locator(':scope > div[role="radiogroup"] > awc-radio');
          expect(await radios.count(), 'The native group contains actual Core radios').toBeGreaterThan(0);
          for (const radio of await radios.all()) await expect(radio).toHaveAttribute('data-awc-motion-ready', '');
        } else await expect(shell.locator(':scope > [data-awc-motion-ready]')).toHaveCount(1);
      }
    },
    async blazorFirst() {
      await page.evaluate(() => window.awcStartBlazor());
      await managedRenderStarted(page);
      for (const shell of await shells.all()) {
        const kind = await shell.getAttribute('data-awc-kind');
        if (kind === 'awc-radio') {
          // The dedicated standalone Radio adapter also omits the generic
          // blazor-connected token. Its interactive managed render is identified
          // by the GUID-N token; the real Core request is held below. Final
          // attached readiness, identity and selection remain mandatory.
          await expect(shell).toHaveAttribute('data-awc-attach', /^[0-9a-f]{32}$/);
          const radio = shell.locator(':scope > awc-radio');
          await expect(radio).toHaveJSProperty('inert', true);
          expect(await radio.evaluate(node => ({ shadow: Boolean(node.shadowRoot),
            defined: Boolean(customElements.get('awc-radio')) }))).toEqual({ shadow: true, defined: false });
          continue;
        }
        if (kind !== 'div') {
          await expect(shell).toHaveAttribute('data-awc-ready', /\bblazor-connected\b/);
          continue;
        }
        // MdRadioGroup is a native container, not the generic Core host adapter.
        // Its managed render supplies this token; connect() adopts each member
        // and removes its pending marker before applyFirstSnapshot awaits Core.
        // These are positive managed/adapter evidence, not an omitted readiness check.
        await expect(shell).toHaveAttribute('data-awc-attach', /^[0-9a-f]{32}$/);
        const group = shell.locator(':scope > div[role="radiogroup"]');
        const groupName = await group.getAttribute('data-awc-radio-group-name');
        const expected = fixture.nativeRadioGroups.find(row => row.name === groupName);
        expect(expected, 'Only the declared native radio-group contract uses this gate').toBeTruthy();
        const members = group.locator(':scope > awc-radio');
        await expect(members).toHaveCount(expected.members.length);
        for (const member of await members.all()) {
          await expect(member, 'The actual group adapter has adopted this member').not.toHaveAttribute('data-awc-catalog-pending');
          await expect(member).toHaveJSProperty('inert', true);
        }
        await expect(group).toHaveJSProperty('inert', true);
        await expect(group).not.toHaveAttribute('data-awc-radio-ready');
        expect(await group.evaluate(node => ({ nativeShadow: Boolean(node.shadowRoot),
          radioDefined: Boolean(customElements.get('awc-radio')) }))).toEqual({ nativeShadow: false, radioDefined: false });
      }
      await expect.poll(() => requested).toBeGreaterThan(0);
      for (const shell of await shells.all()) await expect(shell).not.toHaveAttribute('data-awc-ready', /\battached\b/);
    },
  };
}

async function managedRenderStarted(page) {
  // awcStartBlazor only appends the real bootstrap script. Its return does not
  // mean that the runtime, initializer or Server connection has started. Match
  // the existing 30s runtime allowance used by the packed laboratory tests,
  // then keep the component's ordinary 5s attachment assertion below. This
  // token is emitted by the first interactive managed render, before interop;
  // prerendered HTML and Core upgrade alone cannot satisfy it.
  await expect(page.locator('awc-shell[data-awc-kind]').first(), 'Blazor must produce an interactive render before measuring component attachment')
    .toHaveAttribute('data-awc-attach', /^[0-9a-f]{32}$/, { timeout: 30_000 });
}

async function attached(page) {
  await managedRenderStarted(page);
  for (const shell of await page.locator('awc-shell[data-awc-kind]').all()) {
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
  }
  for (const group of await page.locator('[data-awc-radio-group-id]').all()) {
    await expect(group).toHaveAttribute('data-awc-radio-ready', '');
  }
  await expect(page.locator('[data-awc-startup-failure]')).toHaveCount(0);
}

for (const fixture of pages) for (const order of ['Core first', 'Blazor first',
  ...(fixture.path === '/catalog-prerender/md-data-charts-experimental' ? ['Core first, delayed Server bootstrap'] : [])]) {
  scenario(`Catalog prerender adoption ${fixture.path}, ${order}`, engines, async ({ browser }, testInfo) => {
    const context = await browser.newContext({ reducedMotion: 'no-preference', viewport: { width: 1280, height: 900 } });
    let gates;
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      let delayedNegotiations = 0;
      if (order === 'Core first, delayed Server bootstrap') {
        // Delay only the real Server bootstrap, after Library/Core assets can
        // load normally. Exceed the ordinary 5s component assertion to prove
        // that it does not accidentally include the runtime's connection time.
        await page.route(url => url.pathname === '/_blazor/negotiate', async route => {
          delayedNegotiations++;
          await new Promise(resolve => setTimeout(resolve, 6000));
          if (!page.isClosed()) await route.continue();
        });
      }
      gates = await delayedStartup(page, fixture, testInfo);
      await page.evaluate(() => window.catalogPrerenderProbe.phase('activation'));
      if (order !== 'Blazor first') {
        await gates.coreFirst();
        assertSamples(await page.evaluate(() => window.catalogPrerenderProbe.read()), fixture, 'Core before Blazor');
        await page.evaluate(() => window.awcStartBlazor());
      } else {
        await gates.blazorFirst();
        assertSamples(await page.evaluate(() => window.catalogPrerenderProbe.read()), fixture, 'Blazor before Core');
        gates.release();
      }
      await attached(page);
      if (order === 'Core first, delayed Server bootstrap') expect(delayedNegotiations).toBeGreaterThan(0);
      await checkNativeRadioGroups(page, fixture);
      // Rendering barriers, not elapsed-time sleeps: include the first attached paint.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const evidence = await page.evaluate(() => window.catalogPrerenderProbe.stop());
      await testInfo.attach('activation-frames.json', { body: JSON.stringify(evidence), contentType: 'application/json' });
      expect(evidence.frames.length).toBeGreaterThanOrEqual(3);
      for (const [index, frame] of evidence.frames.entries()) {
        assertSamples(frame.samples, fixture, `paint ${index} (${frame.phase})`);
        for (const [sampleIndex, value] of frame.samples.entries()) {
          const initial = evidence.frames[0].samples[sampleIndex].box;
          // Baseline BrowserOnly placeholders are a documented first display,
          // not a promise of pixel-identical Core geometry. Catalog geometry is strict.
          if (!initial || fixture.samples[sampleIndex].baseline) continue;
          for (const axis of ['x', 'y', 'width', 'height']) expect(Math.abs(value.box[axis] - initial[axis]), `paint ${index}: ${fixture.samples[sampleIndex].host} ${axis}`).toBeLessThanOrEqual(1);
        }
      }
      expect(evidence.replacements, 'No frame may lose an original host, shadow root or keyed child').toEqual([]);
      expect(evidence.identity).toEqual([]);
      expect(evidence.motion, 'No initialization interaction animations; only named infinite loading animations are exempt').toEqual([]);
      expect(errors).toEqual([]);
      if (fixture.nativeRadioGroups) {
        const group = page.getByRole('radiogroup', { name: 'Shipping method', exact: true });
        await expect(group).toHaveJSProperty('inert', false);
        await expect(page.getByTestId('selection')).toHaveText('a');
        await expect(page.getByTestId('changes')).toHaveText('0');
        await group.locator('#shipping-radio-b').click();
        await expect(page.getByTestId('selection')).toHaveText('b');
        await expect(page.getByTestId('changes')).toHaveText('1');
        await expect(group.locator('awc-radio[aria-checked="true"]')).toHaveCount(1);
        await expect(group.locator('#shipping-radio-b')).toHaveAttribute('aria-checked', 'true');
        // Selection changes only after the physical click; retained nodes must not.
        expect(await page.evaluate(() => window.catalogPrerenderProbe.identityErrors(false))).toEqual([]);
      }
    } finally {
      gates?.release();
      await context.close();
    }
  });
}

const editableCases = [
  { route: 'md-search-experimental', tag: 'awc-search', input: 'input[part="input"]', draft: 'harbor', model: 'bound-query', expected: 'harbor', command: 'entered-query', commandInitial: '' },
  { route: 'md-autocomplete-experimental', tag: 'awc-autocomplete', input: 'awc-text-field[part="field"] input', draft: 'sea', model: 'last-query', expected: 'sea', command: 'selection-changes', commandInitial: '0' },
  { route: 'numeric-controls-experimental', tag: 'awc-number-field', input: 'awc-text-field[part="field"] input', draft: '7,5', model: 'target-model', expected: '7.5', commit: 'Tab' },
  { route: 'md-date-picker-experimental', tag: 'awc-date-picker', input: 'awc-text-field[part="field"] input', draft: '29.02.2024', model: 'date-model', expected: '2024-02-29', commit: 'Tab' },
  { route: 'md-otp-field-experimental', tag: 'awc-otp-field', input: 'input[part~="cell"]', draft: '7', model: 'code-length', expected: '1', command: 'completions', commandInitial: '0', cells: true },
];

// Prove that the browser accepted real pointer/keyboard input. Inert rejection
// must fail before recording a draft; a synthetic value write cannot qualify.
async function typeNativeDraft(page, input, spec, testInfo) {
  await input.evaluate(editor => {
    const events = [];
    for (const type of ['pointerdown', 'focus', 'keydown', 'beforeinput', 'input']) {
      editor.addEventListener(type, event => events.push({ type, trusted: event.isTrusted,
        key: event.key ?? null, inputType: event.inputType ?? null,
        value: editor.value, focused: editor.getRootNode().activeElement === editor }));
    }
    window.catalogInputAttempt = () => {
      const inertAncestors = [];
      for (let node = editor; node; node = node.assignedSlot ?? node.parentElement ?? node.getRootNode()?.host) {
        if (node.inert) inertAncestors.push(node.localName);
      }
      return { events, value: editor.value, connected: editor.isConnected,
        focused: editor.getRootNode().activeElement === editor, inertAncestors };
    };
  });
  let attempt;
  try {
    // WebKit's locator actionability check misidentifies a nested DSD editor's
    // hit target. A normal browser pointer still reaches it; require the actual
    // trusted events and focus below, never force or synthesize an edit.
    await input.scrollIntoViewIfNeeded({ timeout: 5000 });
    const rect = await input.boundingBox();
    expect(rect, 'The native editor must have a physical pointer target').not.toBeNull();
    await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await expect(input, 'A real click must focus the native editor before typing').toBeFocused();
    await input.press('ControlOrMeta+a', { timeout: 5000 });
    await input.pressSequentially(spec.draft, { timeout: 5000 });
  } finally {
    attempt = await page.evaluate(() => window.catalogInputAttempt());
    await testInfo.attach('native-input-attempt.json', { body: JSON.stringify(attempt), contentType: 'application/json' });
  }
  expect(attempt.inertAncestors, 'Native typing must not bypass an inert ancestor').toEqual([]);
  expect(attempt.events.some(event => event.type === 'pointerdown' && event.trusted), 'A physical pointer action reached the editor').toBe(true);
  expect(attempt.events.some(event => event.type === 'keydown' && event.trusted), 'Browser keyboard input reached the editor').toBe(true);
  expect(attempt.events.some(event => event.type === 'input' && event.trusted && event.value === spec.draft), 'The native input event accepted the entire draft').toBe(true);
  await expect(input).toHaveValue(spec.draft);
}

// Native values and selections are sampled each paint. A reset followed by a
// later restoration still fails: accepting input creates a continuous obligation.
async function recordDraft(input, spec) {
  await input.evaluate((editor, options) => {
    if (!options.cells && !options.preserveSelection && editor.selectionStart !== null) editor.setSelectionRange(1, Math.min(3, editor.value.length), 'backward');
    const expected = { value: editor.value, start: editor.selectionStart, end: editor.selectionEnd, direction: editor.selectionDirection };
    const originalRoot = editor.getRootNode();
    const ancestry = () => {
      const nodes = [];
      for (let node = editor; node; node = node.assignedSlot ?? node.parentElement ?? node.getRootNode()?.host) nodes.push(node);
      return nodes;
    };
    const originalShell = ancestry().find(node => node.localName === 'awc-shell');
    const originalHost = originalShell && ancestry().find(node => node.parentElement === originalShell);
    let stopped = false;
    const samples = [];
    function sample() {
      const ancestors = ancestry();
      const shell = ancestors.find(node => node.localName === 'awc-shell');
      const focusChain = [];
      for (let active = document.activeElement; active; active = active.shadowRoot?.activeElement) {
        focusChain.push({ tag: active.localName, id: active.id, part: active.getAttribute('part') });
      }
      samples.push({ value: editor.value, connected: editor.isConnected,
        focused: editor.getRootNode().activeElement === editor,
        time: performance.now(), focusChain,
        rootHost: editor.getRootNode().host?.localName ?? null,
        rootActive: editor.getRootNode().activeElement?.localName ?? null,
        sameRoot: editor.getRootNode() === originalRoot,
        sameHost: Boolean(originalHost && ancestors.includes(originalHost)),
        sameShell: shell === originalShell, shellId: shell?.getAttribute('data-awc-id') ?? null,
        ready: shell?.getAttribute('data-awc-ready') ?? null,
        inertAncestors: ancestors.filter(node => node.inert).map(node => node.localName),
        model: options.model ? document.querySelector(`[data-testid="${options.model}"]`)?.textContent?.trim() ?? null : null,
        start: editor.selectionStart, end: editor.selectionEnd, direction: editor.selectionDirection });
      if (!stopped) requestAnimationFrame(sample);
    }
    window.catalogDraft = { expected, samples, editor, stop: () => { stopped = true; sample(); return { expected, samples }; } };
    sample();
  }, { cells: spec.cells ?? false, preserveSelection: spec.preserveSelection ?? false, model: spec.model ?? null });
}

for (const spec of editableCases) for (const phase of ['before either', 'Core first', 'Blazor first']) {
  const fixture = pages.find(row => row.path === `/catalog-prerender/${spec.route}`);
  scenario(`Catalog prerender accepted ${spec.tag} input, ${phase}`, engines, async ({ browser }, testInfo) => {
    const context = await browser.newContext({ reducedMotion: 'no-preference', viewport: { width: 1280, height: 900 } });
    let gates;
    try {
      const page = await context.newPage();
      gates = await delayedStartup(page, fixture, testInfo, false);
      if (phase === 'Core first') await gates.coreFirst();
      if (phase === 'Blazor first') await gates.blazorFirst();
      const host = page.locator(`awc-shell > ${spec.tag}`).first();
      const shell = host.locator('..');
      await expect(shell).not.toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(host, 'The advertised editable startup policy must release inert before native typing').toHaveJSProperty('inert', false);
      const input = host.locator(spec.input).first();
      await expect(input, 'A native editable draft must be accepted while attachment is withheld').toBeEditable();
      if (spec.tag === 'awc-search') await host.evaluate(node => {
        window.catalogSearchSubmits = [];
        node.addEventListener('mdSubmit', event => window.catalogSearchSubmits.push(event.detail?.value));
      });
      await typeNativeDraft(page, input, spec, testInfo);
      await recordDraft(input, spec);
      if (spec.command) await expect(page.getByTestId(spec.command)).toHaveText(spec.commandInitial);
      if (phase === 'before either') await gates.coreFirst();
      if (phase !== 'Blazor first') await page.evaluate(() => window.awcStartBlazor());
      else gates.release();
      await attached(page);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const evidence = await page.evaluate(() => window.catalogDraft.stop());
      await testInfo.attach('accepted-draft-frames.json', { body: JSON.stringify(evidence), contentType: 'application/json' });
      expect(await input.evaluate(editor => editor === window.catalogDraft.editor), 'The native editor itself is retained').toBe(true);
      if (!spec.cells) await expect(input, 'Attachment must retain the active editor focus').toBeFocused();
      for (const frame of evidence.samples) {
        expect(frame.connected).toBe(true);
        expect(frame.value, 'No accepted draft may disappear even for one paint').toBe(spec.draft);
        if (!spec.cells) expect({ start: frame.start, end: frame.end, direction: frame.direction }).toEqual({ start: evidence.expected.start, end: evidence.expected.end, direction: evidence.expected.direction });
      }
      if (spec.command) await expect(page.getByTestId(spec.command)).toHaveText(spec.commandInitial);
      if (spec.commit) await input.press(spec.commit);
      await expect(page.getByTestId(spec.model)).toHaveText(spec.expected);
      if (spec.tag === 'awc-autocomplete') {
        await expect(page.getByTestId('bound-city')).toHaveText('bos');
        await input.press('ArrowDown', { timeout: 5000 });
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        await expect(input, 'Opening the menu retains the accepted query').toHaveValue(spec.draft);
        const seattle = page.getByRole('option', { name: /Seattle/ });
        await expect(seattle).toBeVisible();
        await expect(page.getByRole('option', { name: /Boston/ }), 'The retained query filters the opened list').toHaveCount(0);
        // Core transfers actual focus after its popup opens. Do not have a
        // locator press focus an unready/incorrect row and hide that contract.
        await expect(seattle, 'ArrowDown focuses the first matching option').toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.getByTestId('bound-city')).toHaveText('sea');
        await expect(page.getByTestId('selection-changes')).toHaveText('1');
      }
      if (spec.tag === 'awc-search') {
        const wasOpen = await host.evaluate(node => node.open);
        expect(wasOpen, 'Only typing while Core was present opened its view; restoring text does not replay activation').toBe(phase === 'Core first');
        expect(await page.evaluate(() => window.catalogSearchSubmits)).toEqual([]);
        await expect(page.getByTestId('entered-events'), 'Fixture exposes the actual managed submit callback count').toHaveText('0');
        if (!wasOpen) {
          await input.press('Enter', { timeout: 5000 });
          await expect(host).toHaveJSProperty('open', true);
          await expect(input).toHaveAttribute('aria-expanded', 'true');
          expect(await page.evaluate(() => window.catalogSearchSubmits)).toEqual([]);
          await expect(page.getByTestId('entered-query')).toHaveText('');
          await expect(page.getByTestId('entered-events')).toHaveText('0');
        }
        await input.press('Enter', { timeout: 5000 });
        await expect(page.getByTestId('entered-query')).toHaveText(spec.draft);
        await expect(page.getByTestId('entered-events')).toHaveText('1');
        expect(await page.evaluate(() => window.catalogSearchSubmits)).toEqual([spec.draft]);
        await testInfo.attach('search-submit-transition.json', { body: JSON.stringify({ wasOpen, startup: phase,
          coreSubmits: await page.evaluate(() => window.catalogSearchSubmits), managedCallbacks: await page.getByTestId('entered-events').textContent() }), contentType: 'application/json' });
      }
    } finally { gates?.release(); await context.close(); }
  });
}

// Composite controls that cannot capture an early command must advertise and
// enforce a loading guard. These are explicit contracts, not an "editable OR
// disabled" escape hatch selected according to whatever the implementation does.
const guardedCases = [
  { route: 'md-color-picker-experimental', tag: 'awc-color-picker', input: '[part="field-hex"] input', model: 'color-model', initial: '#126A7080' },
  { route: 'md-time-picker-experimental', tag: 'awc-time-picker', input: '[part="trigger"] input', model: 'time-model', initial: '09:05' },
  { route: 'numeric-controls-experimental', tag: 'awc-slider', input: 'input[type="range"]', model: 'volume-model', initial: 'none' },
  { route: 'md-rating-experimental', tag: 'awc-rating', input: '[part="items"]', model: 'rating-score', initial: 'none' },
  { route: 'md-switch-experimental', tag: 'awc-switch', input: '[part="track"]', model: 'alerts-model', initial: 'false' },
  { route: 'md-radio-experimental', tag: 'awc-radio', model: 'standalone', initial: 'False' },
  { route: 'md-segmented-button-set-experimental', tag: 'awc-segmented-button-set', input: 'awc-segmented-button[value="two"]', model: 'bound-selection', initial: '["one"]' },
  { route: 'md-multi-select-experimental', tag: 'awc-multi-select', input: '[part~="field"]', model: 'selection', initial: '["late","one"]' },
  { route: 'md-transfer-list-experimental', tag: 'awc-transfer-list', input: '[role="option"]', model: 'transfer-model', initial: 'beta' },
  { route: 'md-fab-experimental', tag: 'awc-fab', model: 'commands', initial: '0' },
  { route: 'md-icon-button-experimental', tag: 'awc-icon-button', model: 'commands', initial: '0' },
  { route: 'md-split-button-experimental', tag: 'awc-split-button', input: '[part="leading"]', model: 'leading-commands', initial: '0' },
];
for (const spec of guardedCases) for (const phase of ['Core first', 'Blazor first']) {
  const fixture = pages.find(row => row.path === `/catalog-prerender/${spec.route}`);
  scenario(`Catalog prerender guarded ${spec.tag} commands, ${phase}`, engines, async ({ browser }, testInfo) => {
    const context = await browser.newContext({ reducedMotion: 'no-preference' });
    let gates;
    try {
      const page = await context.newPage();
      gates = await delayedStartup(page, fixture, testInfo, false);
      if (phase === 'Core first') await gates.coreFirst();
      else await gates.blazorFirst();
      const host = page.locator(`awc-shell > ${spec.tag}`).first();
      const shell = host.locator('..');
      await expect(shell).not.toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(shell).toHaveAttribute('aria-busy', 'true');
      await expect(host).toHaveJSProperty('inert', true);
      const notice = shell.locator('[data-awc-catalog-status]');
      await expect(notice).toBeVisible();
      await expect(notice).toHaveAttribute('role', 'status');
      await expect(notice).not.toHaveText('');
      const target = spec.input ? host.locator(spec.input).first() : host;
      await target.scrollIntoViewIfNeeded();
      const rect = await target.boundingBox();
      expect(rect, 'The loading guard must preserve visible control geometry').not.toBeNull();
      await expect(page.getByTestId(spec.model)).toHaveText(spec.initial);
      // A real pointer attempt, without force or dispatchEvent. Inertness should
      // reject it; after attachment it must not replay as a managed command.
      await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
      if (phase === 'Core first') await page.evaluate(() => window.awcStartBlazor());
      else gates.release();
      await attached(page);
      await expect(page.getByTestId(spec.model)).toHaveText(spec.initial);
      await expect(host).not.toHaveAttribute('inert');
      await expect(notice).toHaveCount(0);
    } finally { gates?.release(); await context.close(); }
  });
}

// A trusted browser IME is exercised with Chromium CDP. Firefox/WebKit do not
// expose that CDP API: their explicitly simulated cases check the trust boundary,
// never claim native IME preservation or ask production to trust fake events.
// This keeps every engine's case meaningful without treating a simulation as
// equivalent to the trusted regression. No OS/device IME coverage is claimed.
const compositionCases = [
  { route: 'md-search-experimental', tag: 'awc-search', input: 'input[part="input"]', partial: 'に', final: '日本', model: 'bound-query', initial: 'forest' },
  { route: 'numeric-controls-experimental', tag: 'awc-number-field', input: 'awc-text-field[part="field"] input', partial: '7,', final: '7,5', model: 'target-model', initial: '1.5' },
];
for (const spec of compositionCases) for (const phase of ['Core first', 'Blazor first']) {
  const fixture = pages.find(row => row.path === `/catalog-prerender/${spec.route}`);
  const cdpCase = spec.tag === 'awc-number-field' && phase === 'Core first';
  const coverage = cdpCase ? 'Chromium trusted CDP; Firefox/WebKit simulated' : 'simulated event rejection';
  scenario(`Catalog prerender composition ${spec.tag}, ${phase}, ${coverage}`, engines, async ({ browser, browserName }, testInfo) => {
    const context = await browser.newContext({ reducedMotion: 'no-preference', viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    let gates;
    let cdp;
    const trusted = cdpCase && browserName === 'chromium';
    testInfo.annotations.push({ type: 'composition-evidence', description: trusted
      ? 'Trusted Chromium CDP browser IME; not OS/device IME.'
      : 'Simulated untrusted events only; no native IME preservation claim.' });
    try {
      gates = await delayedStartup(page, fixture, testInfo, false);
      if (phase === 'Core first') await gates.coreFirst();
      else await gates.blazorFirst();
      const host = page.locator(`awc-shell > ${spec.tag}`).first();
      const input = host.locator(spec.input).first();
      await expect(host.locator('..')).not.toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(host).toHaveJSProperty('inert', false);
      await expect(input).toBeEditable();
      await input.evaluate(editor => {
        const events = [];
        for (const type of ['pointerdown', 'focus', 'blur', 'focusout', 'compositionstart', 'compositionupdate', 'compositionend', 'input']) {
          editor.addEventListener(type, event => events.push({ type, trusted: event.isTrusted,
            isComposing: event.isComposing ?? null, data: event.data ?? null, value: editor.value }));
        }
        window.catalogCompositionEvidence = () => ({ events, value: editor.value, connected: editor.isConnected,
          focused: editor.getRootNode().activeElement === editor,
          inertAncestors: (() => {
            const inert = [];
            for (let node = editor; node; node = node.assignedSlot ?? node.parentElement ?? node.getRootNode()?.host) if (node.inert) inert.push(node.localName);
            return inert;
          })() });
      });
      await input.scrollIntoViewIfNeeded({ timeout: 5000 });
      const rect = await input.boundingBox();
      expect(rect).not.toBeNull();
      await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
      await expect(input).toBeFocused();
      const pointer = await page.evaluate(() => window.catalogCompositionEvidence());
      expect(pointer.inertAncestors).toEqual([]);
      expect(pointer.events.some(event => event.type === 'pointerdown' && event.trusted)).toBe(true);
      await expect(page.getByTestId(spec.model)).toHaveText(spec.initial);

      if (trusted) {
        // Replace whatever initial text Core displays using real keyboard selection,
        // so the regression does not rely on the old initial-empty-input bug.
        await input.press('ControlOrMeta+a', { timeout: 5000 });
        cdp = await context.newCDPSession(page);
        await cdp.send('Input.imeSetComposition', { text: '7,', selectionStart: 1, selectionEnd: 2 });
        await expect(input).toHaveValue('7,');
        const native = await page.evaluate(() => window.catalogCompositionEvidence());
        for (const type of ['compositionstart', 'compositionupdate', 'input']) {
          expect(native.events.some(event => event.type === type && event.trusted), `${type} must originate from the browser`).toBe(true);
        }
        expect(native.events.some(event => event.type === 'input' && event.trusted && event.isComposing && event.value === '7,')).toBe(true);
        await recordDraft(input, { preserveSelection: true, model: spec.model });
        expect(await page.evaluate(() => [window.catalogDraft.expected.start, window.catalogDraft.expected.end])).toEqual([1, 2]);
        await page.evaluate(() => window.awcStartBlazor());
        await attached(page);
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const evidence = await page.evaluate(() => window.catalogDraft.stop());
        await testInfo.attach('trusted-cdp-composition-frames.json', { body: JSON.stringify({ browserIME: true, operatingSystemIME: false, ...evidence }), contentType: 'application/json' });
        expect(evidence.samples.length).toBeGreaterThanOrEqual(3);
        expect(await input.evaluate(editor => editor === window.catalogDraft.editor)).toBe(true);
        for (const frame of evidence.samples) {
          expect(frame.connected).toBe(true);
          expect(frame.focused).toBe(true);
          expect(frame.value, 'No paint may lose the trusted unfinished draft').toBe('7,');
          expect([frame.start, frame.end, frame.direction]).toEqual([1, 2, evidence.expected.direction]);
          expect(frame.model, 'No paint may publish a partially composed value').toBe('1.5');
        }
        await expect(page.getByTestId(spec.model)).toHaveText('1.5');
        await cdp.send('Input.imeSetComposition', { text: '7,5', selectionStart: 3, selectionEnd: 3, replacementStart: 0, replacementEnd: 2 });
        await cdp.send('Input.insertText', { text: '7,5' });
        await expect(input).toHaveValue('7,5');
        const committed = await page.evaluate(() => window.catalogCompositionEvidence());
        expect(committed.events.some(event => event.type === 'input' && event.trusted && event.value === '7,5')).toBe(true);
        await input.press('Tab', { timeout: 5000 });
        await expect(page.getByTestId(spec.model)).toHaveText('7.5');
      } else {
        // Dispatch data without writing editor.value: these events are not a
        // browser edit. In particular, they must not start trusted composition.
        const simulated = await input.evaluate((editor, partial) => {
          let host = editor;
          while (host && !host.matches('awc-shell > [data-awc-catalog-pending]')) host = host.parentElement ?? host.getRootNode()?.host;
          const capture = window[Symbol.for('awc.blazor.catalog-startup.v1')]?.capture;
          const before = { value: editor.value, composing: capture?.read(host)?.composing ?? false };
          const events = [
            new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }),
            new CompositionEvent('compositionupdate', { bubbles: true, composed: true, data: partial }),
            new InputEvent('input', { bubbles: true, composed: true, isComposing: true, inputType: 'insertCompositionText', data: partial }),
          ];
          for (const event of events) editor.dispatchEvent(event);
          const after = { value: editor.value, composing: capture?.read(host)?.composing ?? false };
          editor.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: partial }));
          return { captureInstalled: Boolean(capture), capturedHost: host?.localName ?? null, before, after, trusted: events.map(event => event.isTrusted) };
        }, spec.partial);
        await testInfo.attach('simulated-composition-boundary.json', { body: JSON.stringify({ nativeIMEQualification: false, ...simulated }), contentType: 'application/json' });
        expect(simulated.captureInstalled).toBe(true);
        expect(simulated.capturedHost, 'The trust-boundary probe must read the actual pending catalog host').toBe(spec.tag);
        expect(simulated.trusted).toEqual([false, false, false]);
        expect(simulated.before.composing).toBe(false);
        expect(simulated.after).toEqual(simulated.before);
        await expect(page.getByTestId(spec.model), 'Untrusted event data is not an accepted edit').toHaveText(spec.initial);
        if (phase === 'Core first') await page.evaluate(() => window.awcStartBlazor());
        else gates.release();
        await attached(page);
        await expect(page.getByTestId(spec.model)).toHaveText(spec.initial);
      }
    } finally {
      await testInfo.attach('composition-events.json', { body: JSON.stringify({ trustedBrowserIME: trusted, evidence: await page.evaluate(() => window.catalogCompositionEvidence?.() ?? null) }), contentType: 'application/json' });
      await cdp?.detach();
      gates?.release();
      await context.close();
    }
  });
}

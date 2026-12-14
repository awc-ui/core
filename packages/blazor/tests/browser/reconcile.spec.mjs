import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { bundleOptions } from '../../client/build.mjs';
import { renderControl } from '../../src/Awc.Blazor.Ssr/node/renderer.mjs';
import { scenario } from './scenario.mjs';

// Story 1.16 (AD-5; FR-28, FR-29, FR-60): the single-writer reconciler and the
// Shell stylesheet against real Core, on a fixture page without Blazor. No
// Laboratory file changes: page.route serves, on the Laboratory origin,
//   /awc-test/reconcile.html  a page linking /awc/tokens.css and the stylesheet,
//                             importing Core's /awc/esm/loader.js and the module;
//   /awc-test/awc-blazor.css  client/src/awc-blazor.css, the source file;
//   /awc-test/reconcile.mjs   an esbuild bundle (the shipped options) exporting
//                             createReconciler and the awc-text-field table entry.
// Each host comes from the prerender port (renderControl: declarative shadow
// root, s-id, hydration annotations) inside an awc-shell. Writer attribution:
// a MutationObserver watches the host and the Shell, and takeRecords() runs
// right before and right after each synchronous apply, so the second take holds
// the Library's writes and every other record is Core's or the test's own.
// Story 1.17 repeats these checks through Blazor and Razor (100 re-renders,
// @onfocus/@onblur through .NET, an id from a parameter, layout with Md components).
const root = fileURLToPath(new URL('../../', import.meta.url));
const allEngines = ['chromium', 'firefox', 'webkit'];
const stylesheet = readFileSync(join(root, 'client/src/awc-blazor.css'), 'utf8');

let bundled;
function reconcileModule() {
  bundled ??= build({
    ...bundleOptions,
    absWorkingDir: root,
    write: false,
    stdin: {
      contents: [
        'export { createReconciler } from "./client/src/reconcile.ts";',
        'import { metadata } from "./client/src/generated/metadata.ts";',
        'export const kind = { tag: "awc-text-field", ...metadata["awc-text-field"] };',
        'export { diagnostics } from "./client/src/generated/diagnostics.ts";',
      ].join('\n'),
      resolveDir: root,
      sourcefile: 'reconcile-fixture.ts',
      loader: 'ts',
    },
  }).then(result => result.outputFiles[0].text);
  return bundled;
}

const field = async props => (await renderControl({ kind: 'text', props })).html;
const inShell = (id, html) => `<awc-shell data-awc-id="${id}" data-awc-kind="awc-text-field" data-awc-mode="shell">${html}</awc-shell>`;

function pageHtml(body, style = '') {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Reconcile fixture</title>
<link rel="stylesheet" href="/awc/tokens.css">
<link rel="stylesheet" href="/awc-test/awc-blazor.css">
<style>body { margin: 0; font-family: sans-serif; } ${style}</style>
<script type="module">
  import { defineCustomElements } from '/awc/esm/loader.js';
  import * as reconcile from '/awc-test/reconcile.mjs';
  window.awcReconcile = reconcile;
  window.awcReady = (async () => {
    await defineCustomElements(window);
    await customElements.whenDefined('awc-text-field');
    await Promise.all([...document.querySelectorAll('awc-text-field')].map(host => host.componentOnReady()));
    await document.fonts.ready;
  })();
</script>
</head>
<body>${body}</body>
</html>`;
}

// One page per scenario, its body chosen by the `case` query parameter.
async function fixturePage(browser, cases) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const module = await reconcileModule();
  await page.route('**/awc-test/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/awc-test/reconcile.mjs') return route.fulfill({ contentType: 'text/javascript', body: module });
    if (url.pathname === '/awc-test/awc-blazor.css') return route.fulfill({ contentType: 'text/css', body: stylesheet });
    const body = cases[url.searchParams.get('case')];
    if (url.pathname === '/awc-test/reconcile.html' && body !== undefined) return route.fulfill({ contentType: 'text/html', body });
    return route.fulfill({ status: 404, body: 'not a fixture' });
  });
  const open = async name => {
    await page.goto(`/awc-test/reconcile.html?case=${name}`);
    await page.waitForFunction(() => window.awcReady instanceof Promise);
    await page.evaluate(() => window.awcReady);
  };
  return { context, page, errors, open };
}

async function attachFailure(testInfo, name, page) {
  try {
    await testInfo.attach(`${name}-failure.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  } catch { /* the original error is what matters */ }
}

scenario('reconcile: 100 snapshots on a prerendered awc-text-field write only consumer metadata and keep typed text, focus, and selection', allEngines, async ({ browser }, testInfo) => {
  const prerendered = await field({ id: 'field', label: 'Email', value: '', className: 'field wide' });
  // The prerender port's host: a declarative shadow root, s-id, and Core's hydrated class.
  const hostTag = /^<awc-text-field [^>]*>/.exec(prerendered)?.[0] ?? '';
  assert.match(hostTag, / s-id="\d+"/);
  assert.match(hostTag, / class="[^"]*\bhydrated\b[^"]*"/);
  assert.match(prerendered, /<template shadowrootmode="open"/);
  const html = inShell('c1', prerendered);
  const { context, page, errors, open } = await fixturePage(browser, { single: pageHtml(`<div class="form">${html}</div>`) });
  try {
    await open('single');
    assert.ok((await page.locator('#field').getAttribute('class')).split(' ').includes('hydrated'), 'the host is hydrated');
    await page.locator('#field input').fill('typed text');
    await page.evaluate(() => document.getElementById('field').shadowRoot.querySelector('input').setSelectionRange(2, 7, 'backward'));

    const result = await page.evaluate(async () => {
      const { createReconciler, kind } = window.awcReconcile;
      const shell = document.querySelector('awc-shell');
      const host = shell.querySelector('awc-text-field');
      const input = host.shadowRoot.querySelector('input');
      const shellAttributes = [...shell.attributes].map(attribute => `${attribute.name}=${attribute.value}`);
      // Records delivered at a microtask checkpoint (while awaiting Core) are Core's; an
      // apply is synchronous, so its records are only ever in the take right after it.
      const delivered = [];
      const observer = new MutationObserver(records => delivered.push(...records));
      const takeAll = () => [...delivered.splice(0), ...observer.takeRecords()];
      for (const target of [host, shell]) observer.observe(target, { attributes: true, attributeOldValue: true, childList: true });
      const reports = [];
      const reconciler = createReconciler({
        scope: { customElements, document }, host, kind, onEvent() {}, onDiagnostic: (id, args) => reports.push([id, ...args]),
      });
      const tokens = value => new Set((value ?? '').split(/\s+/).filter(Boolean));
      const parser = document.createElement('div');
      const declarations = value => {
        parser.style.cssText = value ?? '';
        const map = new Map();
        for (let index = 0; index < parser.style.length; index++) {
          const name = parser.style.item(index);
          map.set(name, `${parser.style.getPropertyValue(name)}!${parser.style.getPropertyPriority(name)}`);
        }
        return map;
      };
      // Each record of one take with its value after it: the next record's old value, or the current value.
      const describe = (records, apply) => records.map((record, index) => {
        const later = records.slice(index + 1).find(each => each.target === record.target && each.attributeName === record.attributeName);
        const newValue = record.type !== 'attributes' ? null : later ? later.oldValue : record.target.getAttribute(record.attributeName);
        const entry = { apply, type: record.type, target: record.target === host ? 'host' : record.target === shell ? 'shell' : 'other', name: record.attributeName, oldValue: record.oldValue, newValue };
        if (record.attributeName === 'class') {
          const before = tokens(record.oldValue);
          const after = tokens(newValue);
          entry.removed = [...before].filter(token => !after.has(token));
          entry.added = [...after].filter(token => !before.has(token));
        }
        if (record.attributeName === 'style') {
          const before = declarations(record.oldValue);
          const after = declarations(newValue);
          entry.changed = [...new Set([...before.keys(), ...after.keys()])].filter(name => before.get(name) !== after.get(name));
        }
        return entry;
      });
      const state = () => ({
        value: input.value,
        focused: document.activeElement === host && host.shadowRoot.activeElement === input,
        start: input.selectionStart, end: input.selectionEnd, direction: input.selectionDirection,
      });
      const expected = state();
      const snapshot = index => {
        const on = Math.floor(index / 10) % 2 === 1;
        return {
          class: on ? 'field wide toggled' : 'field wide',
          style: on ? 'margin-top: 8px' : 'margin-top: 4px',
          attributes: on ? { 'data-testid': 'email', title: 'On' } : { 'data-testid': 'email' },
          properties: { label: 'Email', focusBorderWidth: 2 },
          events: ['focus', 'blur'],
        };
      };
      const library = [];
      const others = [];
      const drift = [];
      for (let index = 0; index < 100; index++) {
        others.push(...describe(takeAll(), index));
        reconciler.apply(snapshot(index));
        library.push(...describe(observer.takeRecords(), index));
        const now = state();
        if (JSON.stringify(now) !== JSON.stringify(expected)) drift.push({ index, now });
        // Core renders between snapshots, so its own writes interleave with the Library's.
        await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      }
      others.push(...describe(takeAll(), 100));
      reconciler.release();
      return {
        expected, drift, library, others, reports,
        reserved: kind.reserved,
        shellBefore: shellAttributes,
        shellAfter: [...shell.attributes].map(attribute => `${attribute.name}=${attribute.value}`),
        coreDeclaration: host.style.getPropertyValue('--md-text-field-focus-border-width'),
        classes: [...host.classList],
      };
    });

    const reservedName = (list, name) => list.some(entry => (entry.endsWith('*') ? name.startsWith(entry.slice(0, -1)) : name === entry));
    const consumerTokens = new Set(['field', 'wide', 'toggled']);
    const coreDeclarations = ['--md-text-field-focus-border-width', '--md-text-field-focus-inset'];
    assert.equal(result.expected.value, 'typed text');
    assert.deepEqual([result.expected.start, result.expected.end, result.expected.focused], [2, 7, true]);
    assert.deepEqual(result.drift, [], 'text, focus, or selection changed during an apply');
    assert.ok(result.library.length >= 9 * 3, `expected the toggles to write (${result.library.length} Library records)`);
    for (const record of result.library) {
      const where = JSON.stringify(record);
      assert.equal(record.type, 'attributes', `a Library write changed nodes: ${where}`);
      assert.equal(record.target, 'host', `a Library write reached the Shell: ${where}`);
      assert.ok(['class', 'style', 'title', 'data-testid'].includes(record.name), `a Library write to a non-consumer attribute: ${where}`);
      assert.ok(!reservedName(result.reserved.attributes, record.name) && !['data-awc-motion-ready', 's-id'].includes(record.name), where);
      if (record.name === 'class') {
        assert.ok([...record.removed, ...record.added].every(token => consumerTokens.has(token)), `a reserved or Core class token changed: ${where}`);
        assert.ok(record.removed.every(token => !reservedName(result.reserved.classes, token)) && !record.removed.includes('hydrated'), where);
        if (record.removed.length > 0) assert.deepEqual([record.removed.length, record.added.length], [1, 0], `a class removal removed more than one token: ${where}`);
        else assert.equal(record.added.length, 1, where);
      }
      if (record.name === 'style') {
        assert.deepEqual(record.changed, ['margin-top'], `a Library style write changed another declaration: ${where}`);
        assert.ok(record.changed.every(name => !coreDeclarations.includes(name)), where);
      }
    }
    assert.ok(result.others.every(record => record.target !== 'shell'), 'nothing writes the Shell');
    assert.deepEqual(result.shellAfter, result.shellBefore);
    assert.ok(!result.shellAfter.some(attribute => attribute.startsWith('style=')), 'the Shell has no style attribute');
    assert.equal(result.coreDeclaration, '2px', "Core's inline declaration survives");
    assert.ok(result.classes.includes('hydrated') && result.classes.includes('awc-text-field'), `Core's classes survive: ${result.classes}`);
    assert.ok(result.others.length > 0, 'Core wrote between snapshots (writer attribution saw both writers)');
    assert.deepEqual(result.reports, []);
    assert.deepEqual(errors, []);
  } catch (error) {
    await attachFailure(testInfo, 'reconcile-single-writer', page);
    throw error;
  } finally {
    await context.close();
  }
});

scenario('reconcile: awc-shell is layout-neutral in grid and flex containers', allEngines, async ({ browser }, testInfo) => {
  const ids = { grid: ['g1', 'g2', 'g3'], flex: ['f1', 'f2', 'f3'] };
  const rendered = {};
  for (const id of [...ids.grid, ...ids.flex]) rendered[id] = await field({ id, label: `Field ${id}`, value: id === 'g2' ? 'Some text' : '' });
  const body = wrap => Object.entries(ids)
    .map(([layout, list]) => `<div class="form ${layout}">${list.map(id => (wrap ? inShell(`c-${id}`, rendered[id]) : rendered[id])).join('')}</div>`)
    .join('');
  const style = '.form { width: 760px; margin: 16px; padding: 8px; } .form.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .form.flex { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; }';
  const { context, page, errors, open } = await fixturePage(browser, { raw: pageHtml(body(false), style), shell: pageHtml(body(true), style) });
  try {
    const measure = () => page.evaluate(() => ({
      boxes: Object.fromEntries([...document.querySelectorAll('awc-text-field')].map(host => {
        const rect = host.getBoundingClientRect();
        return [host.id, [rect.x, rect.y, rect.width, rect.height]];
      })),
      child: document.querySelectorAll('.form > awc-text-field').length,
      throughShell: document.querySelectorAll('.form > awc-shell > awc-text-field').length,
      descendant: document.querySelectorAll('.form awc-text-field').length,
      sibling: document.querySelectorAll('awc-text-field + awc-text-field').length,
      firstChild: document.querySelectorAll('awc-text-field:first-child').length,
      shells: [...document.querySelectorAll('awc-shell')].map(shell => ({ display: getComputedStyle(shell).display, style: shell.hasAttribute('style') })),
    }));
    await open('raw');
    const raw = await measure();
    await open('shell');
    const shelled = await measure();
    assert.equal(Object.keys(raw.boxes).length, 6);
    assert.ok(Object.values(raw.boxes).every(([, , width, height]) => width > 0 && height > 0), JSON.stringify(raw.boxes));
    assert.deepEqual(shelled.boxes, raw.boxes, 'every field box is identical with and without the Shell');
    assert.equal(shelled.shells.length, 6);
    assert.ok(shelled.shells.every(shell => shell.display === 'contents' && !shell.style), JSON.stringify(shelled.shells));
    // The selector deviation docs/blazor-dom-ownership.md records, and its alternatives.
    assert.deepEqual([raw.child, shelled.child], [6, 0]);
    assert.deepEqual([raw.throughShell, shelled.throughShell], [0, 6]);
    assert.deepEqual([raw.descendant, shelled.descendant], [6, 6]);
    // Sibling combinators and structural pseudo-classes: each field is the only child of its Shell.
    assert.deepEqual([raw.sibling, shelled.sibling], [4, 0]);
    assert.deepEqual([raw.firstChild, shelled.firstChild], [2, 6]);
    assert.deepEqual(errors, []);
  } catch (error) {
    await attachFailure(testInfo, 'reconcile-layout', page);
    throw error;
  } finally {
    await context.close();
  }
});

scenario('reconcile: forwarded focus, blur, and keydown reach onEvent once per change through passive host listeners', allEngines, async ({ browser }, testInfo) => {
  const html = inShell('c1', await field({ id: 'field', label: 'Email', value: 'abc' }));
  const { context, page, errors, open } = await fixturePage(browser, {
    events: pageHtml(`<input id="before" aria-label="Before"><div class="form">${html}</div><input id="after" aria-label="After">`),
  });
  try {
    await open('events');
    await page.evaluate(async () => {
      const { createReconciler, kind } = window.awcReconcile;
      const host = document.getElementById('field');
      window.awcEvents = [];
      window.awcAfter = [];
      document.addEventListener('keydown', event => { if (event.key === 'Enter') window.awcAfter.push(event.defaultPrevented); });
      window.awcReconciler = createReconciler({
        scope: { customElements, document }, host, kind,
        onEvent(name, event) {
          if (name === 'keydown' && event.key !== 'Enter') return;
          if (name === 'keydown') event.preventDefault();
          window.awcEvents.push({ name, defaultPrevented: event.defaultPrevented });
        },
        onDiagnostic() {},
      });
      window.awcReconciler.apply({ properties: { clearable: 'internal' }, events: ['focus', 'blur', 'keydown'] });
      // Core renders its clear button: a second focusable inside the shadow root.
      await new Promise(resolve => {
        const check = () => (host.shadowRoot.querySelector('.md-text-field__clear:not([disabled])') ? resolve() : requestAnimationFrame(check));
        check();
      });
    });
    const events = () => page.evaluate(() => window.awcEvents.map(event => event.name));
    const where = () => page.evaluate(() => {
      const host = document.getElementById('field');
      return document.activeElement === host ? host.shadowRoot.activeElement?.localName : document.activeElement?.id;
    });

    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    assert.equal(await where(), 'input', 'Tab entered the field');
    assert.deepEqual(await events(), ['focus']);

    // Inside the shadow root: input to the clear button and back.
    await page.evaluate(() => document.getElementById('field').shadowRoot.querySelector('.md-text-field__clear').focus());
    assert.equal(await where(), 'button', 'focus moved inside the shadow root');
    await page.evaluate(() => document.getElementById('field').shadowRoot.querySelector('input').focus());
    assert.equal(await where(), 'input');
    assert.deepEqual(await events(), ['focus'], 'an inner move reaches onEvent neither as focus nor as blur');

    await page.keyboard.press('Enter');
    assert.deepEqual(await page.evaluate(() => window.awcEvents.filter(event => event.name === 'keydown')), [{ name: 'keydown', defaultPrevented: false }]);
    assert.deepEqual(await page.evaluate(() => window.awcAfter), [false], 'preventDefault in a forwarded handler has no effect');

    await page.keyboard.press('Shift+Tab');
    assert.equal(await where(), 'before', 'Shift+Tab left the field');
    await page.keyboard.press('Tab');
    assert.equal(await where(), 'input');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await where(), 'before');
    assert.deepEqual(await events(), ['focus', 'keydown', 'blur', 'focus', 'blur']);

    // The listeners are passive and on the host only; release removes them.
    await page.evaluate(() => window.awcReconciler.release());
    await page.keyboard.press('Tab');
    assert.equal(await where(), 'input');
    assert.deepEqual(await events(), ['focus', 'keydown', 'blur', 'focus', 'blur'], 'no event after release');
    assert.deepEqual(errors, []);
  } catch (error) {
    await attachFailure(testInfo, 'reconcile-events', page);
    throw error;
  } finally {
    await context.close();
  }
});

scenario('reconcile: markup in class, attribute, and property values stays text, and onclick is not written', allEngines, async ({ browser }, testInfo) => {
  const html = inShell('c1', await field({ id: 'field', label: 'Initial', value: '' }));
  const { context, page, errors, open } = await fixturePage(browser, { markup: pageHtml(`<div class="form">${html}</div>`) });
  try {
    await open('markup');
    const result = await page.evaluate(async () => {
      const { createReconciler, kind } = window.awcReconcile;
      const host = document.getElementById('field');
      const markup = '<img src=x onerror="window.awcPwned=1">';
      // Every element of the page, shadow roots included.
      const all = () => {
        const found = [];
        const walk = rootNode => {
          for (const element of rootNode.querySelectorAll('*')) {
            found.push(element);
            if (element.shadowRoot) walk(element.shadowRoot);
          }
        };
        walk(document);
        return found;
      };
      const count = () => all().filter(element => ['img', 'script'].includes(element.localName)).length;
      const before = count();
      const handlers = () => all().filter(element => [...element.attributes].some(attribute => attribute.name.startsWith('on'))).length;
      const handlersBefore = handlers();
      const reports = [];
      const reconciler = createReconciler({ scope: { customElements, document }, host, kind, onEvent() {}, onDiagnostic: (id, args) => reports.push([id, ...args]) });
      reconciler.apply({
        class: `safe ${markup}`,
        style: `--consumer-note: "${markup}"`,
        attributes: { title: markup, 'aria-description': markup, onclick: 'window.awcPwned=1' },
        properties: { label: markup, supportingText: markup },
      });
      const label = host.shadowRoot.querySelector('.md-text-field__label');
      await new Promise(resolve => {
        const check = () => (label.textContent === markup ? resolve() : requestAnimationFrame(check));
        check();
      });
      host.click();
      await new Promise(resolve => setTimeout(resolve, 250));
      return {
        before, after: count(), handlersBefore, handlersAfter: handlers(),
        label: label.textContent, title: host.getAttribute('title'), classes: [...host.classList],
        onclick: host.hasAttribute('onclick'), handler: host.onclick === null, pwned: window.awcPwned ?? null, reports,
        ignored: window.awcReconcile.diagnostics.consumerMetadataIgnored.id,
      };
    });
    const markup = '<img src=x onerror="window.awcPwned=1">';
    assert.equal(result.after, result.before, 'no element was created');
    assert.equal(result.handlersAfter, result.handlersBefore, 'no inline handler was created');
    assert.equal(result.label, markup, 'the label renders the literal text');
    assert.equal(result.title, markup);
    assert.ok(result.classes.includes('<img') && result.classes.includes('safe'));
    assert.equal(result.onclick, false, 'onclick is not written');
    assert.equal(result.handler, true);
    assert.equal(result.pwned, null);
    assert.deepEqual(result.reports, [[result.ignored, 'MdTextField', 'attribute', 'reserved']], 'one diagnostic is reported');
    assert.deepEqual(errors, []);
  } catch (error) {
    await attachFailure(testInfo, 'reconcile-markup', page);
    throw error;
  } finally {
    await context.close();
  }
});

scenario('reconcile: a shorthand with var() is written, changed, and removed under its own name', allEngines, async ({ browser }, testInfo) => {
  const html = inShell('c1', await field({ id: 'field', label: 'Email', value: '' }));
  const { context, page, errors, open } = await fixturePage(browser, { shorthand: pageHtml(`<div class="form" style="--gap: 6px">${html}</div>`) });
  try {
    await open('shorthand');
    const result = await page.evaluate(() => {
      const { createReconciler, kind, diagnostics } = window.awcReconcile;
      const host = document.getElementById('field');
      const reports = [];
      const reconciler = createReconciler({ scope: { customElements, document }, host, kind, onEvent() {}, onDiagnostic: (id, args) => reports.push([id, ...args]) });
      const read = names => Object.fromEntries(names.map(name => [name, host.style.getPropertyValue(name)]));
      const steps = [];
      const step = (label, presentation, names) => {
        reconciler.apply(presentation);
        const computed = getComputedStyle(host);
        steps.push({ label, inline: read(names), marginTop: computed.marginTop, paddingLeft: computed.paddingLeft });
      };
      step('var shorthands', { style: 'margin: var(--gap); padding: 1px var(--gap)' }, ['margin', 'padding', 'margin-top']);
      step('changed shorthand', { style: 'margin: calc(var(--gap) * 2); padding: 1px var(--gap)' }, ['margin', 'padding']);
      step('back to a longhand', { style: 'margin-top: 4px' }, ['margin', 'padding', 'margin-top', 'margin-left']);
      step('a var shorthand again', { style: 'margin: var(--gap)' }, ['margin', 'margin-top']);
      step('removed', {}, ['margin', 'margin-top', 'padding']);
      const beforeInvalid = reports.length;
      // No hyphen prefix of these shorthands' longhands (top, row-gap, align-items, grid-row-start) names
      // them: reported once as invalid, and not written (docs/blazor-dom-ownership.md, Limits).
      step('unrecoverable', { style: 'inset: var(--gap); gap: var(--gap); place-items: var(--p); grid-area: var(--a)' },
        ['inset', 'top', 'gap', 'row-gap', 'place-items', 'align-items', 'grid-area', 'grid-row-start']);
      reconciler.release();
      return { steps, reports: reports.slice(beforeInvalid), earlier: reports.slice(0, beforeInvalid), ignored: diagnostics.consumerMetadataIgnored.id, style: host.getAttribute('style') };
    });
    const [vars, changed, longhand, again, removed, unrecoverable] = result.steps;
    assert.deepEqual(vars.inline, { margin: 'var(--gap)', padding: '1px var(--gap)', 'margin-top': '' }, JSON.stringify(vars));
    assert.deepEqual([vars.marginTop, vars.paddingLeft], ['6px', '6px']);
    assert.equal(changed.inline.margin, 'calc(var(--gap) * 2)');
    assert.equal(changed.marginTop, '12px');
    assert.deepEqual(longhand.inline, { margin: '', padding: '', 'margin-top': '4px', 'margin-left': '' }, JSON.stringify(longhand));
    assert.equal(longhand.marginTop, '4px');
    assert.deepEqual(again.inline, { margin: 'var(--gap)', 'margin-top': '' }, JSON.stringify(again));
    assert.deepEqual(removed.inline, { margin: '', 'margin-top': '', padding: '' }, JSON.stringify(removed));
    assert.deepEqual(result.earlier, [], 'a recovered shorthand is not reported');
    assert.deepEqual(unrecoverable.inline, { inset: '', top: '', gap: '', 'row-gap': '', 'place-items': '', 'align-items': '', 'grid-area': '', 'grid-row-start': '' }, JSON.stringify(unrecoverable));
    assert.deepEqual(result.reports, [[result.ignored, 'MdTextField', 'style', 'invalid']]);
    assert.deepEqual(errors, []);
  } catch (error) {
    await attachFailure(testInfo, 'reconcile-shorthand', page);
    throw error;
  } finally {
    await context.close();
  }
});

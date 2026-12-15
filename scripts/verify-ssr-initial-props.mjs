// Built-artifact regression: SSR presentation must yield to initial client props.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('..', import.meta.url));
const coreRoot = resolve(root, 'packages/core');
const requireCore = createRequire(new URL('../packages/core/package.json', import.meta.url));
const { build } = requireCore('esbuild');
const { renderToString } = requireCore('./hydrate/index.js');
const puppeteer = createRequire(new URL('../apps/test-html/package.json', import.meta.url))('puppeteer');
const components = ['switch', 'checkbox', 'radio', 'button', 'icon-button', 'card', 'text-field', 'multi-select', 'skeleton',
  'date-picker', 'select', 'select-option', 'autocomplete'];
const direct = (await build({ stdin: {
  contents: components.map(name => `import '@awc-ui/core/components/awc-${name}';`).join('\n'),
  resolveDir: resolve(root, 'apps/example-sveltekit'),
}, bundle:true, write:false, format:'iife', platform:'browser' })).outputFiles[0].text;

function fixture(selected) {
  const checked = selected ? 'true' : 'false';
  return `<awc-switch id="sw" selected="${checked}" icons></awc-switch>
    <awc-checkbox id="cb" checked="${checked}">Check</awc-checkbox>
    <awc-radio id="radio" checked="${checked}">Radio</awc-radio>
    <awc-button id="button" toggle selected="${checked}">Button</awc-button>
    <awc-icon-button id="icon" toggle selected="${checked}" icon="star"></awc-icon-button>
    <awc-card id="card" variant="${selected ? 'elevated' : 'outlined'}" class="consumer md-card--consumer" style="font-family:&quot;A&amp;B&quot;; --text:&quot;&lt;quoted&gt;&quot;;">Card</awc-card>
    <awc-card id="same-variant" variant="elevated" class="old">Card</awc-card>
    <awc-text-field id="field" label="Name" value="server" disabled="false" focus-border-width="1" style="color:blue"></awc-text-field>
    <awc-skeleton id="skeleton" width="23px" animation="none" style="color:purple"></awc-skeleton>
    <awc-skeleton id="style-override" width="23px" animation="none"></awc-skeleton>
    <awc-skeleton id="consumer-style" animation="none" style="--_w:61px;color:red"></awc-skeleton>
    <awc-switch id="face" selected name="choice" disabled="false"></awc-switch>
    <awc-switch id="override" selected="${checked}" class="consumer md-switch--consumer" role="button" aria-checked="mixed"></awc-switch>
    <awc-switch id="client-override" selected="${checked}"></awc-switch>
    <awc-switch id="optional" required="${checked}" disabled="${checked}"></awc-switch>
    <awc-switch id="missing" selected="${checked}"></awc-switch>
    <awc-switch id="malformed" selected="${checked}"></awc-switch>
    <awc-date-picker id="picker" label="Date" value="2026-06-08"></awc-date-picker>
    <awc-select id="select" label="Color"><awc-select-option value="red">Red</awc-select-option></awc-select>
    <awc-autocomplete id="autocomplete" label="Search" clearable></awc-autocomplete>`;
}

// Keep references from the server response. A successful on-client re-creation
// would otherwise mask class ownership bugs in the adoption path.
function captureNestedHosts() {
  const children = {
    date: ['picker', '[part="field"]', 'md-date-picker__textfield'],
    calendar: ['picker', '[part="calendar-button"]', 'md-date-picker__calendar-button'],
    color: ['select', '[part="field"]', 'md-select__field'],
    menu: ['select', '[part="menu"]', null],
    clear: ['autocomplete', '[part="clear"]', 'md-autocomplete__clear'],
  };
  window.nestedHosts = {};
  for (const [name, [id, selector, parentClass]] of Object.entries(children)) {
    const parent = document.getElementById(id);
    const child = parent.shadowRoot.querySelector(selector);
    nestedHosts[name] = {parent, selector, parentClass, child, shadow: child.shadowRoot};
  }
}

async function assertNestedState(page, runtime, phase) {
  const changed = phase === 'updated';
  const observed = await page.evaluate(() => {
    const state = {};
    for (const [name, {parent, selector, parentClass, child, shadow}] of Object.entries(nestedHosts)) {
      state[name] = {tag: child.localName, parentScope: `sc-${parent.localName}`, parentClass, classes: [...child.classList],
        adopted: parent.shadowRoot.querySelector(selector) === child && child.shadowRoot === shadow};
    }
    return state;
  });
  for (const {tag, classes, parentClass, parentScope, adopted} of Object.values(observed)) {
    const context = `${runtime} ${phase} ${parentClass ?? tag}: ${classes.join(' ')}`;
    assert(adopted, context);
    const stable = [tag.replace(/^awc-/, 'md-'), 'hydrated', `sc-${tag}`, parentScope, parentClass].filter(Boolean);
    for (const token of stable) assert(classes.includes(token), `${context} missing ${token}`);
  }
  for (const [field, floating] of [[observed.date, !changed], [observed.color, changed]]) {
    for (const [modifier, expected] of [['outlined', !changed], ['filled', changed], ['floating', floating]]) {
      assert.equal(field.classes.includes(`md-text-field--${modifier}`), expected,
        `${runtime} ${phase} ${field.parentClass} modifier ${modifier}: ${field.classes.join(' ')}`);
    }
  }
  assert(observed.calendar.classes.includes('md-icon-button--standard'));
  if (phase !== 'server') assert(observed.calendar.classes.includes('client-theme'), 'Preserve classes added before upgrade');
  assert(observed.menu.classes.includes('md-menu--baseline'));
  assert(observed.clear.classes.includes('md-icon-button--xs'));
  assert.equal(observed.clear.classes.includes('md-autocomplete__clear--hidden'), phase === 'server' || changed,
    `${runtime} ${phase}: the parent must be able to remove its own obsolete class`);
}

async function updateNestedParents(page, changed) {
  await page.evaluate(changed => {
    const picker = document.getElementById('picker');
    const select = document.getElementById('select');
    picker.fieldVariant = select.variant = changed ? 'filled' : 'outlined';
    picker.value = changed ? '' : '2026-06-08';
    select.value = changed ? 'red' : '';
    document.getElementById('autocomplete').value = changed ? '' : 'client';
  }, changed);
  // Wait on the rendered inputs and outline elements, independently of classes.
  await page.waitForFunction(changed => {
    const {date: {child: date}, color: {child: color}, clear: {child: clear}} = nestedHosts;
    return [date, color].every(field => Boolean(field.shadowRoot.querySelector('fieldset')) === !changed) &&
      !!date.shadowRoot.querySelector('input').value === !changed &&
      color.shadowRoot.querySelector('input').value === (changed ? 'Red' : '') &&
      clear.hasAttribute('aria-hidden') === changed;
  }, {}, changed);
}
const serverPages = new Map();
for (const selected of [true, false]) {
  const result = await renderToString(fixture(selected), { fullDocument:false, serializeShadowRoot:'declarative-shadow-dom' });
  assert.equal(result.diagnostics.some(item => item.level === 'error'), false);
  assert.match(result.html, /s-attrs=/, 'Build must include the SSR ownership patch');
  serverPages.set(selected, result.html);
}
const bytes = [...serverPages.values()].join('');
const withoutAnnotations = bytes.replace(/ (?:s-attrs|c-class)="[^"]*"/g, '');
console.log(`SSR ownership metadata: ${Buffer.byteLength(bytes) - Buffer.byteLength(withoutAnnotations)} raw bytes, ${gzipSync(bytes).length - gzipSync(withoutAnnotations).length} gzip bytes for ${[...bytes.matchAll(/ s-id=/g)].length} hosts`);

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/direct.js') return response.writeHead(200, {'Content-Type':'text/javascript'}).end(direct);
  if (pathname.startsWith('/core/')) {
    const path = resolve(coreRoot, '.' + pathname.slice(5));
    if (!path.startsWith(coreRoot + '/')) return response.writeHead(403).end();
    try {
      const content = await readFile(path);
      return response.writeHead(200, {'Content-Type':['.js','.mjs'].includes(extname(path)) ? 'text/javascript' : 'application/octet-stream'}).end(content);
    }
    catch { return response.writeHead(404).end(); }
  }
  response.writeHead(200, {'Content-Type':'text/html'}).end('<!doctype html><html><head></head><body></body></html>');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({headless:'shell',args:['--no-sandbox'], executablePath:process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH});
try {
  for (const runtime of ['direct', 'lazy']) for (const serverSelected of [true, false]) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.setContent(serverPages.get(serverSelected));
    await page.evaluate(captureNestedHosts);
    await assertNestedState(page, runtime, 'server');
    await page.evaluate(selected => {
      document.getElementById('autocomplete').value = 'client';
      document.getElementById('picker').shadowRoot.querySelector('[part="calendar-button"]').classList.add('client-theme');
      window.originalHosts = Array.from(document.body.children);
      window.originalShadows = originalHosts.map(host => host.shadowRoot);
      window.changes = []; window.renderCounts = {};
      document.querySelector('#sw').addEventListener('mdInput', event => {
        changes.push({type:'input', selected:event.detail.selected});
        if (changes.length === 1) event.preventDefault();
      });
      document.querySelector('#sw').addEventListener('mdChange', event => changes.push({type:'change', selected:event.detail.selected}));
      for (const id of ['sw','button','icon','override','client-override']) document.getElementById(id).setAttribute('selected', String(selected));
      for (const id of ['cb','radio']) document.getElementById(id).setAttribute('checked', String(selected));
      document.querySelector('#card').setAttribute('variant', selected ? 'elevated' : 'outlined');
      document.querySelector('#card').className = 'new-theme';
      document.querySelector('#same-variant').className = 'new-theme';
      document.querySelector('#field').value = 'client';
      document.querySelector('#field').setAttribute('focus-border-width','3');
      document.querySelector('#skeleton').removeAttribute('width');
      document.querySelector('#style-override').removeAttribute('width');
      document.querySelector('#style-override').style.setProperty('--_w','47px');
      document.querySelector('#optional').setAttribute('disabled', String(selected));
      document.querySelector('#optional').setAttribute('required', String(selected));
      document.querySelector('#client-override').setAttribute('aria-checked', 'client-override');
      document.querySelector('#missing').removeAttribute('s-attrs');
      document.querySelector('#malformed').setAttribute('s-attrs', '{bad json');
      const define = customElements.define.bind(customElements);
      customElements.define = (tag, Cstr, options) => {
        const render = Cstr.prototype.render;
        if (render) Cstr.prototype.render = function(...args) {
          if (this.id) renderCounts[this.id] = (renderCounts[this.id] || 0) + 1;
          return render.apply(this, args);
        };
        return define(tag, Cstr, options);
      };
    }, !serverSelected);
    if (runtime === 'direct') await page.addScriptTag({url:'/direct.js'});
    else await page.addScriptTag({type:'module',content:"import {defineCustomElements} from '/core/loader/index.mjs'; defineCustomElements();"});
    await page.waitForFunction(() => originalHosts.every(host => host.hasAttribute('data-awc-motion-ready')));
    await page.waitForFunction(() => Object.values(nestedHosts).every(({child}) => child.hasAttribute('data-awc-motion-ready')));
    await assertNestedState(page, runtime, 'adopted');
    for (const changed of [true, false]) {
      await updateNestedParents(page, changed);
      await assertNestedState(page, runtime, changed ? 'updated' : 'restored');
    }
    const state = await page.evaluate(() => ({
      hosts:originalHosts.map((host,index) => ({id:host.id, selected:host.selected, checked:host.checked, aria:host.getAttribute('aria-checked') || host.getAttribute('aria-pressed'), classes:host.className,
        same:host === document.body.children[index] && host.shadowRoot === originalShadows[index], metadata:host.hasAttribute('s-attrs')})),
      field:document.querySelector('#field').shadowRoot.querySelector('input').value,
      role:document.querySelector('#override').getAttribute('role'), changes, renders:renderCounts,
      optional:{disabled:document.querySelector('#optional').getAttribute('aria-disabled'), required:document.querySelector('#optional').getAttribute('aria-required')},
      style:{font:document.querySelector('#card').style.fontFamily,text:document.querySelector('#card').style.getPropertyValue('--text')},
      ownedStyles:{width:document.querySelector('#skeleton').style.getPropertyValue('--_w'), override:document.querySelector('#style-override').style.getPropertyValue('--_w'),
        consumer:document.querySelector('#consumer-style').style.getPropertyValue('--_w'),color:document.querySelector('#field').style.color,
        border:document.querySelector('#field').style.getPropertyValue('--md-text-field-focus-border-width'),inset:document.querySelector('#field').style.getPropertyValue('--md-text-field-focus-inset')},
    }));
    assert.ok(state.hosts.every(host => host.same && !host.metadata));
    for (const id of ['sw','cb','radio','button','icon']) {
      const host = state.hosts.find(host => host.id === id);
      assert.equal(host.selected ?? host.checked, !serverSelected, `${runtime} ${id} property`);
      assert.equal(host.aria, String(!serverSelected), `${runtime} ${id} ARIA`);
      const selectedClass = id === 'radio' ? 'md-radio--checked' : id === 'cb' ? 'md-checkbox--selected' : `${id === 'sw' ? 'md-switch' : id === 'button' ? 'md-button' : 'md-icon-button'}--selected`;
      assert.equal(host.classes.split(' ').includes(selectedClass), !serverSelected, `${runtime} ${id} classes`);
    }
    assert.equal(state.field, 'client', `${runtime} pre-upgrade own string property`);
    assert.deepEqual(state.style, {font:'"A&B"',text:'"<quoted>"'});
    assert.deepEqual(state.optional, {disabled:serverSelected ? null : 'true',required:serverSelected ? null : 'true'});
    assert.deepEqual(state.ownedStyles,{width:'',override:'47px',consumer:'61px',color:'blue',border:'',inset:''});
    assert.equal(state.role, 'button');
    assert.equal(state.hosts.find(host => host.id === 'override').aria, 'mixed');
    assert.equal(state.hosts.find(host => host.id === 'client-override').aria, 'client-override');
    assert.match(state.hosts.find(host => host.id === 'override').classes, /md-switch--consumer/);
    for (const id of ['card','same-variant']) {
      const classes=state.hosts.find(host => host.id === id).classes.split(' ');
      assert.ok(classes.includes('new-theme') && classes.includes('md-card') && classes.includes('sc-awc-card'));
      assert.equal(classes.includes('old'),false);
    }
    assert.match(state.hosts.find(host => host.id === 'same-variant').classes,/md-card--elevated/);
    assert.ok(state.hosts.find(host => host.id === 'card').classes.includes(serverSelected ? 'md-card--outlined' : 'md-card--elevated'));
    for (const id of ['missing','malformed']) assert.equal(state.hosts.find(host => host.id === id).selected, serverSelected);
    assert.deepEqual(state.changes, []);
    if (runtime === 'direct') for (const id of ['sw','cb','radio','button','icon']) assert.equal(state.renders[id], 1, `${id} must reconcile in its first render`);
    await page.click('#sw');
    assert.equal(await page.$eval('#sw', host => host.selected), !serverSelected, 'First cancelable input must keep the controlled state');
    await page.click('#sw');
    await page.waitForFunction(selected => document.querySelector('#sw').selected === selected, {}, serverSelected);
    assert.deepEqual(await page.evaluate(() => changes.map(event => event.type)), ['input','input','change']);
    assert.deepEqual(await page.evaluate(() => {
      const face=document.querySelector('#face');
      const form=document.createElement('form'); document.body.append(form); form.append(face);
      return {disabled:face.disabled,nativeDisabled:face.matches(':disabled'),attribute:face.hasAttribute('disabled'),value:new FormData(form).get('choice'),inputDisabled:document.querySelector('#field').shadowRoot.querySelector('input').disabled};
    }),{disabled:false,nativeDisabled:false,attribute:false,value:'on',inputDisabled:false});
    await page.$eval('#face', face => { face.disabled = true; });
    await page.waitForFunction(() => document.querySelector('#face').matches(':disabled'));
    assert.equal(await page.$eval('#face', face => new FormData(face.closest('form')).get('choice')),null);
    await page.$eval('#face', face => { face.disabled = false; });
    await page.waitForFunction(() => !document.querySelector('#face').matches(':disabled'));
    assert.equal(await page.$eval('#face', face => new FormData(face.closest('form')).get('choice')),'on');
    // Native FACE callbacks are synchronous here; mock-doc cannot deliver
    // these fieldset reactions. Re-enabling must accept input in the same task.
    assert.deepEqual(await page.evaluate(() => {
      const face = document.querySelector('#face');
      const fieldset = document.createElement('fieldset');
      face.closest('form').append(fieldset); fieldset.append(face);
      const selected = face.selected, edits = [];
      for (const type of ['mdInput', 'mdChange']) face.addEventListener(type, () => edits.push(type));
      fieldset.disabled = true;
      face.click();
      face.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      const blocked = face.selected === selected;
      fieldset.disabled = false;
      face.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      return { blocked, accepted: face.selected !== selected, edits, ownDisabled: face.disabled, nativeDisabled: face.matches(':disabled') };
    }), { blocked: true, accepted: true, edits: ['mdInput', 'mdChange'], ownDisabled: false, nativeDisabled: false });
    await page.waitForFunction(() => {
      const face = document.querySelector('#face');
      return face.getAttribute('aria-disabled') === null && face.tabIndex === 0 && !face.classList.contains('md-switch--disabled');
    });
    assert.deepEqual(errors, []);
    console.log(`PASS ${runtime} SSR ${serverSelected} → client ${!serverSelected}: identity, properties, nested parent/child classes and updates, consumer overrides, fallback, first input`);
    await page.close();
  }
  for (const runtime of ['direct','lazy']) {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(() => {
      const connected = document.createElement('awc-multi-select');
      connected.id = 'connected'; connected.value = []; document.body.append(connected);
      window.detached = document.createElement('awc-multi-select');
      detached.id = 'detached'; detached.value = ['before-upgrade'];
      window.detachedField = document.createElement('awc-text-field');
      detachedField.id = 'detached-field'; detachedField.setAttribute('value','attribute');
      Object.defineProperty(detachedField, 'value', { value: 'own-before', configurable: true, writable: true });
    });
    if (runtime === 'direct') await page.addScriptTag({url:'/direct.js'});
    else await page.addScriptTag({type:'module',content:"import {defineCustomElements} from '/core/loader/index.mjs'; defineCustomElements();"});
    await page.waitForFunction(() => document.querySelector('#connected').hasAttribute('data-awc-motion-ready'));
    const upgrade = await page.evaluate(() => {
      customElements.upgrade(detached); customElements.upgrade(detachedField);
      const before = {values:[...detached.value],text:detachedField.value};
      detached.value = [];
      detachedField.value = 'own-after';
      const afterProperty = detachedField.value;
      // A new attribute write after native upgrade also remains meaningful.
      detachedField.setAttribute('value','attribute-after');
      document.body.append(detached,detachedField);
      return {...before,afterProperty};
    });
    assert.deepEqual(upgrade, {values:['before-upgrade'],text:'own-before',afterProperty:'own-after'});
    await page.waitForFunction(() => detached.hasAttribute('data-awc-motion-ready') && detachedField.hasAttribute('data-awc-motion-ready'));
    assert.deepEqual(await page.evaluate(() => ({connected:[...document.querySelector('#connected').value],detached:[...detached.value],text:detachedField.value})),
      {connected:[],detached:[],text:'attribute-after'});
    console.log(`PASS ${runtime} CSR: connected and detached own props, later property/attribute writes, explicit empty array`);
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}

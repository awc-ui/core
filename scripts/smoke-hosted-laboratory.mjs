// Playwright integration smoke test for a production-shaped static build.
// node scripts/smoke-hosted-laboratory.mjs http://127.0.0.1:4323 [--lab-only]
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
const origin = new URL(process.argv[2]).origin;
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname);
const browser = await chromium.launch({ args: local ? [] : ['--disable-quic'] });
const errors = new Set();
const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
page.setDefaultTimeout(local ? 25000 : 60000);
page.on('pageerror', err => errors.add(String(err)));
page.on('response', async r => {
  if (new URL(r.url()).origin === origin && r.status() >= 400) {
    errors.add(`${r.status()} ${r.url()}`);
    const body = await r.text().catch(() => '');
    console.error(r.headers()['x-nf-request-id'], r.headers()['server'], body.slice(0, 180));
  }
});
page.on('request', req => {
  if (/\/api\/(?:native|blazor)/.test(req.url())) errors.add('Attempted to contact a development renderer');
  if (new URL(req.url()).pathname === '/laboratory/preview-frame.html') errors.add('Unexpected preview navigation');
});
async function open(path, selector) {
  // Avoid bursts of full-site navigations against the public CDN.
  if (!local && page.url() !== 'about:blank') await delay(12000);
  const response = await page.goto(origin + path, { waitUntil: 'domcontentloaded', timeout: 60000 });
  assert.equal(response.status(), 200, path);
  await page.locator(selector).first().waitFor({ state: 'visible' });
}
async function checkLaboratoryDivider() {
  const header = page.locator('.laboratory-brand-row');
  await header.locator('awc-divider[vertical].hydrated').waitFor();
  const centers = await header.evaluate(el => {
    const mark = el.querySelector('.studio-brand svg');
    const rule = el.querySelector('awc-divider').shadowRoot.querySelector('[part="divider"]');
    const label = el.querySelector('.studio-app-title > span');
    return [mark, rule, label].map(node => {
      const { top, height } = node.getBoundingClientRect();
      return top + height / 2;
    });
  });
  assert.ok(Math.max(...centers) - Math.min(...centers) <= 1, `Off-center Laboratory divider: ${centers}`);
}
try {
  if (!process.argv.includes('--lab-only')) {
    await open('/', '.awc-home [data-preview] awc-button.hydrated');
    assert.equal((await page.locator('.home-header [slot="leading"]').innerText()).trim(), 'AWC UI');
    assert.equal(await page.locator('.home-header awc-divider').count(), 0);
    assert.equal(await page.locator('.home-header [href="/getting-started/"]').count(), 0);
    assert.equal(await page.locator('.home-header awc-button[href="#roadmap"]').count(), 2);
    assert.equal(await page.locator('[data-component-picker] awc-select-option').count(), 56);
    assert.equal(await page.locator('[data-waitlist-preview]').count(), 0);
    await page.locator('[data-waitlist-form] awc-text-field.hydrated').waitFor();
    assert.match(await page.locator('[data-waitlist-form]').getAttribute('data-sitekey'), /^0x4/);
    const link = page.locator('[data-open-lab]');
    const lab = new URL(await link.getAttribute('href'), origin);
    assert.equal(lab.origin + lab.pathname, origin + '/laboratory/');
    const tagLink = page.locator('[data-reference]');
    assert.equal(new URL(await tagLink.getAttribute('href'), origin).href, origin + '/laboratory/#awc-button');
    for (const technology of ['swiftui', 'android']) {
      await page.waitForFunction(() => !document.querySelector('[data-platform-menu]').open);
      await page.locator('[data-platform-picker]').click();
      await page.locator(`[data-platform-option="${technology}"]`).click();
      const expected = `${origin}/laboratory/?technology=${technology}#awc-button`;
      await page.waitForFunction(url => new URL(document.querySelector('[data-open-lab]').getAttribute('href'), location.href).href === url, expected);
      assert.equal(new URL(await tagLink.getAttribute('href'), origin).href, expected);
    }
    console.log('Landing page, picker, Laboratory link and enabled production waitlist passed.');
  }
  const technologies = ['html', 'react', 'angular', 'vue', 'svelte', 'swiftui', 'android', 'blazor'];
  // Exercise every deep link locally. On a deployed site follow the user's
  // path through the tabs instead of reloading the entire app 16 times.
  const deepLinks = local && !process.argv.includes('--tabs');
  for (const [i, id] of technologies.entries()) {
    if (deepLinks || i === 0) await open(`/laboratory/?technology=${id}#awc-button`, '#usage-language-tabs.hydrated');
    else await page.locator('#usage-language-tabs awc-tab').nth(i).click();
    await page.waitForFunction(i => document.querySelector('#usage-language-tabs')?.activeTabIndex === i
      && document.querySelector('#usage-snippet')?.textContent?.trim().length > 20, i);
    const button = page.frameLocator('#component-frame').locator('awc-button.hydrated').first();
    await button.waitFor();
    if (i === 0) await checkLaboratoryDivider();
    assert.equal(await page.locator('#preview-platform-buttons').isVisible(), false);
    if (id === 'swiftui' || id === 'android') {
      assert.match(await page.locator('#usage-snippet').textContent(), id === 'swiftui'
        ? /import SwiftUI/ : /import androidx\.compose\.runtime\.Composable/);
      await page.locator('#events-tab').click();
      await page.locator('#clear-events').click();
      await page.locator('#events-panel .empty-state').waitFor();
      await button.click();
      await page.locator('#events-panel .event-row code').filter({ hasText: /^click$/ }).first().waitFor();
      await page.locator('#usage-tab').click();
    }
    console.log(id, 'live component and example passed');
  }
  // Sample the painted preview while navigating, including an interrupted
  // selection. A blank canvas between two successful renders is a regression.
  await page.evaluate(() => {
    const root = document.querySelector('#preview-content');
    let active = true;
    const failures = [];
    const sample = () => {
      if (!active) return;
      const frames = [...root.querySelectorAll('iframe')];
      const visible = frames.filter(frame => frame.checkVisibility({ visibilityProperty: true }) &&
        frame.contentDocument?.querySelector('#preview-content .demo'));
      if (visible.length !== 1 || frames.length > 2) failures.push(location.hash);
      requestAnimationFrame(sample);
    };
    window.stopPreviewSampling = () => { active = false; return failures; };
    sample();
  });
  for (const tag of ['awc-switch', 'awc-button']) {
    if (tag === 'awc-button') {
      await page.evaluate(() => { location.hash = 'awc-checkbox'; });
      await page.waitForFunction(() => document.querySelector('#tag-label').textContent === 'awc-checkbox');
    }
    await page.locator(`#component-list [data-tag="${tag}"]`).click();
    await page.waitForFunction(tag => {
      const frame = document.querySelector('#component-frame:not([aria-busy])');
      return frame?.contentDocument?.querySelector(tag + '.hydrated') &&
        document.querySelectorAll('#preview-content iframe').length === 1 &&
        !document.querySelector('#props-controls').inert;
    }, tag);
  }
  assert.deepEqual(await page.evaluate(() => window.stopPreviewSampling()), []);
  console.log('Continuous preview during component changes passed.');
  for (const [id, selector] of [['api-reference', '#api-reference-panel'], ['coverage', '#coverage-panel .coverage-body'], ['ai-instructions', '#ai-instructions-panel .ai-instructions-code']]) {
    await page.locator('#' + id + '-tab').click();
    await page.locator(selector).first().waitFor();
    if (id === 'coverage') {
      const unit = page.locator('#coverage-panel [data-category="unit"]');
      await unit.locator('awc-meter.hydrated').first().waitFor();
      assert.match(await unit.locator('.coverage-measurement strong').first().textContent(), /^\d+(?:\.\d+)?%$/);
    }
    console.log(id, 'passed');
  }
  // Editors retain literal text across a framework switch, including an
  // intentional empty string. Text resembling markup must stay text.
  const literal = 'Crème & "tea" <em>à la carte</em>';
  await page.locator('#usage-tab').click();
  await page.locator('#usage-language-tabs awc-tab').first().click();
  for (const [tag, selector, text] of [
    ['awc-text-field', '[data-method-name="setCustomValidity"]', JSON.stringify([literal])],
    ['awc-button', '[data-slot-index="0"]', literal],
  ]) {
    await page.evaluate(tag => { location.hash = tag; }, tag);
    await page.waitForFunction(tag => document.querySelector('#tag-label')?.textContent === tag
      && !document.querySelector('#usage-docs').inert, tag);
    const field = page.locator('#usage-docs ' + selector);
    await field.waitFor({ state: 'attached' });
    for (const [index, value] of [[1, text], [0, '']]) {
      await field.evaluate((input, value) => {
        input.value = value;
        input.dispatchEvent(new CustomEvent('mdInput', { detail: value, bubbles: true }));
      }, value);
      await page.locator('#usage-language-tabs awc-tab').nth(index).click();
      await page.waitForFunction(index => document.querySelector('#usage-language-tabs').activeTabIndex === index
        && !document.querySelector('#usage-docs').hasAttribute('aria-busy'), index);
      assert.equal(await field.evaluate(input => input.value), value);
      assert.equal(await field.getAttribute('value'), value);
    }
  }
  console.log('Method arguments and slot text preserved across framework switches.');
  for (const [i, id] of technologies.entries()) {
    const selector = `#installation-panel[aria-labelledby="install-${id}"] awc-stepper.hydrated`;
    if (deepLinks || i === 0) await open(`/laboratory/?technology=${id}&section=start&guide=getting-started-installation`, selector);
    else {
      await page.locator('#install-' + id).click();
      await page.locator(selector).waitFor();
    }
    const install = page.locator('#installation-panel [data-guide-step="0"]');
    if (id === 'swiftui') {
      assert.match(await install.innerText(), /Swift Package Manager/);
      assert.ok((await install.textContent()).includes('https://github.com/awc-ui/swiftui.git'));
    }
    if (id === 'android') {
      assert.match(await install.textContent(), /mavenCentral\(\)/);
      assert.doesNotMatch(await install.textContent(), /awc-ui\.dev\/maven/);
      assert.ok((await install.textContent()).includes('implementation("dev.awc-ui:compose:'));
    }
    if (id === 'blazor') {
      assert.match(await install.innerText(), /dotnet new blazor/);
      await install.locator('awc-segmented-button[value="existing"]').click();
      await page.waitForFunction(() => document.querySelector('#installation-panel pre').textContent.startsWith('dotnet add package AWCUI.Blazor'));
      assert.doesNotMatch(await install.innerText(), /dotnet new|pack:dotnet|artifacts\/packages/);
    }
    console.log(id, 'setup guide passed');
  }
  const rail = page.locator('#laboratory-topic-navigation');
  for (const [title, count] of [['Web integrations', 7], ['Mobile', 2]]) {
    const header = rail.locator('h3').filter({ hasText: title });
    assert.equal(await header.locator('.nav-group-count').textContent(), String(count));
  }
  for (const [guide, title, code] of [
    ['frameworks-blazor', 'Blazor', 'AWCUI.Blazor'],
    ['mobile-swiftui', 'SwiftUI', 'import AWCUI'],
    ['mobile-android', 'Android', 'dev.awc-ui:compose:'],
  ]) {
    const topic = rail.locator(`[data-guide-route="${guide}"]`);
    await topic.click();
    await page.waitForFunction(title => document.querySelector('#laboratory-guide-title')?.textContent === title, title);
    assert.equal(new URL(page.url()).searchParams.get('guide'), guide);
    assert.equal(await rail.locator('awc-navigation-rail-tab[active]').count(), 1);
    assert.ok(await topic.locator('svg').isVisible());
    assert.ok((await page.locator('#handbook-body').textContent()).includes(code));
    console.log(title, 'sidebar guide passed');
  }
  await open('/laboratory/?section=examples&guide=showcase-index', 'a[href*="/showcase/"] img');
  await page.evaluate(async () => { await Promise.all([...document.querySelectorAll('a[href*="/showcase/"] img')].map(img => { img.loading = 'eager'; return img.decode(); })); });
  await open('/laboratory/?section=examples&guide=recipes-app-shell', 'iframe[src*="recipe-frame"]');
  await page.frameLocator('iframe[src*="recipe-frame"]').locator('#recipe .hydrated').first().waitFor({ state:'attached' });
  const recipe = await page.locator('iframe[src*="recipe-frame"]').elementHandle();
  const search = page.locator('#laboratory-guide-search');
  for (const value of ['Responsive app shell', 'recipes', 'no matching example here', '']) {
    await search.evaluate((field, value) => field.dispatchEvent(new CustomEvent('mdInput', { detail: value })), value);
    const results = page.locator('#example-results');
    const count = await results.locator('.example-card').count();
    const label = count === 1 ? '1 result' : count + ' results';
    if (value === 'Responsive app shell') assert.equal(count, 1);
    else if (value === 'recipes') assert.ok(count > 1);
    else assert.equal(count, 0);
    assert.equal(await page.locator('#laboratory-guide-notice').textContent(), value ? label : '');
    assert.equal(await results.isVisible(), Boolean(value));
    if (value) assert.equal(await results.locator('.handbook-heading p').textContent(), count ? label : 'No matches. Try another search.');
  }
  assert.ok(await recipe.evaluate(frame => frame.isConnected && !frame.closest('[hidden]')));
  console.log('Gallery search counts, empty state and recipe preservation passed.');
  await page.locator('a.studio-brand').click();
  await page.waitForURL(origin + '/', { waitUntil: 'domcontentloaded' });
  await page.locator('.awc-home h1').first().waitFor();
  assert.deepEqual([...errors], []);
  console.log('Showcase images and recipe frame passed.');
} finally {
  if (errors.size) console.error([...errors].slice(0, 15));
  await browser.close();
}

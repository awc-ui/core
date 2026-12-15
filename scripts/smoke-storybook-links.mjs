// Run against a single deployed site (or its local static preview):
// node scripts/smoke-storybook-links.mjs https://awc-ui.dev [--charts | --parts] [--previews] [--coverage]
// --previews checks all live canvases and URLs against the published index
// without opening a new Storybook window for every link on a public server.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { chartPages } from '../apps/docs/public/laboratory/chart-navigation.js';
import { STORYBOOK_STORY_BY_TAG } from '../apps/docs/public/laboratory/storybook-links.js';

if (!process.argv[2]) throw new Error('Provide the URL of the site serving /laboratory/ and /storybook/.');
const origin = new URL(process.argv[2]).origin;
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname);
const previewsOnly = process.argv.includes('--previews');
// These three custom elements provide data to the parent chart. Their own
// shadow trees intentionally have no painted content.
const chartOwners = {
  'awc-chart-series': 'awc-line-chart',
  'awc-pie-slice': 'awc-pie-chart',
  'awc-sparkline-point': 'awc-sparkline',
};
const browser = await chromium.launch({ args: local ? [] : ['--disable-quic'] });
const failures = [];
const stories = new Set();

// Storybook may hydrate the element before play() finishes or throws. Wait for
// the manager's storyRendered event as well as a nonempty Stencil shadow root.
function observeStory() {
  if (window !== top || location.pathname !== '/storybook/') return;
  window.addEventListener('message', ({ data, origin }) => {
    if (origin !== location.origin) return;
    let message;
    try { message = typeof data === 'string' ? JSON.parse(data) : data; } catch { return; }
    const { type, args } = message?.event || {};
    if (type === 'storyRendered') window.renderedStory = args[0];
    if (['storyThrewException', 'storyErrored', 'storyMissing', 'playFunctionThrewException'].includes(type)) {
      window.storyError = type + ' ' + JSON.stringify(args).slice(0, 500);
    }
  });
}

async function checkElement(frame, selector) {
  const component = frame.locator(selector + '.hydrated').first();
  await component.waitFor({ state: 'attached' });
  const rendered = await component.evaluate(element => {
    // The dot is painted entirely by :host styles and has no child nodes.
    if (element.localName === 'awc-status-dot') {
      return element.classList.contains('md-status-dot') && element.offsetWidth > 0 && element.offsetHeight > 0;
    }
    return element.shadowRoot?.childElementCount > 0;
  });
  assert.ok(rendered, 'Empty render for ' + selector);
}

async function runGroup(pages) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  context.setDefaultTimeout(local ? 15000 : 60000);
  await context.addInitScript(observeStory);
  let current = 'Laboratory';
  const fail = message => {
    failures.push(current + ' — ' + message);
    console.error(failures.at(-1));
  };
  context.on('weberror', error => fail(error.error().message));
  context.on('console', message => {
    if (message.type() === 'error') fail(message.text() + ' ' + message.location().url);
  });
  context.on('response', response => {
    if (response.status() >= 400) fail(response.status() + ' ' + response.url());
  });
  context.on('requestfailed', request => {
    const error = request.failure()?.errorText;
    if (error !== 'net::ERR_ABORTED') fail(error + ' ' + request.url());
  });

  const lab = await context.newPage();
  await lab.goto(origin + '/laboratory/#awc-button', { waitUntil: 'domcontentloaded' });
  const link = lab.locator('#canvas-storybook-link');
  if (process.argv.includes('--coverage')) await lab.locator('#coverage-tab').click();
  await link.waitFor({ state: 'visible' });
  for (const { id: pageId, tag, storyId, part } of pages) {
    current = pageId;
    let popup;
    try {
      if (pageId === tag && !part) {
        await lab.locator('#component-list [data-tag="' + tag + '"]').click();
      } else {
        await lab.evaluate(id => new Promise(resolve => {
          window.addEventListener('hashchange', () => resolve(), { once: true });
          location.hash = id;
        }), pageId);
      }
      await lab.waitForFunction(tag => document.querySelector('#tag-label')?.textContent === tag, tag);
      const frame = lab.locator('#component-frame:not([aria-busy])');
      await frame.waitFor({ state: 'visible' });
      const renderedTag = chartOwners[tag] || tag;
      if (chartOwners[tag]) {
        await frame.contentFrame().locator('#preview-content ' + tag + '.hydrated').first().waitFor({ state: 'attached' });
      }
      await checkElement(frame.contentFrame(), '#preview-content ' + renderedTag);
      if (process.argv.includes('--coverage') && !part) {
        await lab.waitForFunction(tag => document.querySelector('#coverage-description code')?.textContent === tag, tag);
        const unit = lab.locator('#coverage-panel [data-category="unit"]');
        await unit.locator('awc-meter.hydrated').first().waitFor();
        assert.match(await unit.locator('.coverage-measurement strong').first().textContent(), /^\d+(?:\.\d+)?%$/);
      }
      const href = new URL(await link.getAttribute('href'), lab.url());
      const id = storyId || STORYBOOK_STORY_BY_TAG[tag];
      assert.equal(href.origin + href.pathname, origin + '/storybook/');
      assert.equal(href.searchParams.get('path'), '/story/' + id);
      if (previewsOnly) {
        console.log(pageId, 'preview and link verified', id);
        continue;
      }
      if (pageId !== tag && id === STORYBOOK_STORY_BY_TAG[tag]) continue;
      [popup] = await Promise.all([lab.waitForEvent('popup'), link.click()]);
      await popup.waitForFunction(id => window.storyError || window.renderedStory === id, id);
      assert.equal(await popup.evaluate(() => window.storyError), undefined);
      const preview = popup.frameLocator('#storybook-preview-iframe');
      await checkElement(preview, 'body.sb-show-main #storybook-root ' + renderedTag);
      stories.add(id);
      console.log(pageId, id);
    } catch (error) {
      fail(error.message);
    } finally {
      await popup?.close();
    }
  }
  await context.close();
}

try {
  const index = await browser.newPage();
  index.setDefaultTimeout(local ? 30000 : 60000);
  await index.goto(origin + '/laboratory/#awc-button', { waitUntil: 'domcontentloaded' });
  const tabs = index.locator('#component-list awc-navigation-rail-tab[data-tag]');
  await tabs.first().waitFor({ state: 'attached' });
  const tags = await tabs.evaluateAll(items => items.map(item => item.dataset.tag));
  assert.equal(tags.length, 56);
  assert.equal(new Set(tags).size, tags.length);
  const { entries } = await index.evaluate(async () => {
    const response = await fetch('/storybook/index.json', { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error('Could not load Storybook index: HTTP ' + response.status);
    return response.json();
  });
  for (const [tag, id] of Object.entries(STORYBOOK_STORY_BY_TAG)) {
    assert.equal(entries[id]?.type, 'story', tag + ' is missing story ' + id);
  }
  const pages = process.argv.includes('--parts')
    ? Object.keys(STORYBOOK_STORY_BY_TAG).filter(tag => !tags.includes(tag)).map(tag => ({ id: tag, tag, part: true }))
    : tags.map(tag => ({ id: tag, tag }));
  if (process.argv.includes('--charts')) {
    for (const page of chartPages.values()) {
      if (page.storyId) assert.equal(entries[page.storyId]?.type, 'story', page.id);
      pages.push(page);
    }
  }
  await index.close();
  // Keep the request rate low when checking the public deployment.
  const workers = local ? 3 : 1;
  await Promise.all(Array.from({ length: workers }, (_, worker) =>
    runGroup(pages.filter((_, i) => i % workers === worker))));
  assert.equal(failures.length, 0, 'Laboratory or Storybook errors detected');
  const expected = new Set(pages.map(page => page.storyId || STORYBOOK_STORY_BY_TAG[page.tag]));
  if (!previewsOnly) assert.deepEqual(stories, expected);
  console.log('Verified ' + pages.length + ' Laboratory previews and ' + expected.size + ' distinct Storybook ' +
    (previewsOnly ? 'links' : 'stories') + ' at ' + origin);
} finally {
  await browser.close();
}

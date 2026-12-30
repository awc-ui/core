import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { AwcButton } from '../dist/index.js';
import { AwcButton as ServerButton } from '../dist/server.js';

const requireCore = createRequire(new URL('../../core/package.json', import.meta.url));
const requireBrowser = createRequire(new URL('../../../apps/test-html/package.json', import.meta.url));
const { build } = requireCore('esbuild');
const puppeteer = requireBrowser('puppeteer');
const h = React.createElement;
const host = html => html.match(/^<awc-button[^>]*>/)[0];

test('the default entry keeps className and native attributes in synchronous SSR', () => {
  const html = renderToString(h(AwcButton, {
    id: 'go', className: 'primary wide', 'data-x': '1', 'aria-label': 'Go', style: { color: 'red' },
  }, 'Hello'));
  assert.match(html, /^<awc-button[^>]*>Hello<\/awc-button>$/);
  for (const attribute of ['class="primary wide"', 'id="go"', 'data-x="1"', 'aria-label="Go"', 'style="color:red"']) {
    assert.ok(host(html).includes(attribute), `${attribute} in ${html}`);
  }
});

test('class is an alias, className wins, and absent or empty classes add no attribute', () => {
  assert.match(renderToString(h(AwcButton, { class: 'alias' })), / class="alias"/);
  assert.match(renderToString(h(AwcButton, { class: 'alias', className: 'wins' })), / class="wins"/);
  for (const props of [{}, { className: '' }, { className: undefined }]) {
    assert.equal(renderToString(h(AwcButton, props)), '<awc-button></awc-button>');
  }
});

test('className is escaped', () => {
  const html = renderToString(h(AwcButton, { className: '"><img src=x onerror=alert(1)>' }));
  assert.ok(!html.includes('<img'), html);
});

test('component props stay client properties in the default entry', () => {
  for (const disabled of [true, false]) {
    assert.equal(renderToString(h(AwcButton, { variant: 'filled', fullWidth: true, disabled })), '<awc-button></awc-button>');
  }
});

const first = { id: 'go', className: 'primary wide', variant: 'filled', fullWidth: true, disabled: true, 'aria-label': 'Go' };
const markup = {
  default: renderToString(h(AwcButton, first, 'Hello')),
  server: renderToString(await ServerButton({ ...first, children: 'Hello' })),
};

for (const [version, packagePath] of [
  ['18', '../../../apps/test-react/package.json'], ['19', '../package.json'],
]) {
  test(`React ${version}: classes survive hydration and updates`, { timeout: 30000 }, async t => {
    const requireReact = createRequire(new URL(packagePath, import.meta.url));
    const bundle = await build({
      stdin: { contents: `
        import React from 'react';
        import { hydrateRoot } from 'react-dom/client';
        import { AwcButton } from './src/index.ts';
        window.recoveries = [];
        window.clicks = 0;
        window.ready = customElements.whenDefined('awc-button');
        function App() {
          const [props, setProps] = React.useState(${JSON.stringify(first)});
          const [extra, setExtra] = React.useState(null);
          React.useEffect(() => { window.setProps = setProps; window.setExtra = setExtra; }, []);
          return React.createElement(React.Fragment, null,
            React.createElement(AwcButton, { ...props, onMdClick: () => { window.clicks++; } }, 'Hello'),
            extra && React.createElement(AwcButton, extra, 'Later'));
        }
        window.claim = () => hydrateRoot(document.querySelector('#root'),
          React.createElement(React.StrictMode, null, React.createElement(App)),
          { onRecoverableError: error => window.recoveries.push(error.message) });
      `, resolveDir: fileURLToPath(new URL('..', import.meta.url)), sourcefile: 'ssr-default-entry-harness.ts' },
      bundle: true, write: false, format: 'iife', platform: 'browser', logLevel: 'silent',
      define: { 'process.env.NODE_ENV': '"development"' },
      alias: { 'react': requireReact.resolve('react'), 'react-dom/client': requireReact.resolve('react-dom/client') },
    });
    const browser = await puppeteer.launch({ headless: 'shell', args: ['--no-sandbox'],
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH });
    t.after(() => browser.close());
    for (const entry of ['default', 'server']) for (const upgraded of [false, true]) {
      await t.test(`${entry} entry markup, ${upgraded ? 'Core upgrades first' : 'React hydrates at once'}`, async () => {
        const page = await browser.newPage();
        const problems = [];
        page.on('pageerror', error => problems.push(error.message));
        page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
        await page.setContent(`<div id="root">${markup[entry]}</div>`);
        await page.evaluate(() => { window.host = document.querySelector('#go'); });
        assert.equal(await page.evaluate(() => window.host.matches('.primary.wide')), true);
        const rendered = () => page.waitForFunction(() => window.host.matches('.hydrated.md-button'));
        if (upgraded) {
          await page.addScriptTag({ content: bundle.outputFiles[0].text });
          await rendered();
          await page.evaluate(() => { window.claim(); });
        } else {
          await page.addScriptTag({ content: `${bundle.outputFiles[0].text}\nwindow.claim();` });
        }
        await page.waitForFunction(() => window.setProps && window.host.matches('.hydrated.md-button--disabled'));
        const state = () => page.evaluate(() => ({
          same: document.querySelector('#go') === window.host,
          classes: ['primary', 'wide', 'next', 'hydrated', 'md-button', 'md-button--disabled', 'md-button--full-width']
            .filter(name => window.host.classList.contains(name)),
          disabled: window.host.disabled, fullWidth: window.host.fullWidth, label: window.host.getAttribute('aria-label'),
        }));
        assert.deepEqual(await state(), { same: true, disabled: true, fullWidth: true, label: 'Go',
          classes: ['primary', 'wide', 'hydrated', 'md-button', 'md-button--disabled', 'md-button--full-width'] });
        await page.click('#go');
        assert.equal(await page.evaluate(() => window.clicks), 0);

        const update = async (props, settled) => {
          await page.evaluate(next => window.setProps(next), props);
          await page.waitForFunction(settled);
        };
        await update({ ...first, className: 'next wide', disabled: false, 'aria-label': 'Next' },
          () => window.host.matches('.next:not(.md-button--disabled)'));
        assert.deepEqual(await state(), { same: true, disabled: false, fullWidth: true, label: 'Next',
          classes: ['wide', 'next', 'hydrated', 'md-button', 'md-button--full-width'] });
        await page.click('#go');
        assert.equal(await page.evaluate(() => window.clicks), 1);

        await update({ ...first, className: undefined }, () => window.host.matches('.md-button--disabled:not(.wide)'));
        assert.deepEqual((await state()).classes, ['hydrated', 'md-button', 'md-button--disabled', 'md-button--full-width']);
        await update(first, () => window.host.matches('.primary.wide'));
        assert.deepEqual((await state()).classes,
          ['primary', 'wide', 'hydrated', 'md-button', 'md-button--disabled', 'md-button--full-width']);

        await page.evaluate(() => window.setExtra({ id: 'later', className: 'late' }));
        await page.waitForFunction(() => document.querySelector('#later')?.matches('.late.hydrated.md-button'));
        assert.deepEqual(await page.evaluate(() => window.recoveries), []);
        assert.deepEqual(problems, []);
        await page.close();
      });
    }
  });
}

import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, expect, firefox, webkit } from '@playwright/test';

const [url, evidence, profile, mode = 'Server'] = process.argv.slice(2);
assert.ok(['Server', 'WebAssembly', 'Auto'].includes(mode));
assert.ok(['relaxed-styles', 'external-styles'].includes(profile));
const relaxed = profile === 'relaxed-styles';
const framework = url => /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/.test(url.pathname);
const selectors = ['awc-text-field', 'awc-checkbox', 'awc-select', 'awc-button'];

async function documentState(page) {
  return page.evaluate(tags => Object.fromEntries(tags.map(tag => {
    const host = document.querySelector(`awc-shell > ${tag}`);
    const shadow = host.shadowRoot;
    const styles = Array.from(shadow.querySelectorAll('style'));
    return [tag, {
      shadow: Boolean(shadow),
      styles: styles.length,
      applied: styles.filter(style => (style.sheet?.cssRules.length ?? 0) > 0).length,
      width: host.getBoundingClientRect().width,
    }];
  })), selectors);
}

async function checkFirstPaint(browser, scriptsDisabled) {
  const context = await browser.newContext({ javaScriptEnabled: !scriptsDisabled });
  try {
    const page = await context.newPage();
    if (!scriptsDisabled) {
      await page.addInitScript(() => {
        window.ssrCspViolations = [];
        document.addEventListener('securitypolicyviolation', event => {
          window.ssrCspViolations.push({ directive: event.effectiveDirective, blocked: event.blockedURI });
        });
      });
      // Keep the original SSR shadow roots in place while the browser evaluates
      // the document CSP with JavaScript available for recording its violations.
      await page.route(framework, route => route.fulfill({ contentType: 'text/javascript', body: '' }));
    }
    const response = await page.goto(url);
    assert.equal(response.status(), 200);
    const policy = await response.headerValue('content-security-policy');
    const script = /(?:^|; )script-src ([^;]+)/.exec(policy)?.[1];
    const expectedScript = mode === 'Server' ? "'self'" : "'self' 'wasm-unsafe-eval'";
    assert.match(script.slice(expectedScript.length), /^ 'nonce-[^']+'$/);
    assert.ok(script.startsWith(expectedScript));
    const nonce = /'nonce-([^']+)'/.exec(script)[1];
    assert.equal(await page.locator('script[type="importmap"]').evaluate(node => node.nonce), nonce);
    const browserStyles = /(?:^|; )style-src ([^;]+)/.exec(policy)?.[1];
    assert.equal(browserStyles, relaxed ? "'self' 'unsafe-inline'" : "'self'");

    const state = await documentState(page);
    for (const [tag, shadow] of Object.entries(state)) {
      assert.ok(shadow.shadow && shadow.styles > 0, `Missing SSR shadow stylesheet for ${tag}`);
      assert.equal(shadow.applied, relaxed ? shadow.styles : 0, `Unexpected CSP style application for ${tag}`);
      if (relaxed) assert.ok(shadow.width > 0, `SSR control is hidden: ${tag}`);
    }
    if (relaxed) {
      await expect(page.locator('awc-shell > awc-text-field input')).toHaveValue('Initial');
      await expect(page.getByRole('group', { name: 'Send updates' }).getByRole('img', { name: 'Mixed' })).toBeVisible();
      await expect(page.locator('[data-awc-browser-placeholder="awc-select"]')).toContainText('Southern region');
      await expect(page.locator('[data-awc-browser-placeholder="awc-button"]')).toHaveText('Continue order');
      await expect(page.getByRole('button', { name: 'Continue order' })).toHaveCount(0);
    }
    if (scriptsDisabled) return { state };
    if (!relaxed) {
      await expect.poll(() => page.evaluate(() => window.ssrCspViolations.some(event =>
        event.directive === 'style-src-elem' || event.directive === 'style-src'))).toBe(true);
    }
    const violations = await page.evaluate(() => window.ssrCspViolations);
    assert.deepEqual(violations.filter(event => relaxed || !event.directive.startsWith('style-src')), []);
    return { state, violations };
  } finally {
    await context.close();
  }
}

async function checkActivation(browser, visit) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const expectedRuntime = mode === 'Auto' ? (visit === 'warm' ? 'WebAssembly' : 'Server') : mode;
  try {
    await page.addInitScript(() => {
      window.ssrCspViolations = [];
      document.addEventListener('securitypolicyviolation', event => {
        window.ssrCspViolations.push({ directive: event.effectiveDirective, blocked: event.blockedURI });
      });
    });
    assert.equal((await page.goto(url)).status(), 200);
    if (visit === 'warm') {
      const cacheKey = await page.waitForFunction(() => Object.keys(localStorage).some(key =>
        key.startsWith('blazor-resource-hash:') && localStorage.getItem(key)), null, { timeout: 120_000 });
      await cacheKey.dispose();
      assert.equal((await page.reload()).status(), 200);
    }
    const runtime = page.locator('#packed-runtime');
    await expect(runtime).toHaveAttribute('data-interactive', 'true', { timeout: 30_000 });
    const dotnetMajor = Number(await runtime.getAttribute('data-dotnet-major'));
    assert.equal(await runtime.getAttribute('data-renderer'), expectedRuntime);
    assert.ok(dotnetMajor >= 10);

    const input = page.getByRole('textbox', { name: 'Name', exact: true });
    await expect(input).toBeVisible();
    await input.fill('Under the SSR CSP');
    await expect(page.locator('#bound-value')).toHaveText('Under the SSR CSP');
    await page.getByRole('checkbox', { name: 'Send updates' }).press('Space');
    await expect(page.locator('#bound-updates')).toHaveText('checked | ordinary');
    const select = page.locator('awc-shell > awc-select');
    await select.locator('awc-text-field[part="field"] input').press('ArrowDown');
    await select.locator('awc-menu-item').filter({ hasText: 'Northern region' }).click();
    await expect(page.locator('#bound-region')).toHaveText('north');
    await page.getByRole('button', { name: 'Continue order' }).click();
    await expect(page.locator('#continue-count')).toHaveText('1');

    const violations = await page.evaluate(() => window.ssrCspViolations);
    assert.deepEqual(violations, []);
    return { dotnetMajor, runtime: expectedRuntime, autoVisit: visit };
  } finally {
    await context.close();
  }
}

const result = {};
let failed = false;
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch();
  const executedAt = new Date().toISOString();
  try {
    result[name] = {
      status: 'passed', executedAt, url, mode,
      withoutJavaScript: await checkFirstPaint(browser, true),
      observedPolicy: await checkFirstPaint(browser, false),
      activation: relaxed ? await checkActivation(browser, mode === 'Auto' ? 'cold' : undefined) : undefined,
      warmActivation: relaxed && mode === 'Auto' ? await checkActivation(browser, 'warm') : undefined,
    };
    console.log(`PASS ${name}: ${profile} ${relaxed ? 'applies the packaged SSR shadow styles' : 'blocks the inline SSR shadow styles'}`);
  } catch (error) {
    result[name] = { status: 'failed', executedAt, url, error: error.stack ?? String(error) };
    console.error(`${name}: ${result[name].error}`);
    failed = true;
  } finally {
    await browser.close();
  }
}
await writeFile(join(evidence, `ssr-csp-${profile}.json`), JSON.stringify(result, null, 2) + '\n');
if (failed) process.exitCode = 1;

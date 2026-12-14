import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, expect, firefox, webkit } from '@playwright/test';

const [url, artifacts, pidFile, pauseFile] = process.argv.slice(2);
assert.ok(url && artifacts && pidFile && pauseFile, 'Pass the consumer URL and private test worker paths.');
const results = {};
const attached = 'awc-shell[data-awc-ready~="attached"] > awc-text-field input';
const placeholder = 'data-awc-browser-placeholder="awc-text-field"';
const framework = /\/_framework\/blazor\.web(?:\.[^/]+)?\.js$/;

async function activateDuringOutage(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const startup = Promise.withResolvers();
  await page.route(framework, async route => {
    await startup.promise;
    await route.continue();
  });
  const control = page.locator(`awc-shell > awc-text-field > [${placeholder}]`);
  try {
    assert.equal((await page.goto(url, { waitUntil: 'commit' })).status(), 200);
    await expect(control).toBeVisible({ timeout: 20_000 });
    await expect(control).toContainText('Initial');
    startup.resolve();
    const editor = page.locator(attached);
    await expect(editor).toHaveValue('Initial', { timeout: 30_000 });
    await editor.fill('A new circuit can bind during the outage');
    await expect(page.locator('#bound-value')).toHaveText('A new circuit can bind during the outage');
    await expect(control).toHaveCount(0);
    assert.deepEqual(errors, []);
  } finally {
    startup.resolve();
    await page.close();
  }
}

async function renderKind(page) {
  const response = await page.request.get(url);
  try {
    assert.equal(response.status(), 200);
    const html = await response.text();
    if (html.includes(placeholder) && !html.includes('shadowrootmode=')) return 'placeholder';
    if (html.includes('shadowrootmode="open"') && !html.includes(placeholder)) return 'ssr';
    return 'unexpected';
  } finally {
    await response.dispose();
  }
}

for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
  const evidence = results[engine] = { status: 'failed' };
  const browser = await type.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    const sockets = [];
    let closed = 0;
    page.on('pageerror', error => errors.push(error.message));
    page.on('websocket', socket => {
      if (!new URL(socket.url()).pathname.endsWith('/_blazor')) return;
      sockets.push(socket);
      socket.on('close', () => closed++);
    });

    await expect.poll(() => renderKind(page), { timeout: 20_000 }).toBe('ssr');
    assert.equal((await page.goto(url)).status(), 200);
    await expect(page.locator('#packed-runtime')).toHaveAttribute('data-renderer', 'Server');
    const editor = page.locator(attached);
    const model = page.locator('#bound-value');
    await editor.fill('Before the worker stopped');
    await expect(model).toHaveText('Before the worker stopped');
    await editor.evaluate(input => { window.awcOutageInput = input; });
    assert.equal(sockets.length, 1);

    // The test worker watches this file and stops itself. Its launcher
    // blocks recovery until the fallback and the live circuit are checked.
    const pid = Number((await readFile(pidFile, 'utf8')).trim());
    assert.ok(Number.isSafeInteger(pid) && pid > 1);
    await writeFile(pauseFile, '');
    try {
      await expect.poll(() => renderKind(page), { timeout: 20_000 }).toBe('placeholder');
      evidence.duringOutage = 'placeholder';
      await activateDuringOutage(browser);
      evidence.newCircuitBoundDuringOutage = true;
      await expect(editor).toHaveValue('Before the worker stopped');
      await editor.fill('Edited while SSR was unavailable');
      await expect(model).toHaveText('Edited while SSR was unavailable');
      assert.ok(await editor.evaluate(input => window.awcOutageInput === input));
      assert.equal(sockets.length, 1);
      assert.equal(closed, 0);
    } finally {
      await rm(pauseFile, { force: true });
    }

    await expect.poll(() => renderKind(page), { timeout: 20_000 }).toBe('ssr');
    const restartedPid = Number((await readFile(pidFile, 'utf8')).trim());
    assert.ok(Number.isSafeInteger(restartedPid) && restartedPid > 1);
    assert.notEqual(restartedPid, pid);
    await editor.fill('After the worker restarted');
    await expect(model).toHaveText('After the worker restarted');
    assert.ok(await editor.evaluate(input => window.awcOutageInput === input));
    assert.deepEqual(errors, []);
    assert.equal(sockets.length, 1);
    assert.equal(closed, 0);
    Object.assign(evidence, { status: 'passed', socketCount: sockets.length, workerRestarted: true });
  } catch (error) {
    evidence.error = String(error.stack ?? error);
    console.error(`${engine} ${evidence.error}`);
  } finally {
    await browser.close();
  }
}

await writeFile(join(artifacts, 'ssr-outage.json'), JSON.stringify(results, null, 2) + '\n');
if (Object.values(results).some(result => result.status !== 'passed')) process.exitCode = 1;

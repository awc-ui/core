import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const matrixSchema = read('../../qualification/qualification-matrix.schema.json');
const resultSchema = read('../../qualification/qualification-result.schema.json');
const matrix = read('../../qualification-matrix.json');

const ajv = new Ajv2020({ allErrors: true, strict: true });
const validateMatrix = ajv.compile(matrixSchema);
const validateResult = ajv.compile(resultSchema);

const row = (extra = {}) => ({
  key: 'awc-text-field.net10.server.prerender-on.per-page.browser-only.root.full.chromium',
  component: 'MdTextField',
  targetFramework: 'net10.0',
  runtime: '.NET 10',
  renderMode: 'Interactive Server',
  prerendering: 'on',
  interactivity: 'per-page',
  serverRendering: 'Browser-only mode',
  hosting: 'root',
  navigation: 'full navigation',
  engine: 'Chromium',
  tests: ['laboratory.spec.mjs:server'],
  ...extra,
});
const result = (extra = {}) => ({ rowKey: 'awc-text-field.a', test: 'laboratory.spec.mjs:server', outcome: 'passed', source: 'CI', executedAt: '2026-11-26T10:00:00Z', run: 'https://github.com/awc-ui/core/actions/runs/1', ...extra });
const manual = (extra = {}) => { const { run, ...rest } = result({ source: 'manual record', procedure: 'docs/manual/safari.md' }); return { ...rest, ...extra }; };
// A result's date must also exist: the schema bounds each field, the round trip rejects Feb 30.
const isRealInstant = (value) => new Date(value).toISOString().slice(0, 19) === value.slice(0, 19);

const paths = (validate) => validate.errors.map(error => error.instancePath || '/');
const matrixOf = (...rows) => ({ rows });
const duplicateKeys = (rows) => rows.map(each => each.key).filter((key, index, keys) => keys.indexOf(key) !== index);

test('the shipped matrix validates and has unique executable rows', () => {
  assert.equal(validateMatrix(matrix), true, JSON.stringify(validateMatrix.errors));
  assert.ok(matrix.rows.length > 0);
  assert.deepEqual(duplicateKeys(matrix.rows), []);
  assert.equal(matrix.$schema, './qualification/qualification-matrix.schema.json');
});

test('valid rows pass, including optional csp and culture and an override', () => {
  assert.equal(validateMatrix(matrixOf(row({ csp: 'declared CSP', culture: 'cs-CZ' }))), true, JSON.stringify(validateMatrix.errors));
  const { tests, ...rest } = row();
  assert.equal(validateMatrix(matrixOf({ ...rest, override: { status: 'explicitly deferred', reason: 'Story 3.1' } })), true);
  assert.equal(validateMatrix(matrixOf(row({ renderMode: 'Interactive Auto', autoVisit: 'cold' }))), true);
});

test('values outside the glossary enumerations fail and name the path', () => {
  for (const [field, value] of [['renderMode', 'Interactive'], ['runtime', '.NET 9'], ['engine', 'Chrome'], ['hosting', '/app/'], ['navigation', 'enhanced'], ['targetFramework', 'net9.0'], ['component', 'TextField']]) {
    assert.equal(validateMatrix(matrixOf(row({ [field]: value }))), false, field);
    assert.ok(paths(validateMatrix).includes(`/rows/0/${field}`), `${field}: ${paths(validateMatrix)}`);
  }
});

test('the override status supported and tested is never declarable', () => {
  const { tests, ...rest } = row();
  assert.equal(validateMatrix(matrixOf({ ...rest, override: { status: 'supported and tested', reason: 'x' } })), false);
  assert.ok(paths(validateMatrix).includes('/rows/0/override/status'));
});

test('a row has tests or an override, never both and never neither', () => {
  const { tests, ...rest } = row();
  assert.equal(validateMatrix(matrixOf(rest)), false);
  assert.equal(validateMatrix(matrixOf(row({ override: { status: 'dependent/internal', reason: 'x' } }))), false);
  assert.equal(validateMatrix(matrixOf(row({ tests: [] }))), false);
  assert.ok(paths(validateMatrix).includes('/rows/0/tests'));
});

test('Interactive Auto needs autoVisit, and other modes forbid it', () => {
  assert.equal(validateMatrix(matrixOf(row({ renderMode: 'Interactive Auto' }))), false);
  assert.equal(validateMatrix(matrixOf(row({ autoVisit: 'warm' }))), false);
  assert.equal(validateMatrix(matrixOf(row({ renderMode: 'Interactive Auto', autoVisit: 'hot' }))), false);
  assert.ok(paths(validateMatrix).includes('/rows/0/autoVisit'));
});

test('duplicate row keys are detected by the matrix test', () => {
  assert.deepEqual(duplicateKeys([row(), row(), row({ key: 'other' })]), [row().key]);
});

test('unknown properties and a bad key fail', () => {
  assert.equal(validateMatrix(matrixOf(row({ extra: 1 }))), false);
  assert.equal(validateMatrix(matrixOf(row({ key: 'Bad Key' }))), false);
  assert.ok(paths(validateMatrix).includes('/rows/0/key'));
});

test('results validate: CI and a manual record with its procedure', () => {
  assert.equal(validateResult({ results: [result(), manual({ executedAt: '2026-11-26T10:00:00.123Z' })] }), true, JSON.stringify(validateResult.errors));
});

test('results outside the enumerations, without a date or procedure, fail and name the path', () => {
  assert.equal(validateResult({ results: [result({ outcome: 'ok' })] }), false);
  assert.ok(paths(validateResult).includes('/results/0/outcome'));
  const { procedure, ...withoutProcedure } = manual();
  assert.equal(validateResult({ results: [withoutProcedure] }), false);
  assert.ok(validateResult.errors.some(error => error.keyword === 'required' && error.params.missingProperty === 'procedure'));
  const { executedAt, ...undated } = manual();
  assert.equal(validateResult({ results: [undated] }), false);
  assert.ok(validateResult.errors.some(error => error.params.missingProperty === 'executedAt'));
  assert.equal(validateResult({ results: [result({ executedAt: '26 November 2026' })] }), false);
  assert.ok(paths(validateResult).includes('/results/0/executedAt'));
  assert.equal(validateResult({ results: [result({ executedAt: '2026-11-26T10:00:00+02:00' })] }), false);
});

test('a CI result needs run and no procedure; a manual record the reverse', () => {
  const { run, ...ciWithoutRun } = result();
  assert.equal(validateResult({ results: [ciWithoutRun] }), false);
  assert.ok(validateResult.errors.some(error => error.params.missingProperty === 'run'));
  assert.equal(validateResult({ results: [result({ procedure: 'p' })] }), false);
  assert.equal(validateResult({ results: [manual({ run: 'https://example.test/run/1' })] }), false);
});

test('impossible timestamps are rejected', () => {
  for (const executedAt of ['2026-13-01T00:00:00Z', '2026-11-26T25:00:00Z', '2026-11-26T10:61:00Z', '2026-00-10T10:00:00Z']) {
    assert.equal(validateResult({ results: [result({ executedAt })] }), false, executedAt);
  }
  // The pattern admits day 30 of February; the round trip does not.
  assert.equal(validateResult({ results: [result({ executedAt: '2026-02-30T10:00:00Z' })] }), true);
  assert.equal(isRealInstant('2026-02-30T10:00:00Z'), false);
  assert.equal(isRealInstant('2026-11-26T10:00:00Z'), true);
});

test('qualification joins a browser result only with the exact test, engine, and row', async () => {
  const { joinBrowserReport, verifyQualification } = await import('../qualification-report.mjs');
  const reference = 'laboratory.spec.mjs#Text field Server';
  const scope = matrixOf(row({ tests: [reference] }));
  const executedAt = '2026-11-26T10:00:00Z';
  const report = { suites: [{ title: 'laboratory.spec.mjs', file: 'laboratory.spec.mjs', suites: [{
    title: 'Text field Server', specs: [{ title: 'runs', tags: ['@chromium'], tests: [{
      projectName: 'chromium', status: 'expected', results: [{ status: 'passed', startTime: executedAt }],
    }] }],
  }] }] };
  const joined = joinBrowserReport(scope, report, 'https://github.com/awc-ui/core/actions/runs/1');
  assert.deepEqual(joined.errors, []);
  assert.deepEqual(verifyQualification(scope, { results: joined.results }, { now: new Date('2026-11-27') }), []);
  assert.match(joinBrowserReport(matrixOf(row({ tests: [reference], engine: 'WebKit' })), report).errors[0],
    /did not execute/);
  assert.match(verifyQualification(scope, { results: [] })[0], /no passing result/);
});

test('qualification joins separately named Playwright tests in the same file', async () => {
  const { joinBrowserReport } = await import('../qualification-report.mjs');
  const file = 'laboratory.spec.mjs';
  const titles = ['opens the menu', 'restores focus on exit'];
  const references = titles.map(title => `${file}#${title}`);
  const report = { suites: [{ title: file, file, specs: titles.map(title => ({
    title, tags: ['@chromium'],
    tests: [{
      projectName: 'chromium',
      status: 'expected',
      results: [{ status: 'passed', startTime: '2026-11-26T10:00:00Z' }],
    }],
  })) }] };
  const joined = joinBrowserReport(matrixOf(row({ tests: references })), report, 'https://github.com/awc-ui/core/actions/runs/1');
  assert.deepEqual(joined.errors, []);
  assert.deepEqual(joined.results.map(entry => entry.test), references);
});

test('hosted collection rejects stale reports even when the published lab matches the candidate', async () => {
  const { collectBrowserReports } = await import('../qualification-report.mjs');
  const scope = matrixOf(row({ tests: ['laboratory.spec.mjs#Server', 'ownership.spec.mjs#SSR ownership'] }));
  const packageDigests = { 'AWCUI.Blazor': 'a'.repeat(64), 'AWCUI.Blazor.Ssr': 'b'.repeat(64) };
  const run = 'https://github.com/awc-ui/core/actions/runs/27/attempts/2';
  const provenance = { run, packageDigests };
  const reportOf = (file, title) => ({ suites: [{ title: file, file, suites: [{
    title, specs: [{ title: 'runs', tags: ['@chromium'], tests: [{
      projectName: 'chromium', status: 'expected',
      results: [{ status: 'passed', startTime: '2026-11-26T10:00:00Z' }],
    }] }],
  }] }] });
  const oldBrowser = reportOf('laboratory.spec.mjs', 'Server');
  const oldOwnership = reportOf('ownership.spec.mjs', 'SSR ownership');
  const mark = (report, profile, overrides = {}) => ({
    ...report, config: { metadata: { awcQualification: { ...provenance, profile, ...overrides } } },
  });
  const browser = mark(oldBrowser, 'browser');
  const ownership = mark(oldOwnership, 'select-ssr');
  assert.deepEqual(collectBrowserReports(scope, [oldBrowser, oldOwnership]), { errors: [], results: [] });
  const joined = collectBrowserReports(scope, [browser, ownership], provenance);
  assert.deepEqual(joined.errors, []);
  assert.deepEqual(joined.results.map(result => [result.test, result.run]), [
    ['laboratory.spec.mjs#Server', run], ['ownership.spec.mjs#SSR ownership', run],
  ]);
  for (const reports of [
    [oldBrowser, ownership],
    [browser, oldOwnership],
    [browser, mark(oldOwnership, 'select-ssr', { run: run.replace('/attempts/2', '/attempts/1') })],
    [mark(oldBrowser, 'browser', { packageDigests: { ...packageDigests, 'AWCUI.Blazor.Ssr': 'c'.repeat(64) } }), ownership],
    [browser, ownership, ownership],
    [browser, mark(oldOwnership, 'browser')],
    [browser],
  ]) {
    assert.throws(() => collectBrowserReports(scope, reports, provenance), /browser qualification provenance/i);
  }
});

test('release qualification also rejects incomplete support profiles and outdated manual evidence', async () => {
  const { verifyQualification } = await import('../qualification-report.mjs');
  const scope = matrixOf(row());
  const record = manual({ rowKey: row().key, executedAt: '2026-10-01T10:00:00Z' });
  const errors = verifyQualification(scope, { results: [record] }, { now: new Date('2026-11-27'), release: true });
  assert.ok(errors.some(error => error.includes('runtime .NET 11')));
  assert.ok(errors.some(error => error.includes('SSR provider mode')));
  assert.ok(errors.some(error => error.includes('SSR provider mode needs Interactive Auto warm with prerendering off on Chromium, Firefox, WebKit')));
  assert.ok(errors.some(error => error.includes('more than 30 days old')));
});

test('packed evidence must match the measured runtime, path, engine and phase once', async () => {
  const { joinConsumerReports } = await import('../qualification-report.mjs');
  const reference = 'browser-hook.mjs#packed-form';
  const supported = row({ tests: [reference], runtime: '.NET 11', interactivity: 'global', hosting: '/portal/' });
  const phase = { name: 'packed-form', status: 'passed', runtime: 'Server', dotnetMajor: 11,
    executedAt: '2026-11-26T10:00:00Z' };
  const report = { mode: 'Server', engine: 'chromium', interactivity: 'global', status: 'passed',
    url: 'http://127.0.0.1:5000/portal/packed-field', phases: [phase] };
  const run = 'https://github.com/awc-ui/core/actions/runs/1';
  const match = joinConsumerReports(matrixOf(supported), [report], run);
  assert.deepEqual(match.errors, []);
  assert.deepEqual(match.results, [result({ rowKey: supported.key, test: reference })]);

  const missing = reports => joinConsumerReports(matrixOf(supported), reports).errors;
  assert.equal(missing([report, report]).length, 1);
  assert.equal(missing([{ ...report, engine: 'firefox' }]).length, 1);
  assert.equal(missing([{ ...report, url: 'http://127.0.0.1:5000/packed-field' }]).length, 1);
  assert.equal(missing([{ ...report, status: 'failed' }]).length, 1);
  assert.equal(missing([{ ...report, phases: [{ ...phase, dotnetMajor: 10 }] }]).length, 1);
  const ssr = { ...supported, serverRendering: 'SSR provider mode' };
  assert.match(joinConsumerReports(matrixOf(ssr), [report]).errors[0], /does not exercise/);
});

test('a standalone SSR first paint cannot supply the declared CSP activation result', async () => {
  const { joinConsumerReports } = await import('../qualification-report.mjs');
  const test = 'browser-ssr-csp.mjs#relaxed-styles-activation';
  const scoped = matrixOf(row({ tests: [test], serverRendering: 'SSR provider mode', csp: 'declared CSP' }));
  const evidence = { status: 'passed', executedAt: '2026-11-26T10:00:00Z', url: 'http://127.0.0.1:5000/packed-field' };
  const probe = chromium => joinConsumerReports(scoped, [], undefined, new Map([[test, [{ chromium }]]])).errors;
  assert.equal(probe(evidence).length, 1);
  const activation = { dotnetMajor: 10, runtime: 'Server' };
  assert.equal(probe({ ...evidence, mode: 'Server', activation }).length, 0);
  assert.equal(probe({ ...evidence, mode: 'Auto', activation }).length, 1);
  const warm = matrixOf(row({ tests: [test], serverRendering: 'SSR provider mode', csp: 'declared CSP',
    renderMode: 'Interactive Auto', autoVisit: 'warm' }));
  const probeWarm = chromium => joinConsumerReports(warm, [], undefined, new Map([[test, [{ chromium }]]])).errors;
  const auto = { ...evidence, mode: 'Auto', activation: { ...activation, autoVisit: 'cold' } };
  assert.equal(probeWarm(auto).length, 1);
  const warmActivation = { dotnetMajor: 10, runtime: 'WebAssembly', autoVisit: 'warm' };
  assert.equal(probeWarm({ ...auto, warmActivation }).length, 0);
  assert.equal(probeWarm({ ...auto, warmActivation: { ...warmActivation, autoVisit: 'cold' } }).length, 1);
  assert.equal(probeWarm({ ...auto, mode: 'WebAssembly', warmActivation }).length, 1);
});

test('qualification digests require exactly the new NuGet IDs, with no legacy or extra keys', () => {
  const pair = { 'AWCUI.Blazor': 'a'.repeat(64), 'AWCUI.Blazor.Ssr': 'b'.repeat(64) };
  assert.equal(validateResult({ results: [], packageDigests: pair }), true, JSON.stringify(validateResult.errors));
  for (const packageDigests of [
    { 'Awc.Blazor': pair['AWCUI.Blazor'], 'Awc.Blazor.Ssr': pair['AWCUI.Blazor.Ssr'] },
    { 'AWCUI.Blazor': pair['AWCUI.Blazor'], 'Awc.Blazor.Ssr': pair['AWCUI.Blazor.Ssr'] },
    { 'Awc.Blazor': pair['AWCUI.Blazor'], 'AWCUI.Blazor.Ssr': pair['AWCUI.Blazor.Ssr'] },
    { ...pair, 'Awc.Blazor': pair['AWCUI.Blazor'] },
    { ...pair, Other: 'c'.repeat(64) },
    { ...pair, 'AWCUI.Blazor': 'invalid digest' },
  ]) {
    assert.equal(validateResult({ results: [], packageDigests }), false, JSON.stringify(packageDigests));
    assert.ok(validateResult.errors.every(error => error.instancePath.startsWith('/packageDigests')));
  }
});

test('release evidence needs matching packages and dated physical accessibility checks', async () => {
  const { verifyReleaseEvidence } = await import('../qualification-report.mjs');
  const packageDigests = { 'AWCUI.Blazor': 'a'.repeat(64), 'AWCUI.Blazor.Ssr': 'b'.repeat(64) };
  const manualChecks = ['nvda-firefox-windows', 'voiceover-safari-macos', 'voiceover-safari-ios', 'physical-android']
    .map(profile => ({
      profile, executedAt: '2026-11-26T10:00:00Z', outcome: 'passed',
      procedure: 'docs/blazor-prerelease-validation.md', zoom200Passed: true,
    }));
  const batch = { results: [], packageDigests, manualChecks };
  const now = new Date('2026-11-29T10:00:00Z');
  assert.equal(validateResult(batch), true, JSON.stringify(validateResult.errors));
  const fromRun = run => ({
    packageDigests,
    results: [{
      rowKey: 'row-1', test: 'browser.spec.mjs#control', outcome: 'passed',
      source: 'CI', executedAt: '2026-11-26T10:00:00Z', run,
    }],
  });
  const browser = fromRun('https://example.test/org/repo/actions/runs/27/attempts/1');
  const mismatchedConsumer = fromRun('https://example.test/org/repo/actions/runs/27/attempts/2');
  assert.equal(validateResult(browser), true, JSON.stringify(validateResult.errors));
  assert.deepEqual(verifyReleaseEvidence([batch, browser, browser], packageDigests, now), []);
  assert.match(verifyReleaseEvidence([batch, browser, mismatchedConsumer], packageDigests, now)[0], /same CI run attempt/);
  for (const unsupported of [
    [fromRun('https://example.test/org/repo/actions/runs/27')],
    [fromRun('https://example.test/org/repo/actions/runs/27/attempts/0')],
    [fromRun(browser.results[0].run + '?attempt=1')],
    [browser, { packageDigests, results: [manual()] }],
    [],
  ]) {
    assert.match(verifyReleaseEvidence([batch, ...unsupported], packageDigests, now)[0] ?? '', /same CI run attempt/);
  }
  assert.match(verifyReleaseEvidence([browser, { ...batch, packageDigests: undefined }], packageDigests, now)[0], /package pair/);
  assert.match(verifyReleaseEvidence([browser, batch], { ...packageDigests, 'AWCUI.Blazor.Ssr': 'c'.repeat(64) }, now)[0], /package pair/);
  assert.equal(verifyReleaseEvidence([browser], packageDigests, now).length, 4);
  assert.match(verifyReleaseEvidence([browser, batch], packageDigests, new Date('2027-01-01T00:00:00Z'))[0], /expired/);
});

test('enhanced SSR evidence requires exact host identity and visible adopted frames', async () => {
  const { joinConsumerReports } = await import('../qualification-report.mjs');
  const test = 'browser-ssr-hook.mjs#enhanced-activation';
  const scoped = matrixOf(row({ tests: [test], serverRendering: 'SSR provider mode', navigation: 'Enhanced navigation' }));
  const frame = { controls: Array.from({ length: 4 }, () => ({ shadow: true, visible: true, inert: false })) };
  const chromium = {
    status: 'passed', executedAt: '2026-11-26T10:00:00Z', url: 'http://127.0.0.1:5000/packed-field',
    mode: 'Server', runtime: 'Server', dotnetMajor: 10, prerendering: 'on',
    enhanced: {
      stayedInDocument: true, runtime: 'Server', frames: [frame],
      identity: ['awc-button', 'awc-checkbox', 'awc-select', 'awc-text-field'].map(tag => ({ tag, captured: true, same: true })),
    },
  };
  const probe = evidence => joinConsumerReports(scoped, [], undefined, new Map([[test, [{ chromium: evidence }]]])).errors;
  assert.equal(probe(chromium).length, 0);
  const net11 = matrixOf(row({ ...scoped.rows[0], targetFramework: 'net11.0', runtime: '.NET 11' }));
  const probeNet11 = phase => joinConsumerReports(net11, [], undefined, new Map([[test, [{ chromium: phase }]]])).errors;
  assert.equal(probeNet11({ ...chromium, dotnetMajor: 11 }).length, 1);
  assert.equal(probeNet11({ ...chromium, dotnetMajor: 11, targetFramework: 'net11.0' }).length, 0);
  assert.equal(probe({ ...chromium, enhanced: { ...chromium.enhanced, frames: [] } }).length, 1);
  const { identity } = chromium.enhanced;
  for (const invalid of [undefined, identity.slice(1), [identity[0], ...identity.slice(0, 3)],
    [{ ...identity[0], captured: false }, ...identity.slice(1)],
    [{ ...identity[0], same: false }, ...identity.slice(1)]]) {
    assert.equal(probe({ ...chromium, enhanced: { ...chromium.enhanced, identity: invalid } }).length, 1);
  }
  frame.controls[0].visible = false;
  assert.equal(probe(chromium).length, 1);
  frame.controls[0].visible = true;
  frame.controls[1].inert = true;
  assert.equal(probe(chromium).length, 1);
});

test('strict Browser-only CSP evidence needs the exact Auto visit and all four constructable styles', async () => {
  const { joinConsumerReports } = await import('../qualification-report.mjs');
  const test = 'browser-hook.mjs#csp-form';
  const scope = matrixOf(row({ tests: [test], renderMode: 'Interactive Auto', autoVisit: 'warm', csp: 'declared CSP' }));
  const styles = Object.fromEntries(['awc-button', 'awc-checkbox', 'awc-select', 'awc-text-field']
    .map(tag => [tag, { constructable: 1, inline: 0 }]));
  const phase = { name: 'csp-warm-form', runtime: 'WebAssembly', dotnetMajor: 10, status: 'passed',
    executedAt: '2026-11-26T10:00:00Z', csp: { violations: [], controlStyles: styles } };
  const report = { url: 'http://127.0.0.1:1001/packed-field', mode: 'Auto', interactivity: 'per-page',
    engine: 'chromium', status: 'passed', csp: true, phases: [phase] };
  assert.deepEqual(joinConsumerReports(scope, [report]).errors, []);

  for (const invalid of [
    { ...report, csp: false },
    { ...report, phases: [{ ...phase, name: 'csp-cold-form' }] },
    { ...report, phases: [{ ...phase, csp: { ...phase.csp, violations: [{ directive: 'style-src' }] } }] },
    { ...report, phases: [{ ...phase, csp: { ...phase.csp, controlStyles: { ...styles, 'awc-select': { constructable: 0, inline: 0 } } } }] },
  ]) assert.match(joinConsumerReports(scope, [invalid]).errors[0], /needs one passing/);

  const enhancedScope = matrixOf(row({ ...scope.rows[0], navigation: 'Enhanced navigation',
    tests: ['browser-hook.mjs#csp-enhanced-form'] }));
  const enhanced = { ...phase, name: 'csp-enhanced-form', stayedInDocument: true, returnedInDocument: true };
  assert.deepEqual(joinConsumerReports(enhancedScope, [{ ...report, phases: [enhanced] }]).errors, []);
  assert.match(joinConsumerReports(enhancedScope, [{ ...report, phases: [{ ...enhanced, returnedInDocument: false }] }]).errors[0],
    /needs one passing/);
});

test('each provider needs its independently enforced CSP profile at release', async () => {
  const { missingReleaseScope } = await import('../qualification-report.mjs');
  assert.deepEqual(missingReleaseScope(matrix), []);
  for (const provider of ['Browser-only mode', 'SSR provider mode']) {
    const remaining = matrix.rows.filter(row => !(row.serverRendering === provider && row.csp));
    const errors = missingReleaseScope(matrixOf(...remaining));
    assert.ok(errors.some(error => error.includes(provider) && error.includes('declared CSP coverage')), provider);
  }
});

test('culture evidence requires a localized amount and a verified reset', async () => {
  const { joinConsumerReports } = await import('../qualification-report.mjs');
  const scope = matrixOf(row({ culture: 'ar-SA', renderMode: 'Interactive WebAssembly', tests: ['browser-hook.mjs#culture'] }));
  const report = {
    mode: 'WebAssembly', engine: 'chromium', interactivity: 'per-page', culture: 'ar-SA', status: 'passed',
    url: 'http://127.0.0.1:5000/packed-field',
  };
  const evidence = {
    name: 'culture', runtime: 'WebAssembly', dotnetMajor: 10, status: 'passed', executedAt: '2026-11-26T10:00:00Z',
    amount: '2.75', localizedAmount: '2٫75', localizedReset: '1٫5',
  };
  const probe = phase => joinConsumerReports(scope, [{ ...report, phases: [phase] }]).errors;
  assert.deepEqual(probe(evidence), []);
  assert.equal(probe({ ...evidence, localizedAmount: '2.75' }).length, 1);
  assert.equal(probe({ ...evidence, localizedReset: undefined }).length, 1);
});

test('SSR navigation verification distinguishes a persistent .NET 10 root from a fresh document', async () => {
  const { joinConsumerReports } = await import('../qualification-report.mjs');
  const enhanced = 'browser-ssr-hook.mjs#enhanced-activation';
  const full = 'browser-ssr-hook.mjs#full-navigation';
  const wasm = { renderMode: 'Interactive WebAssembly', serverRendering: 'SSR provider mode' };
  const scope = matrixOf(row({ ...wasm, tests: [enhanced], navigation: 'Enhanced navigation', navigationTopology: 'persistent-root' }),
    row({ ...wasm, key: 'wasm.full', tests: [full] }));
  const frame = { controls: Array.from({ length: 4 }, () => ({ shadow: true, visible: true, inert: false })) };
  const tags = ['awc-button', 'awc-checkbox', 'awc-select', 'awc-text-field'];
  const common = {
    status: 'passed', executedAt: '2026-11-26T10:00:00Z', url: 'http://127.0.0.1:5000/packed-field',
    mode: 'WebAssembly', runtime: 'WebAssembly', dotnetMajor: 10, prerendering: 'on',
  };
  const sameDocument = { ...common, navigationTopology: 'persistent-root', enhanced: {
    retainedRendererRoot: true, stayedInDocument: true, runtime: 'WebAssembly', frames: [frame],
    identity: tags.map(tag => ({ tag, captured: true, same: true })),
  } };
  const acrossDocuments = { ...common, navigationTopology: 'stock', fullNavigation: [tags, [...tags, 'awc-checkbox']]
    .map(names => ({ newDocument: true, runtime: 'WebAssembly',
      retained: names.map(tag => ({ tag, same: true, shadowRetained: true })) })) };
  const verify = (same, across) => joinConsumerReports(scope, [], undefined,
    new Map([[enhanced, [{ chromium: same }]], [full, [{ chromium: across }]]])).errors;
  assert.deepEqual(verify(sameDocument, acrossDocuments), []);
  assert.equal(verify({ ...sameDocument, navigationTopology: 'stock' }, acrossDocuments).length, 1);
  assert.equal(verify({ ...sameDocument, enhanced: { ...sameDocument.enhanced, retainedRendererRoot: false } }, acrossDocuments).length, 1);
  assert.equal(verify(sameDocument, { ...acrossDocuments, fullNavigation: acrossDocuments.fullNavigation.slice(0, 1) }).length, 1);
  const [first, second] = acrossDocuments.fullNavigation;
  assert.equal(verify(sameDocument, { ...acrossDocuments, fullNavigation: [first, { ...second, newDocument: false }] }).length, 1);
  assert.equal(validateMatrix(matrixOf(row({ navigationTopology: 'persistent-root' }))), false);
});


function qualificationCliFixture(t, command = 'browser') {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'awc-local-qualification-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'qualification', 'consumer']) mkdirSync(join(root, dir));
  for (const name of ['qualification-report.mjs', 'check-browser-results.mjs']) {
    copyFileSync(new URL('../' + name, import.meta.url), join(root, 'scripts', name));
  }
  for (const name of ['qualification-matrix.schema.json', 'qualification-result.schema.json']) {
    copyFileSync(new URL('../../qualification/' + name, import.meta.url), join(root, 'qualification', name));
  }
  symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'), 'dir');
  const input = join(root, 'browser.json');
  const ssr = join(root, 'ssr.json');
  const output = join(root, 'output.json');
  const report = (file, title) => ({ suites: [{ title: file, file, specs: [{
    title, tags: ['@chromium'], tests: [{ projectName: 'chromium', status: 'expected',
      results: [{ status: 'passed', startTime: '2026-11-26T10:00:00Z' }] }],
  }] }] });
  writeFileSync(input, JSON.stringify(report('laboratory.spec.mjs', 'Server')));
  writeFileSync(ssr, JSON.stringify(report('ownership.spec.mjs', 'SSR ownership')));
  const tests = command === 'browser'
    ? ['laboratory.spec.mjs#Server', 'ownership.spec.mjs#SSR ownership'] : ['browser-hook.mjs#packed-form'];
  writeFileSync(join(root, 'qualification-matrix.json'), JSON.stringify(matrixOf(row({ tests }))));
  writeFileSync(join(root, 'consumer', 'browser-result.json'), JSON.stringify({
    mode: 'Server', engine: 'chromium', interactivity: 'per-page', status: 'passed',
    url: 'http://127.0.0.1:5000/packed-field', phases: [{ name: 'packed-form', status: 'passed',
      runtime: 'Server', dotnetMajor: 10, executedAt: '2026-11-26T10:00:00Z' }],
  }));
  writeFileSync(output, 'previous qualification artifact');
  const invoke = (destination = output, environment = {}) => {
    const env = { ...process.env };
    for (const name of ['GITHUB_ACTIONS', 'GITHUB_SERVER_URL', 'GITHUB_REPOSITORY', 'GITHUB_RUN_ID',
      'GITHUB_RUN_ATTEMPT', 'AWC_BLAZOR_QUALIFICATION_PACKAGES', 'AWC_BLAZOR_PUBLISHED_DIR']) delete env[name];
    Object.assign(env, environment);
    return spawnSync(process.execPath, [join(root, 'scripts/qualification-report.mjs'), command,
      command === 'browser' ? input : join(root, 'consumer'), destination, ...(command === 'browser' ? [ssr] : [])],
    { env, encoding: 'utf8' });
  };
  return { root, input, ssr, output, invoke };
}

for (const command of ['browser', 'consumer']) {
  test(`local ${command} CLI writes fresh local-only evidence and archives the old output`, t => {
    const fixture = qualificationCliFixture(t, command);
    const before = Date.now();
    const run = fixture.invoke();
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /Local-only qualification passed/);
    assert.match(run.stdout, /not CI release evidence/);
    const artifact = JSON.parse(readFileSync(fixture.output, 'utf8'));
    assert.equal(artifact.kind, 'awc-local-qualification/v1');
    assert.equal(artifact.source, 'local-only');
    assert.equal(artifact.status, 'passed');
    assert.equal(artifact.profile, command);
    assert.ok(new Date(artifact.checkedAt).valueOf() >= before);
    assert.ok(new Date(artifact.checkedAt).valueOf() <= Date.now());
    assert.deepEqual(artifact.errors, []);
    assert.equal(Object.hasOwn(artifact, 'run'), false);
    assert.equal(validateResult(artifact), false, 'local output must not validate as CI release results');
    assert.equal(artifact.inputs.length, command === 'browser' ? 3 : 2);
    for (const input of artifact.inputs) {
      assert.equal(input.sha256, createHash('sha256').update(readFileSync(input.path)).digest('hex'));
    }
    const history = readdirSync(fixture.root).filter(name => name.startsWith('qualification-history-'));
    assert.equal(history.length, 1);
    assert.equal(readFileSync(join(fixture.root, history[0], 'output.json'), 'utf8'), 'previous qualification artifact');
  });
}

for (const failure of ['browser-global-error', 'ssr-global-error', 'failed-non-matrix', 'skipped-non-matrix', 'malformed-input', 'missing-input']) {
  test(`standalone browser CLI fails for ${failure} and replaces stale output with a local failure record`, t => {
    const fixture = qualificationCliFixture(t);
    if (failure === 'malformed-input') writeFileSync(fixture.input, '{');
    else if (failure === 'missing-input') rmSync(fixture.input);
    else {
      const path = failure === 'ssr-global-error' ? fixture.ssr : fixture.input;
      const report = JSON.parse(readFileSync(path, 'utf8'));
      if (failure.endsWith('global-error')) report.errors = [{ message: 'global teardown sentinel' }];
      else report.suites[0].specs.push({ title: 'non-matrix catalog', tags: ['@chromium'], tests: [{
        projectName: 'chromium', status: failure === 'failed-non-matrix' ? 'unexpected' : 'skipped',
        results: [{ status: failure === 'failed-non-matrix' ? 'failed' : 'skipped' }],
      }] });
      writeFileSync(path, JSON.stringify(report));
    }
    const run = fixture.invoke();
    assert.equal(run.status, 1, run.stdout);
    assert.doesNotMatch(run.stdout, /qualification passed/);
    const artifact = JSON.parse(readFileSync(fixture.output, 'utf8'));
    assert.equal(artifact.source, 'local-only');
    assert.equal(artifact.status, 'failed');
    assert.ok(artifact.errors.length > 0);
    if (failure.endsWith('global-error')) assert.match(artifact.errors.join('\n'), /global teardown sentinel/);
    if (failure.endsWith('non-matrix')) assert.match(artifact.errors.join('\n'), /non-matrix catalog.*did not pass/);
    assert.equal(validateResult(artifact), false);
    const history = readdirSync(fixture.root).find(name => name.startsWith('qualification-history-'));
    assert.equal(readFileSync(join(fixture.root, history, 'output.json'), 'utf8'), 'previous qualification artifact');
  });
}

test('exported collection and direct joins reject errors outside matrix references', async () => {
  const { collectBrowserReports, joinBrowserReport } = await import('../qualification-report.mjs');
  const scope = matrixOf(row({ tests: ['laboratory.spec.mjs#Server'] }));
  const passing = { suites: [{ file: 'laboratory.spec.mjs', specs: [{ title: 'Server', tags: ['@chromium'],
    tests: [{ projectName: 'chromium', status: 'expected', results: [{ status: 'passed', startTime: '2026-11-26T10:00:00Z' }] }],
  }] }] };
  for (const failed of [
    { ...passing, errors: [{ message: 'global teardown sentinel' }] },
    { suites: [...passing.suites, { file: 'catalog.spec.mjs', specs: [{ title: 'catalog', tags: ['@firefox'],
      tests: [{ projectName: 'firefox', status: 'unexpected', results: [{ status: 'failed' }] }],
    }] }] },
  ]) {
    assert.ok(collectBrowserReports(scope, [failed]).errors.length > 0);
    assert.ok(joinBrowserReport(scope, failed).errors.length > 0);
  }
  assert.match(collectBrowserReports(scope, [passing, { suites: [] }]).errors.join('\n'), /report 2.*no scenarios/);
});


for (const command of ['browser', 'consumer']) {
  for (const alias of ['same-path', 'symlink', 'hardlink', 'parent-symlink']) {
    test(`${command} output rejects ${alias} input aliases before modifying raw evidence`, t => {
      const fixture = qualificationCliFixture(t, command);
      const raw = command === 'browser' ? fixture.input : join(fixture.root, 'consumer/browser-result.json');
      const bytes = readFileSync(raw);
      let output = raw;
      if (alias === 'symlink' || alias === 'hardlink') {
        output = join(fixture.root, 'alias.json');
        if (alias === 'symlink') symlinkSync(raw, output);
        else linkSync(raw, output);
      } else if (alias === 'parent-symlink') {
        const parent = join(fixture.root, 'alias-directory');
        symlinkSync(command === 'browser' ? fixture.root : join(fixture.root, 'consumer'), parent, 'dir');
        output = join(parent, command === 'browser' ? 'browser.json' : 'browser-result.json');
      }
      const run = fixture.invoke(output);
      assert.equal(run.status, 1, run.stdout);
      assert.match(run.stderr, /output must not replace an input report/i);
      assert.deepEqual(readFileSync(raw), bytes);
      assert.deepEqual(readFileSync(output), bytes);
      assert.equal(readdirSync(fixture.root, { recursive: true }).some(name => name.includes('qualification-history-')), false);
    });
  }
}

for (const name of ['browser-result.json', 'browser-csp-result.json', 'ssr-browser.json',
  'ssr-browser-cold.json', 'ssr-browser-warm.json', 'ssr-csp-relaxed-styles.json']) {
  test(`consumer output protects the discovered ${name} raw input`, t => {
    const fixture = qualificationCliFixture(t, 'consumer');
    const initial = join(fixture.root, 'consumer/browser-result.json');
    const raw = join(fixture.root, 'consumer', name);
    if (initial !== raw) renameSync(initial, raw);
    const bytes = readFileSync(raw);
    const run = fixture.invoke(raw);
    assert.equal(run.status, 1, run.stdout);
    assert.match(run.stderr, /output must not replace an input report/i);
    assert.deepEqual(readFileSync(raw), bytes);
    assert.equal(readdirSync(join(fixture.root, 'consumer')).some(name => name.startsWith('qualification-history-')), false);
  });
}

for (const command of ['browser', 'consumer']) {
  test(`${command} output rejects directories before archival`, t => {
    const fixture = qualificationCliFixture(t, command);
    const directory = join(fixture.root, 'consumer');
    const bytes = readFileSync(join(directory, 'browser-result.json'));
    const run = fixture.invoke(directory);
    assert.equal(run.status, 1, run.stdout);
    assert.match(run.stderr, /output must be a file, not a directory/i);
    assert.deepEqual(readFileSync(join(directory, 'browser-result.json')), bytes);
    assert.equal(readdirSync(fixture.root).some(name => name.startsWith('qualification-history-')), false);
  });
}

test('consumer history-only raw evidence cannot qualify, including nested archives', t => {
  const fixture = qualificationCliFixture(t, 'consumer');
  const history = join(fixture.root, 'consumer/profile/qualification-history-old/nested');
  mkdirSync(history, { recursive: true });
  const archived = join(history, 'browser-result.json');
  renameSync(join(fixture.root, 'consumer/browser-result.json'), archived);
  const bytes = readFileSync(archived);
  const run = fixture.invoke(join(fixture.root, 'consumer/qualification-results.json'));
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /needs one passing/);
  assert.deepEqual(readFileSync(archived), bytes);
});

test('a distinct consumer output inside a profile remains supported across repeated collections', t => {
  const fixture = qualificationCliFixture(t, 'consumer');
  const profile = join(fixture.root, 'consumer/profile');
  mkdirSync(profile);
  const raw = join(profile, 'browser-result.json');
  renameSync(join(fixture.root, 'consumer/browser-result.json'), raw);
  const bytes = readFileSync(raw);
  const output = join(profile, 'qualification-results.json');
  writeFileSync(output, 'prior distinct output');
  for (let attempt = 0; attempt < 2; attempt++) {
    const run = fixture.invoke(output);
    assert.equal(run.status, 0, run.stderr);
    const artifact = JSON.parse(readFileSync(output, 'utf8'));
    assert.equal(artifact.status, 'passed');
    assert.equal(artifact.source, 'local-only');
    assert.equal(artifact.inputs.length, 2);
    assert.equal(artifact.inputs[1].path, raw);
    assert.deepEqual(readFileSync(raw), bytes);
  }
  assert.equal(readdirSync(profile).filter(name => name.startsWith('qualification-history-')).length, 2);
});

test('hosted consumer collection also rejects output aliases before touching input', t => {
  const fixture = qualificationCliFixture(t, 'consumer');
  const raw = join(fixture.root, 'consumer/browser-result.json');
  const bytes = readFileSync(raw);
  const run = fixture.invoke(raw, { GITHUB_ACTIONS: 'true', GITHUB_SERVER_URL: 'https://github.com',
    GITHUB_REPOSITORY: 'awc-ui/core', GITHUB_RUN_ID: '27', GITHUB_RUN_ATTEMPT: '1' });
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /output must not replace an input report/i);
  assert.deepEqual(readFileSync(raw), bytes);
});


for (const failure of ['missing-directory', 'dangling-report', 'unreadable-report']) {
  test(`consumer ${failure} replaces a previous local pass with a fresh failure and retains history`, t => {
    const fixture = qualificationCliFixture(t, 'consumer');
    const first = fixture.invoke();
    assert.equal(first.status, 0, first.stderr);
    const previous = readFileSync(fixture.output);
    assert.equal(JSON.parse(previous).status, 'passed');
    const directory = join(fixture.root, 'consumer');
    const raw = join(directory, 'browser-result.json');
    if (failure === 'missing-directory') rmSync(directory, { recursive: true });
    else if (failure === 'dangling-report') {
      rmSync(raw);
      symlinkSync(join(fixture.root, 'missing-report.json'), raw);
    } else {
      chmodSync(raw, 0);
      t.after(() => { if (existsSync(raw)) chmodSync(raw, 0o600); });
    }
    const started = Date.now();
    const run = fixture.invoke();
    assert.equal(run.status, 1, run.stdout);
    const current = JSON.parse(readFileSync(fixture.output));
    assert.equal(current.source, 'local-only');
    assert.equal(current.status, 'failed');
    assert.ok(new Date(current.checkedAt).valueOf() >= started);
    assert.match(current.errors.join('\n'), failure === 'unreadable-report' ? /EACCES/ : /ENOENT/);
    assert.equal(validateResult(current), false);
    assert.notDeepEqual(readFileSync(fixture.output), previous);
    const histories = readdirSync(fixture.root).filter(name => name.startsWith('qualification-history-'));
    assert.ok(histories.some(name => readFileSync(join(fixture.root, name, 'output.json')).equals(previous)));
  });
}

test('discovery cannot hide an output alias encountered after a dangling raw report', t => {
  const fixture = qualificationCliFixture(t, 'consumer');
  const raw = join(fixture.root, 'consumer/browser-result.json');
  const bytes = readFileSync(raw);
  symlinkSync(join(fixture.root, 'absent'), join(fixture.root, 'consumer/browser-csp-result.json'));
  const output = join(fixture.root, 'linked-output.json');
  linkSync(raw, output);
  const run = fixture.invoke(output);
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /output must not replace an input report/i);
  assert.deepEqual(readFileSync(raw), bytes);
  assert.deepEqual(readFileSync(output), bytes);
  assert.equal(readdirSync(fixture.root).some(name => name.startsWith('qualification-history-')), false);
});

test('inaccessible discovery preserves the requested output and writes an explicit safe failure artifact', t => {
  const fixture = qualificationCliFixture(t, 'consumer');
  assert.equal(fixture.invoke().status, 0);
  const previous = readFileSync(fixture.output);
  const directory = join(fixture.root, 'consumer');
  chmodSync(directory, 0);
  let run;
  try { run = fixture.invoke(); }
  finally { chmodSync(directory, 0o700); }
  assert.equal(run.status, 1, run.stdout);
  assert.deepEqual(readFileSync(fixture.output), previous);
  assert.match(run.stderr, /Requested output was not changed.*safety/i);
  const match = run.stderr.match(/Fresh local-only failure artifact: (.+)/);
  assert.ok(match, run.stderr);
  const artifact = JSON.parse(readFileSync(match[1], 'utf8'));
  assert.equal(artifact.source, 'local-only');
  assert.equal(artifact.status, 'failed');
  assert.match(artifact.errors.join('\n'), /EACCES/);
  rmSync(join(match[1], '..'), { recursive: true });
});

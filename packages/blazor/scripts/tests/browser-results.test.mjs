import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkReport } from '../check-browser-results.mjs';

// A minimal Playwright JSON report: one scenario declared on the given engines.
const report = (tags, runs) => ({
  suites: [{ file: 'laboratory.spec.mjs', specs: [], suites: [{ title: 'server: scenario', specs: [{
    title: 'runs', tags,
    tests: runs.map(([projectName, status, result]) => ({ projectName, status, results: [{ status: result }] })),
  }] }] }],
});
const pass = (engine) => [engine, 'expected', 'passed'];
const all = ['chromium', 'firefox', 'webkit'];

test('every declared pair passing is accepted and counted', () => {
  const { errors, pairs, specs } = checkReport(report(all, all.map(pass)));
  assert.deepEqual(errors, []);
  assert.equal(pairs, 3);
  assert.equal(specs, 1);
});

test('a declared pair that was skipped fails and names the scenario and engine', () => {
  const { errors } = checkReport(report(all, [pass('chromium'), pass('firefox'), ['webkit', 'skipped', 'skipped']]));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /server: scenario > runs/);
  assert.match(errors[0], /webkit did not pass \(skipped/);
});

test('a skipped-everywhere report, a missing run, a failure, and an empty report fail', () => {
  assert.equal(checkReport(report(all, all.map(engine => [engine, 'skipped', 'skipped']))).errors.length, 3);
  assert.match(checkReport(report(all, [pass('chromium')])).errors.join('\n'), /no firefox run/);
  assert.match(checkReport(report(['chromium'], [['chromium', 'unexpected', 'failed']])).errors[0], /did not pass/);
  assert.match(checkReport({ suites: [] }).errors[0], /no scenarios/);
  assert.match(checkReport({ ...report(all, all.map(pass)), errors: [{ message: 'boom' }] }).errors[0], /boom/);
});

test('an engine omitted from the tags is not required, and a scenario with no tags fails', () => {
  assert.deepEqual(checkReport(report(['chromium'], [pass('chromium'), ['webkit', 'skipped', 'skipped']])).errors, []);
  assert.match(checkReport(report([], [])).errors[0], /declares no engine tag/);
});

// Shape of the real Playwright 1.62.1 report, without timings or attachments:
// each project has its own spec id; all scenarios originate in one helper.
function splitReport() {
  return {
    suites: [{
      title: 'laboratory.spec.mjs', file: 'laboratory.spec.mjs', line: 0, column: 0, specs: [],
      suites: [{
        title: 'server: SSR adoption', file: 'scenario.mjs', line: 57, column: 3,
        specs: all.map(projectName => ({
          title: 'runs', ok: true, tags: [...all], id: `1028a59b10f014237679-${projectName}`,
          file: 'scenario.mjs', line: 58, column: 5,
          tests: [{ projectId: projectName, projectName, expectedStatus: 'passed', status: 'expected',
            results: [{ status: 'passed', retry: 0, errors: [] }] }],
        })),
      }],
    }],
  };
}
const splitSpecs = r => r.suites[0].suites[0].specs;

test('project-specific spec ids are grouped and counted once per scenario', () => {
  const r = splitReport();
  assert.deepEqual(checkReport(r), { errors: [], specs: 1, pairs: 3 });
  const other = structuredClone(r.suites[0].suites[0]);
  other.title = 'wasm: SSR adoption';
  r.suites[0].suites.push(other);
  assert.deepEqual(checkReport(r), { errors: [], specs: 2, pairs: 6 });
});

test('split reports fail for missing, skipped, failed, flaky, or unexecuted pairs', () => {
  const missing = splitReport();
  splitSpecs(missing).pop();
  assert.match(checkReport(missing).errors.join('\n'), /no webkit run/);
  for (const [status, results] of [
    ['skipped', [{ status: 'skipped' }]],
    ['unexpected', [{ status: 'failed' }]],
    ['flaky', [{ status: 'failed' }, { status: 'passed' }]],
    ['expected', []],
    ['expected', [{ status: 'passed' }, { status: 'failed' }]],
  ]) {
    const r = splitReport();
    Object.assign(splitSpecs(r)[2].tests[0], { status, results });
    const { errors } = checkReport(r);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /webkit did not pass/);
  }
});

test('split engine declarations must agree, regardless of order or @ prefix', () => {
  const r = splitReport();
  splitSpecs(r)[1].tags = ['@webkit', '@firefox', '@chromium', '@chromium'];
  assert.deepEqual(checkReport(r), { errors: [], specs: 1, pairs: 3 });
  splitSpecs(r)[1].tags = ['chromium'];
  assert.match(checkReport(r).errors.join('\n'), /conflicting engine tag declarations/);
  splitSpecs(r)[1].tags = [];
  assert.match(checkReport(r).errors.join('\n'), /declares no engine tag/);
  assert.match(checkReport(r).errors.join('\n'), /conflicting engine tag declarations/);
});

test('duplicate project runs fail within a spec and across split specs', () => {
  const combined = report(all, [...all.map(pass), pass('chromium')]);
  assert.match(checkReport(combined).errors.join('\n'), /duplicate chromium runs/);
  for (const status of ['expected', 'unexpected']) {
    const r = splitReport();
    const duplicate = structuredClone(splitSpecs(r)[0]);
    duplicate.id = 'different-id';
    duplicate.tests[0].status = status;
    splitSpecs(r).push(duplicate);
    assert.match(checkReport(r).errors.join('\n'), /duplicate chromium runs/);
  }
});

test('unrelated files, locations, and full title paths cannot fill missing pairs', () => {
  for (const change of [
    r => { r.suites[0].file = 'other.spec.mjs'; },
    r => { splitSpecs(r).forEach(s => { s.file = 'other-helper.mjs'; }); },
    r => { splitSpecs(r).forEach(s => { s.line++; }); },
    r => { splitSpecs(r).forEach(s => { s.column++; }); },
    r => { r.suites[0].suites[0].title = 'wasm: SSR adoption'; },
    r => { splitSpecs(r).forEach(s => { s.title = 'other test'; }); },
    // These paths have identical display strings, but different title segments.
    r => {
      r.suites[0].suites[0].title = 'server: SSR adoption > runs';
      splitSpecs(r).forEach(s => { s.title = 'nested'; });
    },
  ]) {
    const left = splitReport();
    const right = splitReport();
    splitSpecs(left).forEach(s => { s.title = 'runs > nested'; });
    splitSpecs(right).forEach(s => { s.title = 'runs > nested'; });
    change(right);
    splitSpecs(left).pop();
    splitSpecs(right).splice(0, 2);
    const { errors, specs, pairs } = checkReport({ suites: [...left.suites, ...right.suites] });
    assert.equal(specs, 2);
    assert.equal(pairs, 6);
    assert.equal(errors.length, 3);
    assert.match(errors.join('\n'), /no webkit run/);
    assert.match(errors.join('\n'), /no chromium run/);
    assert.match(errors.join('\n'), /no firefox run/);
  }
});

test('only the local source harness can reuse a server', async t => {
  const names = ['CI', 'GITHUB_ACTIONS', 'AWC_BLAZOR_PUBLISHED_DIR', 'AWC_BLAZOR_BROWSER_PARTITION', 'AWC_BLAZOR_URL'];
  const original = new Map(names.map(name => [name, process.env[name]]));
  t.after(() => {
    for (const [name, value] of original) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  for (const name of names) delete process.env[name];
  const source = await import('../../playwright.config.mjs?local-source');
  assert.equal(source.default.webServer.reuseExistingServer, true);

  process.env.AWC_BLAZOR_PUBLISHED_DIR = 'packaged-lab';
  const packed = await import('../../playwright.config.mjs?local-package');
  assert.equal(packed.default.webServer.reuseExistingServer, false);

  delete process.env.AWC_BLAZOR_PUBLISHED_DIR;
  process.env.CI = 'true';
  process.env.AWC_BLAZOR_BROWSER_PARTITION = 'identity';
  const identity = (await import('../../playwright.config.mjs?identity-partition')).default;
  assert.equal(identity.workers, 1);
  assert.equal(identity.webServer.reuseExistingServer, false);
  assert.equal(identity.webServer.url, undefined);
  assert.match('      Now listening on: http://127.0.0.1:5189', identity.webServer.wait.stdout);
  assert.doesNotMatch('      Now listening on: http://127.0.0.1:51890', identity.webServer.wait.stdout);

  process.env.AWC_BLAZOR_BROWSER_PARTITION = 'regular';
  const regular = (await import('../../playwright.config.mjs?regular-partition')).default;
  assert.equal(regular.workers, 2);
  assert.equal(regular.testIgnore, identity.testMatch);
});

function runPartitionFixture(t, outcome, args = []) {
  const root = mkdtempSync(join(tmpdir(), 'awc-browser-partition-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scripts = join(root, 'scripts');
  const localPlaywright = join(root, 'node_modules', '@playwright', 'test');
  const results = join(root, 'test-results');
  for (const directory of [scripts, localPlaywright, results]) mkdirSync(directory, { recursive: true });
  const canonical = join(results, 'report.json');
  writeFileSync(canonical, 'previous report');
  for (const name of ['test-browser.mjs', 'check-browser-results.mjs']) {
    copyFileSync(new URL('../' + name, import.meta.url), join(scripts, name));
  }
  const calls = join(root, 'calls.jsonl');
  writeFileSync(join(localPlaywright, 'cli.js'), `
const { appendFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { dirname } = require('node:path');
const { AWC_BLAZOR_BROWSER_PARTITION: partition, PLAYWRIGHT_BLOB_OUTPUT_FILE: blob,
  PLAYWRIGHT_JSON_OUTPUT_FILE: json, AWC_PARTITION_FIXTURE_OUTCOME: outcome } = process.env;
appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ args: process.argv.slice(2), partition }) + '\\n');
const listing = process.argv.includes('--list');
if (!listing && process.argv[2] === 'test' && partition === 'identity' && outcome === 'missing') process.exit(1);
const run = !listing && process.argv[2] === 'test' && partition === 'identity' && outcome === 'mismatched' ? 'foreign' : 'candidate';
const spec = title => ({ title, tags: ['@chromium', '@firefox', '@webkit'], tests:
  ['chromium', 'firefox', 'webkit'].map(projectName => ({ projectName, status: 'expected',
    results: listing ? [] : [{ status: 'passed' }] })) });
const suite = (file, titles) => ({ title: file, file, specs: titles.map(spec) });
let suites = [suite('laboratory.spec.mjs', ['first', 'second']),
  suite('component-catalog.spec.mjs', ['catalog']), suite('identity.spec.mjs', ['identity'])];
if (!listing && process.argv[2] === 'test') {
  mkdirSync(dirname(blob), { recursive: true });
  writeFileSync(blob, 'placeholder');
  suites = suites.filter(suite => (suite.file === 'identity.spec.mjs') === (partition === 'identity'));
  if (partition === 'regular') {
    if (outcome === 'missing-file') suites.pop();
    if (outcome === 'missing-scenario') suites[0].specs.pop();
    if (outcome === 'missing-engine') {
      suites[0].specs[0].tags.pop();
      suites[0].specs[0].tests.pop();
    }
    if (outcome === 'wrong-partition') suites.push(suite('identity.spec.mjs', ['identity']));
  }
}
if (process.argv[2] === 'merge-reports' && outcome === 'truncated-merge') suites.pop();
const errors = (outcome === 'global-error' && partition === 'regular') ||
  (outcome === 'inventory-error' && listing) ? [{ message: 'fixture global error' }] : [];
writeFileSync(json, JSON.stringify({ config: { metadata: { awcQualification: { run } } }, suites, errors }));
`);
  const run = spawnSync(process.execPath, [join(scripts, 'test-browser.mjs'), ...args], {
    env: { ...process.env, AWC_PARTITION_FIXTURE_OUTCOME: outcome }, encoding: 'utf8',
  });
  const raw = readdirSync(results).find(name => name.startsWith('browser-reports-'));
  assert.ok(raw, run.stderr);
  assert.equal(readFileSync(join(results, raw, 'previous-report.json'), 'utf8'), 'previous report');
  return { run, canonical, reports: join(results, raw), calls: readFileSync(calls, 'utf8').trim().split('\n').map(line => JSON.parse(line)) };
}

test('publish a merged report only after both partitions pass with matching metadata', t => {
  const { run, canonical } = runPartitionFixture(t, 'passed');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(JSON.parse(readFileSync(canonical, 'utf8')).config.metadata.awcQualification.run, 'candidate');
});

for (const outcome of ['missing', 'mismatched']) {
  test(`withhold the canonical report when a partition is ${outcome}`, t => {
    const { run, canonical } = runPartitionFixture(t, outcome);
    assert.equal(run.status, 1, run.stderr);
    assert.equal(existsSync(canonical), false);
  });
}


test('an independent inventory rejects a wholly missing scenario or file and changed engine tags', () => {
  const inventory = splitReport();
  const extra = structuredClone(inventory.suites[0]);
  extra.file = 'component-catalog.spec.mjs';
  inventory.suites.push(extra);
  assert.match(checkReport(splitReport(), inventory).errors.join('\n'), /missing inventory scenario/);
  const missingScenario = structuredClone(inventory);
  missingScenario.suites[0].suites = [];
  assert.match(checkReport(missingScenario, inventory).errors.join('\n'), /missing inventory scenario/);
  const reduced = splitReport();
  splitSpecs(reduced).pop();
  splitSpecs(reduced).forEach(spec => { spec.tags = ['chromium', 'firefox']; });
  assert.deepEqual(checkReport(reduced).errors, []);
  assert.match(checkReport(reduced, splitReport()).errors.join('\n'), /changed its inventory engine declarations/);
});

test('unexecuted listing results and intentional engine omissions are supported by the inventory guard', () => {
  const actual = report(['@chromium'], [pass('chromium'), ['webkit', 'skipped', 'skipped']]);
  const inventory = structuredClone(actual);
  inventory.suites[0].suites[0].specs[0].tests.forEach(test => { test.results = []; });
  assert.deepEqual(checkReport(actual, inventory), { errors: [], specs: 1, pairs: 1 });
  inventory.suites[0].suites[0].specs[0].tests.shift();
  assert.match(checkReport(actual, inventory).errors.join('\n'), /inventory scenario.*exactly one chromium/);
});

for (const outcome of ['missing-file', 'missing-scenario', 'missing-engine', 'wrong-partition', 'truncated-merge', 'global-error', 'inventory-error']) {
  test(`full runner withholds canonical publication for ${outcome}`, t => {
    const { run, canonical, reports } = runPartitionFixture(t, outcome, ['--grep=catalog', '--workers=4']);
    assert.equal(run.status, 1, run.stderr);
    assert.equal(existsSync(canonical), false);
    assert.equal(existsSync(join(reports, 'inventory.json')), true);
  });
}

test('full runner discovers without selection filters and preserves worker arguments', t => {
  for (const args of [['--workers=4'], ['--workers', '3']]) {
    const { run, calls } = runPartitionFixture(t, 'passed', args);
    assert.equal(run.status, 0, run.stderr);
    const [listing, regular, identity] = calls;
    assert.deepEqual(listing.args, ['test', '--list', '--forbid-only', '--reporter=json']);
    assert.equal(listing.partition, undefined);
    assert.deepEqual(regular.args.slice(1, args.length + 1), args);
    assert.equal(identity.args.at(-1), '--workers=1');
  }
  const { calls } = runPartitionFixture(t, 'missing-file', ['--grep=catalog', '--project=chromium']);
  assert.deepEqual(calls[0].args, ['test', '--list', '--forbid-only', '--reporter=json']);
  assert.ok(calls[1].args.includes('--grep=catalog'));
});

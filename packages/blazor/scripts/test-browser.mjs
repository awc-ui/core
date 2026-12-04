import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { checkReport } from './check-browser-results.mjs';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const results = join(root, 'test-results');
const playwright = require.resolve('@playwright/test/cli');

async function identityOrigin() {
  // Playwright waits for the launched process to announce this listener.
  // A different process on the same port cannot satisfy that readiness check.
  const socket = createServer();
  await new Promise((resolve, reject) => {
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', resolve);
  });
  const { port } = socket.address();
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return `http://127.0.0.1:${port}`;
}

function run(args, env) {
  const result = spawnSync(process.execPath, [playwright, ...args], { cwd: root, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

mkdirSync(results, { recursive: true });
const reports = mkdtempSync(join(results, 'browser-reports-'));
const merge = join(reports, 'merge');
mkdirSync(merge);
const canonical = join(results, 'report.json');
if (existsSync(canonical)) renameSync(canonical, join(reports, 'previous-report.json'));
// Discover the entire suite independently of caller filters and partition config.
// A filtered execution may retain its raw artifacts, but cannot publish a full pass.
const inventoryFile = join(reports, 'inventory.json');
const inventoryEnv = { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: inventoryFile };
delete inventoryEnv.AWC_BLAZOR_BROWSER_PARTITION;
if (run(['test', '--list', '--forbid-only', '--reporter=json'], inventoryEnv) || !existsSync(inventoryFile)) {
  console.error(`Unfiltered browser inventory failed. Reports: ${reports}`);
  process.exit(1);
}
const inventory = JSON.parse(readFileSync(inventoryFile, 'utf8'));
function checkExecution(json, expected) {
  const report = JSON.parse(readFileSync(json, 'utf8'));
  const { errors } = checkReport(report, expected);
  for (const error of errors) console.error(error);
  return errors.length === 0;
}
let failed = false;
const partitionReports = [];
for (const partition of ['regular', 'identity']) {
  const blob = join(reports, partition, 'report.zip');
  const json = join(reports, partition + '-report.json');
  const env = {
    ...process.env,
    AWC_BLAZOR_BROWSER_PARTITION: partition,
    PLAYWRIGHT_BLOB_OUTPUT_FILE: blob,
    PLAYWRIGHT_JSON_OUTPUT_FILE: json,
  };
  const args = ['test', ...process.argv.slice(2), '--forbid-only', '--reporter=list,blob,json', '--output', join(reports, partition + '-traces')];
  if (partition === 'identity') {
    env.AWC_BLAZOR_URL = await identityOrigin();
    args.push('--workers=1');
  }
  if (run(args, env)) {
    failed = true;
  }
  if (existsSync(blob) && existsSync(json)) {
    const expected = { ...inventory, suites: (inventory.suites ?? []).filter(suite =>
      (basename(suite.file ?? '') === 'identity.spec.mjs') === (partition === 'identity')) };
    if (!checkExecution(json, expected)) failed = true;
    copyFileSync(blob, join(merge, partition + '.zip'));
    partitionReports.push(readQualification(json));
  }
}

function readQualification(json) {
  return JSON.parse(readFileSync(json, 'utf8')).config?.metadata?.awcQualification;
}

if (failed || partitionReports.length !== 2 || !isDeepStrictEqual(...partitionReports)) {
  console.error(`Browser partitions did not both pass with matching qualification metadata. Reports: ${reports}`);
  process.exitCode = 1;
} else {
  const reporters = process.env.CI || process.env.GITHUB_ACTIONS === 'true' ? 'json,html' : 'json';
  const merged = join(reports, 'merged.json');
  const mergeFailed = run(['merge-reports', '--reporter', reporters, merge], {
    ...process.env,
    PLAYWRIGHT_JSON_OUTPUT_FILE: merged,
  });
  if (mergeFailed || !existsSync(merged) || !isDeepStrictEqual(readQualification(merged), partitionReports[0]) ||
      !checkExecution(merged, inventory)) {
    console.error(`Merged browser report did not preserve the qualification metadata and complete inventory. Reports: ${reports}`);
    process.exitCode = 1;
  } else {
    renameSync(merged, canonical);
  }
}

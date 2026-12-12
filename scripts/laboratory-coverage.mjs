// Export measured runs after collecting tests, or validate the tracked summaries with --verify.
// node scripts/laboratory-coverage.mjs [offline-helper-dir] [--verify]
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function checkLaboratoryCoverage(report) {
  // The UI renders runs, not the inventory of test files. A file listing
  // alone must never pass the release check.
  for (const category of Object.values(report.categories || {})) {
    assert.ok(!category.runs?.some(run => run.state === 'running'), `Unfinished coverage run for ${report.tag}`);
  }
  for (const key of ['unit', 'component', 'e2e']) {
    const lines = report.categories?.[key]?.runs?.find(run => run.measurement?.lines)?.measurement.lines;
    assert.ok(lines && Number.isInteger(lines.total) && lines.total > 0 &&
      Number.isInteger(lines.covered) && lines.covered >= 0 && lines.covered <= lines.total &&
      Number.isFinite(lines.percent) && Math.abs(lines.percent - lines.covered * 100 / lines.total) < 0.011,
      `Missing or invalid measured ${key} coverage for ${report.tag}. Collect Core, Storybook and E2E coverage before exporting.`);
  }
  assert.ok(report.categories?.accessibility?.runs?.some(run => run.execution || run.axeAudit),
    `Missing accessibility results for ${report.tag}`);
}

// Runner notes can include diagnostic output and absolute filesystem paths.
// The public site only needs measurements, test outcomes and relative sources.
const localFields = new Set(['notes', 'command', 'commands', 'errors', 'stack', 'message']);
function publicSummary(report) {
  const clean = JSON.stringify(report, (key, value) => localFields.has(key) ? undefined : value);
  if (/\/Users\/|\/private\/tmp\/|\/home\/runner\/|BEGIN [A-Z ]*PRIVATE KEY|localhost:\d+|127\.0\.0\.1:/.test(clean)) {
    throw new Error(`Local data in ${report.tag}`);
  }
  return JSON.parse(clean);
}

export async function collectLaboratoryCoverage(root, source, tags, contracts, reuse = false) {
  const getComponentCoverage = reuse
    ? async (root, tag) => JSON.parse(await readFile(join(root, 'apps/docs/public/laboratory/data/coverage', tag + '.json'), 'utf8'))
    : (await import(pathToFileURL(join(source, 'coverage.mjs')))).getComponentCoverage;
  const reports = await Promise.all(contracts.map(async tag => publicSummary(await getComponentCoverage(root, tag))));
  // Validate the entire batch before replacing any existing summaries.
  for (const [i, report] of reports.entries()) {
    assert.equal(report.tag, contracts[i]);
    if (tags.includes(report.tag)) checkLaboratoryCoverage(report);
  }
  return reports;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = resolve(import.meta.dirname, '..');
  const source = resolve(process.argv.slice(2).find(arg => !arg.startsWith('--')) || join(root, 'scripts/laboratory'));
  const verify = process.argv.includes('--verify');
  const lab = join(root, 'apps/docs/public/laboratory');
  const json = async name => JSON.parse(await readFile(join(lab, name), 'utf8'));
  const { groups } = await json('data/navigation.json');
  const { modules } = await json('repo/packages/core/custom-elements.json');
  const tags = groups.flatMap(group => group.items.map(item => item.tag));
  const contracts = modules.flatMap(m => m.declarations || []).map(c => c.tagName).filter(Boolean);
  assert.equal(new Set(tags).size, 56);
  assert.ok(tags.every(tag => contracts.includes(tag)));
  const reports = await collectLaboratoryCoverage(root, source, tags, contracts, verify);
  if (!verify) for (const report of reports) {
    await writeFile(join(lab, 'data/coverage', report.tag + '.json'), JSON.stringify(report));
  }
  console.log(`${verify ? "Validated" : "Exported"} ${reports.length} summaries with measurements for all ${tags.length} components.`);
}

// Post-run check for `test:browser` (AD-19): a broken or inverted skip condition
// would skip every scenario and still exit 0, so this reads Playwright's JSON
// report and fails unless every declared (scenario, engine) pair executed and
// passed. A scenario's declared engines are its `@<engine>` tags. Run it after
// a full `playwright test`; a filtered run (`--project`) leaves pairs unexecuted
// and fails by design.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const engines = ['chromium', 'firefox', 'webkit'];

// Keep the owning test file: helper-defined tests can share a source location.
function specsOf(suite, path = [], owner = suite.file, file = suite.file) {
  const here = suite.title ? [...path, suite.title] : path;
  const source = suite.file ?? file;
  return [
    ...(suite.specs ?? []).map(spec => ({ ...spec, file: spec.file ?? source, owner, path: here })),
    ...(suite.suites ?? []).flatMap(child => specsOf(child, here, owner, source)),
  ];
}

export function browserSpecs(report) {
  return (report.suites ?? []).flatMap(suite => specsOf(suite));
}

function scenariosOf(report, errors) {
  for (const error of report.errors ?? []) errors.push(`report error: ${error.message ?? JSON.stringify(error)}`);
  const specs = browserSpecs(report);
  if (specs.length === 0) errors.push('the report contains no scenarios');
  const scenarios = new Map();
  for (const spec of specs) {
    const titlePath = [...spec.path, spec.title];
    // Playwright can emit one spec per project, with different spec ids.
    // Encode the path as an array so title separators cannot cause collisions.
    const key = JSON.stringify([spec.owner, spec.file, spec.line, spec.column, titlePath]);
    const name = titlePath.join(' > ');
    const tags = new Set((spec.tags ?? []).map(tag => tag.replace(/^@/, '')));
    const declared = engines.filter(engine => tags.has(engine));
    if (declared.length === 0) errors.push(`scenario "${name}" declares no engine tag`);
    let scenario = scenarios.get(key);
    if (!scenario) {
      scenario = { name, declared, tests: [] };
      scenarios.set(key, scenario);
    } else if (JSON.stringify(scenario.declared) !== JSON.stringify(declared)) {
      errors.push(`scenario "${name}" has conflicting engine tag declarations`);
    }
    scenario.tests.push(...(spec.tests ?? []));
  }
  return scenarios;
}

export function checkReport(report, inventory) {
  const errors = [];
  const scenarios = scenariosOf(report, errors);
  if (inventory) {
    const inventoryErrors = [];
    const expected = scenariosOf(inventory, inventoryErrors);
    errors.push(...inventoryErrors.map(error => `inventory: ${error}`));
    for (const [key, scenario] of expected) {
      for (const engine of scenario.declared) {
        if (scenario.tests.filter(test => test.projectName === engine).length !== 1) {
          errors.push(`inventory scenario "${scenario.name}" needs exactly one ${engine} entry`);
        }
      }
      const actual = scenarios.get(key);
      if (!actual) errors.push(`missing inventory scenario "${scenario.name}"`);
      else if (JSON.stringify(actual.declared) !== JSON.stringify(scenario.declared)) {
        errors.push(`scenario "${scenario.name}" changed its inventory engine declarations`);
      }
    }
    for (const [key, scenario] of scenarios) {
      if (!expected.has(key)) errors.push(`scenario "${scenario.name}" is absent from the inventory`);
    }
  }
  let pairs = 0;
  for (const { name, declared, tests } of scenarios.values()) {
    const byProject = new Map();
    for (const test of tests) {
      if (byProject.has(test.projectName)) {
        errors.push(`scenario "${name}" has duplicate ${test.projectName} runs`);
      } else byProject.set(test.projectName, test);
    }
    for (const engine of declared) {
      pairs++;
      const test = byProject.get(engine);
      const last = test?.results?.[test.results.length - 1];
      if (!test) errors.push(`scenario "${name}" has no ${engine} run`);
      else if (test.status !== 'expected' || last?.status !== 'passed') {
        errors.push(`scenario "${name}" on ${engine} did not pass (${test.status}${last ? `, ${last.status}` : ''})`);
      }
    }
  }
  return { errors, specs: scenarios.size, pairs };
}

function main(argv) {
  const file = resolve(argv[0] ?? 'test-results/report.json');
  if (!existsSync(file)) {
    console.error(`Browser results check failed: ${file} does not exist; the Playwright JSON reporter did not run.`);
    return 1;
  }
  const inventory = argv[1] && JSON.parse(readFileSync(resolve(argv[1]), 'utf8'));
  const { errors, specs, pairs } = checkReport(JSON.parse(readFileSync(file, 'utf8')), inventory);
  if (errors.length > 0) {
    console.error(`Browser results check failed (${errors.length}):`);
    for (const error of errors) console.error(`  - ${error}`);
    return 1;
  }
  console.log(`Browser results check passed: ${pairs} declared scenario/engine pairs across ${specs} scenarios executed and passed.`);
  return 0;
}

const isMain = process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) process.exitCode = main(process.argv.slice(2));

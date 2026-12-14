import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { browserSpecs, checkReport } from './check-browser-results.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const packageFile = path => new URL(`../${path}`, import.meta.url);
const consumerTestPrefix = 'browser-hook.mjs#';
const ssrTest = 'browser-ssr-hook.mjs#server-activation';
const ssrCspTest = 'browser-ssr-csp.mjs#relaxed-styles-activation';
const ssrEnhancedTest = 'browser-ssr-hook.mjs#enhanced-activation';
const ssrFullTest = 'browser-ssr-hook.mjs#full-navigation';
const ssrTests = new Set([ssrTest, ssrCspTest, ssrEnhancedTest, ssrFullTest]);
const browserCspPhases = new Set(['csp-form', 'csp-enhanced-form']);
const isConsumerTest = test => test.startsWith(consumerTestPrefix) || ssrTests.has(test);
const ajv = new Ajv2020({ allErrors: true, strict: true });
const validateMatrix = ajv.compile(read(packageFile('qualification/qualification-matrix.schema.json')));
const validateResults = ajv.compile(read(packageFile('qualification/qualification-result.schema.json')));

function checkSchema(value, validate, label) {
  if (!validate(value)) throw new Error(`${label} is invalid: ${ajv.errorsText(validate.errors)}`);
}

function retainedSsrHosts(identity) {
  return Array.isArray(identity) && identity.length === 4 &&
    ['awc-button', 'awc-checkbox', 'awc-select', 'awc-text-field'].every(tag =>
      identity.some(host => host?.tag === tag && host.captured === true && host.same === true));
}

function retainedAcrossFullNavigation(fullNavigation, renderers) {
  if (!Array.isArray(fullNavigation) || fullNavigation.length !== 2) return false;
  const tags = ['awc-button', 'awc-checkbox', 'awc-select', 'awc-text-field'];
  return fullNavigation.every((leg, visit) => leg?.newDocument === true && renderers.includes(leg.runtime) &&
    Array.isArray(leg.retained) && leg.retained.length === tags.length + visit &&
    leg.retained.every(host => host?.same === true && host.shadowRetained === true) &&
    tags.every(tag => leg.retained.filter(host => host.tag === tag).length === (tag === 'awc-checkbox' ? 1 + visit : 1)));
}

function localizedBinding(phase, culture) {
  const separator = culture === 'ar-SA' ? '٫' : ',';
  return phase.amount === '2.75' && phase.localizedAmount === `2${separator}75` &&
    phase.localizedReset === `1${separator}5`;
}

function scenarioKey(file, title, engine) {
  return JSON.stringify([file, title, engine]);
}

function resultKey(row, test) {
  return JSON.stringify([row, test]);
}

export function collectBrowserReports(matrix, reports, { run, packageDigests } = {}) {
  if (run) {
    const profiles = new Set(['browser', 'select-ssr']);
    for (const report of reports) {
      const provenance = report.config?.metadata?.awcQualification;
      if (provenance?.run !== run || !samePackageDigests(provenance.packageDigests, packageDigests) ||
          !profiles.delete(provenance.profile)) {
        throw new Error('Browser qualification provenance must match the candidate NuGet pair, CI run attempt and report profile.');
      }
    }
    if (profiles.size) {
      throw new Error(`Browser qualification provenance is missing a report for ${[...profiles].join(', ')}.`);
    }
  }
  const errors = reports.flatMap((report, index) =>
    checkReport(report).errors.map(error => `browser report ${index + 1}: ${error}`));
  if (errors.length) return { errors, results: [] };
  return joinBrowserReport(matrix, { suites: reports.flatMap(report => report.suites ?? []) }, run);
}

export function joinBrowserReport(matrix, report, ciRun) {
  checkSchema(matrix, validateMatrix, 'Qualification matrix');
  const byScenario = new Map();
  const errors = checkReport(report).errors;
  for (const spec of browserSpecs(report)) {
    const file = basename(spec.owner ?? spec.file);
    // The scenario helper names its inner test "runs"; direct tests carry their own scenario title.
    const title = spec.title === 'runs' && spec.path.length > 1 ? spec.path.at(-1) : spec.title;
    for (const test of spec.tests ?? []) {
      const key = scenarioKey(file, title, test.projectName);
      if (byScenario.has(key)) {
        errors.push(`Duplicate browser result for ${file}#${title} on ${test.projectName}.`);
      }

      byScenario.set(key, test);
    }
  }

  const results = [];
  for (const row of matrix.rows) {
    for (const reference of row.tests ?? []) {
      if (isConsumerTest(reference)) continue;
      const separator = reference.indexOf('#');
      if (separator < 1) {
        errors.push(`${row.key} has an invalid test reference ${reference}.`);
        continue;
      }

      const key = scenarioKey(reference.slice(0, separator), reference.slice(separator + 1), row.engine.toLowerCase());
      const test = byScenario.get(key);
      const last = test?.results?.at(-1);
      if (!last || !last.startTime) {
        errors.push(`${row.key} did not execute ${reference}.`);
        continue;
      }

      const outcome = last.status === 'skipped' ? 'skipped'
        : test.status === 'expected' && last.status === 'passed' ? 'passed'
        : 'failed';
      if (outcome !== 'passed') errors.push(`${row.key} ${outcome} ${reference}.`);
      if (ciRun) results.push({ rowKey: row.key, test: reference, outcome,
        source: 'CI', executedAt: last.startTime, run: ciRun });
    }
  }

  return { results, errors };
}

export function joinConsumerReports(matrix, reports, ciRun, ssrReports = new Map()) {
  checkSchema(matrix, validateMatrix, 'Qualification matrix');
  const results = [];
  const errors = [];
  for (const row of matrix.rows) {
    for (const test of row.tests ?? []) {
      if (!isConsumerTest(test)) continue;
      const isSsr = ssrTests.has(test);
      const phaseName = test.slice(consumerTestPrefix.length);
      const browserCsp = browserCspPhases.has(phaseName);
      const enhanced = test === ssrEnhancedTest || ['enhanced-form', 'csp-enhanced-form'].includes(phaseName);
      const sourceMatches = isSsr
        ? row.serverRendering === 'SSR provider mode' && row.interactivity === 'per-page' && !row.culture
        : row.serverRendering === 'Browser-only mode' &&
          (browserCsp ? row.interactivity === 'per-page' && !row.culture
            : ['packed-form', 'enhanced-form', 'culture'].includes(phaseName));
      if (!sourceMatches || (test !== ssrTest && row.prerendering !== 'on') ||
          row.navigation !== (enhanced ? 'Enhanced navigation' : 'full navigation') ||
          Boolean(row.csp) !== (test === ssrCspTest || browserCsp) ||
          (phaseName === 'culture' && (!row.culture || !['MdTextField', 'MdSelect'].includes(row.component))) ||
          (['packed-form', 'enhanced-form'].includes(phaseName) && row.culture)) {
        errors.push(`${row.key} declares a profile that ${test} does not exercise.`);
        continue;
      }
      const hostPath = row.hosting === 'root' ? '/' : row.hosting;
      const renderMode = row.renderMode.replace('Interactive ', '');
      const renderer = renderMode === 'Auto' ? (row.autoVisit === 'warm' ? 'WebAssembly' : 'Server') : renderMode;
      const fullNavigationRenderers = row.autoVisit === 'cold' ? ['Server', 'WebAssembly'] : [renderer];
      const dotnetMajor = Number(row.runtime.replace('.NET ', ''));
      const pageMatches = url => URL.canParse(url) && new URL(url).pathname === hostPath + 'packed-field';
      const reportPhase = phaseName === 'csp-form'
        ? renderMode === 'Auto' && row.autoVisit === 'warm' ? 'csp-warm-form' : 'csp-cold-form'
        : phaseName;
      const outcome = isSsr
        ? (ssrReports.get(test) ?? []).map(report => report[row.engine.toLowerCase()])
          .flatMap(phase => test === ssrCspTest
            ? [phase?.activation, phase?.warmActivation].filter(Boolean).map(visit => ({ ...phase, ...visit }))
            : [phase])
          .filter(phase => phase && pageMatches(phase.url) && phase.runtime === renderer && phase.dotnetMajor === dotnetMajor &&
            (phase.targetFramework ?? 'net10.0') === row.targetFramework &&
            (phase.navigationTopology ?? 'stock') === (row.navigationTopology ?? 'stock') &&
            (test !== ssrFullTest || retainedAcrossFullNavigation(phase.fullNavigation, fullNavigationRenderers)) && phase.mode === renderMode && phase.autoVisit === row.autoVisit && (phase.prerendering ?? 'on') === row.prerendering &&
            (test !== ssrEnhancedTest || phase.enhanced?.runtime === renderer && phase.enhanced?.stayedInDocument === true &&
              (!row.navigationTopology || phase.enhanced.retainedRendererRoot === true) &&
              retainedSsrHosts(phase.enhanced.identity) && phase.enhanced.frames?.length > 0 && phase.enhanced.frames.every(frame =>
                frame.controls?.length === 4 && frame.controls.every(control => control.shadow && control.visible && !control.inert))))
          .map(phase => ({ phase, passed: phase.status === 'passed' }))
        : reports.filter(report => report.mode === renderMode &&
        report.engine === row.engine.toLowerCase() && report.interactivity === row.interactivity &&
        report.culture === row.culture && pageMatches(report.url) && (report.csp === true) === browserCsp)
        .flatMap(report => (report.phases ?? [])
          .filter(phase => phase.name === reportPhase && phase.dotnetMajor === dotnetMajor && phase.runtime === renderer &&
            (!enhanced || phase.stayedInDocument === true && phase.returnedInDocument === true &&
              (browserCsp || phase.autoVisit === row.autoVisit)) &&
            (phaseName !== 'culture' || localizedBinding(phase, row.culture)) &&
            (!browserCsp || phase.csp?.violations?.length === 0 &&
              ['awc-text-field', 'awc-checkbox', 'awc-select', 'awc-button'].every(tag =>
                phase.csp.controlStyles?.[tag]?.constructable > 0 && phase.csp.controlStyles[tag].inline === 0)))
          .map(phase => ({ phase, passed: report.status === 'passed' && phase.status === 'passed' })));

      if (outcome.length !== 1 || !outcome[0].passed || !outcome[0].phase.executedAt) {
        errors.push(`${row.key} needs one passing packed-consumer execution of ${test} on ${row.runtime}.`);
        continue;
      }

      if (ciRun) results.push({ rowKey: row.key, test, outcome: 'passed',
        source: 'CI', executedAt: outcome[0].phase.executedAt, run: ciRun });
    }
  }
  return { results, errors };
}

const components = ['MdTextField', 'MdCheckbox', 'MdSelect', 'MdButton'];
const minimum = {
  runtime: ['.NET 10', '.NET 11'],
  interactivity: ['per-page', 'global'],
  serverRendering: ['Browser-only mode', 'SSR provider mode'],
  hosting: ['root', '/portal/'],
  navigation: ['full navigation', 'Enhanced navigation'],
  engine: ['Chromium', 'Firefox', 'WebKit'],
  csp: ['declared CSP'],
};
const modes = [
  ['Interactive Server', undefined],
  ['Interactive WebAssembly', undefined],
  ['Interactive Auto', 'cold'],
  ['Interactive Auto', 'warm'],
];

export function missingReleaseScope(matrix) {
  const errors = [];
  for (const component of components) {
    const rows = matrix.rows.filter(row => row.component === component && row.tests);
    for (const [field, values] of Object.entries(minimum)) {
      for (const value of values) {
        if (!rows.some(row => row[field] === value)) {
          errors.push(`${component} release scope has no test for ${field} ${value}.`);
        }
      }
    }

    for (const provider of minimum.serverRendering) {
      const providerRows = rows.filter(row => row.serverRendering === provider);
      for (const [renderMode, visit] of modes) {
        const cspRows = providerRows.filter(row => row.csp === 'declared CSP' && row.prerendering === 'on' &&
          row.renderMode === renderMode && row.autoVisit === visit && row.navigation === 'full navigation');
        const missingCsp = minimum.engine.filter(engine => !cspRows.some(row => row.engine === engine));
        if (missingCsp.length) {
          errors.push(`${component} ${provider} needs declared CSP coverage for ${renderMode}${visit ? ' ' + visit : ''} on ${missingCsp.join(', ')}.`);
        }
        for (const prerendering of ['on', 'off']) {
          const matching = providerRows.filter(row =>
            row.renderMode === renderMode && row.autoVisit === visit && row.prerendering === prerendering);
          const missing = minimum.engine.filter(engine => !matching.some(row => row.engine === engine));
          if (missing.length) {
            errors.push(`${component} ${provider} needs ${renderMode}${visit ? ' ' + visit : ''} with prerendering ${prerendering} on ${missing.join(', ')}.`);
          }
        }
      }
    }

    for (const [renderMode, visit] of modes) {
      const selected = rows.filter(row => row.renderMode === renderMode && row.autoVisit === visit &&
        row.serverRendering === 'SSR provider mode');
      const profile = renderMode + (visit ? ' ' + visit : '');
      for (const targetFramework of ['net10.0', 'net11.0']) {
        const topology = targetFramework === 'net10.0' && renderMode !== 'Interactive Server' ? 'persistent-root' : undefined;
        const matching = selected.filter(row => row.targetFramework === targetFramework &&
          row.navigationTopology === topology && row.tests.includes(ssrEnhancedTest));
        const missing = minimum.engine.filter(engine => !matching.some(row => row.engine === engine));
        if (missing.length) errors.push(`${component} needs enhanced SSR ${profile} on ${targetFramework} for ${missing.join(', ')}.`);
      }
      if (renderMode !== 'Interactive Server') {
        const matching = selected.filter(row => row.targetFramework === 'net10.0' && row.tests.includes(ssrFullTest));
        const missing = minimum.engine.filter(engine => !matching.some(row => row.engine === engine));
        if (missing.length) errors.push(`${component} needs full SSR navigation in ${profile} on net10.0 for ${missing.join(', ')}.`);
      }
    }
  }

  for (const component of ['MdTextField', 'MdSelect']) {
    for (const culture of ['cs-CZ', 'de-DE', 'ar-SA']) {
      for (const renderMode of ['Interactive Server', 'Interactive WebAssembly']) {
        const missing = minimum.engine.filter(engine => !matrix.rows.some(row =>
          row.component === component && row.tests && row.culture === culture && row.renderMode === renderMode &&
          row.engine === engine));
        if (missing.length) errors.push(`${component} needs ${culture} on ${renderMode} for ${missing.join(', ')}.`);
      }
    }
  }
  return errors;
}

export function verifyQualification(matrix, execution, { now = new Date(), release = false } = {}) {
  checkSchema(matrix, validateMatrix, 'Qualification matrix');
  checkSchema(execution, validateResults, 'Qualification results');
  const references = new Set();
  const rows = new Set();
  const errors = release ? missingReleaseScope(matrix) : [];
  for (const row of matrix.rows) {
    if (rows.has(row.key)) errors.push(`Duplicate matrix row ${row.key}.`);
    rows.add(row.key);
    if (release && row.override?.status === 'explicitly deferred') {
      errors.push(`Release qualification still defers ${row.key}.`);
    }
    for (const test of row.tests ?? []) references.add(resultKey(row.key, test));
  }
  if (references.size === 0) errors.push('The qualification matrix has no executable rows.');

  const outcomes = new Map();
  for (const result of execution.results) {
    const key = resultKey(result.rowKey, result.test);
    if (!references.has(key)) errors.push(`Unknown qualification result ${result.rowKey} ${result.test}.`);
    if (outcomes.has(key)) errors.push(`Duplicate qualification result ${result.rowKey} ${result.test}.`);
    outcomes.set(key, result.outcome);
    const stamp = new Date(result.executedAt);
    if (!Number.isFinite(stamp.valueOf()) ||
        stamp.toISOString().slice(0, 19) !== result.executedAt.slice(0, 19) || stamp > now) {
      errors.push(`Invalid qualification date on ${result.rowKey} ${result.test}.`);
    } else if (release && result.source === 'manual record' &&
               now - stamp > 30 * 24 * 60 * 60 * 1000) {
      errors.push(`Manual result for ${result.rowKey} is more than 30 days old.`);
    }
  }

  for (const key of references) {
    if (outcomes.get(key) === 'passed') continue;
    const [row, test] = JSON.parse(key);
    errors.push(`${row} has no passing result for ${test}.`);
  }
  return errors;
}

const packageNames = ['AWCUI.Blazor', 'AWCUI.Blazor.Ssr'];
const requiredManualChecks = ['nvda-firefox-windows', 'voiceover-safari-macos', 'voiceover-safari-ios', 'physical-android'];

function calculatePackageDigests(directory) {
  const files = readdirSync(directory);
  return Object.fromEntries(packageNames.map(name => {
    const packages = files.filter(file => file.startsWith(name + '.') &&
      /^\d.+\.nupkg$/.test(file.slice(name.length + 1)));
    if (packages.length !== 1) throw new Error(`Expected one ${name} .nupkg in ${directory}.`);
    const digest = createHash('sha256').update(readFileSync(resolve(directory, packages[0]))).digest('hex');
    return [name, digest];
  }));
}

function samePackageDigests(actual, expected) {
  return packageNames.every(name => expected?.[name] && actual?.[name] === expected[name]);
}

export function readPublishedLabDigests(published) {
  if (!published) throw new Error('Hosted browser qualification requires the laboratory published from the candidate NuGet pair.');
  const digests = read(resolve(published, 'awc-qualification-package-digests.json'));
  if (!packageNames.every(name => typeof digests?.[name] === 'string' && /^[0-9a-f]{64}$/.test(digests[name]))) {
    throw new Error('The published laboratory must identify both NuGet archives by SHA-256.');
  }
  return digests;
}

function isHostedRunUrl(run) {
  if (typeof run !== 'string' || !URL.canParse(run)) return false;
  const url = new URL(run);
  return url.protocol === 'https:' && url.href === run &&
    url.href === url.origin + url.pathname &&
    /^\/[\w.-]+\/[\w.-]+\/actions\/runs\/[1-9]\d*\/attempts\/[1-9]\d*$/.test(url.pathname);
}

export function usesOneHostedRun(batches) {
  const results = batches.flatMap(batch => batch.results);
  const run = results[0]?.run;
  return isHostedRunUrl(run) && results.every(result => result.source === 'CI' && result.run === run);
}

export function verifyReleaseEvidence(batches, packageDigests, now = new Date()) {
  const errors = [];
  if (!packageDigests) errors.push('Set AWC_BLAZOR_QUALIFICATION_PACKAGES to the exact candidate package directory.');
  if (!usesOneHostedRun(batches)) errors.push('Browser and consumer qualification must come from the same CI run attempt.');
  const checks = new Map();
  for (const [index, batch] of batches.entries()) {
    if (!samePackageDigests(batch.packageDigests, packageDigests)) {
      errors.push(`Qualification evidence file ${index + 1} does not match the package pair.`);
    }
    for (const check of batch.manualChecks ?? []) {
      if (checks.has(check.profile)) errors.push(`Duplicate manual qualification for ${check.profile}.`);
      checks.set(check.profile, check);
    }
  }

  for (const profile of requiredManualChecks) {
    const check = checks.get(profile);
    if (check?.outcome !== 'passed' || profile !== 'physical-android' && check.zoom200Passed !== true) {
      errors.push(`Required manual qualification has not passed for ${profile}.`);
      continue;
    }
    const stamp = new Date(check.executedAt);
    if (!Number.isFinite(stamp.valueOf()) || stamp > now ||
        stamp.toISOString().slice(0, 19) !== check.executedAt.slice(0, 19) || now - stamp > 30 * 24 * 60 * 60 * 1000) {
      errors.push(`Manual qualification is expired or invalid for ${profile}.`);
    }
  }
  return errors;
}

export function hostedRunUrl() {
  const { GITHUB_ACTIONS, GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
  if (GITHUB_ACTIONS !== 'true') return;
  const run = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/attempts/${GITHUB_RUN_ATTEMPT}`;
  if (!isHostedRunUrl(run)) throw new Error('GitHub Actions must identify the current run attempt.');
  return run;
}

const consumerReportNames = new Set(['browser-result.json', 'browser-csp-result.json', 'ssr-browser.json',
  'ssr-browser-cold.json', 'ssr-browser-warm.json', 'ssr-csp-relaxed-styles.json']);
const inQualificationHistory = path => path.split(sep).slice(0, -1)
  .some(part => part.startsWith('qualification-history-'));

function consumerInputFiles(directory) {
  const files = [];
  const errors = [];
  let incomplete = false;
  function record(error) {
    errors.push(error);
    if (error.code !== 'ENOENT') incomplete = true;
  }
  function visit(parent) {
    let entries;
    try { entries = readdirSync(parent, { withFileTypes: true }); }
    catch (error) { record(error); return; }
    for (const entry of entries) {
      const path = resolve(parent, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('qualification-history-')) visit(path);
      } else if (consumerReportNames.has(entry.name)) {
        // Keep even unresolved candidates for collision checks, and continue so
        // an earlier broken link cannot hide a later raw-input alias.
        files.push(path);
        try {
          if (inQualificationHistory(realpathSync(path)) || !statSync(path).isFile()) files.pop();
        } catch (error) { record(error); }
      }
    }
  }
  visit(resolve(directory));
  return { files, errors, incomplete };
}

function checkOutput(output, inputs) {
  const destination = resolve(output);
  const target = statSync(destination, { bigint: true, throwIfNoEntry: false });
  if (target?.isDirectory()) throw new Error('Qualification output must be a file, not a directory.');
  for (const input of inputs) {
    const source = statSync(input, { bigint: true, throwIfNoEntry: false });
    if (destination === resolve(input) || target && source && target.dev === source.dev && target.ino === source.ino) {
      throw new Error('Qualification output must not replace an input report.');
    }
  }
}

function qualify([command, input, output, ...extra], local, inputFiles) {
  const readInput = file => {
    const path = resolve(file);
    const bytes = readFileSync(path);
    local?.inputs.push({ path, sha256: createHash('sha256').update(bytes).digest('hex') });
    return JSON.parse(bytes.toString('utf8'));
  };
  const matrix = readInput(fileURLToPath(packageFile('qualification-matrix.json')));
  if (!input || !['browser', 'consumer', 'release'].includes(command)) {
    throw new Error('Use browser <playwright-report.json> [results.json], consumer <artifact-directory> [results.json], or release <results.json> [more-results.json ...].');
  }

  const packageDirectory = process.env.AWC_BLAZOR_QUALIFICATION_PACKAGES;
  const packageDigests = packageDirectory ? calculatePackageDigests(packageDirectory) : undefined;
  let errors;
  if (command !== 'release') {
    const run = hostedRunUrl();
    let evidence;
    if (command === 'browser') {
      if (run) {
        if (!packageDigests) throw new Error('Set AWC_BLAZOR_QUALIFICATION_PACKAGES to the exact candidate package directory.');
        const resolved = readPublishedLabDigests(process.env.AWC_BLAZOR_PUBLISHED_DIR);
        if (!samePackageDigests(resolved, packageDigests)) {
          throw new Error('The published laboratory does not match the candidate NuGet pair.');
        }
      }
      const reports = (inputFiles ?? [input, ...extra]).map(readInput);
      evidence = collectBrowserReports(matrix, reports, { run, packageDigests });
    } else {
      const files = inputFiles;
      const reports = name => files.filter(file => basename(file) === name).map(readInput);
      const providerReports = ['ssr-browser.json', 'ssr-browser-cold.json', 'ssr-browser-warm.json'].flatMap(reports);
      const ssrReports = new Map([
        [ssrTest, providerReports],
        [ssrEnhancedTest, providerReports],
        [ssrFullTest, providerReports],
        [ssrCspTest, reports('ssr-csp-relaxed-styles.json')],
      ]);
      const browserReports = ['browser-result.json', 'browser-csp-result.json'].flatMap(reports);
      evidence = joinConsumerReports(matrix, browserReports, run, ssrReports);
    }
    errors = evidence.errors;
    if (run) {
      const results = { results: evidence.results, ...(packageDigests ? { packageDigests } : {}) };
      checkSchema(results, validateResults, 'Qualification results');
      if (output) writeFileSync(resolve(output), JSON.stringify(results, null, 2) + '\n');
      const rows = matrix.rows.map(row => row.tests ? {
        ...row, tests: row.tests.filter(test => isConsumerTest(test) === (command === 'consumer')),
      } : row).filter(row => row.tests?.length || row.override);
      errors.push(...verifyQualification({ rows }, results));
    }
  } else {
    const batches = [input, output, ...extra].filter(Boolean).map(file => {
      const evidence = read(resolve(file));
      checkSchema(evidence, validateResults, 'Qualification results');
      return evidence;
    });
    const results = batches.flatMap(batch => batch.results);
    errors = [
      ...verifyReleaseEvidence(batches, packageDigests),
      ...verifyQualification(matrix, { results }, { release: true }),
    ];
  }

  if (local) local.errors = [...new Set(errors)];
  for (const error of new Set(errors)) console.error(error);
  if (errors.length > 0) return 1;
  const rowCount = command === 'release' ? matrix.rows.length : matrix.rows.filter(row =>
    row.tests?.some(test => isConsumerTest(test) === (command === 'consumer'))).length;
  console.log(`${local ? 'Local-only qualification' : 'Qualification'} passed for ${rowCount} declared rows.${local ? ' This is not CI release evidence.' : ''}`);
  return 0;
}

function main(args) {
  const [command, input, output, ...extra] = args;
  const collecting = ['browser', 'consumer'].includes(command);
  if (!collecting || !input) return qualify(args);
  // Freeze the consumed file set before archiving output, including filesystem
  // aliases: neither renamed raw reports nor our history may become new input.
  const discovery = command === 'browser'
    ? { files: [input, ...extra].map(file => resolve(file)), errors: [], incomplete: false }
    : consumerInputFiles(input);
  const inputFiles = discovery.files;
  let safetyError;
  try {
    if (output) checkOutput(output, [fileURLToPath(packageFile('qualification-matrix.json')), ...inputFiles]);
  } catch (error) {
    // Known collisions and directory destinations still reject before mutation.
    if (!discovery.errors.length || !error.code) throw error;
    safetyError = error;
  }
  const local = !hostedRunUrl() && {
    kind: 'awc-local-qualification/v1', profile: command, source: 'local-only',
    checkedAt: new Date().toISOString(), status: 'failed', inputs: [], errors: [],
  };
  if (discovery.errors.length) {
    const message = discovery.errors.map(error => error.message).join('\n');
    if (!local) throw new Error(message);
    // ENOENT candidates cannot alias an existing file after the checks above.
    // With unreadable metadata/incomplete discovery, or a new destination that
    // could be an unresolved link target, leave the requested path untouched.
    if (output && (safetyError || discovery.incomplete || !statSync(resolve(output), { throwIfNoEntry: false })?.isFile())) {
      local.errors = [message, ...(safetyError ? [safetyError.message] : [])];
      const failure = join(mkdtempSync(join(tmpdir(), 'awc-qualification-failure-')), 'failure.json');
      writeFileSync(failure, JSON.stringify(local, null, 2) + '\n');
      console.error(message);
      console.error('Requested output was not changed because discovery could not establish its safety.');
      console.error(`Fresh local-only failure artifact: ${failure}`);
      return 1;
    }
  }
  if (output) {
    const destination = resolve(output);
    mkdirSync(dirname(destination), { recursive: true });
    if (existsSync(destination)) {
      const history = mkdtempSync(join(dirname(destination), 'qualification-history-'));
      const previous = join(history, basename(destination));
      renameSync(destination, previous);
      console.log(`Previous qualification output retained at ${previous}`);
    }
  }
  if (!local) return qualify(args, undefined, inputFiles);
  let code;
  try {
    if (discovery.errors.length) throw new Error(discovery.errors.map(error => error.message).join('\n'));
    code = qualify(args, local, inputFiles);
  } catch (error) {
    local.errors.push(error.message);
    console.error(error.message);
    code = 1;
  }
  local.status = code === 0 ? 'passed' : 'failed';
  if (output) {
    writeFileSync(resolve(output), JSON.stringify(local, null, 2) + '\n');
    console.log(`Fresh local-only qualification ${local.status}: ${resolve(output)} (not CI release evidence).`);
  }
  return code;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = main(process.argv.slice(2));
}

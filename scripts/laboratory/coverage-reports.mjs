const coverageDirectories = [
  ['unit', 'packages/core/coverage-spec'],
  ['e2e', 'packages/core/coverage-e2e'],
  ['component', 'apps/storybook/coverage-stories'],
  ...['react', 'vue', 'svelte', 'angular'].map(framework => [framework === 'angular' ? 'e2e' : 'component', `apps/test-${framework}/coverage-native`]),
];

const runnerLabels = {
  'packages/core/coverage-spec': 'Stencil/Jest unit tests',
  'packages/core/coverage-e2e': 'Stencil browser E2E',
  'apps/storybook/coverage-stories': 'Storybook interactions',
  ...Object.fromEntries(['react', 'vue', 'svelte'].flatMap(project => ['coverage-native', 'test-results'].map(directory => [
    `apps/test-${project}/${directory}`, `React harness · ${project[0].toUpperCase() + project.slice(1)} project`,
  ]))),
  'apps/test-angular/coverage-native': 'Angular application E2E',
  'apps/test-angular/test-results': 'Angular application E2E',
};

/** Bounded report directories also define the runner identity used by the UI. */
export const reportDirectories = [
  ...coverageDirectories.map(([category, directory]) => ({ category, directory })),
  ...['react', 'vue', 'svelte', 'angular'].map(project => ({ category: project === 'angular' ? 'e2e' : 'component', directory: `apps/test-${project}/test-results` })),
].map(value => ({ ...value, label: runnerLabels[value.directory],
  framework: value.directory.startsWith('packages/') ? 'jest' : value.directory.startsWith('apps/storybook/') ? 'vitest' : 'playwright',
  runnerKey: value.directory.replace(/\/(?:coverage-native|test-results)$/, ''),
}));

export function reportDirectoryDescriptor(directory) {
  const fixed = reportDirectories.find(item => item.directory === directory);
  if (fixed) return fixed;
  const scoped = /^(packages\/core\/coverage-e2e|apps\/test-react\/coverage-native)\/scopes\/(all|awc-[a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(directory || '');
  return scoped ? { ...reportDirectories.find(item => item.directory === scoped[1]), directory, scopeId: scoped[2] } : null;
}

export const coverageReports = coverageDirectories.flatMap(([category, directory]) => [
  { category, path: `${directory}/lcov.info`, format: 'lcov' },
  { category, path: `${directory}/coverage-final.json`, format: 'istanbul' },
  { category, path: `${directory}/coverage-summary.json`, format: 'istanbul-summary' },
]);

export const executionReports = [
  ...['spec', 'e2e'].flatMap(kind => ['test-results.json', 'results.json'].map(name => ({
    category: kind === 'spec' ? 'unit' : 'e2e', path: `packages/core/coverage-${kind}/${name}`, framework: 'jest', base: 'packages/core',
  }))),
  ...['test-results.json', 'results.json'].map(name => ({ category: 'component', path: `apps/storybook/coverage-stories/${name}`, framework: 'vitest', base: 'apps/storybook' })),
  ...['react', 'vue', 'svelte', 'angular'].flatMap(framework => [
    `apps/test-${framework}/coverage-native/results.json`, `apps/test-${framework}/test-results/results.json`,
  ].map(file => ({ category: framework === 'angular' ? 'e2e' : 'component', path: file, framework: 'playwright', base: `apps/test-${framework}/e2e` }))),
];

export const scopedReportDirectories = ['packages/core/coverage-e2e/scopes', 'apps/test-react/coverage-native/scopes'];

/** Only durable runner-owned scope paths can be read or linked as evidence. */
export function scopedReportDescriptor(relative) {
  const match = /^(packages\/core\/coverage-e2e|apps\/test-react\/coverage-native)\/scopes\/(all|awc-[a-z0-9]+(?:-[a-z0-9]+)*)\/(run\.json|run-evidence\.json|results\.json|lcov\.info|coverage-final\.json|coverage-summary\.json)$/.exec(relative || '');
  if (!match) return null;
  const [, directory, scopeId, name] = match;
  const core = directory.startsWith('packages/');
  return { category: core ? 'e2e' : 'component', path: relative, framework: core ? 'jest' : 'playwright',
    base: core ? 'packages/core' : 'apps/test-react/e2e', scopeId, manifestPath: `${directory}/scopes/${scopeId}/run.json`,
    format: name === 'lcov.info' ? 'lcov' : name === 'coverage-final.json' ? 'istanbul' : name === 'coverage-summary.json' ? 'istanbul-summary' : null,
    kind: name === 'run.json' ? 'run' : name === 'run-evidence.json' ? 'run-evidence' : name === 'results.json' ? 'execution' : 'measurement' };
}

export function parseScopedRun(text, descriptor, knownTags) {
  const value = JSON.parse(text);
  if (!value || value.schemaVersion !== 1 || value.scopeId !== descriptor.scopeId || !['running', 'passed', 'failed'].includes(value.status)) return null;
  if (!Array.isArray(value.tags) || !value.tags.length || value.tags.length > knownTags.size || value.tags.some(tag => !knownTags.has(tag)) || new Set(value.tags).size !== value.tags.length) return null;
  if (value.scopeId !== 'all' && (value.tags.length !== 1 || value.tags[0] !== value.scopeId)) return null;
  const started = Date.parse(value.startedAt), completed = Date.parse(value.completedAt);
  if (!Number.isFinite(started) || (value.status !== 'running' && (!Number.isFinite(completed) || completed < started))) return null;
  const filesKey = descriptor.category === 'e2e' ? 'e2eTests' : 'componentTests';
  if (!Array.isArray(value[filesKey]) || value[filesKey].length > 2000) return null;
  const files = value[filesKey].map(file => reportSourcePath(file, descriptor.base));
  const allowed = descriptor.category === 'e2e' ? /^packages\/core\/src\/(?:components|utils)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.e2e\.tsx?$/ : /^apps\/test-react\/e2e\/[a-zA-Z0-9_.-]+\.spec\.tsx?$/;
  if (files.some(file => !file || !allowed.test(file))) return null;
  const exitCode = value[descriptor.category === 'e2e' ? 'stencilExit' : 'componentExit'];
  if (exitCode !== null && exitCode !== undefined && (!Number.isSafeInteger(exitCode) || exitCode < 0 || exitCode > 255)) return null;
  if (value.buildExit != null && (!Number.isSafeInteger(value.buildExit) || value.buildExit < 0 || value.buildExit > 255)) return null;
  if (value.buildCompleted != null && typeof value.buildCompleted !== 'boolean') return null;
  return { scopeId: value.scopeId, tags: value.tags, files: [...new Set(files)], startedAt: new Date(started).toISOString(),
    completedAt: Number.isFinite(completed) ? new Date(completed).toISOString() : null, status: value.status, exitCode: exitCode ?? null,
    buildExit: value.buildExit ?? null, buildCompleted: value.buildCompleted ?? null,
    errors: Array.isArray(value.errors) ? value.errors.filter(error => typeof error === 'string').slice(0, 20).map(error => error.slice(0, 2000)) : [] };
}

export function reportBelongsToRun(modifiedAt, run) {
  const timestamp = Date.parse(modifiedAt);
  // Report creation and manifest completion can share a coarse filesystem tick.
  return run.status !== 'running' && Number.isFinite(timestamp) && timestamp >= Date.parse(run.startedAt) - 1000 && timestamp <= Date.parse(run.completedAt) + 1000;
}

/** Report paths are metadata, never arbitrary files to open or code to execute. */
export function reportSourcePath(value, base = 'packages/core') {
  if (typeof value !== 'string' || value.length > 4096 || value.includes('\0')) return null;
  const normalized = value.replaceAll('\\', '/').replace(/^\.\//, '');
  if (normalized.split('/').includes('..')) return null;
  const marker = /(?:^|\/)((?:packages\/core|apps\/(?:storybook|test-(?:react|vue|svelte|angular)))\/.+)$/.exec(normalized);
  const relative = marker?.[1] || (!normalized.startsWith('/') && !/^[a-z]:/i.test(normalized) ? `${base}/${normalized}` : '');
  return relative && !relative.split('/').some(part => part.startsWith('.')) ? relative : null;
}

function componentSource(value, tags) {
  const file = reportSourcePath(value);
  const tag = /^packages\/core\/src\/components\/(awc-[a-z0-9-]+)\/.+\.tsx?$/.exec(file || '')?.[1];
  return tag && tags.has(tag) && !/\.(?:spec|e2e|d)\.tsx?$/.test(file)
    && !/(?:^|\/)(?:test-utils|test-fixtures|__tests__|__fixtures__)\//.test(file) ? { file, tag } : null;
}
const validCount = value => Number.isSafeInteger(value) && value >= 0;
const percent = (covered, total) => total ? Math.round(covered * 10000 / total) / 100 : null;
export function coverageMetric(values) {
  const total = values.size, covered = [...values.values()].filter(hits => hits > 0).length;
  return { total, covered, percent: percent(covered, total) };
}
const emptyCoverage = () => ({ lines: new Map(), branches: new Map(), functions: new Map(), statements: new Map(), files: new Set() });
function addHit(map, key, hits) { if (validCount(hits)) map.set(key, Math.max(map.get(key) || 0, hits)); }

export function parseLCOV(text, tags) {
  const result = new Map(), functionRecords = new Map(), invalidFunctionFiles = new Set(); let current;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('SF:')) {
      const source = componentSource(line.slice(3), tags); current = null;
      if (!source) continue;
      current = { ...source, data: emptyCoverage(), functionOccurrences: new Map(), functionTotals: {} }; current.data.files.add(source.file);
    } else if (line === 'end_of_record') {
      if (current) {
        if (!result.has(current.tag)) result.set(current.tag, emptyCoverage());
        const data = result.get(current.tag); data.files.add(current.file);
        for (const name of ['lines', 'branches', 'functions']) for (const [key, hits] of current.data[name]) addHit(data[name], key, hits);
        const { found, hit, invalid } = current.functionTotals;
        const recorded = coverageMetric(current.data.functions);
        if (invalid || found !== undefined && found !== recorded.total || hit !== undefined && hit !== recorded.covered) invalidFunctionFiles.add(current.file);
        if (current.data.functions.size || found !== undefined || hit !== undefined) {
          const signature = JSON.stringify([...current.data.functions].map(([key, hits]) => [key, hits > 0]).sort(([a], [b]) => a.localeCompare(b)));
          const previous = functionRecords.get(current.file);
          // Repeated records must agree on function identities and hit states.
          // Unioning different partial records would invent a larger denominator.
          if (previous && previous.signature !== signature) invalidFunctionFiles.add(current.file);
          else functionRecords.set(current.file, { ...recorded, signature });
        }
      }
      current = null;
    }
    else if (current) {
      const colon = line.indexOf(':'), prefix = line.slice(0, colon), value = line.slice(colon + 1);
      if (prefix === 'FNF' || prefix === 'FNH') {
        const name = prefix === 'FNF' ? 'found' : 'hit';
        if (!/^\d+$/.test(value) || !validCount(Number(value)) || current.functionTotals[name] !== undefined && current.functionTotals[name] !== Number(value)) current.functionTotals.invalid = true;
        else current.functionTotals[name] = Number(value);
        continue;
      }
      let key, hits;
      if (prefix === 'DA') { const parts = value.split(','); key = parts[0]; hits = Number(parts[1]); if (!/^[1-9]\d*$/.test(key)) continue; }
      else if (prefix === 'BRDA') { const parts = value.split(','); if (parts.length !== 4 || !parts.slice(0, 3).every(part => /^\d+$/.test(part))) continue; key = parts.slice(0, 3).join(','); hits = parts[3] === '-' ? 0 : Number(parts[3]); }
      else if (prefix === 'FNDA') {
        const comma = value.indexOf(','); if (comma < 1) continue;
        hits = Number(value.slice(0, comma)); const name = value.slice(comma + 1);
        if (!name || !validCount(hits)) continue;
        // Istanbul can emit multiple distinct functions with the same name.
        // Each FNDA occurrence is a function; a name is not a source identity.
        const occurrence = current.functionOccurrences.get(name) || 0;
        current.functionOccurrences.set(name, occurrence + 1); key = `${name}:${occurrence}`;
      }
      else continue;
      if (!key) continue;
      addHit(current.data[prefix === 'DA' ? 'lines' : prefix === 'BRDA' ? 'branches' : 'functions'], `${current.file}:${key}`, hits);
    }
  }
  return new Map([...result].map(([tag, data]) => {
    const functions = { total: 0, covered: 0 };
    for (const file of data.files) {
      const metric = functionRecords.get(file) || { total: 0, covered: 0 };
      functions.total += metric.total; functions.covered += metric.covered;
    }
    functions.percent = percent(functions.covered, functions.total);
    return [tag, { lines: coverageMetric(data.lines), branches: coverageMetric(data.branches),
      ...([...data.files].some(file => invalidFunctionFiles.has(file)) ? {} : { functions }), sourceFiles: [...data.files].sort() }];
  }));
}

export function parseIstanbul(text, tags, summary = false) {
  const value = JSON.parse(text);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return new Map();
  const result = new Map(), summaries = new Map();
  for (const [key, entry] of Object.entries(value)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const source = componentSource(entry.path || key, tags);
    if (!source) continue;
    const keyedSource = componentSource(key, tags);
    if (keyedSource && keyedSource.file !== source.file) continue;
    if (summary) {
      const metrics = {};
      for (const name of ['lines', 'branches', 'functions', 'statements']) {
        const metric = entry[name];
        if (!metric || !validCount(metric.total) || !validCount(metric.covered) || metric.covered > metric.total) continue;
        metrics[name] = { total: metric.total, covered: metric.covered };
      }
      if (Object.keys(metrics).length) summaries.set(source.file, { tag: source.tag, metrics });
      continue;
    }
    if (!result.has(source.tag)) result.set(source.tag, emptyCoverage());
    const data = result.get(source.tag); data.files.add(source.file);
    for (const [id, hits] of Object.entries(entry.s || {})) {
      const line = entry.statementMap?.[id]?.start?.line;
      if (!Number.isSafeInteger(line) || line <= 0 || !validCount(hits)) continue;
      addHit(data.statements, `${source.file}:${id}`, hits);
      // Istanbul line coverage uses the maximum statement hit count at its start line.
      addHit(data.lines, `${source.file}:${line}`, hits);
    }
    for (const [id, hits] of Object.entries(entry.f || {})) {
      if (entry.fnMap && Object.hasOwn(entry.fnMap, id)) addHit(data.functions, `${source.file}:${id}`, hits);
    }
    for (const [id, hits] of Object.entries(entry.b || {})) {
      if (!Array.isArray(hits) || !Array.isArray(entry.branchMap?.[id]?.locations) || hits.length !== entry.branchMap[id].locations.length) continue;
      hits.forEach((count, index) => addHit(data.branches, `${source.file}:${id}:${index}`, count));
    }
  }
  if (summary) {
    for (const [file, { tag, metrics }] of summaries) {
      if (!result.has(tag)) result.set(tag, { sourceFiles: [] });
      const data = result.get(tag); data.sourceFiles.push(file);
      for (const [name, metric] of Object.entries(metrics)) {
        data[name] ||= { total: 0, covered: 0 };
        data[name].total += metric.total; data[name].covered += metric.covered;
        data[name].percent = percent(data[name].covered, data[name].total);
      }
    }
    return result;
  }
  return new Map([...result].map(([tag, data]) => [tag, { ...Object.fromEntries(['lines', 'branches', 'functions', 'statements'].map(name => [name, coverageMetric(data[name])])), sourceFiles: [...data.files].sort() }]));
}

function resultStatus(status) {
  if (status === 'passed') return 'passed';
  if (['failed', 'timedOut', 'interrupted'].includes(status)) return 'failed';
  if (['skipped', 'pending', 'todo', 'disabled'].includes(status)) return 'skipped';
  return 'unknown';
}

/** Story execution and axe outcomes are independent, including nonblocking violations. */
export function parseAxeReports(reports) {
  if (!Array.isArray(reports)) return [];
  return reports.filter(item => item?.type === 'a11y' && item.version === 1).map(item => {
    const result = item.result;
    if (!result || typeof result !== 'object' || Array.isArray(result)) return { status: 'unknown', warning: false, violations: null, incomplete: null, error: false };
    const error = Object.hasOwn(result, 'error');
    const violations = Array.isArray(result.violations) ? result.violations.length : null;
    const incomplete = Array.isArray(result.incomplete) ? result.incomplete.length : null;
    const failed = error || violations > 0 || item.status === 'failed';
    return { status: failed ? 'failed' : violations === 0 && incomplete === 0 && item.status === 'passed' ? 'passed' : 'unknown',
      warning: item.status === 'warning', violations, incomplete, error };
  });
}

/** Preserve case-level outcomes; report-wide success never substitutes for them. */
export function parseExecutionReport(text, descriptor) {
  const report = JSON.parse(text), suites = [];
  if (!report || typeof report !== 'object' || Array.isArray(report)) return suites;
  if (descriptor.framework !== 'playwright') {
    for (const suite of Array.isArray(report.testResults) ? report.testResults : []) {
      const file = reportSourcePath(suite.name || suite.testFilePath, descriptor.base);
      if (!file || !Array.isArray(suite.assertionResults)) continue;
      const tests = suite.assertionResults.filter(item => item && typeof item === 'object').map(item => ({
        name: typeof item.fullName === 'string' ? item.fullName : [...(Array.isArray(item.ancestorTitles) ? item.ancestorTitles : []), item.title || ''].join(' '),
        title: typeof item.title === 'string' ? item.title : '', line: Number.isSafeInteger(item.location?.line) ? item.location.line : null,
        storyId: typeof item.meta?.storyId === 'string' && item.meta.storyId.length <= 512 ? item.meta.storyId : null,
        status: resultStatus(item.status), flaky: false,
        ...(descriptor.framework === 'vitest' ? { axeAudits: parseAxeReports(item.meta?.reports) } : {}),
      }));
      // An ordinary failed case already accounts for a failed suite. Keeping
      // the file status too would taint unrelated cases in a shared source file.
      suites.push({ file, failedSuite: suite.status === 'failed' && !tests.some(test => test.status === 'failed'), tests });
    }
  } else {
    const reportedBase = reportSourcePath(report.config?.rootDir);
    const base = reportedBase || descriptor.base;
    function visit(suite, depth = 0, ancestors = []) {
      if (!suite || depth > 30) return;
      const titles = typeof suite.title === 'string' ? [...ancestors, suite.title] : ancestors;
      for (const spec of Array.isArray(suite.specs) ? suite.specs : []) {
        const file = reportSourcePath(spec.file || suite.file, base);
        if (!file || !Array.isArray(spec.tests)) continue;
        const tests = spec.tests.filter(item => item && typeof item === 'object' && Array.isArray(item.results) && item.results.length).map(item => {
          const last = Array.isArray(item.results) ? item.results.at(-1) : null;
          const outcome = !last ? 'unknown' : last.status === 'skipped' ? 'skipped' : ['expected', 'flaky'].includes(item.status) ? 'passed' : item.status === 'unexpected' ? 'failed' : item.status === 'skipped' ? 'skipped'
            : last?.status === item.expectedStatus && last.status !== 'skipped' ? 'passed' : resultStatus(last?.status);
          return { name: [...titles, spec.title || ''].join(' '), title: spec.title || '', line: Number.isSafeInteger(spec.line) ? spec.line : null, status: outcome, flaky: item.status === 'flaky' };
        });
        if (tests.length) suites.push({ file, failedSuite: false, tests });
      }
      for (const child of Array.isArray(suite.suites) ? suite.suites : []) visit(child, depth + 1, titles);
    }
    for (const suite of Array.isArray(report.suites) ? report.suites : []) visit(suite);
  }
  return suites;
}

export function executionSummary(records) {
  const tests = records.flatMap(record => record.tests);
  const counts = { total: tests.length, passed: 0, failed: 0, skipped: 0, unknown: 0, flaky: 0 };
  for (const test of tests) { counts[test.status]++; if (test.flaky) counts.flaky++; }
  const failedSuites = records.filter(record => record.failedSuite).length;
  const status = counts.failed || failedSuites ? 'failed' : counts.unknown || !counts.total ? 'unknown' : counts.passed ? 'passed' : 'skipped';
  return { status, ...counts, failedSuites };
}

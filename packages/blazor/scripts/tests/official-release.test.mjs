import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

test('official promotion rejects invalid provenance, versions, hashes and metadata without publishing', () => {
  const result = spawnSync(
    'python3',
    [
      '-B',
      fileURLToPath(new URL('./official-release-fixtures.py', import.meta.url)),
    ],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('official publishing remains explicit, main-only, checked before login and separate from npm/builds', () => {
  const workflow = readFileSync(
    new URL(
      '../../../../.github/workflows/blazor-publish.yml',
      import.meta.url,
    ),
    'utf8',
  );
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /default: false/);
  assert.match(workflow, /test "\$GITHUB_REF" = refs\/heads\/main/);
  assert.match(workflow, /environment: nuget/);
  assert.match(workflow, /id-token: write/);
  assert.match(
    workflow,
    /ARTIFACT_ID: \$\{\{ steps\.candidate\.outputs\.artifact_id \}\}/,
  );
  assert.doesNotMatch(workflow, /uses: actions\/download-artifact/);
  assert.match(workflow, /actions\/artifacts\/\$ARTIFACT_ID\/zip/);
  assert.match(workflow, /--artifact-zip "\$ARTIFACT_ZIP"/);
  assert.ok(
    workflow.indexOf('official-release.py unpack') <
      workflow.indexOf('official-release.py validate'),
  );
  assert.ok(
    workflow.indexOf('official-release.py validate') <
      workflow.indexOf('uses: NuGet/login@v1'),
  );
  assert.match(workflow, /if: inputs\.publish\s+uses: NuGet\/login@v1/);
  assert.match(
    workflow,
    /Push only the validated package and symbol pair\s+if: inputs\.publish/,
  );
  assert.equal((workflow.match(/for id in AWCUI\.Blazor AWCUI\.Blazor\.Ssr; do/g) ?? []).length, 2);
  assert.doesNotMatch(workflow, /for id in Awc\.Blazor/);
  assert.doesNotMatch(
    workflow,
    /(?:npm|pnpm) (?:install|publish)|dotnet (?:build|pack|restore)|--skip-duplicate|set -x/,
  );
});

test('pinned builds and promotions verify the stable tag from main and retain dispatch provenance', () => {
  const workflow = name => readFileSync(new URL(
    `../../../../.github/workflows/blazor-${name}.yml`, import.meta.url,
  ), 'utf8');
  const candidate = workflow('package-candidate');
  const qualify = workflow('qualification');
  const promote = workflow('publish');
  assert.ok(candidate.includes("format('Blazor v{0} @ {1}', inputs.version, inputs.source_sha)"));
  assert.ok(candidate.includes('source_sha: ${{ inputs.source_sha }}'));
  const verify = 'python3 scripts/blazor-nightly.py verify-source "$RELEASE_VERSION" "$SOURCE_SHA"';
  for (const job of [qualify, promote]) {
    assert.ok(job.includes(verify));
    const beforeVerify = job.slice(0, job.indexOf(verify));
    assert.match(beforeVerify, /if: inputs\.source_sha != ''\s+env:\s+GH_TOKEN:/);
    assert.ok(beforeVerify.includes('actions/checkout@v4'));
    assert.ok(beforeVerify.includes('test "$GITHUB_REF" = refs/heads/main'));
  }
  assert.doesNotMatch(qualify, /ref: .*inputs\.|cache: pnpm/);
  assert.equal(qualify.match(/uses: actions\/checkout@/g)?.length, 1);
  const fetch = qualify.indexOf('git fetch --no-tags --depth=1 origin "refs/tags/v$RELEASE_VERSION"');
  const compare = qualify.indexOf('test "$(git rev-parse --verify FETCH_HEAD)" = "$SOURCE_SHA"');
  const checkout = qualify.indexOf('git switch --detach FETCH_HEAD');
  assert.ok(qualify.indexOf(verify) < fetch && fetch < compare && compare < checkout);
  assert.ok(checkout < qualify.indexOf('pnpm install'));
  assert.ok(qualify.includes('test "$(git rev-parse HEAD)" = "$SOURCE_SHA"'));
  assert.match(qualify, /AWC_BLAZOR_PACKAGE_COMMIT: .*inputs\.source_sha \|\| github\.sha/);
  assert.ok(qualify.includes('SOURCE_SHA: ${{ inputs.source_sha || github.sha }}'));
  assert.ok(qualify.includes('--run-attempt "$GITHUB_RUN_ATTEMPT" --sha "$SOURCE_SHA"'));
  assert.ok(promote.indexOf(verify) < promote.indexOf('official-release.py check-run'));
  assert.doesNotMatch(promote, /ref: .*inputs\.source_sha/);
  assert.equal(promote.match(/--sha "\$EXPECTED_SHA"/g)?.length, 3);
  assert.ok(promote.includes('--source-sha "${SOURCE_SHA:-$EXPECTED_SHA}"'));
  assert.match(promote, /if: inputs\.source_sha != '' && inputs\.publish\s+run: python3 scripts\/blazor-nightly\.py require-unpublished "\$RELEASE_VERSION"/);
  assert.ok(promote.indexOf('require-unpublished') < promote.indexOf('uses: NuGet/login@v1'));
});

test('candidate stages promotion bytes only after existing qualification, with shared stable-version validation', () => {
  const qualification = readFileSync(
    new URL(
      '../../../../.github/workflows/blazor-qualification.yml',
      import.meta.url,
    ),
    'utf8',
  );
  assert.match(
    qualification,
    /official-release.py version "\$RELEASE_VERSION"/,
  );
  assert.ok(
    qualification.indexOf('official-release.py stage') >
      qualification.indexOf('Browser tests (Chromium, Firefox, WebKit)'),
  );
  assert.match(
    qualification,
    /name: blazor-official-release-\$\{\{ github.run_id \}\}-\$\{\{ github.run_attempt \}\}/,
  );
  assert.doesNotMatch(qualification, /NuGet\/login|dotnet nuget push/);
  assert.match(qualification, /packages\/AWCUI\.Blazor\.\[0-9\]\*\.nupkg/);
  assert.match(qualification, /packages\/AWCUI\.Blazor\.Ssr\.\[0-9\]\*\.nupkg/);
  assert.doesNotMatch(qualification, /packages\/Awc\.Blazor/);
});


test('promotion paths are initialized by the runner before provenance validation', (t) => {
  const workflow = readFileSync(new URL('../../../../.github/workflows/blazor-publish.yml', import.meta.url), 'utf8');
  const jobEnv = workflow.match(/    env:\n([\s\S]*?)    steps:\n/)?.[1];
  assert.ok(jobEnv, 'Promotion job environment exists');
  assert.doesNotMatch(jobEnv, /\brunner\./, 'Runner context is unavailable in job-level env');
  const setup = workflow.match(/      - name: Set promotion workspace paths\n        run: \|\n((?:          .*\n)+)/);
  assert.ok(setup, 'Initialize paths in a runner step');
  assert.ok(setup.index < workflow.indexOf('      - name: Validate inputs and fetch candidate provenance'));
  const scratch = mkdtempSync(join(tmpdir(), 'awc-promotion-paths-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const envFile = join(scratch, 'github-env');
  const runnerTemp = join(scratch, 'runner temp with spaces');
  writeFileSync(envFile, '');
  const script = setup[1].split('\n').map(line => line.slice(10)).join('\n');
  const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
    encoding: 'utf8', env: { ...process.env, RUNNER_TEMP: runnerTemp, GITHUB_ENV: envFile },
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(readFileSync(envFile, 'utf8').trimEnd().split('\n'), [
    `BUNDLE=${runnerTemp}/blazor-official-bundle`,
    `ARTIFACT_ZIP=${runnerTemp}/blazor-official-artifact.zip`,
    `PROVENANCE=${runnerTemp}/blazor-official-provenance`,
  ]);
});

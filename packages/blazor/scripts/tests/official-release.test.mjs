import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
  assert.doesNotMatch(
    workflow,
    /(?:npm|pnpm) (?:install|publish)|dotnet (?:build|pack|restore)|--skip-duplicate|set -x/,
  );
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
});

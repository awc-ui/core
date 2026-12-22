# Official AWCUI.Blazor NuGet release

## Automatic stable releases

**Nightly Blazor release** runs daily at 01:17 in Europe/Bucharest. In GitHub
Actions, **Run workflow** on `main` previews the queue without starting a
build or uploading packages.

The scheduler checks the 100 most recent GitHub releases for stable tags
starting at `v2.1.1`. It skips versions already present under both NuGet
IDs. If only one ID is present, follow the partial release procedure below.
An empty queue takes no build runners beyond the short scheduling job.

For each missing pair the scheduler checks the published Core version,
the tag commit and its ancestry on `main`. It can reuse a successful
candidate built directly on that commit. Otherwise it dispatches
**Build Blazor NuGet candidate** on `main` with the release commit pinned.
That workflow runs the .NET, consumer and browser checks independently of
pull requests, web CI, npm and documentation deployment.

A successful nightly candidate triggers **Publish official Blazor NuGet
packages** through a completion event. The promotion workflow checks the
candidate's dispatch SHA against GitHub and checks each package against
the release tag SHA. It verifies both NuGet IDs again before signing in
and publishes the two packages with their symbols. No laptop or local
credential is needed for the scheduled run.

Inspect all three workflows in Actions if a release is missing. For a
manual check of a pinned candidate, supply its dispatch SHA as
`candidate_sha` and its tag SHA as `source_sha`. Keep `publish` false for
a validation run.

## Manual releases and recovery

Local stable testing archives built from a dirty source snapshot may deliberately have a blank `RepositoryCommit`. They are not eligible for this official promotion gate. Do not patch their metadata to manufacture CI provenance; the hosted candidate must build and qualify its own archives from the declared commit.

## Candidate first

The first official candidate is `1.3.2`, reserved for the integrated Core and Blazor sources. Do not reuse the already published Core `1.3.1` identity for changed browser assets: constructor compatibility checks compare the declared Core version. A later npm publication of `1.3.2` must use this same implementation.

Run **Build Blazor NuGet candidate** (`blazor-package-candidate.yml`) on `main`, supplying the exact version, for example `1.3.2`. Prereleases such as `1.3.2-rc.1` remain supported. Versions must be SemVer without build metadata or numeric leading zeros. Version stamping happens in the candidate checkout only; this does not change npm publication. Main retains the currently published npm version until a separate npm release; the candidate stamps all eight npm manifests and the .NET version together before building. This prevents documentation and starter templates from advertising an npm version that has not been published.

The candidate calls the existing `blazor-qualification.yml`. Its existing build, script/.NET/package-content, browser and packed-consumer gates remain in place; this change adds no new runtime matrix or memory quota. Only after those steps succeed does it stage and upload:

```text
blazor-official-release-<run-id>-<run-attempt>
  AWCUI.Blazor.<version>.nupkg
  AWCUI.Blazor.Ssr.<version>.nupkg
  AWCUI.Blazor.<version>.snupkg
  AWCUI.Blazor.Ssr.<version>.snupkg
  SHA256SUMS
  official-release.json
```

Staging copies the existing archives, preserving their hashes. The manifest binds version, repository name/ID, run ID/attempt, commit SHA and all four hashes. Nuspec repository commits must identify that SHA; the candidate's existing version-stamping convention is the only intended checkout transformation. The ordinary qualification evidence artifact is also retained. Artifacts expire after 30 days: an expired or missing artifact cannot be promoted. Rerunning the candidate changes the attempt and requires its new bundle.

## Package identity migration

The install IDs are `AWCUI.Blazor` and `AWCUI.Blazor.Ssr`. Assemblies, C#
namespaces and project filenames remain `Awc.Blazor.*`, and public components
retain their `Md` names. Static assets stay under `_content/Awc.Blazor/v/<version>/`;
the initializer is `_content/Awc.Blazor/AWCUI.Blazor.lib.module.js`.

Earlier `Awc.Blazor` / `Awc.Blazor.Ssr` archives and their qualification results
remain historical evidence. Build and qualify a new candidate for the new IDs;
do not rename archives or reuse the old manifest as evidence for this pair.

## NuGet account and trust setup

An owner must configure this externally; credentials and ownership are not known to be configured here. On nuget.org, choose the intended user or organization owner and create a GitHub trusted-publishing policy for this repository, workflow filename **`blazor-publish.yml`**, and environment **`nuget`**. Use the NuGet profile username, not an email address. Configure narrowly scoped package permissions for `AWCUI.Blazor` and `AWCUI.Blazor.Ssr`.

The policy allowlist must contain these exact new IDs. This authorizes the
workflow to act for its NuGet owner; it does not reserve a package name or bypass
a registry reservation. A missing public package page is not proof that its ID
is eligible for this account.

For the first release of a new ID, the policy must permit **publishing new packages**, not only new versions. For subsequent releases it must also permit new versions of the owned IDs. Confirm ID availability/ownership and, for an organization policy, active membership. NuGet documents these scopes and any pending policy activation in its [trusted-publishing setup](https://learn.microsoft.com/en-us/nuget/nuget-org/trusted-publishing).

Create the GitHub environment `nuget`, restrict its deployment branches to `main`, and configure the intended release reviewers. Set environment secret `NUGET_USER` (preferred) or environment variable `NUGET_USER`; the secret takes precedence. Do not configure or print a long-lived API key. The workflow uses [`NuGet/login@v1`](https://github.com/NuGet/login) with `id-token: write` only on the promotion job, and exchanges the token after all archive checks pass. The short-lived key is passed through a masked step environment, never written to an artifact or NuGet configuration file.

Bootstrap uses the same validated promotion path. It does not require the package IDs to already exist and does not fall back to an unqualified local push. Missing permissions/trust are external setup failures to resolve before retrying.

## Validate, then publish deliberately

Open **Publish official Blazor NuGet packages** (`blazor-publish.yml`) on `main`. Supply the candidate run ID, its full 40-character commit SHA, and exact version. Leave `publish` **false** for the first run. This mode performs the downloads and validations but never calls NuGet login or push. Environment protection can still apply to this job.

The workflow obtains run/workflow/artifact metadata from GitHub's API using its read-only repository token. It checks workflow ID, exact workflow name/path, `workflow_dispatch`, `main`, expected SHA, successful completed conclusion, repository/head-repository name and ID, current run attempt, and unexpired unique artifact identity. It downloads that artifact's raw ZIP by ID and requires its SHA256 to equal the GitHub API digest **before extraction**. A mismatch fails the job. The extracted files must also match the authenticated ZIP byte-for-byte, so substituted archives cannot authenticate themselves by replacing their own checksum list and manifest. The candidate artifact cannot choose code to execute: validation runs from the trusted main dispatch commit.

The direct ZIP check is intentional: [`actions/download-artifact@v4`](https://github.com/actions/download-artifact/blob/v4/src/download-artifact.ts) warns on a digest mismatch rather than failing the job. That behavior alone is insufficient for this promotion gate.

Local bundle checks require the exact six-file inventory, no directories or symlinks, four matching SHA256 entries, the expected package IDs and version in all four nuspecs, matching repository commit, and SSR's exact dependency `[<version>]` on `AWCUI.Blazor`. Symbol identity/PDB presence are checked too. The full assembly, embedded-source and asset audit belongs to the successful candidate qualification; this small promotion validator does not rebuild that audit helper or the library.

Review the non-secret `blazor-promotion-check-<run-id>-<attempt>` artifact and workflow summary. When publication is separately authorized, dispatch the same inputs with `publish=true` and complete the configured environment review. The workflow first pushes the base and SSR `.nupkg` files with automatic symbols disabled, then explicitly pushes only their two `.snupkg` files. NuGet's [symbol publication documentation](https://learn.microsoft.com/en-us/nuget/create-packages/symbol-packages-snupkg) describes subsequent symbol validation/indexing. A completed push is not a claim that indexing has finished.

No `--skip-duplicate` is used: a conflict must not hide a different existing package. Publishing four files is not atomic. If it partially succeeds, retain this exact candidate and its promotion evidence, inspect which IDs/versions/symbols nuget.org accepted, and authorize a targeted recovery of only the missing original files. Do not repack the same version, substitute bytes, or treat a failed run as all-published. If bytes must change, prepare and qualify a new version. The ordinary workflow intentionally stops on a conflict rather than guessing recovery.

## Offline validation and tests

Python 3.9+ suffices for the validator; no SDK, npm install, network, token or account is required. With saved GitHub REST responses, the original downloaded artifact ZIP, and its six-file bundle:

```sh
python3 packages/blazor/scripts/official-release.py validate \
  --artifact-zip /absolute/path/to/original-artifact.zip \
  --bundle /absolute/path/to/downloaded-bundle --version 1.3.2 \
  --repository awc-ui/core --repository-id 123456 \
  --run-id 987654 --sha 0123456789abcdef0123456789abcdef01234567 \
  --run-json /absolute/path/to/provenance/run.json \
  --workflow-json /absolute/path/to/provenance/workflow.json \
  --artifacts-json /absolute/path/to/provenance/artifacts.json
```

Replace the example IDs/SHA with the expected candidate identity. `artifacts.json` is the array of API pages produced by `gh api --paginate --slurp`. The original ZIP comes from `gh api "repos/OWNER/REPO/actions/artifacts/ARTIFACT_ID/zip" > original-artifact.zip`; do not recreate it from extracted files. This validation command is read-only and has no publish mode. To extract into a new directory first, use `unpack` with the same arguments; it checks the external digest and exact six-file inventory before writing any file, and refuses an existing output directory. Offline responses are caller-provided evidence, not fresh GitHub authentication; the hosted workflow fetches its own authoritative responses. The whole artifact's GitHub digest is enforced independently of the four archive hashes.

Run the narrow regression suite without invoking a build:

```sh
node --test packages/blazor/scripts/tests/official-release.test.mjs
```

The fixtures contain synthetic archive payloads and REST responses. They exercise stable/prerelease acceptance, exact-byte staging and read-only dry run; reject wrong workflow/event/branch/SHA/repository/conclusion, stale/expired/duplicate artifacts, version/hash/manifest changes, extra files, invalid symbols and non-exact SSR dependency. The outer-ZIP regression rejects a coherently substituted package/checksum/manifest set that passed the earlier validator, plus digest mismatch before extraction and ZIP traversal/duplicate/symlink entries. No actual package is published or changed. The Node wrapper also checks the workflow's manual/main/OIDC ordering and separation from npm/build commands. These tests are automatically included by the existing script-test glob.

## Core installation-size baseline

The integrated runtime adds chart prerendering, form/overlay lifecycle helpers,
ARIA references and motion controls to the existing Core distributions. The
installation-size audit for PR #32 compared the actual registry 1.3.1 tarball
with the integrated package, without running package lifecycle scripts:

| Archive | Packed bytes | Unpacked bytes | Files |
| --- | ---: | ---: | ---: |
| Published Core 1.3.1 | 9,656,869 | 44,992,083 | 2,184 |
| Integrated local build | 9,963,229 | 46,447,391 | 2,228 |
| Installation limit | 10,000,000 | 47,000,000 | — |

The measured increase is 3.17% compressed and 3.23% unpacked. The inventory
contains no test, temporary, cache or extra raw-source trees; all 707 maps
reference the 321 included source files. Growth is distributed across the
existing CJS, ESM, custom-element, lazy-loader and hydrate outputs, plus their
maps/types. Browser bundle limits remain separate and passed.

The older CI artifact omitted generated `main-llm.md` and `skills/` files
(74,882 bytes), which already shipped in 1.3.1. The Core artifact now includes
them so downstream installation-size checks cover the full package. The limits
above cover that fuller measurement; the size assertion remains enforced by
`node scripts/verify-package-size.mjs`. The 30-minute retained-heap limit remains
5%; an archive-size baseline is not a memory-performance waiver.

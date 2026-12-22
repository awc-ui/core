"""Start Blazor qualification at night. A separate completion event promotes its exact output."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

REPO = "awc-ui/core"
CANDIDATE = "blazor-package-candidate.yml"
PROMOTION = "blazor-publish.yml"
PACKAGES = ("awcui.blazor", "awcui.blazor.ssr")
SEMVER = r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}"
SHA = r"[a-f0-9]{40}"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"]))


def public(url):
    return json.loads(subprocess.check_output([
        "curl", "--proto", "=https", "-fsS", "--max-time", "30", "--retry", "2", url
    ]))


def indexes():
    result = []
    for package in PACKAGES:
        versions = public(f"https://api.nuget.org/v3-flatcontainer/{package}/index.json")["versions"]
        require(isinstance(versions, list) and versions and all(isinstance(v, str) for v in versions),
                f"Invalid NuGet index for {package}")
        result.append(set(versions))
    return result


def unpublished(version, feeds):
    require(re.fullmatch(SEMVER, version), "Expected a stable version")
    present = [version in feed for feed in feeds]
    require(present[0] == present[1], f"Partial NuGet release {version}. Recover from the original bundle.")
    return not present[0]


def stable(release):
    return (release["draft"] is False and release["prerelease"] is False and release["published_at"]
            and re.fullmatch("v" + SEMVER, release["tag_name"]))


def verify_source(version, source):
    require(re.fullmatch(SEMVER, version) and re.fullmatch(SHA, source), "Invalid version or commit")
    tag = "v" + version
    release = api(f"releases/tags/{tag}")
    require(stable(release) and release["tag_name"] == tag, "Expected a published stable release")
    ref = api(f"git/ref/tags/{tag}")["object"]
    require(ref["type"] == "commit" and ref["sha"] == source, f"Unexpected commit for {tag}")
    main = os.environ["GITHUB_SHA"]
    require(re.fullmatch(SHA, main), "Invalid main SHA")
    if main != source:
        comparison = api(f"compare/{source}...{main}?per_page=1")
        require(comparison["merge_base_commit"]["sha"] == source, f"{tag} is not on main")
    package = public(f"https://registry.npmjs.org/@awc-ui%2fcore/{version}")
    require(package["name"] == "@awc-ui/core" and package["version"] == version, "Core is not published")


def dispatch(workflow, inputs, preview):
    print("Preview" if preview else "Dispatch", workflow, inputs, flush=True)
    if not preview:
        command = ["gh", "workflow", "run", workflow, "--repo", REPO, "--ref", "main"]
        for key, value in inputs.items():
            command.extend(["-f", f"{key}={value}"])
        subprocess.run(command, check=True)


def promote(run, version, source, preview):
    require(run["event"] == "workflow_dispatch" and run["head_branch"] == "main"
            and run["path"] == ".github/workflows/" + CANDIDATE
            and run["head_repository"]["full_name"] == run["repository"]["full_name"] == REPO,
            "Unexpected candidate origin")
    require(run["status"] == "completed" and run["conclusion"] == "success", "Qualification failed")
    dispatch(PROMOTION, {"candidate_run_id": run["id"], "candidate_sha": run["head_sha"],
                         "version": version, "source_sha": source, "publish": "true"}, preview)


def completed(run_id):
    run = api(f"actions/runs/{run_id}")
    match = re.fullmatch(f"Blazor v({SEMVER}) @ ({SHA})", run["display_title"])
    require(match and run["actor"]["login"] == "github-actions[bot]", "Not a nightly candidate")
    version, source = match.groups()
    verify_source(version, source)
    if unpublished(version, indexes()):
        promote(run, version, source, False)


def start(version, preview):
    source = api(f"git/ref/tags/v{version}")["object"]["sha"]
    verify_source(version, source)
    # Reuse an existing main qualification on this exact release (including
    # candidates started before scheduling was enabled). Promotion independently
    # authenticates the raw artifact, manifest, version, commit and all four files.
    runs = api(f"actions/workflows/{CANDIDATE}/runs?branch=main&event=workflow_dispatch&head_sha={source}")["workflow_runs"]
    for run in runs:
        if run["head_sha"] != source or run["conclusion"] != "success":
            continue
        if run["display_title"] not in ("Build Blazor NuGet candidate", f"Blazor v{version} @ {source}"):
            continue
        artifacts = api(f"actions/runs/{run['id']}/artifacts?per_page=100")["artifacts"]
        name = f"blazor-official-release-{run['id']}-{run['run_attempt']}"
        if any(a["name"] == name and not a["expired"] for a in artifacts):
            return promote(run, version, source, preview)
    dispatch(CANDIDATE, {"version": version, "source_sha": source}, preview)


def schedule(preview):
    feeds = indexes()
    # Earlier versions predate this release policy and include intentional gaps.
    releases = api("releases?per_page=100")
    failures = []
    for release in reversed(releases):
        if not stable(release):
            continue
        version = release["tag_name"][1:]
        if tuple(map(int, version.split("."))) < (2, 1, 1):
            continue
        try:
            if unpublished(version, feeds):
                start(version, preview)
        except (ValueError, KeyError, subprocess.CalledProcessError) as error:
            print(f"::error::Blazor {version}: {error}", file=sys.stderr)
            failures.append(version)
    require(not failures, f"Blazor releases needing attention: {failures}")
    print("Nightly queue checked.")


def main(args):
    if args and args[0] == "require-unpublished" and len(args) == 2:
        require(unpublished(args[1], indexes()), "Already published")
        return
    require(os.environ["GITHUB_REPOSITORY"] == REPO and os.environ["GITHUB_REF"] == "refs/heads/main",
            "Run only on the official main branch")
    if args:
        require(len(args) == 3 and args[0] == "verify-source", "Unexpected arguments")
        verify_source(args[1], args[2])
        return
    event = os.environ["GITHUB_EVENT_NAME"]
    if event == "workflow_run":
        completed(json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())["workflow_run"]["id"])
    else:
        require(event in ("schedule", "workflow_dispatch"), "Unexpected trigger")
        schedule(preview=event == "workflow_dispatch")


if __name__ == "__main__":
    main(sys.argv[1:])

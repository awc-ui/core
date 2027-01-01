#!/usr/bin/env python3
"""Offline NuGet promotion checks. Never builds, executes archives, logs in or pushes."""

import argparse
import hashlib
import json
import re
import shutil
import stat
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path, PurePosixPath

WORKFLOW_PATH = ".github/workflows/blazor-package-candidate.yml"
WORKFLOW_NAME = "Build Blazor NuGet candidate"
# NuGet identity is independent of the public assembly/namespace contract.
PACKAGE_ASSEMBLIES = {"AWCUI.Blazor": "Awc.Blazor", "AWCUI.Blazor.Ssr": "Awc.Blazor.Ssr"}
PACKAGE_IDS = tuple(PACKAGE_ASSEMBLIES)
MANIFEST = "official-release.json"
SEMVER = re.compile(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def version(value):
    match = SEMVER.fullmatch(value)
    require(len(value) <= 128 and match, "expected a SemVer version without build metadata")
    for label in (match.group(4) or "").split("."):
        require(not (label.isdigit() and len(label) > 1 and label[0] == "0"), "numeric prerelease identifiers cannot have leading zeros")
    return value


def identity(repository, repository_id, run_id, sha):
    require(re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repository), "invalid repository")
    require(repository_id > 0 and run_id > 0, "repository and run IDs must be positive")
    require(re.fullmatch(r"[0-9a-f]{40}", sha), "expected a full lowercase commit SHA")


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_json(path):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result, "duplicate JSON key")
            result[key] = value
        return result
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique)


def names(release_version):
    version(release_version)
    return [f"{package}.{release_version}.{extension}" for extension in ("nupkg", "snupkg") for package in PACKAGE_IDS]


def run_name_matches(name):
    """REST puts the run-name in `name`, so a pinned candidate reports its version and source SHA there."""
    return name == WORKFLOW_NAME or (type(name) is str and re.fullmatch(r"Blazor v\d+\.\d+\.\d+ @ [0-9a-f]{40}", name) is not None)


def check_run(run, workflow, artifact_pages, repository, repository_id, run_id, sha):
    """Inputs are REST responses fetched by the trusted promotion workflow, not artifact claims."""
    identity(repository, repository_id, run_id, sha)
    require(workflow.get("path") == WORKFLOW_PATH and workflow.get("name") == WORKFLOW_NAME, "wrong candidate workflow path/name")
    require(type(workflow.get("id")) is int and workflow["id"] > 0, "invalid workflow ID")
    require(workflow.get("state") == "active", "candidate workflow is not active")
    require(run.get("workflow_id") == workflow["id"] and run.get("path") == WORKFLOW_PATH and run_name_matches(run.get("name")), "wrong run workflow ID/path/name")
    require(run.get("id") == run_id, "wrong run ID")
    require(run.get("event") == "workflow_dispatch", "candidate must be manually dispatched")
    require(run.get("head_branch") == "main", "candidate must come from main")
    require(run.get("head_sha") == sha, "candidate SHA does not match expected SHA")
    require(run.get("status") == "completed" and run.get("conclusion") == "success", "candidate run must have completed successfully")
    require(run.get("pull_requests") == [], "pull-request candidate is not promotable")
    for field in ("repository", "head_repository"):
        repo = run.get(field, {})
        require(repo.get("id") == repository_id and repo.get("full_name") == repository, "candidate must belong to this repository, not a fork")
    attempt = run.get("run_attempt")
    require(type(attempt) is int and attempt > 0, "invalid run attempt")
    artifact_name = f"blazor-official-release-{run_id}-{attempt}"
    require(isinstance(artifact_pages, list), "expected paginated artifact API responses")
    candidates = [item for page in artifact_pages for item in page["artifacts"] if item.get("name") == artifact_name]
    require(len(candidates) == 1, "expected exactly one promotion artifact for the current run attempt")
    artifact = candidates[0]
    require(type(artifact.get("id")) is int and artifact["id"] > 0, "invalid artifact ID")
    require(artifact.get("expired") is False, "candidate artifact expired")
    require(re.fullmatch(r"sha256:[0-9a-f]{64}", artifact.get("digest", "")), "missing artifact SHA256 digest")
    expected_run = {
        "id": run_id, "repository_id": repository_id, "head_repository_id": repository_id,
        "head_branch": "main", "head_sha": sha,
    }
    require(all(artifact.get("workflow_run", {}).get(key) == value for key, value in expected_run.items()), "artifact does not belong to the expected candidate run")
    return {"artifact_id": artifact["id"], "artifact_name": artifact_name, "artifact_digest": artifact["digest"], "run_attempt": attempt}


def checksums(directory, expected):
    found = {}
    for line in (directory / "SHA256SUMS").read_text(encoding="ascii").splitlines():
        match = re.fullmatch(r"([0-9a-f]{64})  (?:\./)?([^/\\]+)", line)
        require(match, "invalid SHA256SUMS line")
        digest, name = match.groups()
        require(name in expected and name not in found, "unexpected or duplicate checksum file")
        found[name] = digest
    require(set(found) == set(expected), "checksum inventory must contain exactly four archives")
    return found


def metadata(path, package_id, release_version, repository, sha):
    require(package_id in PACKAGE_ASSEMBLIES, "unexpected package ID")
    assembly_name = PACKAGE_ASSEMBLIES[package_id]
    with zipfile.ZipFile(path) as archive:
        entries = archive.infolist()
        paths = [entry.filename for entry in entries]
        require(len(paths) == len(set(paths)), "duplicate ZIP entries")
        for entry in entries:
            name = entry.filename
            require(not (name.startswith("/") or "\\" in name or ":" in name or ".." in PurePosixPath(name).parts), "unsafe ZIP entry")
            require(not stat.S_ISLNK(entry.external_attr >> 16), "symlink ZIP entry")
        specs = [entry for entry in entries if entry.filename.lower().endswith(".nuspec")]
        require(len(specs) == 1 and specs[0].filename == f"{package_id}.nuspec", "unexpected nuspec identity")
        require(specs[0].file_size <= 1024 * 1024, "nuspec is too large")
        xml = archive.read(specs[0]).decode("utf-8-sig")
        require("<!DOCTYPE" not in xml.upper() and "<!ENTITY" not in xml.upper(), "nuspec entities are not allowed")
        root = ET.fromstring(xml)
        require(root.tag.rsplit("}", 1)[-1] == "package", "invalid nuspec root")
        metas = root.findall("{*}metadata")
        require(len(metas) == 1, "expected one nuspec metadata element")
        meta = metas[0]
        for field, expected in (("id", package_id), ("version", release_version)):
            values = meta.findall("{*}" + field)
            require(len(values) == 1 and values[0].text == expected, f"nuspec {field} mismatch")
        repos = meta.findall("{*}repository")
        require(len(repos) == 1 and repos[0].get("type") == "git" and repos[0].get("url") == f"https://github.com/{repository}" and repos[0].get("commit") == sha, "nuspec repository/commit mismatch")
        dependencies = meta.findall(".//{*}dependency")
        if package_id == "AWCUI.Blazor.Ssr":
            require(len(dependencies) == 1 and dependencies[0].get("id") == "AWCUI.Blazor" and dependencies[0].get("version") == f"[{release_version}]", "SSR must depend on exactly this AWCUI.Blazor version")
        else:
            require(not any(dep.get("id", "").lower().startswith(("awc.blazor", "awcui.blazor")) for dep in dependencies), "base package must not depend on SSR/testing")
        if path.suffix == ".snupkg":
            types = meta.findall("{*}packageTypes/{*}packageType")
            require(len(types) == 1 and types[0].get("name") == "SymbolsPackage", "expected SymbolsPackage")
            require(f"lib/net10.0/{assembly_name}.pdb" in paths, "symbol archive has no PDB for the expected net10.0 assembly")
            require([name for name in paths if name.lower().endswith(".pdb")] == [f"lib/net10.0/{assembly_name}.pdb"], "unexpected symbol assembly")
        else:
            require([name for name in paths if name.lower().endswith(".dll")] == [f"lib/net10.0/{assembly_name}.dll"], "expected only the contracted net10.0 assembly")


def check_archives(directory, release_version, repository, sha, with_manifest):
    expected = names(release_version)
    allowed = set(expected) | {"SHA256SUMS"} | ({MANIFEST} if with_manifest else set())
    require(directory.is_dir() and not directory.is_symlink(), "expected a real bundle directory")
    require({p.name for p in directory.iterdir()} == allowed, "bundle must contain only the four archives, SHA256SUMS and release manifest")
    require(all(p.is_file() and not p.is_symlink() for p in directory.iterdir()), "bundle entries must be regular files")
    hashes = checksums(directory, expected)
    for name in expected:
        path = directory / name
        require(sha256(path) == hashes[name], f"SHA256 mismatch: {name}")
        package_id = next(package for package in PACKAGE_IDS if name in
                          (f"{package}.{release_version}.nupkg", f"{package}.{release_version}.snupkg"))
        metadata(path, package_id, release_version, repository, sha)
    return hashes


def stage(args):
    identity(args.repository, args.repository_id, args.run_id, args.sha)
    require(args.run_attempt > 0, "invalid run attempt")
    hashes = check_archives(args.packages, args.version, args.repository, args.sha, False)
    manifest = {"schema": 1, "version": args.version, "repository": args.repository,
                "repository_id": args.repository_id, "run_id": args.run_id,
                "run_attempt": args.run_attempt, "head_sha": args.sha, "files": hashes}
    # Never overwrite an earlier bundle or mutate qualified package inputs.
    args.output.mkdir(parents=True, exist_ok=False)
    for name in [*hashes, "SHA256SUMS"]:
        shutil.copyfile(args.packages / name, args.output / name)
    (args.output / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    require(check_archives(args.output, args.version, args.repository, args.sha, True) == hashes, "copy changed archive bytes")
    return manifest


def run_check(args):
    return check_run(read_json(args.run_json), read_json(args.workflow_json), read_json(args.artifacts_json),
                     args.repository, args.repository_id, args.run_id, args.sha)


def authenticated_zip(args, run):
    # GitHub's API digest authenticates the raw upload ZIP, not the self-authored
    # checksums inside it. Fail before opening/extracting even a self-consistent substitution.
    require(args.artifact_zip.is_file() and not args.artifact_zip.is_symlink(), "expected a regular artifact ZIP")
    require("sha256:" + sha256(args.artifact_zip) == run["artifact_digest"], "GitHub artifact ZIP SHA256 mismatch")
    archive = zipfile.ZipFile(args.artifact_zip)
    try:
        expected = set(names(args.version)) | {"SHA256SUMS", MANIFEST}
        entries = archive.infolist()
        require(len(entries) == len(expected) and {entry.filename for entry in entries} == expected,
                "artifact ZIP must contain exactly the six flat bundle files")
        require(all(not entry.is_dir() and stat.S_IFMT(entry.external_attr >> 16) in (0, stat.S_IFREG) for entry in entries),
                "artifact ZIP entries must be regular files")
        return archive
    except Exception:
        archive.close()
        raise


def unpack(args):
    run = run_check(args)
    with authenticated_zip(args, run) as archive:
        # No extractall: only exact allowlisted basenames can reach a fresh directory.
        args.bundle.mkdir(parents=True, exist_ok=False)
        for entry in archive.infolist():
            with archive.open(entry) as source, (args.bundle / entry.filename).open("xb") as target:
                shutil.copyfileobj(source, target)
    return {"status": "authenticated-zip-unpacked", **run}


def validate(args):
    # GitHub authenticates the workflow's main dispatch SHA. For a pinned release
    # the nuspecs and staged manifest instead identify the verified tag commit.
    run = run_check(args)
    source_sha = args.source_sha if args.source_sha is not None else args.sha
    identity(args.repository, args.repository_id, args.run_id, source_sha)
    with authenticated_zip(args, run) as archive:
        hashes = check_archives(args.bundle, args.version, args.repository, source_sha, True)
        expected = {"schema": 1, "version": args.version, "repository": args.repository,
                    "repository_id": args.repository_id, "run_id": args.run_id,
                    "run_attempt": run["run_attempt"], "head_sha": source_sha, "files": hashes}
        require(read_json(args.bundle / MANIFEST) == expected, "release manifest does not match qualified run/version/files")
        for entry in archive.infolist():
            require(hashlib.sha256(archive.read(entry)).hexdigest() == sha256(args.bundle / entry.filename),
                    "bundle differs from authenticated artifact ZIP")
    return {"status": "validated-only", "version": args.version, "head_sha": args.sha,
            "source_sha": source_sha, **run, "files": hashes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    version_parser = sub.add_parser("version")
    version_parser.add_argument("version", type=version)
    for command in ("stage", "check-run", "unpack", "validate"):
        p = sub.add_parser(command)
        p.add_argument("--repository", required=True)
        p.add_argument("--repository-id", required=True, type=int)
        p.add_argument("--run-id", required=True, type=int)
        p.add_argument("--sha", required=True)
        if command in ("stage", "unpack", "validate"):
            p.add_argument("--version", required=True, type=version)
        if command == "stage":
            p.add_argument("--packages", required=True, type=Path)
            p.add_argument("--output", required=True, type=Path)
            p.add_argument("--run-attempt", required=True, type=int)
        else:
            for name in ("run", "workflow", "artifacts"):
                p.add_argument(f"--{name}-json", required=True, type=Path)
        if command in ("unpack", "validate"):
            p.add_argument("--bundle", required=True, type=Path)
            p.add_argument("--artifact-zip", required=True, type=Path)
        if command == "validate":
            p.add_argument("--source-sha", help="Verified stable release commit for package metadata (defaults to --sha)")
    args = parser.parse_args()
    result = {"version": args.version} if args.command == "version" else {"stage": stage, "check-run": run_check, "unpack": unpack, "validate": validate}[args.command](args)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, zipfile.BadZipFile, ET.ParseError) as error:
        print(f"official-release: {error}", file=sys.stderr)
        sys.exit(1)

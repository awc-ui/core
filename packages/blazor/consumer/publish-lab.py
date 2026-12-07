#!/usr/bin/env python3
"""Publish the laboratory against an exact NuGet pair for browser qualification."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import xml.etree.ElementTree as ET
import zipfile

sys.dont_write_bytecode = True
import run as consumer

PROVIDER = "AWCUI.Blazor.Ssr"
SERVER = "Awc.Blazor.Prototype"
CLIENT = "Awc.Blazor.Prototype.Client"
TESTING = "Awc.Blazor.Testing"


def one_package(feed, package_id):
    packages = list(feed.glob(f"{package_id}.[0-9]*.nupkg"))
    consumer.require(len(packages) == 1, f"Expected one {package_id} package in {feed}")
    return packages[0]


def sha256(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--packages", type=Path, required=True)
    parser.add_argument("--output-root", type=Path, required=True, help="New directory for isolated restore and publish")
    parser.add_argument("--dependency-source", default=consumer.NUGET)
    parser.add_argument("--dotnet", default="dotnet")
    args = parser.parse_args()

    feed = args.packages.resolve(strict=True)
    archives = {key: one_package(feed, key) for key in (consumer.PACKAGE, PROVIDER)}
    output = args.output_root.resolve()
    output.mkdir(parents=True)
    source = args.dependency_source
    if "://" not in source:
        source = str(Path(source).resolve(strict=True))
    version = consumer.stage_package(archives[consumer.PACKAGE], output, source)
    provider = archives[PROVIDER]
    with zipfile.ZipFile(provider) as archive:
        metadata = ET.fromstring(archive.read(f"{PROVIDER}.nuspec")).find("{*}metadata")
    consumer.require(metadata.findtext("{*}id") == PROVIDER and metadata.findtext("{*}version") == version,
                     "The SSR and browser packages must have the same version")
    shutil.copyfile(provider, output / "feed" / provider.name)
    config_path = output / "NuGet.Config"
    config = ET.parse(config_path)
    ET.SubElement(config.find(".//packageSource[@key='packed-awc']"), "package", pattern=PROVIDER)
    config.write(config_path, encoding="utf-8", xml_declaration=True)

    repo = Path(__file__).resolve().parents[3]
    lab = repo / "apps/test-blazor"
    project = lab / "server" / f"{SERVER}.csproj"
    artifacts = output / "artifacts"
    package_cache = output / "packages"
    publish = output / "publish"
    env = dict(os.environ, NUGET_PACKAGES=str(package_cache), DOTNET_GENERATE_ASPNET_CERTIFICATE="false")
    fixtures = output / "lab-assets"
    options = [f"-p:AwcQualificationVersion={version}", f"-p:ArtifactsPath={artifacts}",
               f"-p:AwcQualificationLabAssets={fixtures}"]
    # Laboratory-only assets come from source and are fingerprinted by MSBuild.
    consumer.run(["node", lab / "scripts/stage-assets.mjs", fixtures], lab, env)
    adapter = Path("tabs/adapter.mjs")
    adapter_digest = sha256(fixtures / adapter)
    consumer.run([args.dotnet, "restore", project, "--configfile", config_path, *options], lab, env)

    expected = {SERVER: (consumer.PACKAGE, PROVIDER), CLIENT: (consumer.PACKAGE,), TESTING: (consumer.PACKAGE,)}
    verified = set()
    for assets in artifacts.glob("obj/*/project.assets.json"):
        graph = json.loads(assets.read_text(encoding="utf-8"))
        name = graph["project"]["restore"]["projectName"]
        consumer.require(name in expected, f"Unexpected source project in the package-qualified lab: {name}")
        libraries = {key.casefold(): value for key, value in graph["libraries"].items()}
        for package_id in expected[name]:
            consumer.require(libraries.get(f"{package_id}/{version}".casefold(), {}).get("type") == "package",
                             f"{name} did not restore {package_id} {version} as a package")
        if name != SERVER:
            consumer.require(not any(key.startswith(PROVIDER.casefold() + "/") for key in libraries),
                             f"{name} unexpectedly references the server-only package")
        verified.add(name)
    consumer.require(verified == expected.keys(), f"Expected the three lab project asset maps, got {sorted(verified)}")

    digests = {package_id: sha256(file) for package_id, file in archives.items()}
    for package_id, digest in digests.items():
        restored = list((package_cache / package_id.lower()).glob("*/*.nupkg"))
        consumer.require(len(restored) == 1 and sha256(restored[0]) == digest,
                         f"Restored {package_id} differs from the candidate archive")

    consumer.run([args.dotnet, "publish", project, "-c", "Release", "--no-restore", "-o", publish,
                  "-p:TreatWarningsAsErrors=true", "-p:ILLinkTreatWarningsAsErrors=true", *options], lab, env)
    consumer.require(sha256(publish / "wwwroot/awc" / adapter) == adapter_digest,
                     "Published Tabs adapter differs from the isolated staged asset")
    print(f"Published Tabs adapter SHA256: {adapter_digest}", flush=True)
    (publish / "awc-qualification-package-digests.json").write_text(json.dumps(digests, indent=2) + "\n", encoding="utf-8")
    print(f"Published package-qualified laboratory: {publish}", flush=True)


if __name__ == "__main__":
    main()

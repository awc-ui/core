#!/usr/bin/env python3
"""Compile the complete public Md surface and smoke a NuGet-only Server catalog."""

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
import zipfile

# Reuse setup utilities without changing the existing baseline runner's semantics.
import run as baseline

HERE = Path(__file__).resolve().parent
PROVIDER = "AWCUI.Blazor.Ssr"
ENGINES = ("chromium", "firefox", "webkit")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def require_clean_consumer(app):
    for path in app.rglob("*"):
        if not path.is_file() or path.suffix not in (".csproj", ".razor", ".cs", ".props", ".targets"):
            continue
        text = path.read_text(encoding="utf-8-sig")
        baseline.require(not re.search(r"<ProjectReference\b|<NoWarn\b|#pragma\s+warning\s+disable|SuppressMessage", text),
                         f"Consumer contains a source reference or diagnostic suppression: {path}")


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", required=True, type=Path, help="exact existing AWCUI.Blazor .nupkg")
    parser.add_argument("--prerender", action="store_true", help="verify Interactive Server prerender with the private SSR provider")
    parser.add_argument("--ssr-package", type=Path, help="exact matching AWCUI.Blazor.Ssr .nupkg; required with --prerender")
    parser.add_argument("--node", help="SSR Node executable (default: node on PATH); requires --prerender")
    parser.add_argument("--base-path", default="", help="mount the generated consumer under a path such as /portal")
    parser.add_argument("--dotnet", default="dotnet", help=".NET 10 SDK executable")
    parser.add_argument("--dependency-source", default=baseline.NUGET, help="framework NuGet source or read-only local feed")
    parser.add_argument("--browser-engine", action="append", choices=ENGINES,
                        help="repeat to select engines (default: all three with --prerender, Chromium otherwise)")
    parser.add_argument("--compile-only", action="store_true", help="publish only; records browser as not run")
    parser.add_argument("--scratch-parent", type=Path, default=Path(tempfile.gettempdir()))
    args = parser.parse_args(argv)
    if args.base_path and not re.fullmatch(r"(?:/[A-Za-z0-9_-]+)+", args.base_path):
        parser.error("--base-path must be an absolute URL path of letters, digits, underscores, and dashes")
    if args.prerender and not args.ssr_package:
        parser.error("--prerender requires --ssr-package")
    if not args.prerender and (args.ssr_package or args.node):
        parser.error("--ssr-package and --node require --prerender")
    args.browser_engine = list(dict.fromkeys(args.browser_engine or (ENGINES if args.prerender else ["chromium"])))
    return args


def stage_catalog_packages(package, provider, root, dependency):
    version = baseline.stage_package(package, root, dependency)
    if provider is not None:
        with zipfile.ZipFile(provider) as archive:
            metadata = ET.fromstring(archive.read(f"{PROVIDER}.nuspec")).find("{*}metadata")
            baseline.require(metadata is not None and metadata.findtext("{*}id") == PROVIDER
                             and metadata.findtext("{*}version") == version,
                             "The two NuGet packages must have matching identities and versions")
            dependencies = [item for item in metadata.findall(".//{*}dependency")
                            if item.get("id", "").lower() == baseline.PACKAGE.lower()]
            baseline.require(dependencies and all(item.get("version") == f"[{version}]" for item in dependencies),
                             "The SSR package must require the exact base package version")
        shutil.copyfile(provider, root / "feed" / provider.name)
        config_path = root / "NuGet.Config"
        config = ET.parse(config_path)
        mapping = config.find(".//packageSource[@key='packed-awc']")
        ET.SubElement(mapping, "package", pattern=PROVIDER)
        config.write(config_path, encoding="utf-8", xml_declaration=True)
    return version


def configure_catalog(app, project, version, prerender):
    if prerender:
        project.write_text(baseline.insert_once(
            project.read_text(), f'<PackageReference Include="{baseline.PACKAGE}" Version="{version}" />',
            f'<PackageReference Include="{baseline.PACKAGE}" Version="[{version}]" />\n'
            f'    <PackageReference Include="{PROVIDER}" Version="[{version}]" />'))
        program = app / "Program.cs"
        program.write_text(baseline.insert_once(
            program.read_text(), "builder.Services.AddAwcBlazor();",
            'builder.Services.AddAwcBlazorSsr(options => options.NodePath = builder.Configuration["CatalogSsrNodePath"]);'))
    template = (HERE / "PackedCatalog.razor.in").read_text()
    baseline.require(template.count("__CATALOG_PRERENDER__") == 1, "Missing or duplicated catalog render mode token")
    (app / "Components/Pages/PackedCatalog.razor").write_text(
        template.replace("__CATALOG_PRERENDER__", str(prerender).lower()))


def verify_catalog_restore(app, version, prerender):
    if not prerender:
        baseline.verify_resolved_packages(app, "Server", version)
    assets = json.loads((app / "obj/project.assets.json").read_text())
    libraries = assets["libraries"]
    baseline.require(not any(item.get("type") == "project" for item in libraries.values()),
                     "Restore resolved a source project")
    expected = {f"{baseline.PACKAGE}/{version}"}
    if prerender:
        expected.add(f"{PROVIDER}/{version}")
    actual = {name for name in libraries if name.split("/", 1)[0].lower()
              in (baseline.PACKAGE.lower(), PROVIDER.lower(), *baseline.LEGACY_PACKAGES)}
    baseline.require(actual == expected and all(libraries[name].get("type") == "package" for name in expected),
                     f"Restore did not resolve the exact catalog package set: {actual}")


def main(argv=None):
    args = parse_args(argv)
    package = args.package.resolve(strict=True)
    provider = args.ssr_package.resolve(strict=True) if args.prerender else None
    parent = args.scratch_parent.resolve(strict=True)
    baseline.require(not any((path / ".git").exists() for path in (parent, *parent.parents)),
                     "Consumer scratch must be outside a Git checkout")
    dotnet = shutil.which(args.dotnet)
    baseline.require(dotnet, f"Cannot find .NET SDK: {args.dotnet}")
    dependency = args.dependency_source
    if "://" not in dependency:
        dependency = str(Path(dependency).resolve(strict=True))
    root = Path(tempfile.mkdtemp(prefix="awc-catalog-delivery-", dir=parent))
    print(f"Evidence directory: {root}", flush=True)
    report = {
        "schemaVersion": 1,
        "scope": "local-catalog-delivery-smoke",
        "startedAt": datetime.now(timezone.utc).isoformat(),
        "profile": {"mode": "Server", "basePath": args.base_path or "/", "prerender": args.prerender, "provider": "SSR" if args.prerender else "Browser-only"},
        "package": {"file": str(package), "sha256": digest(package)},
        "browserEngines": args.browser_engine,
        "dependencySource": dependency, "inputs": {}, "checks": [], "browser": "not-run", "status": "running",
    }
    phase = "setup"

    def execute(name, command, cwd, timeout=300):
        nonlocal phase
        phase = name
        log = root / f"{name}.log"
        print(f"{name}: {log}", flush=True)
        started = time.monotonic()
        with log.open("w") as output:
            process = subprocess.run(list(map(str, command)), cwd=cwd, env=env,
                                     stdout=output, stderr=subprocess.STDOUT, timeout=timeout)
        report["checks"].append({"name": name, "exitCode": process.returncode,
                                 "durationSeconds": round(time.monotonic() - started, 3), "command": list(map(str, command)),
                                 "workingDirectory": str(cwd), "log": str(log)})
        if process.returncode:
            print("\n".join(log.read_text().splitlines()[-25:]), flush=True)
            raise RuntimeError(f"{name} exited {process.returncode}; see {log}")

    try:
        sdk_pin = HERE.parent / "global.json"
        (root / "global.json").write_text(json.dumps({"sdk": json.loads(sdk_pin.read_text())["sdk"]}))
        env = dict(os.environ, DOTNET_CLI_HOME=str(root / "dotnet-home"), NUGET_PACKAGES=str(root / "packages"),
                   NUGET_HTTP_CACHE_PATH=str(root / "nuget-http"), DOTNET_GENERATE_ASPNET_CERTIFICATE="false",
                   DOTNET_CLI_TELEMETRY_OPTOUT="1")
        node = None
        if provider is not None:
            report["ssrPackage"] = {"file": str(provider), "sha256": digest(provider)}
            node = shutil.which(args.node or "node")
            baseline.require(node, f"Cannot find SSR Node executable: {args.node or 'node'}")
            node = str(Path(node).resolve(strict=True))
            env["CatalogSsrNodePath"] = node
            report["node"] = {"path": node, "version": subprocess.check_output(
                [node, "--version"], env=env, text=True, timeout=15).strip()}
        sdk = subprocess.check_output([dotnet, "--version"], cwd=root, env=env, text=True).strip()
        baseline.require(sdk.startswith("10."), f"Expected .NET 10 SDK, got {sdk}")
        report["sdk"] = sdk
        execute("runtimes", [dotnet, "--list-runtimes"], root)
        version = stage_catalog_packages(package, provider, root, dependency)
        baseline.require(digest(root / "feed" / package.name) == report["package"]["sha256"], "Staged package digest changed")
        report["package"]["version"] = version
        if provider is not None:
            baseline.require(digest(root / "feed" / provider.name) == report["ssrPackage"]["sha256"], "Staged SSR package digest changed")
            report["ssrPackage"]["version"] = version
        inputs = [Path(__file__), HERE / "run.py", HERE / "CatalogCompile.cs.in", HERE / "PackedCatalog.razor.in",
                  HERE / "browser-catalog.mjs", HERE / "catalog-interaction-probe.mjs", HERE / "catalog-prerender.mjs", HERE / "PackedField.razor.in", HERE / "PackedForm.razor.in",
                  HERE.parent / "README.md", sdk_pin]
        if args.prerender:
            inputs.append(HERE.parent / "src/Awc.Blazor.Ssr/README.md")
        report["inputs"] = {str(path): digest(path) for path in inputs}
        app = root / "app"
        execute("template", [dotnet, "new", "blazor", "-n", baseline.APP, "-o", app, "-f", "net10.0",
                              "--interactivity", "Server", "--no-restore"], root)
        project = baseline.apply_setup(app, "Server", version, args.base_path, browser_only=not args.prerender)
        shutil.copyfile(HERE / "CatalogCompile.cs.in", app / "CatalogCompile.cs")
        configure_catalog(app, project, version, args.prerender)
        # Fail at startup even when no browser is requested if the explicit public
        # inventory is incomplete. Reflection compares coverage; it cannot conceal a
        # missing/Experimental type because all entries are direct typeof references.
        program = app / "Program.cs"
        program.write_text(baseline.insert_once(
            program.read_text(), "var builder = WebApplication.CreateBuilder(args);",
            "PackedConsumer.CatalogCompile.Verify();\nvar builder = WebApplication.CreateBuilder(args);"))
        readme = (HERE.parent / "README.md").read_text()
        standalone = [snippet for snippet in re.findall(r"^```razor server-catalog\n(.*?)^```$", readme, re.M | re.S)
                      if "@code {" in snippet]
        for index, snippet in enumerate(standalone, 1):
            (app / f"Components/ReadmeExamples/ServerCatalog{index}.razor").write_text(snippet)
        report["serverReadmeExamples"] = len(standalone)
        require_clean_consumer(app)
        execute("restore", [dotnet, "restore", project, "--configfile", root / "NuGet.Config", "-p:NuGetAudit=false"], app)
        verify_catalog_restore(app, version, args.prerender)
        execute("publish", [dotnet, "publish", project, "-c", "Release", "--no-restore",
                            "-p:TreatWarningsAsErrors=true", "-p:ILLinkTreatWarningsAsErrors=true",
                            "-o", root / "publish"], app)
        phase = "installed-inventory"
        with baseline.published_server(dotnet, root / "publish", env, root / "server.log") as origin:
            report["checks"].append({"name": "installed-inventory", "status": "passed"})
            if not args.compile_only:
                phase = "browser"
                node = node or shutil.which("node")
                baseline.require(node, "Node is required for the browser hook")
                command = [node, HERE / "browser-catalog.mjs", "--url", origin + args.base_path + "/packed-catalog", "--artifacts", root]
                if args.prerender:
                    command.append("--prerender")
                for engine in args.browser_engine:
                    command.extend(["--browser-engine", engine])
                report["browser"] = "running"
                execute("browser", command, HERE, timeout=900 if args.prerender else 600)
                report["browser"] = "passed"
        changed_inputs = [name for name, sha in report["inputs"].items() if digest(Path(name)) != sha]
        baseline.require(not changed_inputs, f"Consumer inputs changed during execution: {changed_inputs}")
        report["status"] = "passed"
    except Exception as error:
        if report["browser"] == "running":
            report["browser"] = "failed"
        report.update(status="failed", failedPhase=phase, error=str(error))
        print(str(error), flush=True)
    finally:
        report["finishedAt"] = datetime.now(timezone.utc).isoformat()
        (root / "catalog-result.json").write_text(json.dumps(report, indent=2) + "\n")
        print(f"Result: {root / 'catalog-result.json'}", flush=True)
    return 0 if report["status"] == "passed" else 1


if __name__ == "__main__":
    raise SystemExit(main())

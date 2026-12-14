#!/usr/bin/env python3
"""Prove the SSR NuGet package in an external, stock Blazor Web App."""

import argparse
import hashlib
from html.parser import HTMLParser
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener
import xml.etree.ElementTree as ET
import zipfile

sys.dont_write_bytecode = True
import run as consumer

PROVIDER = "AWCUI.Blazor.Ssr"
TARGET_FRAMEWORKS = {"net10.0": 10, "net11.0": 11}
NET11_SDK = {"version": "11.0.100", "rollForward": "latestPatch", "allowPrerelease": False}
PRIVATE_FILES = {
    "attributes.mjs", "worker.mjs", "framing.mjs", "renderer-core.mjs",
    "catalog-renderer.mjs", "catalog-children.mjs", "catalog-data.mjs", "catalog-table.mjs", "catalog-metadata.generated.json",
    "core-package.json", "hydrate.sha256", "hydrate/index.mjs",
}


def verify_sdk_family(sdk, target_framework):
    major = TARGET_FRAMEWORKS[target_framework]
    consumer.require(re.fullmatch(rf"{major}\.\d+\.\d+", sdk),
                     f"Expected a released .NET {major} SDK for {target_framework}, got {sdk!r}")


def select_sdk(dotnet, root, env, target_framework):
    pin_path = root / "global.json"
    if target_framework == "net10.0":
        shutil.copyfile(consumer.HERE.parent / "global.json", pin_path)
    else:
        pin_path.write_text(json.dumps({"sdk": NET11_SDK}, indent=2) + "\n", encoding="utf-8")
    pin = json.loads(pin_path.read_text(encoding="utf-8"))["sdk"]["version"]
    print(f"Selected TFM {target_framework}, SDK pin {pin}", flush=True)
    sdk = subprocess.run([dotnet, "--version"], cwd=root, env=env, text=True, capture_output=True)
    consumer.require(sdk.returncode == 0,
                     f"Could not select SDK {pin} for {target_framework} using {dotnet}\n{sdk.stdout}{sdk.stderr}")
    selected = sdk.stdout.strip()
    verify_sdk_family(selected, target_framework)
    print(f"PASS: selected .NET SDK {selected} for {target_framework}", flush=True)
    return selected


def verify_published_runtime(publish, target_framework):
    file = publish / f"{consumer.APP}.runtimeconfig.json"
    options = json.loads(file.read_text(encoding="utf-8"))["runtimeOptions"]
    consumer.require(options.get("tfm") == target_framework, f"{file} did not target {target_framework}")
    frameworks = {entry["name"]: entry["version"] for entry in options["frameworks"]}
    major = TARGET_FRAMEWORKS[target_framework]
    for name in ("Microsoft.NETCore.App", "Microsoft.AspNetCore.App"):
        consumer.require(frameworks.get(name, "").startswith(f"{major}."),
                         f"Expected {name} {major} for {target_framework}, got {frameworks.get(name)}")
    return frameworks


def verify_browser_runtime(root, target_framework, sdk, mode, visit, navigation_profile):
    verify_sdk_family(sdk, target_framework)
    verify_published_runtime(root / "publish", target_framework)
    report = root / (f"ssr-browser-{visit}.json" if visit else "ssr-browser.json")
    results = json.loads(report.read_text(encoding="utf-8"))
    consumer.require(set(results) == {"chromium", "firefox", "webkit"}, f"Missing browser results in {report}")
    major = TARGET_FRAMEWORKS[target_framework]
    expected_runtime = ("Server" if visit == "cold" else "WebAssembly") if mode == "Auto" else mode
    topology = "persistent-root" if navigation_profile == "persistent-root" else "stock"
    for engine, result in results.items():
        consumer.require(result.get("status") == "passed" and result.get("dotnetMajor") == major
                         and result.get("runtime") == expected_runtime
                         and result.get("mode") == mode and result.get("autoVisit") == (visit or None)
                         and result.get("targetFramework", target_framework) == target_framework,
                         f"{engine} {mode} {visit}: expected passing {expected_runtime} evidence on "
                         f"{target_framework} (SDK {sdk}) in {report}")
        consumer.require(result.get("navigationTopology") == topology,
                         f"{engine} {mode} {visit}: expected navigation profile {navigation_profile} in {report}")
        if navigation_profile == "full-only":
            full = result.get("fullNavigation")
            consumer.require("enhanced" not in result and isinstance(full, list) and len(full) == 2
                             and all(leg.get("newDocument") is True for leg in full),
                             f"{engine} {mode} {visit}: full-only must verify both document reloads in {report}")
        elif navigation_profile == "persistent-root" and result.get("prerendering") == "on":
            enhanced = result.get("enhanced", {})
            consumer.require(enhanced.get("stayedInDocument") is True and enhanced.get("retainedRendererRoot") is True,
                             f"{engine} {mode} {visit}: expected a retained renderer root in {report}")
    for result in results.values():
        result["targetFramework"] = target_framework
        result["navigationTopology"] = topology
    staged = report.with_suffix(".json.tmp")
    try:
        staged.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
        staged.replace(report)
    finally:
        staged.unlink(missing_ok=True)
    print(f"PASS: Chromium, Firefox and WebKit verified {expected_runtime} on {target_framework} (SDK {sdk})"
          f", navigation profile {navigation_profile}"
          + (f" (Auto {visit})" if visit else ""), flush=True)
    return {engine: {"dotnetMajor": result["dotnetMajor"], "runtime": result["runtime"],
                     "targetFramework": target_framework, "navigationTopology": topology,
                     "navigationProfile": navigation_profile}
            for engine, result in results.items()}


def stage_packages(base, provider, root, source):
    version = consumer.stage_package(base, root, source)
    with zipfile.ZipFile(provider) as archive:
        metadata = ET.fromstring(archive.read(f"{PROVIDER}.nuspec")).find("{*}metadata")
        consumer.require(metadata.findtext("{*}id") == PROVIDER and metadata.findtext("{*}version") == version,
                         "The two NuGet packages must have matching versions")
        dependencies = metadata.findall(".//{*}dependency")
        consumer.require(any(item.get("id") == consumer.PACKAGE and item.get("version") == f"[{version}]"
                             for item in dependencies), "The SSR package must require the exact base package version")
        consumer.require("lib/net10.0/Awc.Blazor.Ssr.xml" in archive.namelist(),
                         "The SSR package must contain its API XML documentation")
    shutil.copyfile(provider, root / "feed" / provider.name)
    config_path = root / "NuGet.Config"
    config = ET.parse(config_path)
    mapping = config.find(".//packageSource[@key='packed-awc']")
    ET.SubElement(mapping, "package", pattern=PROVIDER)
    config.write(config_path, encoding="utf-8", xml_declaration=True)
    print(f"{PROVIDER} {version}, SHA-256 {hashlib.sha256(provider.read_bytes()).hexdigest()}", flush=True)
    return version


def setup(root, version, base_path, mode, qualify_health, qualify_csp, prerender, target_framework,
          navigation_profile="stock"):
    # The .NET 11 template computes its base href with <BasePath />.
    project = consumer.apply_setup(root, mode, version, base_path if target_framework == "net10.0" else "",
                                   browser_only=False)
    server = project.parent
    changes = []
    for path, old, new in [
        (project, f'Include="{consumer.PACKAGE}" Version="{version}"',
         f'Include="{PROVIDER}" Version="[{version}]"'),
        (server / "Program.cs", "builder.Services.AddAwcBlazor();",
         'builder.Services.AddAwcBlazorSsr(options => options.NodePath = builder.Configuration["ProbeNodePath"]);'),
    ]:
        before = path.read_text()
        after = consumer.insert_once(before, old, new)
        path.write_text(after)
        changes.append((path.relative_to(root), before, after))
    if target_framework == "net11.0" and base_path:
        program = server / "Program.cs"
        before = program.read_text()
        after = consumer.insert_once(before, "var app = builder.Build();\n",
                                     f'var app = builder.Build();\n\napp.UsePathBase("{base_path}");\napp.UseRouting();\n')
        program.write_text(after)
        changes.append((program.relative_to(root), before, after))
    if qualify_health:
        program = server / "Program.cs"
        before = program.read_text()
        registration = 'builder.Services.AddHealthChecks().AddAwcSsrReadiness(builder.Configuration.GetValue<bool>("ProbeStrictReadiness"));'
        after = consumer.insert_once(before, "var app = builder.Build();",
                                     registration + "\n\nvar app = builder.Build();")
        endpoints = """app.MapHealthChecks("/health/live", new Microsoft.AspNetCore.Diagnostics.HealthChecks.HealthCheckOptions
{
    Predicate = _ => false,
});
app.MapHealthChecks("/health/ready", new Microsoft.AspNetCore.Diagnostics.HealthChecks.HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready"),
});

"""
        after = consumer.insert_once(after, "app.Run();", endpoints + "app.Run();")
        program.write_text(after)
        changes.append((program.relative_to(root), before, after))

    if qualify_csp:
        program = server / "Program.cs"
        before = program.read_text()
        middleware = """
var cspProfile = app.Configuration["ProbeCsp"];
if (cspProfile is "relaxed-styles" or "external-styles")
{
    app.Use(async (context, next) =>
    {
        var nonce = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(24));
        context.Items["ProbeCspNonce"] = nonce;
        var style = cspProfile == "relaxed-styles" ? " 'unsafe-inline'" : "";
        context.Response.Headers.ContentSecurityPolicy =
            $"default-src 'none'; base-uri 'self'; script-src 'self' 'nonce-{nonce}'; script-src-attr 'none'; "
            + $"style-src 'self'{style}; connect-src 'self' ws://{context.Request.Host}; font-src 'self'; "
            + "worker-src 'self'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'";
        await next(context);
    });
}
"""
        if mode != "Server":
            middleware = consumer.insert_once(middleware, "script-src 'self' 'nonce-{nonce}'",
                                              "script-src 'self' 'wasm-unsafe-eval' 'nonce-{nonce}'")
        after = consumer.insert_once(before, "var app = builder.Build();", "var app = builder.Build();\n" + middleware)
        program.write_text(after)
        changes.append((program.relative_to(root), before, after))
        app = server / "Components/App.razor"
        before = app.read_text()
        after = consumer.insert_once(before, "    <ImportMap />", '    <ImportMap nonce="@StyleProbeNonce" />')
        after = consumer.insert_once(after,
            'Nonce="@Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16))"',
            'Nonce="@HeadNonce"')
        after += """
@code {
    [CascadingParameter] private HttpContext? HttpContext { get; set; }
    private string? StyleProbeNonce => HttpContext?.Items["ProbeCspNonce"] as string;
    private string HeadNonce => StyleProbeNonce
        ?? Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16));
}
"""
        app.write_text(after)
        changes.append((app.relative_to(root), before, after))
        # The .NET 10 template needs the same CSP cleanup as the Browser-only
        # fixture. The .NET 11 template already omits this inline handler.
        if target_framework == "net10.0":
            nav = server / "Components/Layout/NavMenu.razor"
            before = nav.read_text()
            after = consumer.insert_once(before, ' onclick="document.querySelector(\'.navbar-toggler\').click()"', "")
            nav.write_text(after)
            changes.append((nav.relative_to(root), before, after))

    pages = server / "Components/Pages" if mode == "Server" else root / f"{consumer.APP}.Client/Pages"
    if navigation_profile == "persistent-root":
        anchor = pages / "PackedRendererAnchor.razor"
        before = (consumer.HERE / "PackedRendererAnchor.razor.in").read_text(encoding="utf-8")
        anchor.write_text(before, encoding="utf-8")
        changes.append((anchor.relative_to(root), "", before))
        app = server / "Components/App.razor"
        before = app.read_text(encoding="utf-8")
        readme = (consumer.HERE.parent / "README.md").read_text(encoding="utf-8")
        examples = re.findall(r"^```razor app-layout\n(.*?)^```$", readme, re.M | re.S)
        consumer.require(len(examples) == 1, "Expected one renderer anchor layout example in the README")
        example = consumer.insert_once(examples[0], "<RendererAnchor ",
                                       f"<{consumer.APP}.Client.Pages.PackedRendererAnchor ")
        if mode == "WebAssembly":
            example = consumer.insert_once(example, 'InteractiveAuto"', 'InteractiveWebAssembly"')
        markup, code = example.rstrip().split("\n\n@code", 1)
        after = consumer.insert_once(before, "    <Routes />",
                                     "\n".join("    " + line for line in markup.splitlines()))
        after += "\n@code" + code + "\n"
        app.write_text(after, encoding="utf-8")
        changes.append((app.relative_to(root), before, after))
    elif navigation_profile == "full-only":
        for filename, link in (("PackedField.razor", '<a href="packed-form">Open packed form</a>'),
                               ("PackedForm.razor", '<a href="packed-field">Return to packed field</a>')):
            page = pages / filename
            before = page.read_text(encoding="utf-8")
            after = consumer.insert_once(before, link, link.replace("<a ", '<a data-enhance-nav="false" ', 1))
            page.write_text(after, encoding="utf-8")
            changes.append((page.relative_to(root), before, after))

    sample = pages / "PackedField.razor"
    before = sample.read_text()
    after = consumer.insert_once(before, '<MdTextField Label="Name" Variant="MdTextFieldVariant.Outlined"',
                                 '<MdTextField Label="Name" Variant="MdTextFieldVariant.Outlined" LeadingIcon="search" TrailingIcon="info"')
    if not prerender:
        after = consumer.insert_once(after, f"@rendermode Interactive{mode}\n",
                                     f"@rendermode @(new Interactive{mode}RenderMode(prerender: false))\n")
    after = consumer.insert_once(after, "@code {", """<MdCheckbox Label="Send updates" @bind-Value="_updates" @bind-Indeterminate="_mixed" SubmissionValue="opt-in" />
<MdCheckbox Label="Send reminders" Value="false" SubmissionValue="remind" />
<p id="bound-updates">@(_updates ? "checked" : "unchecked") | @(_mixed ? "mixed" : "ordinary")</p>
<MdSelect TValue="string" Label="Region" Placeholder="Choose a region" @bind-Value="_region">
    <MdSelectOption Key="region-north" Value="north" Label="Northern region" />
    <MdSelectOption Key="region-south" Value="south" Label="Southern region" />
</MdSelect>
<p id="bound-region">@_region</p>
<MdButton Text="Continue order" Variant="MdButtonVariant.Tonal" OnClick="ContinueOrder" />
<p id="continue-count">@_continueCount</p>

@code {
    private bool _updates = true;
    private bool _mixed = true;
    private string _region = "south";
    private int _continueCount;
    private void ContinueOrder() => _continueCount++;
""")
    sample.write_text(after)
    changes.append((sample.relative_to(root), before, after))
    consumer.write_patch(root.parent / "ssr-setup.patch", changes)
    return project


class PrerenderHost(HTMLParser):
    def __init__(self, html, tag):
        super().__init__()
        self.tag = tag
        self.in_host = False
        self.readout = {}
        self.option_keys = []
        self.in_shadow = False
        self.host = {}
        self.shadow = False
        self.styled = False
        self.input_value = None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == self.tag and not self.host:
            self.in_host = True
            self.host = attrs
        elif self.in_host and tag == "template" and attrs.get("shadowrootmode") == "open":
            self.in_shadow = self.shadow = True
        elif self.in_shadow and tag == "style":
            self.styled = True
        elif self.in_shadow and tag == "input":
            self.input_value = attrs.get("value")
        elif self.in_host and attrs.get("data-awc-browser-placeholder") == self.tag:
            self.readout = attrs
        elif self.in_host and tag == "awc-select-option":
            self.option_keys.append(attrs.get("data-awc-child-key"))

    def handle_endtag(self, tag):
        if tag == "template":
            self.in_shadow = False
        elif tag == self.tag:
            self.in_host = False


def assert_render(origin, base_path, output, log, ready, failure_id="AWC3002:"):
    http = build_opener(ProxyHandler({}))
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        with http.open(origin + base_path + consumer.ROUTE, timeout=5) as response:
            consumer.require(response.status == 200, "The published page did not return HTTP 200")
            html = response.read().decode("utf-8")
        field = PrerenderHost(html, "awc-text-field")
        checkbox = PrerenderHost(html, "awc-checkbox")
        select = PrerenderHost(html, "awc-select")
        button = PrerenderHost(html, "awc-button")
        if ready and field.shadow and checkbox.shadow and select.shadow and button.shadow:
            consumer.require(field.styled and field.host.get("variant") == "outlined"
                             and field.host.get("value") == field.input_value == "Initial",
                             "The shadow input, host snapshot, or styles were missing")
            consumer.require(checkbox.styled and checkbox.host.get("value") == "opt-in"
                             and "data-awc-browser-pending" in checkbox.host and "tabindex" not in checkbox.host
                             and "role" not in checkbox.host and checkbox.readout.get("aria-labelledby"),
                             "The SSR checkbox must expose a labelled readout while toggling is pending")
            consumer.require(select.styled and select.host.get("value") == "south"
                             and "data-awc-browser-pending" in select.host and "options" not in select.host
                             and select.option_keys == ["region-north", "region-south"] and select.readout,
                             "The SSR select must expose a readout and ordered keyed options while selection is pending")
            consumer.require(button.styled and button.host.get("variant") == "tonal" and button.readout
                             and "data-awc-browser-pending" in button.host and "role" not in button.host,
                             "The SSR button must show a pending readout")
            break
        if not ready and failure_id in log.read_text():
            consumer.require(not field.shadow and not checkbox.shadow and not select.shadow and not button.shadow and 'id="bound-value">Initial<' in html,
                             "An incompatible worker must fall back to Browser-only prerender")
            break
        time.sleep(.05)
    else:
        raise ValueError(f"Did not observe the expected SSR response. See {log}")

    output.write_text(html)
    return html

def assert_private_assets(origin, base_path):
    http = build_opener(ProxyHandler({}))
    def denied(request):
        try:
            http.open(request, timeout=5).close()
        except HTTPError as error:
            with error:
                return error.code, error.headers.get("Content-Type"), error.read()
        raise ValueError(f"Unexpected public SSR route or asset {request.full_url}")

    for mount in dict.fromkeys(("", base_path)):
        prefix = origin + mount
        for route in [*(f"/awc-ssr/{entry}" for entry in sorted(PRIVATE_FILES)), "/render", "/api/awc/render"]:
            request = Request(prefix + route)
            status, _, _ = denied(request)
            consumer.require(status == 404, f"Expected HTTP 404 for {request.full_url}, got {status}")

        # The stock template re-executes a missing POST against its antiforgery-
        # protected NotFound component. Compare the actual response to a missing
        # route so the test also works when that fallback returns HTTP 400.
        def render_post(route):
            return Request(prefix + route, data=b'{"kind":"text","props":{"value":"privacy probe"}}',
                           method="POST", headers={"Content-Type": "application/json"})

        missing = denied(render_post("/awc-ssr-unmapped-probe"))
        for route in ("/render", "/api/awc/render"):
            consumer.require(denied(render_post(route)) == missing,
                             f"POST {prefix}{route} did not behave like an unmapped route")
    print(f"PASS: worker assets and render POST are private at root and {base_path or '/'}", flush=True)


def assert_health(origin, base_path, readiness_status):
    http = build_opener(ProxyHandler({}))
    for endpoint, expected in (
        ("live", (200, "Healthy")),
        ("ready", (503 if readiness_status == "Unhealthy" else 200, readiness_status)),
    ):
        url = f"{origin}{base_path}/health/{endpoint}"
        try:
            response = http.open(url, timeout=5)
        except HTTPError as error:
            response = error
        with response:
            actual = (response.code, response.read().decode("utf-8"))
        consumer.require(actual == expected, f"{url} returned {actual}, expected {expected}")
    print(f"PASS: process liveness is Healthy while renderer readiness is {readiness_status}", flush=True)



def verify_circuit_during_worker_outage(dotnet, node, publish, root, env, base_path):
    if os.name == "nt":
        print("SKIP: the browser outage probe uses a Unix executable Node wrapper", flush=True)
        return
    wrapper, pid, pause = (root / name for name in ("outage-node", "outage-node.pid", "outage-node.paused"))
    control = root / "outage-control.mjs"
    control.write_text("""import { watchFile } from 'node:fs';
watchFile(process.env.AwcOutagePaused, { interval: 25, persistent: false }, current => {
  if (current.nlink !== 0) process.kill(process.pid, 'SIGKILL');
});
""", encoding="utf-8")
    wrapper.write_text("""#!/bin/sh
if [ -e "$AwcOutagePaused" ]; then exit 75; fi
printf '%s\n' "$$" > "$AwcOutagePid"
exec "$AwcOutageNode" --import "$AwcOutageControl" "$@"
""", encoding="utf-8")
    wrapper.chmod(0o700)
    isolated = dict(env, ProbeNodePath=str(wrapper), AwcOutageNode=node, AwcOutageControl=str(control),
                    AwcOutagePid=str(pid), AwcOutagePaused=str(pause))
    with consumer.published_server(dotnet, publish, isolated, root / "circuit-outage.log") as origin:
        consumer.run([node, consumer.HERE / "browser-ssr-outage.mjs", origin + base_path + consumer.ROUTE,
                      root, pid, pause], root, isolated)
    print("PASS: the open Server circuit kept binding through a Node renderer outage and recovery",
          flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", required=True, type=Path)
    parser.add_argument("--ssr-package", required=True, type=Path)
    parser.add_argument("--target-framework", choices=TARGET_FRAMEWORKS, default="net10.0",
                        help="consumer target and SDK family (default: net10.0)")
    parser.add_argument("--dotnet", default="dotnet", help=".NET executable with the selected SDK family installed")
    parser.add_argument("--node", default="node", help="supported Node executable for explicit and PATH discovery")
    parser.add_argument("--unsupported-node", help="optional incompatible Node executable to exercise rejection")
    parser.add_argument("--dependency-source", default=consumer.NUGET)
    parser.add_argument("--base-path", default="", help="mount the generated consumer under a path such as /customer/ui")
    parser.add_argument("--mode", choices=consumer.MODES, default="Server")
    parser.add_argument("--prerender-off", action="store_true", help="exercise interactive mounting with the SSR provider installed")
    parser.add_argument("--qualify-csp", action="store_true", help="probe strict scripts with and without the SSR inline-style relaxation")
    parser.add_argument("--qualify-health", action="store_true", help="check host-mapped liveness and opt-in SSR readiness")
    parser.add_argument("--qualify-browser", action="store_true", help="verify SSR first paint and activation in three browsers")
    navigation = parser.add_mutually_exclusive_group()
    navigation.add_argument("--persistent-renderer-root", action="store_true",
                            help="add a keyed same-mode renderer root for net10.0 WebAssembly or Auto")
    navigation.add_argument("--full-navigation-only", action="store_true",
                            help="qualify full reloads on the stock app (requires --qualify-browser)")
    parser.add_argument("--scratch-parent", type=Path, default=Path(tempfile.gettempdir()))
    args = parser.parse_args()

    if args.persistent_renderer_root and (args.target_framework != "net10.0" or args.mode == "Server"):
        parser.error("--persistent-renderer-root requires net10.0 with WebAssembly or Auto")
    if args.full_navigation_only and not args.qualify_browser:
        parser.error("--full-navigation-only requires --qualify-browser")
    navigation_profile = ("persistent-root" if args.persistent_renderer_root
                          else "full-only" if args.full_navigation_only else "stock")
    consumer.require(not args.qualify_csp or not args.prerender_off,
                     "The SSR CSP probe requires prerendering")
    consumer.require(not args.base_path or re.fullmatch(r"(?:/[A-Za-z0-9_-]+)+", args.base_path),
                     "--base-path must be an absolute URL path of letters, digits, underscores, and dashes")
    base_path = args.base_path
    parent = args.scratch_parent.resolve(strict=True)
    consumer.require(not any((ancestor / ".git").exists() for ancestor in (parent, *parent.parents)),
                     "The scratch directory must be outside a Git checkout")
    dotnet = shutil.which(args.dotnet)
    node = shutil.which(args.node)
    consumer.require(dotnet and node, "The .NET SDK and Node executables must exist")
    dotnet, node = [str(Path(executable).resolve()) for executable in (dotnet, node)]
    source = args.dependency_source
    if "://" not in source:
        source = str(Path(source).resolve(strict=True))
    root = Path(tempfile.mkdtemp(prefix="awc-packed-ssr-", dir=parent))
    print(f"Evidence directory: {root}", flush=True)
    print(f"Selected SSR navigation profile: {navigation_profile}", flush=True)
    env = dict(os.environ, DOTNET_CLI_HOME=str(root / "dotnet-home"), NUGET_PACKAGES=str(root / "packages"),
               NUGET_HTTP_CACHE_PATH=str(root / "http-cache"), DOTNET_GENERATE_ASPNET_CERTIFICATE="false",
               DOTNET_CLI_TELEMETRY_OPTOUT="1")
    env.pop("ProbeNodePath", None)
    env.pop("ProbeStrictReadiness", None)
    env.pop("ProbeCsp", None)
    target_framework = args.target_framework
    sdk = select_sdk(dotnet, root, env, target_framework)
    major = TARGET_FRAMEWORKS[target_framework]
    app, publish = root / "app", root / "publish"
    version = stage_packages(args.package.resolve(strict=True), args.ssr_package.resolve(strict=True), root, source)
    consumer.run([dotnet, "new", "blazor", "-n", consumer.APP, "-o", app, "-f", target_framework,
                  "--interactivity", args.mode, "--no-restore"], root, env)
    project = setup(app, version, base_path, args.mode, args.qualify_health, args.qualify_csp,
                    not args.prerender_off, target_framework, navigation_profile)
    consumer.run([dotnet, "restore", project, "--configfile", root / "NuGet.Config", "-p:NuGetAudit=false"], root, env)
    libraries = json.loads((project.parent / "obj/project.assets.json").read_text())["libraries"]
    for package in (consumer.PACKAGE, PROVIDER):
        consumer.require(libraries.get(f"{package}/{version}", {}).get("type") == "package",
                         f"The consumer did not restore {package} {version} as a package")
    local_projects = [key.split("/")[0] for key, value in libraries.items() if value["type"] == "project"]
    consumer.require(local_projects == ([] if args.mode == "Server" else [f"{consumer.APP}.Client"]),
                     "An external package proof must only reference its own client project")
    if args.mode != "Server":
        client = json.loads((app / f"{consumer.APP}.Client/obj/project.assets.json").read_text())["libraries"]
        consumer.require(client.get(f"{consumer.PACKAGE}/{version}", {}).get("type") == "package" and
                         not any(key.startswith(f"{PROVIDER}/") for key in client),
                         "WebAssembly must resolve the Browser-only package without the SSR provider")
    consumer.run([dotnet, "publish", project, "-c", "Release", "--no-restore",
             "-p:TreatWarningsAsErrors=true", "-p:ILLinkTreatWarningsAsErrors=true", "-o", publish], root, env)
    frameworks = verify_published_runtime(publish, target_framework)
    print(f"PASS: published runtime configuration targets {target_framework} ({frameworks})", flush=True)
    runtime = {
        "targetFramework": target_framework,
        "sdkVersion": sdk,
        "mode": args.mode,
        "navigationProfile": navigation_profile,
        "frameworks": frameworks,
        "browser": {},
    }
    runtime_file = root / "runtime.json"
    runtime_file.write_text(json.dumps(runtime, indent=2) + "\n", encoding="utf-8")
    private = publish / "awc-ssr"
    actual = {entry.relative_to(private).as_posix() for entry in private.rglob("*") if entry.is_file()}
    consumer.require(actual == PRIVATE_FILES, f"Unexpected published SSR assets: {sorted(actual)}")
    consumer.require(not (publish / "wwwroot/awc-ssr").exists(), "SSR assets must remain private")

    node_dir = root / "bin"
    node_dir.mkdir()
    (node_dir / ("node.exe" if os.name == "nt" else "node")).symlink_to(node)
    path_env = dict(env, PATH=os.pathsep.join((str(node_dir), env.get("PATH", ""))))
    for name, host_env in [("explicit", dict(env, ProbeNodePath=node)), ("path", path_env)]:
        log = root / f"{name}.log"
        with consumer.published_server(dotnet, publish, host_env, log) as origin:
            if not args.prerender_off:
                html = assert_render(origin, base_path, root / f"{name}.html", log, ready=True)
                marker = re.search(r'<h1\b[^>]*\bid="packed-runtime"[^>]*\bdata-dotnet-major="(\d+)"', html)
                consumer.require(marker and int(marker[1]) == major,
                                 f"Expected the {name} prerender host to run .NET {major} for {target_framework}")
                runtime["serverDotNetMajor"] = int(marker[1])
                print(f"PASS: {name} prerender host is running .NET {major} for {target_framework}", flush=True)
                runtime_file.write_text(json.dumps(runtime, indent=2) + "\n", encoding="utf-8")
            consumer.verify_head(origin, version, base_path, prerender=not args.prerender_off)
            if args.qualify_health:
                assert_health(origin, base_path, "Healthy")
            if name == "explicit":
                assert_private_assets(origin, base_path)
                if args.qualify_browser:
                    visits = ("cold", "warm") if args.mode == "Auto" else ("",)
                    for visit in visits:
                        consumer.run([node, consumer.HERE / "browser-ssr-hook.mjs", origin + base_path + consumer.ROUTE,
                                      root, args.mode, visit, "off" if args.prerender_off else "on",
                                      navigation_profile], root, host_env)
                        runtime["browser"][visit or args.mode] = verify_browser_runtime(
                            root, target_framework, sdk, args.mode, visit, navigation_profile)
                        runtime_file.write_text(json.dumps(runtime, indent=2) + "\n", encoding="utf-8")
        if not args.prerender_off:
            print(f"PASS: {name} Node discovery rendered text field, checkbox, select, and button over stdio", flush=True)

    if args.prerender_off:
        return

    if args.qualify_csp:
        for profile in ("relaxed-styles", "external-styles"):
            log = root / f"csp-{profile}.log"
            with consumer.published_server(dotnet, publish, dict(path_env, ProbeCsp=profile), log) as origin:
                assert_render(origin, base_path, root / f"csp-{profile}.html", log, ready=True)
                consumer.run([node, consumer.HERE / "browser-ssr-csp.mjs", origin + base_path + consumer.ROUTE,
                              root, profile, args.mode], root, path_env)

    if args.unsupported_node:
        unsupported_node = shutil.which(args.unsupported_node)
        consumer.require(unsupported_node, "The incompatible Node executable must exist")
        log = root / "unsupported-node.log"
        with consumer.published_server(dotnet, publish, dict(env, ProbeNodePath=unsupported_node), log) as origin:
            assert_render(origin, base_path, root / "unsupported-node.html", log, ready=False)
            if args.qualify_health:
                assert_health(origin, base_path, "Degraded")
        consumer.require("the Node worker's node" in log.read_text(), "Expected the Node version diagnostic")
        print("PASS: an unsupported Node version was rejected and the app served Browser-only prerender", flush=True)

    if args.qualify_health and args.qualify_browser and args.mode == "Server":
        verify_circuit_during_worker_outage(dotnet, node, publish, root, env, base_path)

    if args.qualify_health:
        hydrate = private / "hydrate/index.mjs"
        digest = private / "hydrate.sha256"
        original_hydrate, original_digest = hydrate.read_bytes(), digest.read_bytes()
        broken = b"export function renderToString() { throw new Error('synthetic fixture'); }\n"
        try:
            hydrate.write_bytes(broken)
            digest.write_text(hashlib.sha256(broken).hexdigest() + "\n")
            probe_log = root / "render-failure.log"
            with consumer.published_server(dotnet, publish, path_env, probe_log) as origin:
                assert_render(origin, base_path, root / "render-failure.html", probe_log, ready=False, failure_id="AWC3003:")
                assert_health(origin, base_path, "Degraded")
            print("PASS: a compatible handshake without a successful synthetic render did not become ready", flush=True)
        finally:
            hydrate.write_bytes(original_hydrate)
            digest.write_bytes(original_digest)

    stamp = private / "core-package.json"
    original = stamp.read_bytes()
    metadata = json.loads(original)
    consumer.require(metadata.get("name") == "@awc-ui/core" and metadata.get("version") == version,
                     "Published Core version does not match the installed browser assets")
    metadata["version"] = "0.0.0-probe"
    stamp.write_text(json.dumps(metadata))
    log = root / "mismatch.log"
    try:
        with consumer.published_server(dotnet, publish, path_env, log) as origin:
            assert_render(origin, base_path, root / "mismatch.html", log, ready=False)
            if args.qualify_health:
                assert_health(origin, base_path, "Degraded")
        if args.qualify_health:
            strict_log = root / "strict-mismatch.log"
            with consumer.published_server(dotnet, publish, dict(path_env, ProbeStrictReadiness="true"), strict_log) as origin:
                assert_render(origin, base_path, root / "strict-mismatch.html", strict_log, ready=False)
                assert_health(origin, base_path, "Unhealthy")
    finally:
        stamp.write_bytes(original)
    consumer.require("the Node worker's core" in log.read_text(),
                     "Expected the installed Core mismatch diagnostic")
    print("PASS: installed Core mismatch was reported and the app served Browser-only prerender", flush=True)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))

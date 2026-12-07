#!/usr/bin/env python3
"""Build external Blazor Web Apps from one packed AWCUI.Blazor artifact."""

import argparse
from contextlib import contextmanager
import difflib
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit
from urllib.request import ProxyHandler, build_opener
import xml.etree.ElementTree as ET
import zipfile


HERE = Path(__file__).resolve().parent
APP = "PackedConsumer"
MODES = ("Server", "WebAssembly", "Auto")
PACKAGE = "AWCUI.Blazor"
LEGACY_PACKAGES = ("awc.blazor", "awc.blazor.ssr")
ASSET_BASE_PATH = "_content/Awc.Blazor"
NUGET = "https://api.nuget.org/v3/index.json"
ROUTE = "/packed-field"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def run(command, cwd, env, *, check=True):
    print(f"[{cwd}] {shlex.join(map(str, command))}", flush=True)
    return subprocess.run(command, cwd=cwd, env=env, check=check)


def stage_package(package, root, dependency_source):
    feed = root / "feed"
    feed.mkdir()
    staged = feed / package.name
    shutil.copyfile(package, staged)
    with zipfile.ZipFile(staged) as archive:
        manifest = ET.fromstring(archive.read(f"{PACKAGE}.nuspec"))
    metadata = manifest.find("{*}metadata")
    require(metadata.findtext("{*}id") == PACKAGE, f"Expected the {PACKAGE} package")
    version = metadata.findtext("{*}version") or ""
    require(re.fullmatch(r"[0-9]+(?:\.[0-9]+){2}(?:[-+][0-9A-Za-z.+-]+)?", version),
            f"Invalid package version {version!r}")
    print(f"{PACKAGE} {version}, SHA-256 {hashlib.sha256(staged.read_bytes()).hexdigest()}", flush=True)

    config = ET.Element("configuration")
    sources = ET.SubElement(config, "packageSources")
    ET.SubElement(sources, "clear")
    ET.SubElement(sources, "add", key="packed-awc", value=str(feed))
    ET.SubElement(sources, "add", key="dependencies", value=dependency_source)
    mapping = ET.SubElement(config, "packageSourceMapping")
    ET.SubElement(ET.SubElement(mapping, "packageSource", key="packed-awc"), "package", pattern=PACKAGE)
    ET.SubElement(ET.SubElement(mapping, "packageSource", key="dependencies"), "package", pattern="*")
    ET.indent(config)
    ET.ElementTree(config).write(root / "NuGet.Config", encoding="utf-8", xml_declaration=True)
    return version


def insert_once(text, anchor, replacement):
    require(text.count(anchor) == 1, f"Expected one template anchor {anchor!r}")
    return text.replace(anchor, replacement, 1)


def add_package(text, version):
    reference = f'    <PackageReference Include="{PACKAGE}" Version="{version}" />\n'
    if "  </ItemGroup>\n" in text:
        return insert_once(text, "  </ItemGroup>\n", reference + "  </ItemGroup>\n")
    return insert_once(text, "</Project>\n", f"  <ItemGroup>\n{reference}  </ItemGroup>\n\n</Project>\n")


def write_readme_examples(server, razor_project, has_ssr):
    """Compile the actual package README fenced examples in the clean consumer."""
    library = HERE.parent / "README.md"
    readmes = [library]
    if has_ssr:
        readmes.append(HERE.parent / "src" / "Awc.Blazor.Ssr" / "README.md")

    example_dir = razor_project / "ReadmeExamples"
    example_dir.mkdir()
    for index, snippet in enumerate(re.findall(r"^```razor\n(.*?)^```$", library.read_text(), re.M | re.S), 1):
        (example_dir / f"ReadmeExample{index}.razor").write_text(snippet, encoding="utf-8")

    host_examples = []
    for readme in readmes:
        for snippet in re.findall(r"^```csharp\n(.*?)^```$", readme.read_text(), re.M | re.S):
            if not has_ssr and "AddAwcBlazorSsr(" in snippet:
                continue
            host_examples.append(snippet)

    for index, snippet in enumerate(host_examples, 1):
        imports = [line for line in snippet.splitlines() if line.startswith("using ")]
        statements = [line for line in snippet.splitlines() if not line.startswith("using ")]
        body = "\n".join("        " + line if line else "" for line in statements).strip("\n")
        (server / f"ReadmeHostExample{index}.cs").write_text(
            "\n".join(imports) + f"""
internal static class ReadmeHostExample{index}
{{
    internal static void Configure(WebApplicationBuilder builder)
    {{
{body}
    }}
}}
""", encoding="utf-8")


def apply_setup(app_root, mode, version, base_path="", interactivity_scope="per-page", culture="", *, browser_only=True, csp=False):
    has_client = mode != "Server"
    server = app_root / APP if has_client else app_root
    client = app_root / f"{APP}.Client"
    components = server / "Components"
    changes = []

    def edit(path, transform):
        source = path.read_bytes().decode("utf-8")
        newline = "\r\n" if "\r\n" in source else "\n"
        before = source.replace("\r\n", "\n")
        after = transform(before)
        path.write_bytes(after.replace("\n", newline).encode("utf-8"))
        changes.append((path.relative_to(app_root), before, after))

    projects = [(server, APP, components, "var builder = WebApplication.CreateBuilder(args);\n")]
    if has_client:
        projects.append((client, f"{APP}.Client", client,
                         "var builder = WebAssemblyHostBuilder.CreateDefault(args);\n"))
    for directory, name, imports, builder in projects:
        edit(directory / f"{name}.csproj", lambda source: add_package(source, version))
        edit(imports / "_Imports.razor", lambda source: source + "@using Awc.Blazor.Components\n")
        culture_setup = ""
        if culture:
            culture_setup = (f'System.Globalization.CultureInfo.DefaultThreadCurrentCulture = System.Globalization.CultureInfo.GetCultureInfo("{culture}");\n'
                             'System.Globalization.CultureInfo.DefaultThreadCurrentUICulture = System.Globalization.CultureInfo.DefaultThreadCurrentCulture;\n')
        edit(directory / "Program.cs",
             lambda source: insert_once(source, builder, builder + culture_setup + "builder.Services.AddAwcBlazor();\n"))
        if culture and directory == client:
            edit(directory / f"{name}.csproj", lambda source: insert_once(source, "</PropertyGroup>\n",
                 "  <BlazorWebAssemblyLoadAllGlobalizationData>true</BlazorWebAssemblyLoadAllGlobalizationData>\n  </PropertyGroup>\n"))

    if base_path:
        edit(server / "Program.cs", lambda source: insert_once(
            source,
            "var app = builder.Build();\n",
            f'var app = builder.Build();\n\napp.UsePathBase("{base_path}");\napp.UseRouting();\n',
        ))

    if browser_only:
        edit(server / "Program.cs", lambda source: insert_once(source, "app.Run();", """
var renderRoute = ((Microsoft.AspNetCore.Routing.IEndpointRouteBuilder)app).DataSources
    .SelectMany(source => source.Endpoints).OfType<Microsoft.AspNetCore.Routing.RouteEndpoint>()
    .Any(endpoint => string.Equals(endpoint.RoutePattern.RawText?.TrimStart('/'),
        "api/awc/render", StringComparison.OrdinalIgnoreCase));
if (renderRoute) throw new InvalidOperationException("The Browser-only app mapped a render endpoint.");

app.Run();""".lstrip()))

    if csp:
        wasm = "" if mode == "Server" else " 'wasm-unsafe-eval'"
        middleware = """
app.Use(async (context, next) =>
{
    var nonce = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(24));
    context.Items["PackedCspNonce"] = nonce;
    var wasm = context.Request.Query["csp-control"] == "no-wasm-eval" ? "" : "__WASM__";
    context.Response.Headers.ContentSecurityPolicy =
        $"default-src 'none'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; "
        + $"script-src 'self' 'nonce-{nonce}'{wasm}; script-src-attr 'none'; "
        + "style-src 'self'; style-src-attr 'none'; connect-src 'self'; font-src 'self'; "
        + "img-src 'self' data:; worker-src 'self'; manifest-src 'self'; form-action 'self'";
    await next(context);
});
""".replace("__WASM__", wasm)
        edit(server / "Program.cs", lambda source: insert_once(
            source, "var app = builder.Build();\n", "var app = builder.Build();\n" + middleware))
        # The template's mobile-menu handler is inline and is unrelated to the packed pages.
        edit(components / "Layout" / "NavMenu.razor", lambda source: insert_once(
            source, ''' onclick="document.querySelector('.navbar-toggler').click()"''', ""))

    def add_head(source):
        if base_path:
            source = insert_once(source, '<base href="/" />', f'<base href="{base_path}/" />')
        source = insert_once(source, "    <ImportMap />\n", "")
        # The default fixture only exercises nonce forwarding.
        head = ('    <ImportMap />\n'
                '    <MdHead Nonce="@Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16))" />\n')
        if csp:
            head = ('    <ImportMap nonce="@ImportMapNonce" />\n'
                    '    <MdHead Nonce="@ResponseNonce" />\n')
            source += """
@code {
    [CascadingParameter] private HttpContext? HttpContext { get; set; }
    private string? ResponseNonce => HttpContext?.Items["PackedCspNonce"] as string;
    private string? ImportMapNonce => HttpContext?.Request.Query["csp-control"].ToString() == "no-importmap-nonce"
        ? null : ResponseNonce;
}
"""
        source = insert_once(source, "    <ResourcePreloader />\n", "    <ResourcePreloader />\n" + head)
        script = '<script src="@Assets["_framework/blazor.web.js"]"></script>'
        return insert_once(source, script, script.replace("></script>", " defer></script>"))

    edit(components / "App.razor", add_head)
    edit(server / "wwwroot" / "app.css", lambda source: source +
         '\n.packed-theme[data-custom-primary="true"] { --md-sys-color-primary: #00506e; }\n')
    write_patch(app_root.parent / "setup.patch", changes)

    pages = (client if has_client else components) / "Pages"
    render_mode = f"Interactive{mode}"
    samples = []
    sample_files = ("PackedField.razor", "PackedForm.razor", "PackedCulture.razor") if culture else (
        "PackedField.razor", "PackedForm.razor")
    for filename in sample_files:
        page = pages / filename
        sample = (HERE / f"{filename}.in").read_text()
        if interactivity_scope == "global":
            sample = insert_once(sample, "@rendermode __RENDER_MODE__\n", "")
        else:
            sample = sample.replace("__RENDER_MODE__", render_mode)
        require(not page.exists(), f"Template already contains {page}")
        page.write_text(sample, encoding="utf-8")
        samples.append((page.relative_to(app_root), "", sample))
    write_patch(app_root.parent / "sample.patch", samples)
    write_readme_examples(server, client if has_client else components, has_ssr=not browser_only)
    return server / f"{APP}.csproj"


def write_patch(destination, changes):
    with destination.open("w", encoding="utf-8", newline="\n") as output:
        for path, before, after in changes:
            output.writelines(difflib.unified_diff(
                before.splitlines(keepends=True), after.splitlines(keepends=True),
                fromfile=f"a/{path.as_posix()}" if before else "/dev/null",
                tofile=f"b/{path.as_posix()}",
            ))


class DocumentHead(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.in_head = False
        self.assets = {}
        self.compatibility = None
        self.base_href = None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "head":
            self.in_head = True
        if self.in_head and tag == "base":
            self.base_href = attrs.get("href")
        if self.in_head and tag == "meta" and attrs.get("name") == "awc-compat":
            self.compatibility = json.loads(attrs["content"])
        if self.in_head and tag in ("link", "script"):
            url = attrs.get("href" if tag == "link" else "src")
            if url and "_content/Awc.Blazor/" in url:
                self.assets[url] = attrs

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False


@contextmanager
def published_server(dotnet, publish, env, log, roll_forward=False):
    runtime = [dotnet, "--roll-forward", "LatestMajor"] if roll_forward else [dotnet]
    command = [*runtime, f"{APP}.dll", "--urls", "http://127.0.0.1:0",
               "--Logging:LogLevel:Microsoft.Hosting.Lifetime", "Information"]
    print(f"[{publish}] {shlex.join(command)}", flush=True)
    with log.open("w", encoding="utf-8") as output:
        process = subprocess.Popen(command, cwd=publish, env=env, stdout=output, stderr=subprocess.STDOUT)
        try:
            deadline = time.monotonic() + 45
            while process.poll() is None and time.monotonic() < deadline:
                match = re.search(r"Now listening on: (http://127\.0\.0\.1:\d+)", log.read_text(encoding="utf-8"))
                if match:
                    break
                time.sleep(0.1)
            else:
                raise ValueError(f"Published host failed to start. See {log}")
            yield match.group(1)
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


def verify_head(origin, version, base_path="", *, prerender=True):
    http = build_opener(ProxyHandler({}))
    base_url = origin + base_path + "/"

    def read(relative_url):
        with http.open(urljoin(base_url, relative_url), timeout=15) as response:
            require(response.status == 200, f"{relative_url} returned {response.status}")
            return response.read()

    def document():
        html = read(ROUTE.lstrip("/")).decode("utf-8")
        if prerender:
            require('<p id="bound-value">Initial</p>' in html, "Sample did not prerender the initial value")
        else:
            require("<awc-shell" not in html and 'id="bound-value"' not in html,
                    "Prerender-disabled control markup appeared in the initial response")
        head = DocumentHead(html)
        require(head.base_href == base_path + "/", f"Unexpected document base {head.base_href}")
        compat = head.compatibility or {}
        require(compat.get("library") == compat.get("core") == version
                and type(compat.get("protocol")) is int and compat["protocol"] > 0,
                f"Unexpected compatibility metadata: {compat}")
        styles = [attrs for attrs in head.assets.values() if attrs.get("rel") == "stylesheet"]
        modules = [attrs for attrs in head.assets.values() if attrs.get("type") == "module"]
        require(len(styles) == 4 and len(modules) == 2, f"Unexpected MdHead assets: {list(head.assets)}")
        nonces = {attrs.get("nonce") for attrs in head.assets.values()}
        require(len(nonces) == 1 and all(nonces), "MdHead did not pass the nonce to all emitted assets")
        return head.assets, nonces.pop()

    assets, nonce = document()
    require(document()[1] != nonce, "The two responses reused a nonce")
    for url in assets:
        parsed = urlsplit(url)
        require(not parsed.netloc and not parsed.scheme and parsed.path.startswith(f"{ASSET_BASE_PATH}/v/{version}/"),
                f"Expected a base-relative, versioned MdHead asset, got {url}")
        require(read(url), f"Empty published asset {url}")
    require(read(f"{ASSET_BASE_PATH}/{PACKAGE}.lib.module.js"), "Missing published Blazor initializer")
    profile = "published prerender" if prerender else "document without prerendered controls"
    print(f"PASS: {profile}, compatibility metadata, nonce forwarding and packaged head assets", flush=True)


def verify_no_render_endpoint(origin, base_path):
    http = build_opener(ProxyHandler({}))
    for mount in dict.fromkeys(("", base_path)):
        try:
            with http.open(origin + mount + "/api/awc/render", timeout=5) as response:
                status = response.status
        except HTTPError as error:
            status = error.code
        require(status == 404, f"Unexpected public render route ({status}) below {mount or '/'}")
    print("PASS: the Browser-only deployment exposes no rendering route", flush=True)


def verify_resolved_packages(app_root, mode, version):
    assets_paths = sorted(app_root.glob("**/obj/project.assets.json"))
    expected_projects = 1 if mode == "Server" else 2
    require(len(assets_paths) == expected_projects, f"Expected {expected_projects} restored projects in {app_root}")
    for assets_path in assets_paths:
        libraries = json.loads(assets_path.read_text(encoding="utf-8"))["libraries"]
        require(libraries.get(f"{PACKAGE}/{version}", {}).get("type") == "package",
                f"{assets_path} did not resolve {PACKAGE} {version} as a package")
        package_ids = {key.split("/", 1)[0].lower() for key in libraries}
        require(package_ids.isdisjoint(LEGACY_PACKAGES),
                f"{assets_path} unexpectedly resolved legacy wrapper packages")
        require(not any(key.lower().startswith("awcui.blazor.ssr/") for key in libraries),
                f"{assets_path} unexpectedly resolved the optional SSR provider")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", required=True, type=Path, help="existing AWCUI.Blazor .nupkg")
    parser.add_argument("--mode", action="append", choices=MODES, help="repeat to select modes (default: all)")
    parser.add_argument("--interactivity-scope", default="per-page", choices=("per-page", "global"),
                        help="use page-level or application-level interactivity")
    parser.add_argument("--culture", default="", choices=("", "cs-CZ", "de-DE", "ar-SA"),
                        help="exercise the declared culture and invariant conversion profile")
    parser.add_argument("--base-path", default="", help="mount the generated consumer under a path such as /customer/ui")
    parser.add_argument("--dotnet", default="dotnet", help=".NET 10 SDK executable")
    parser.add_argument("--runtime-host", help="optional dotnet executable used only to run the published app with major roll-forward")
    parser.add_argument("--dependency-source", default=NUGET,
                        help="NuGet source for framework dependencies, or a local package directory")
    browser = parser.add_mutually_exclusive_group()
    browser.add_argument("--qualify-browser", action="store_true", help="run the repository Playwright hook")
    browser.add_argument("--qualify-csp", action="store_true",
                         help="run the strict Browser-only CSP matrix and negative controls")
    browser.add_argument("--browser-hook", type=Path, help="use an alternate browser qualification executable")
    parser.add_argument("--browser-engine", action="append", choices=("chromium", "firefox", "webkit"),
                        help="repeat with --qualify-browser or --qualify-csp to select engines")
    parser.add_argument("--scratch-parent", default=Path(tempfile.gettempdir()), type=Path,
                        help="existing directory outside a checkout, for retained evidence")
    args = parser.parse_args()

    require(not args.base_path or re.fullmatch(r"(?:/[A-Za-z0-9_-]+)+", args.base_path),
            "--base-path must be an absolute URL path of letters, digits, underscores, and dashes")
    built_in_hook = args.qualify_browser or args.qualify_csp
    require(not args.browser_engine or built_in_hook, "--browser-engine requires --qualify-browser or --qualify-csp")
    package = args.package.resolve(strict=True)
    parent = args.scratch_parent.resolve(strict=True)
    require(not any((ancestor / ".git").exists() for ancestor in (parent, *parent.parents)),
            "The scratch directory must be outside a Git checkout")
    dotnet = shutil.which(args.dotnet)
    require(dotnet, f"Cannot find SDK executable {args.dotnet}")
    dotnet = str(Path(dotnet).resolve())
    runtime_host = shutil.which(args.runtime_host) if args.runtime_host else dotnet
    require(runtime_host is not None, f"Cannot find runtime executable {args.runtime_host}")
    runtime_host = str(Path(runtime_host).resolve())
    hook = HERE / "browser-hook.mjs" if built_in_hook else args.browser_hook
    if hook is not None:
        hook = hook.resolve(strict=True)
    require(hook is None or (hook.is_file() and os.access(hook, os.X_OK)), "Browser hook must be executable")
    dependency_source = args.dependency_source
    if "://" not in dependency_source:
        dependency_source = str(Path(dependency_source).resolve(strict=True))

    root = Path(tempfile.mkdtemp(prefix="awc-packed-consumer-", dir=parent))
    print(f"Evidence directory: {root}", flush=True)
    # The runner leaves the repository, so its SDK pin must travel with it.
    sdk_config = json.loads((HERE.parent / "global.json").read_text(encoding="utf-8"))["sdk"]
    (root / "global.json").write_text(json.dumps({"sdk": sdk_config}, indent=2) + "\n", encoding="utf-8")
    env = dict(os.environ, DOTNET_CLI_HOME=str(root / "dotnet-home"),
               NUGET_PACKAGES=str(root / "packages"), NUGET_HTTP_CACHE_PATH=str(root / "nuget-http"),
               DOTNET_GENERATE_ASPNET_CERTIFICATE="false", DOTNET_CLI_TELEMETRY_OPTOUT="1")
    sdk = subprocess.check_output([dotnet, "--version"], cwd=root, env=env, text=True).strip()
    require(sdk.startswith("10."), f"Expected the .NET 10 SDK, got {sdk}")
    print(f".NET SDK {sdk}", flush=True)
    if args.runtime_host:
        run([runtime_host, "--list-runtimes"], root, env)
    version = stage_package(package, root, dependency_source)
    restore_options = ["--configfile", str(root / "NuGet.Config"), "-p:NuGetAudit=false"]

    failed_browser_modes = []
    for mode in dict.fromkeys(args.mode or MODES):
        mode_root = root / mode
        mode_root.mkdir()
        app_root = mode_root / "app"
        publish = mode_root / "publish"
        template = [dotnet, "new", "blazor", "-n", APP, "-o", str(app_root), "-f", "net10.0",
                    "--interactivity", mode, "--no-restore"]
        if args.interactivity_scope == "global":
            template.append("--all-interactive")

        run(template, mode_root, env)
        project = apply_setup(app_root, mode, version, args.base_path, args.interactivity_scope, args.culture,
                              csp=args.qualify_csp)
        run([dotnet, "restore", project, *restore_options], app_root, env)
        verify_resolved_packages(app_root, mode, version)
        run([dotnet, "build", project, "-c", "Release", "--no-restore"], app_root, env)
        run([dotnet, "publish", project, "-c", "Release", "--no-restore",
             "-p:TreatWarningsAsErrors=true", "-p:ILLinkTreatWarningsAsErrors=true", "-o", publish], app_root, env)
        with published_server(runtime_host, publish, env, mode_root / "server.log",
                              roll_forward=bool(args.runtime_host)) as origin:
            verify_head(origin, version, args.base_path)
            verify_no_render_endpoint(origin, args.base_path)
            if hook:
                default_engines = ("chromium", "firefox", "webkit") if args.qualify_csp else (None,)
                engines = dict.fromkeys(args.browser_engine or default_engines)
                for engine in engines:
                    evidence = mode_root if engine is None else mode_root / engine
                    evidence.mkdir(exist_ok=True)
                    command = [hook, "--mode", mode, "--url", origin + args.base_path + ROUTE, "--artifacts", evidence]
                    if engine is not None:
                        command.extend(("--engine", engine))
                    if args.qualify_csp:
                        command.append("--csp")
                    if built_in_hook:
                        command.extend(("--interactivity-scope", args.interactivity_scope))
                        if args.culture:
                            command.extend(("--culture", args.culture))
                    result = run(command, mode_root, env, check=False)
                    if result.returncode != 0:
                        failed_browser_modes.append(f"{mode}/{engine or 'default'} (exit {result.returncode})")

    probe = root / "host-policy"
    probe.mkdir()
    (probe / "Program.cs").write_bytes((HERE / "HostPolicy.cs.in").read_bytes())
    (probe / "HostPolicy.csproj").write_text(
        (HERE / "HostPolicy.csproj.in").read_text().replace("__PACKAGE_VERSION__", version), encoding="utf-8")
    run([dotnet, "restore", *restore_options], probe, env)
    run([dotnet, "run", "--no-restore", "--configuration", "Release"], probe, env)
    if failed_browser_modes:
        raise ValueError(f"Browser qualification failed for {', '.join(failed_browser_modes)}. See {root}")
    if hook is None:
        print("Pack snapshot passed. Browser qualification is pending.", flush=True)
    else:
        print("Browser qualification passed for the selected modes.", flush=True)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))

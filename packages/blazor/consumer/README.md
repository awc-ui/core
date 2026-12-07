# Packed AWCUI.Blazor consumer

Story 1.21 exercises a Browser-only `AWCUI.Blazor` package with the .NET 10 Blazor Web App template in Server, WebAssembly, and Auto modes. The generated apps use NuGet and the standard Blazor startup. The runner keeps the apps, package cache, builds, and evidence in a fresh directory outside the checkout.

## Run

Use Python 3.10 or newer, a .NET 10 SDK, and an existing `AWCUI.Blazor` package produced by `pack:dotnet`. From `packages/blazor`:

```sh
python3 consumer/run.py --package artifacts/packages/AWCUI.Blazor.1.3.2.nupkg
```

Pass `--dotnet /path/to/dotnet` when the SDK is outside `PATH`. Repeat `--mode` to select a subset. The runner copies the package into a private local feed and maps `AWCUI.Blazor` exclusively to it. Framework dependencies come from NuGet.org by default. For offline verification, pass `--dependency-source /path/to/local/dependency-feed` with the template's framework and WebAssembly runtime packages. A NuGet global-packages directory with the dependency `.nupkg` files can serve as that read-only source.

The runner uses the existing artifact as input. If producing a fresh artifact in a shared checkout, acquire the workspace build lock before running `pack:dotnet`. The consumer runner itself builds and publishes only in scratch.

The package ID is separate from the C# namespace and asset base path. The
consumer imports `Awc.Blazor.Components` and verifies assets under
`_content/Awc.Blazor/v/<version>/`, with the unversioned initializer at
`_content/Awc.Blazor/AWCUI.Blazor.lib.module.js`.

## Apply the public setup by hand

1. Create a Blazor Web App with `dotnet new blazor -n PackedConsumer -f net10.0 --interactivity <mode> --no-restore`. Add an `AWCUI.Blazor` package reference pinned to the packed version in the server project and in the client project for WebAssembly or Auto. Restore from the local package feed and the framework dependency source.
2. Add `@using Awc.Blazor.Components` to `Components/_Imports.razor` on the server and to the client project's `_Imports.razor` when present. This import also resolves `MdTextFieldVariant` and `MdTextFieldChangeEventArgs` in the sample.
3. Call `builder.Services.AddAwcBlazor();` once after the builder is created in each applicable `Program.cs`.
4. In the server's `Components/App.razor`, place `<MdHead />` after `<base>` and `<ImportMap />` and before application styles and `<HeadOutlet />`. Move the stock import map above the application styles when necessary so it precedes the module emitted by `MdHead`. Keep the template's `MapStaticAssets` and Blazor autostart. Add the HTML `defer` attribute to the `blazor.web.js` script tag to let the appearance watcher run while a stylesheet is still pending in WebKit.
5. For a host using nonce-based CSP, use `<MdHead Nonce="@responseNonce" />` with the same per-response nonce supplied by the host's CSP policy. The fixture generates a per-response nonce to verify forwarding in the published HTML. CSP policy enforcement belongs to the host.

Add the sample page from `PackedField.razor.in` under the server's `Components/Pages` for Server mode or the client's `Pages` for WebAssembly and Auto. Replace the render mode token with `InteractiveServer`, `InteractiveWebAssembly`, or `InteractiveAuto`. This is sample application code. Build and publish the server project in Release, with the default WebAssembly trimming settings.

The runner prints the evidence directory, SDK version, package version and SHA-256. Each mode has an `app/`, a `publish/`, a `setup.patch` against the untouched template, a `sample.patch` for the demonstration page, and a `server.log`. The HTTP check confirms the prerendered value, compatibility set, versioned head assets, Blazor initializer at its unversioned URL, and nonce forwarding. The separate host-policy probe starts with and without `AddAwcBlazor`. It challenges and authenticates through a custom cookie scheme, shares persisted Data Protection keys across both hosts, and compares the resolved environment and configuration.

## Browser hook

The command above records a pack snapshot and leaves browser qualification pending. To qualify an existing integrated pack, install the repository's Node dev dependencies and Playwright Chromium (`pnpm exec playwright install chromium` from the repository root), then run from `packages/blazor`:

```sh
python3 consumer/run.py --package /absolute/path/to/integrated/AWCUI.Blazor.1.3.2.nupkg --qualify-browser
```

Use the pack with the integrated 1.17 binding and Core changes. The dev runner invokes the executable `consumer/browser-hook.mjs` once per selected mode. The hook uses the supplied published page URL for every visit and the page's `document.baseURI` for asset resolution. Playwright stays in the repo dev environment. The generated app uses the template's startup and a Razor-rendered runtime marker.

- With scripts disabled, the hook checks the loaded versioned head styles, the field's Core color token, and the Material Symbols font. It separately checks that the field itself visibly displays `Name` and `Initial` and offers no editable input before activation. The prerendered model paragraph and the later working field do not satisfy first paint.
- In a separate context, the hook gives the template’s Blazor startup script an empty response so the parser can finish. It verifies that the real MdHead early module installs ownership with Blazor startup withheld. Both binding visits load the unmodified startup script.
- For each mode, the hook opens a fresh context for the cold visit and reuses it for the warm visit. It waits for the Razor runtime marker and the field's attachment, enters a value and commits it with Tab, then checks both `#bound-value` and `#changed-value`. **Reset from .NET** must update the model, the Core host, and the input. Auto must activate Server on the cold visit. The hook waits for Blazor's WebAssembly resource-cache marker and opens the same published URL again in the same context, where Auto must activate WebAssembly.

Each mode's `browser-result.json` records phase outcomes, network requests and responses, console messages, browser errors, and observed runtimes. The runner continues through later modes and the host-policy probe after a browser failure, then exits nonzero. A failed or blocked phase keeps the run from qualifying.

To use an alternate executable, pass `--browser-hook /absolute/path/to/executable` in place of `--qualify-browser`. The runner passes these arguments while the published host is serving loopback HTTP and stops the host when the hook returns:

```text
<executable> --mode <Server|WebAssembly|Auto> --url <published /packed-field URL> --artifacts <mode evidence directory>
```

The executable exits zero on success and can write evidence in `--artifacts`.

## Hot reload

Use the evidence directory printed by a Server consumer run. The probe starts
`dotnet watch` from the generated app, changes its Razor heading ten times,
and checks the live input node, value, control identity, and listener counts
in Chromium. It restores the generated Razor source after the run.

```sh
AWC_CONSUMER=/absolute/path/from/the/runner
NUGET_PACKAGES="$AWC_CONSUMER/packages" DOTNET_CLI_HOME="$AWC_CONSUMER/dotnet-home" \
  node consumer/hot-reload.mjs --app "$AWC_CONSUMER/Server/app" --artifacts "$AWC_CONSUMER/Server"
```


The publish checks also compile the Razor and C# examples from the package
READMEs as part of the clean consumer. The examples are application code in
the scratch directory, built against the installed NuGet package. C# and
trimming warnings fail the publish.

## Exercise the Browser-only CSP profile

Use `--qualify-csp` with the local package to run the enforcing policy on the
four-control form. Select all three automated engines explicitly.

```sh
python3 packages/blazor/consumer/run.py --package /path/to/AWCUI.Blazor.nupkg \
  --qualify-csp --browser-engine chromium --browser-engine firefox --browser-engine webkit
```

The harness checks the prerendered readouts, applied constructable styles,
form submission, and same-document enhanced navigation. The negative controls
remove the import-map nonce or the WebAssembly evaluation permission and verify
that the corresponding behavior is blocked. See the
[policy and fallback details](../../../docs/blazor-browser-only-csp.md).

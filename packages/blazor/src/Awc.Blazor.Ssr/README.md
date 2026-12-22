# AWCUI.Blazor.Ssr

## Installation and supported profiles

Install `AWCUI.Blazor.Ssr` **2.1.1** in the server project alongside
`AWCUI.Blazor` **2.1.1**. The SSR package has an exact dependency on the
same base-library version. Keep the two packages and published static assets
in lockstep. It is an optional server-only package; do not reference it from
a WebAssembly client. The package ID differs from the assembly and C# namespace,
which remain `Awc.Blazor.Ssr`.

The provider supports the baseline TextField, Checkbox, Select and Button
contracts below and the implemented catalog in Interactive Server. It renders
Core shadow markup on the initial response; the browser adopts the same hosts
and ordered children. Installing the provider does not extend the catalog to
WebAssembly or Auto. See the [supported profiles](../../README.md#supported-profiles-for-211).

In the server project, call `builder.Services.AddAwcBlazorSsr()`. This includes the browser-safe `AddAwcBlazor()` registration. WebAssembly clients continue to use the base package and `AddAwcBlazor()`. Publish the application with its `awc-ssr/` directory intact.

The supervisor uses the configured `AwcSsrOptions.NodePath` or resolves `node` from PATH. Node 26 is recommended. Stable Node 22 versions from 22.13 onward and Node 24 are accepted. The supervisor checks the worker protocol and the Core version embedded in the base library. A failed startup or unavailable worker leaves the application on its Browser-only prerenderer. The provider does not add HTTP routes or middleware.

## Internal stdio contract

Protocol 1 uses a four-byte unsigned big-endian byte length followed by a single UTF-8 JSON object, with no newline delimiter. Requests are limited to 64 KiB, responses to 1 MiB, and the startup handshake to 1 KiB. The worker verifies the packaged hydrate bundle digest before sending its first frame.

- First frame from Node is `{type:"hello",protocol:1,nodeVersion,coreVersion}`.
- .NET sends `{type:"render",id,request:{kind:"text"|"checkbox"|"select"|"button",props}}` for the baseline, or `{type:"render",id,request:{kind:"catalog",props:{tag,snapshot}}}` for the catalog, with a positive safe-integer correlation ID and structured props.
- Node answers `{type:"result",id,outcome,html?}`. Outcomes are `host`, `malformed`, `too_large`, and `internal`. Only `host` carries HTML.
- The supervisor classifies unavailability, overload, timeout and caller cancellation locally. These and unsuccessful render results use the Browser-only prerenderer. A cancelled queued request is removed; an interrupted in-flight exchange retires the child before opening a new pipe.

The supervisor holds one child per application host and performs one render at a time. The default queue admits 32 waiting renders. The queue wait counts toward the base library's server-render ceiling, which defaults to two seconds. The default handshake ceiling is five seconds. Restarts back off up to 30 seconds. A bounded diagnostic queue reports worker restart, discarded stderr and, at Debug level, unsuccessful Node outcomes with AWC3005. A slow logging sink may lose lines while request fallback, stderr draining, and restart continue. Logs omit renderer output and field values.

The provider uses Core's SSR attribute encoder for the snapshot that reaches Stencil. It renders childless text fields with label, value, placeholder, variant, disabled, required, and supporting text. The checkbox projection supports checked state, mixed state, label, and submission value. Before attach, the checkbox shows a non-interactive readout with a sibling label and blocks early toggles. The existing client associates the label with the interactive checkbox when its listeners are installed. Select renders the Core string value and a non-interactive readout with direct, ordered options. Option keys are preserved as `data-awc-child-key` for the client to adopt. The closed request supports up to 100 options, 512 UTF-16 code units per option field, and 8 KiB of combined UTF-8 snapshot text within the 64 KiB frame. Button renders a pending text readout with its size, variant, density, width and disabled snapshot. Navigation and other Button configurations outside that projection use Browser-only rendering. The same fallback applies to unsupported configurations of the other controls.

## Catalog startup

The library snapshots its typed presentation, current value and ordered child
records. The private renderer validates these against generated member metadata
and explicit family contracts, then asks Core to render them. No second shadow
markup renderer is implemented in Razor. Private catalog helpers and metadata
ship beside the worker, outside public static assets.

Catalog snapshots remain inside the 64 KiB frame limit. Their structured data
is bounded by depth 32, 8192 nodes, 1024 entries per array, 8192 UTF-16 code units
per string and 48 KiB of combined UTF-8 string data. Existing queue, cancellation,
output and deadline limits also apply. Oversized or invalid snapshots use the
existing visible fallback and diagnostics; these limits do not silently truncate
options or data.

Private render-work limits additionally allow at most 64 Rating items, 64 OTP
cells, 128 Skeleton lines and 256 Slider tick marks per control. A shared
projected budget admits 4096 work units and 256 KiB of escaped/repeated text
across descendants and siblings. These are SSR admission ceilings, not new
live component limits; existing managed limits also apply (for example,
Skeleton Lines remains 1–100). An excessive snapshot falls back before Core
runs and does not change or truncate the authored model. The 1 MiB response
limit remains independently enforced.

Before attachment, command controls expose pending state and guard actions.
Search, Autocomplete, Number Field, Date Picker and OTP native editors accept
text only after capture is installed; actions such as submit or popup commands
are not replayed. Native drafts, focus and selection survive Core/Blazor startup
in either order. Asset failures expose an accessible local error and Retry.
Browser IME automation does not replace physical device or OS-IME validation.

## Renderer readiness and process liveness

Register renderer readiness after the optional provider. The server package registers the named `awc-ssr` check with the `ready` tag. The application owns the endpoint paths, predicates, and HTTP status mapping.

```csharp
using Microsoft.AspNetCore.Diagnostics.HealthChecks;

builder.Services.AddAwcBlazorSsr();
builder.Services.AddHealthChecks().AddAwcSsrReadiness();

var app = builder.Build();
app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready"),
});
```

The supervisor first checks the worker handshake, then verifies an actual synthetic render. It refreshes readiness every five seconds between exchanges, even with user requests queued. HTTP health checks read the cached state and do not use render-queue capacity. Startup, worker exit, and failed synthetic renders report degraded until a worker passes the probe. The default ASP.NET Core mapping returns HTTP 200 for degraded readiness. Use `AddAwcSsrReadiness(strict: true)` to return unhealthy and, with the default mapping, HTTP 503. Hosts using only `AddAwcBlazor()` have no SSR readiness entry.

The provider drains Node stderr into sanitized diagnostics in the `Awc.Blazor.Ssr` logging category. The `Awc.Blazor.Ssr` meter reports outcomes, waiting queue length, and three timings. `awc.ssr.queue` is an observable gauge of waiting requests. `awc.ssr.duration` covers the complete provider operation. `awc.ssr.queue.residence` and `awc.ssr.exchange.duration` measure the separate intervals for completed exchanges. The exchange includes Node rendering and stdio. Diagnostic and metric fields contain no submitted control values.

## Container deployment

Use the official ASP.NET runtime image as the final stage. Pin both images by
digest in your build and use a Node binary compatible with the runtime
image's architecture and C library. Build and publish your application in
Release, then use the directory containing `publish/` as the build context.
Replace `YourApp.dll` with the published application's entry assembly.

```dockerfile
FROM node:22.22.0-bookworm-slim AS node
FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-noble
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY publish/ ./
USER app
RUN test "$(node --version)" = v22.22.0
ENTRYPOINT ["dotnet", "YourApp.dll"]
```

Keep the entire publish output, including the private `awc-ssr/` directory.
Use the readiness check after startup. Use a process liveness endpoint for
the container's liveness probe so a recoverable Node failure does not
restart the .NET process. For Browser-only hosting, use the ASP.NET image
without the Node stage or the optional SSR package.

## Content Security Policy

For the declarative shadow DOM emitted by this provider, the verified Server first-paint profile allows inline **styles**. Core's hydrate bundle emits inline `<style>` elements inside declarative shadow roots, and may emit inline style attributes. An external-only `style-src 'self'` blocked the shadow sheets in the packaged probe, even while HTML and external styles loaded.

```text
script-src 'self' 'nonce-{responseNonce}'; script-src-attr 'none';
style-src 'self' 'unsafe-inline';
```

The host sets the CSP header. Generate a fresh script nonce for each response, pass it to `<MdHead Nonce="…"/>`, and apply it to the host's inline `<ImportMap nonce="…"/>` if present. Remove app-owned inline event handlers. The style relaxation does not grant script execution. Keep the host's existing restrictions for fonts, navigation, and circuit or WebAssembly connections. The provider does not add CSP middleware or set headers.

## Verify installed packages

From the repository root, point the external Server consumer at the two freshly packed NuGet archives. The runner creates a stock Blazor application outside the checkout, adds the SSR package and one registration call, and publishes it without project references. It checks first-response text-field, checkbox, select, and button shadow markup over HTTP, explicit and PATH Node discovery, private asset paths, and the installed Core mismatch fallback.

```sh
python3 packages/blazor/consumer/run-ssr.py \
  --package packages/blazor/artifacts/packages/AWCUI.Blazor.2.1.1.nupkg \
  --ssr-package packages/blazor/artifacts/packages/AWCUI.Blazor.Ssr.2.1.1.nupkg
```

For a sub-path deployment proof, add `--base-path /customer/ui --qualify-browser`. The external app uses ASP.NET Core's path base and a matching document base URL. The browser run checks declarative shadow markup and applied styles with JavaScript disabled, exercises the blocked checkbox and select with Core upgraded before the circuit starts, then activates Server interactivity, edits the value, and resets it from .NET. It records browser assets and the circuit URL under the mounted path. The runner checks that HTTP cannot serve the worker assets or accept a render POST at either the root or the mounted path.

Use `--qualify-health` to check the external host's liveness and readiness mappings for a healthy renderer and for degraded and strict failures. The mismatch fixtures alter only the external application's staged Core stamp.

Use `--qualify-csp` to publish the external fixture under both style profiles. The probe supports Interactive Server, WebAssembly, and both cold and warm Auto. Add `'wasm-unsafe-eval'` to `script-src` for WebAssembly and Auto. It checks applied shadow sheets and control readouts with JavaScript disabled, then records policy violations with browser JavaScript enabled and the Blazor bootstrap withheld. The expected negative case blocks inline styles without blocking the nonce-authorized import map.

Record the exact package digests and executed profiles using the
[local delivery procedure](../../../../docs/blazor-prerelease-validation.md).
Historical runtime and CSP results describe their tested packages; do not
relabel them as candidate runs. The exhaustive hosted/manual verifier remains
available separately, and unexecuted device or screen-reader checks stay explicit.


Catalog status text comes from `AwcBlazorOptions.Strings.Slow`. The private
catalog request transports optional `loadingText` as plain text, HTML-escaped
by the renderer. It shares the existing request budgets and permits at most
8,192 UTF-16 code units; invalid Unicode, NUL, and unknown fields are rejected.
Readable initial presentations (such as meters, labelled status indicators and
chart data tables) remain in the accessibility tree while command activation
waits for the browser adapter. An authored `inert` attribute is preserved.

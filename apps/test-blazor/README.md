# Blazor integration laboratory

This .NET 10 application consumes the AWC Blazor Razor Class Library and local Core build for [issue #27](https://github.com/awc-ui/core/issues/27). The main routes exercise the public `MdTextField`, `MdCheckbox`, and `MdSelect` components in Server, WebAssembly, and Auto. Separate fixtures cover `MdButton`, forms, startup recovery, and ownership. The [library README](../../packages/blazor/README.md) covers NuGet installation and supported application setup.

The [prototype review](../../docs/blazor-production-readiness-2026-11-25.md) records the original failures and reproduction steps. The laboratory is where the corresponding regressions and public APIs are exercised.

## Run

Prerequisites: .NET 10 SDK, a supported Node release (22.13+ on the 22 line, Node 24, or Node 26), pnpm 9.5, installed workspace dependencies, a built `@awc-ui/core` (`pnpm --filter @awc-ui/core build`), and the built Library script (`pnpm --filter @awc-ui/blazor build`; `dev` and `stage` run it for you).

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev:blazor
```

Open:

- `http://127.0.0.1:5189/server`: Interactive Server with prerendering.
- `http://127.0.0.1:5189/wasm`: Interactive WebAssembly with prerendering.
- `http://127.0.0.1:5189/auto`: Interactive Auto with prerendering.

The Razor Class Library serves versioned Core and bridge assets. The application
starts Blazor through the standard deferred framework script. The main routes use
Browser-only prerendering, and the dedicated SSR routes use the supervised
private Node worker. `AWC_DOTNET_BIN` selects the SDK, `AWC_BLAZOR_PORT` selects
the HTTP port, and `AwcSsrNodePath` selects the optional Node executable.

The SDK used during development can be selected without changing the system PATH:

```sh
AWC_DOTNET_BIN=/private/tmp/awc-dotnet/dotnet \
DOTNET_CLI_HOME=/private/tmp/awc-dotnet-home \
NUGET_PACKAGES=/private/tmp/awc-nuget \
pnpm --filter @awc-ui/test-blazor dev
```

## Qualification from NuGet packages

The package qualification runner installs the exact `AWCUI.Blazor` and
`AWCUI.Blazor.Ssr` candidate pair. `AwcQualificationVersion` selects those
package references in place of the library projects; the lab project filenames,
assembly names and `Awc.Blazor.Components` imports stay unchanged. See the
[packed consumer guide](../../packages/blazor/consumer/README.md) for isolated
restore and publish verification.

## Library head setup

The laboratory uses `Awc.Blazor.Components.MdHead` for the versioned Core CSS,
Material Symbols icon font, library CSS, compatibility metadata, and early module.
Place it once in the document head, after the base URL and import map, before
application styles and `HeadOutlet`:

```razor
@using Awc.Blazor.Components

<head>
    <base href="/" />
    <ImportMap />
    <MdHead />
    <link rel="stylesheet" href="@Assets["app.css"]" />
    <HeadOutlet />
</head>
```

Use the application's base path when hosting below `/`. Keep the import map before
`MdHead`, because `MdHead` emits a module script. Application styles come afterward
so they can override the library styles. The host maps assets with `MapStaticAssets`.

For a host using a nonce-based Content Security Policy, pass its per-response nonce
as `<MdHead Nonce="@responseNonce" />`; the host must use the same nonce in its CSP
header. This parameter does not configure CSP or the optional SSR provider.

The included font is Material Symbols Outlined, used by Core icons. Roboto and the
`.material-symbols-outlined` utility class are not included; applications that use
them directly supply their own styles. The full icon font currently adds about
3.7 MB before transport compression. This head integration alone does not qualify
startup recovery or the public component binding API.

## Public MdTextField laboratory

The routes `/md-text-field-binding/{server,wasm,auto}/prerender-{on,off}`
exercise the public Razor component in an `EditForm`. Open the route as a
full page load. These routes use standard Blazor autostart and the library's
initializer. When prerendering is enabled, they use the public SSR provider. If that renderer fails or exceeds
the configured deadline, the route falls back to the library's browser-only
provider. Add `?provider=browser` to exercise the default provider with the same
public component and render mode. Use `AwcSsrNodePath` to choose the local worker executable explicitly.

## Reproduce the reported races

1. Keep the callback delay at 500 ms and type several edits quickly.
2. Press **Render parent** while a change is waiting. The control must retain the latest edit until .NET catches up.
3. Type again, then press **Reset values** before processing finishes. The reset must remain authoritative after the old callback completes.
4. Change the consumer class while input is pending. The class must update without removing Core's floating-label, selection, or hydration classes.
5. Enable normalization. A current acknowledgement may deliberately transform text; an obsolete acknowledgement may not overwrite a newer edit.
6. Unmount and remount the controls. The new instances must remain interactive, with one event listener and no retained disposed bridge entries.

The library's Playwright startup tests delay the actual framework and Core
assets independently and record the initial display and adoption.

## Binding contract

The sample uses public `MdTextField` bindings. Ordinary `@bind-Value`
assigns the model before an optional slow save. The contract fixtures use
`MdValueContract<TValue>` for explicit asynchronous acceptance. Calling
`Reset()` advances the revision even for the same value. See the
[library binding examples](../../packages/blazor/README.md) for the public API
and its data-loss boundaries.

## Rendering and ownership

Razor owns the public `awc-shell` and JavaScript adopts or creates its Core subtree. The bridge updates Core properties and consumer-owned metadata while preserving Core classes. Browser-only mounts use local creation. The optional SSR NuGet package runs its version-pinned Core renderer over private stdio.

The TextField and opt-in Select SSR fixtures use the supervised private
worker. The laboratory serves no render HTTP route.

## Validation

```sh
pnpm test:blazor
pnpm --filter @awc-ui/blazor test:dotnet
pnpm --filter @awc-ui/test-blazor test:browser
```

`pnpm test:blazor` runs both Node suites. The laboratory verifies fixture
asset staging. The library runs the bridge, renderer, binding-regression
inventory, and packaging checks.

The standalone laboratory command runs the public-route Playwright fixture on Chromium. Use `pnpm exec playwright install chromium` to install it, `AWC_BLAZOR_URL` to select a running lab, and `AWC_BLAZOR_MODES=server` to narrow the standalone run. The Library's browser suite runs the wider qualification set in Chromium, Firefox, and WebKit.

The public-route fixture checks Browser-only prerendering with JavaScript off, host adoption, delayed binding acceptance, reset, and remount. The original prototype's snapshots and results remain in the [prototype review](../../docs/blazor-production-readiness-2026-11-25.md) and the historical spike reports below.

## Historical investigations

The [ownership spike](../../docs/blazor-ownership-spike-2026-11-26.md) and
[identity spike](../../docs/blazor-identity-spike-2026-11-26.md) describe the
original probes. Their sources, including their private loopback renderer,
are archived locally with checksums. The active laboratory uses typed
components and the private stdio provider.

## Deliberate limits

- The main lab mode links use full navigation. Dedicated product fixtures exercise enhanced navigation.
- The dedicated SSR fixtures use local Node tooling. The supported application setup is documented in the [optional SSR package guide](../../packages/blazor/src/Awc.Blazor.Ssr/README.md).
- Prerendered output is visible to the browser. The laboratory uses demonstration values only.
- The [qualification matrix](../../packages/blazor/qualification-matrix.json) describes the tested scope independently of the routes available in this lab.

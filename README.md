<h1 align="center">
  <img src="apps/docs/public/favicon.svg" width="48" height="48" alt="" /><br />
  AWC UI
</h1>

<p align="center">
  <strong>56 Material Design 3 components</strong> for web and native
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@awc-ui/react"><img src="https://img.shields.io/badge/React-npm-176489?style=flat&amp;logo=react&amp;logoColor=white" alt="React on npm" /></a>
  <a href="https://www.npmjs.com/package/@awc-ui/angular"><img src="https://img.shields.io/badge/Angular-npm-C3002F?style=flat&amp;logo=angular&amp;logoColor=white" alt="Angular on npm" /></a>
  <a href="https://www.npmjs.com/package/@awc-ui/vue"><img src="https://img.shields.io/badge/Vue-npm-187954?style=flat&amp;logo=vuedotjs&amp;logoColor=white" alt="Vue on npm" /></a>
  <a href="https://www.npmjs.com/package/@awc-ui/svelte"><img src="https://img.shields.io/badge/Svelte-npm-C73A0A?style=flat&amp;logo=svelte&amp;logoColor=white" alt="Svelte on npm" /></a>
  <a href="https://www.npmjs.com/package/@awc-ui/core"><img src="https://img.shields.io/badge/Plain_HTML-npm-C54718?style=flat&amp;logo=html5&amp;logoColor=white" alt="Plain HTML on npm" /></a>
  <a href="https://awc-ui.dev/frameworks/ssr/"><img src="https://img.shields.io/badge/SSR-Guide-6750A4?style=flat" alt="SSR guide" /></a>
</p>

<p align="center">
  <a href="https://swiftpackageindex.com/awc-ui/swiftui"><img src="https://img.shields.io/badge/SwiftUI-SwiftPM-C5441C?style=flat&amp;logo=swift&amp;logoColor=white" alt="SwiftUI on SwiftPM" /></a>
  <a href="https://central.sonatype.com/artifact/dev.awc-ui/compose"><img src="https://img.shields.io/badge/Android-Maven_Central-137451?style=flat&amp;logo=android&amp;logoColor=white" alt="Android on Maven Central" /></a>
  <a href="https://www.nuget.org/packages/AWCUI.Blazor/"><img src="https://img.shields.io/badge/Blazor-NuGet-5B36B9?style=flat&amp;logo=nuget&amp;logoColor=white" alt="Blazor on NuGet" /></a>
</p>

<p align="center">
  <a href="https://awc-ui.dev/">Website</a> ·
  <a href="https://awc-ui.dev/laboratory/">Laboratory</a> ·
  <a href="https://awc-ui.dev/getting-started/">Documentation</a> ·
  <a href="https://awc-ui.dev/theme-generator/">Theme generator</a> ·
  <a href="https://github.com/awc-ui/core/releases">Releases</a>
</p>

Use **React**, **Angular**, **Vue**, **Svelte**, or **plain HTML** with optional [server-side rendering (SSR)](https://awc-ui.dev/frameworks/ssr/). AWC UI also supports **SwiftUI**, **Android with Jetpack Compose**, and **Blazor**.

Try the interactive web preview in the [Laboratory](https://awc-ui.dev/laboratory/) and copy code for your platform.

## Web component tags and framework imports

All 84 custom elements use `awc-*`, including `<awc-button>` and `<awc-text-field>`.
Starting in 2.1, React, Angular, and Vue export components as `AwcButton`, `AwcTextField`, and other
`Awc*` names. When upgrading, update HTML, selectors and imports together. The
[migration guide](https://awc-ui.dev/guides/migrating-to-awc-prefix/) lists every tag
and shows how to update an application. Event names such as `mdChange` and CSS
tokens such as `--md-sys-color-primary` stay the same.

## Packages

| Platform | Package | Setup |
| --- | --- | --- |
| **SwiftUI** | [`AWCUI`](https://swiftpackageindex.com/awc-ui/swiftui) | [Swift Package Manager](https://awc-ui.dev/laboratory/?technology=swiftui&section=start&guide=getting-started-installation) · iOS 17+ and macOS 14+ |
| **Android** | [`dev.awc-ui:compose`](https://central.sonatype.com/artifact/dev.awc-ui/compose) | [Jetpack Compose with Gradle](https://awc-ui.dev/laboratory/?technology=android&section=start&guide=getting-started-installation) · API 26+ |
| **Blazor** | [`AWCUI.Blazor`](https://www.nuget.org/packages/AWCUI.Blazor/) | [Razor components on .NET 10](https://awc-ui.dev/laboratory/?technology=blazor&section=start&guide=getting-started-installation) · [Optional SSR package](https://www.nuget.org/packages/AWCUI.Blazor.Ssr/) |
| **Plain HTML** | [`@awc-ui/core`](https://www.npmjs.com/package/@awc-ui/core) | [Web Components](https://awc-ui.dev/frameworks/web-components/) |
| **React** | [`@awc-ui/react`](https://www.npmjs.com/package/@awc-ui/react) | [React 18+ and Next.js](https://awc-ui.dev/frameworks/react/) |
| **Angular** | [`@awc-ui/angular`](https://www.npmjs.com/package/@awc-ui/angular) | [Angular 20.3.31+ and Angular SSR](https://awc-ui.dev/frameworks/angular/) |
| **Vue** | [`@awc-ui/vue`](https://www.npmjs.com/package/@awc-ui/vue) | [Vue 3 and Nuxt](https://awc-ui.dev/frameworks/vue/) |
| **Svelte** | [`@awc-ui/svelte`](https://www.npmjs.com/package/@awc-ui/svelte) | [Svelte 5.57+ and SvelteKit](https://awc-ui.dev/frameworks/svelte/) |
| **SSR** | [`@awc-ui/core/hydrate`](packages/core/ssr/) | [Server-side rendering](https://awc-ui.dev/frameworks/ssr/) · Next.js, Angular SSR, Nuxt, SvelteKit, and Astro |

[SwiftUI](packages/native-ios/) and [Jetpack Compose](packages/native-android/) render native controls. [Blazor](packages/blazor/) wraps the web components in typed Razor components. Supported properties, events, and rendering modes vary by platform.

## Quick start

<details>
<summary><strong>SwiftUI · Swift Package Manager</strong></summary>

In Xcode, choose **File → Add Package Dependencies**, enter `https://github.com/awc-ui/swiftui.git`, and add the `AWCUI` product to your target.

For a Swift package, add this entry to the dependencies in `Package.swift`.

```swift
.package(url: "https://github.com/awc-ui/swiftui.git", exact: "2.1.1")
```

[Link the target and render your first SwiftUI button](packages/native-ios/README.md#add-the-package-in-packageswift)

</details>

<details>
<summary><strong>Android · Jetpack Compose</strong></summary>

Enable Compose and include `google()` and `mavenCentral()` in the repositories in `settings.gradle.kts`. Add the dependency to your app’s `build.gradle.kts`.

```kotlin
dependencies {
    implementation("dev.awc-ui:compose:2.1.1")
}
```

[Render a Compose button](packages/native-android/README.md#render-a-button)

</details>

<details>
<summary><strong>Blazor · NuGet</strong></summary>

```sh
dotnet add package AWCUI.Blazor --version 2.1.1
```

1. Register `builder.Services.AddAwcBlazor();` in `Program.cs`.
2. Add `@using Awc.Blazor.Components` to `_Imports.razor`.
3. Place `<MdHead />` after `<ImportMap />` and before your app styles. Add `defer` to the existing `blazor.web.js` script.

```razor
<MdTextField Label="Display name" @bind-Value="_name" />

@code {
    private string? _name;
}
```

[Supported render modes](packages/blazor/README.md#supported-profiles-for-200) · [Server-side rendering](packages/blazor/src/Awc.Blazor.Ssr/README.md)

</details>

<details>
<summary><strong>React, Angular, Vue, Svelte, and plain HTML</strong></summary>

Install Core in an app with a JavaScript bundler. For a framework integration, install the matching wrapper from the [packages table](#packages) alongside Core.

```sh
npm install @awc-ui/core
```

In an HTML entry point, import `@awc-ui/core/define` to register the custom elements and load the design tokens.

```html
<script type="module">
  import "@awc-ui/core/define";
</script>

<awc-button variant="filled">Continue</awc-button>
```

[Create a new project](https://awc-ui.dev/getting-started/quick-start/) · [Icon and typography fonts](https://awc-ui.dev/getting-started/installation/#required-fonts) · [Server-side rendering](https://awc-ui.dev/frameworks/ssr/)

</details>

<details>
<summary><strong>SSR · Server-side rendering</strong></summary>

For React with Next.js, use [`@awc-ui/react/server`](https://awc-ui.dev/frameworks/react/). For [Angular](https://awc-ui.dev/frameworks/angular/), [Vue with Nuxt](https://awc-ui.dev/frameworks/vue/), and [SvelteKit](https://awc-ui.dev/frameworks/svelte/), follow the framework’s SSR setup.

For a custom server, import `renderToString` from `@awc-ui/core/hydrate` on the server. The [SSR guide](https://awc-ui.dev/frameworks/ssr/) covers HTML transformation and client hydration.

</details>

## Components

<details>
<summary><strong>Browse all 56 components by category</strong></summary>

Each link opens the component in the Laboratory.

| Category | Components |
| --- | --- |
| Actions | [Button](https://awc-ui.dev/laboratory/#awc-button), [Button Group](https://awc-ui.dev/laboratory/#awc-button-group), [FAB](https://awc-ui.dev/laboratory/#awc-fab), [FAB Menu](https://awc-ui.dev/laboratory/#awc-fab-menu), [Icon Button](https://awc-ui.dev/laboratory/#awc-icon-button), [Segmented Button](https://awc-ui.dev/laboratory/#awc-segmented-button), [Split Button](https://awc-ui.dev/laboratory/#awc-split-button) |
| Charts | [Area Chart](https://awc-ui.dev/laboratory/#awc-area-chart), [Bar Chart](https://awc-ui.dev/laboratory/#awc-bar-chart), [Line Chart](https://awc-ui.dev/laboratory/#awc-line-chart), [Pie Chart](https://awc-ui.dev/laboratory/#awc-pie-chart), [Sparkline](https://awc-ui.dev/laboratory/#awc-sparkline) |
| Communication | [Badge](https://awc-ui.dev/laboratory/#awc-badge), [Loading Indicator](https://awc-ui.dev/laboratory/#awc-loading-indicator), [Meter](https://awc-ui.dev/laboratory/#awc-meter), [Progress Indicator](https://awc-ui.dev/laboratory/#awc-progress-indicator), [Skeleton](https://awc-ui.dev/laboratory/#awc-skeleton), [Snackbar](https://awc-ui.dev/laboratory/#awc-snackbar), [Status Dot](https://awc-ui.dev/laboratory/#awc-status-dot), [Tooltip](https://awc-ui.dev/laboratory/#awc-tooltip) |
| Containment | [Accordion](https://awc-ui.dev/laboratory/#awc-accordion), [Bottom Sheet](https://awc-ui.dev/laboratory/#awc-bottom-sheet), [Card](https://awc-ui.dev/laboratory/#awc-card), [Dialog](https://awc-ui.dev/laboratory/#awc-dialog), [Divider](https://awc-ui.dev/laboratory/#awc-divider), [List](https://awc-ui.dev/laboratory/#awc-list), [Ripple](https://awc-ui.dev/laboratory/#awc-ripple), [Side Sheet](https://awc-ui.dev/laboratory/#awc-side-sheet) |
| Data Display | [Avatar](https://awc-ui.dev/laboratory/#awc-avatar), [Organization Chart](https://awc-ui.dev/laboratory/#awc-organization-chart), [Table](https://awc-ui.dev/laboratory/#awc-table) |
| Navigation | [App Bar](https://awc-ui.dev/laboratory/#awc-app-bar), [Breadcrumbs](https://awc-ui.dev/laboratory/#awc-breadcrumbs), [Menu](https://awc-ui.dev/laboratory/#awc-menu), [Navigation Bar](https://awc-ui.dev/laboratory/#awc-navigation-bar), [Navigation Rail](https://awc-ui.dev/laboratory/#awc-navigation-rail), [Stepper](https://awc-ui.dev/laboratory/#awc-stepper), [Tabs](https://awc-ui.dev/laboratory/#awc-tabs), [Toolbar](https://awc-ui.dev/laboratory/#awc-toolbar) |
| Selection | [Checkbox](https://awc-ui.dev/laboratory/#awc-checkbox), [Chip](https://awc-ui.dev/laboratory/#awc-chip), [Color Picker](https://awc-ui.dev/laboratory/#awc-color-picker), [Date Picker](https://awc-ui.dev/laboratory/#awc-date-picker), [Multi Select](https://awc-ui.dev/laboratory/#awc-multi-select), [Radio](https://awc-ui.dev/laboratory/#awc-radio), [Rating](https://awc-ui.dev/laboratory/#awc-rating), [Select](https://awc-ui.dev/laboratory/#awc-select), [Slider](https://awc-ui.dev/laboratory/#awc-slider), [Switch](https://awc-ui.dev/laboratory/#awc-switch), [Time Picker](https://awc-ui.dev/laboratory/#awc-time-picker), [Transfer List](https://awc-ui.dev/laboratory/#awc-transfer-list) |
| Text Inputs | [Autocomplete](https://awc-ui.dev/laboratory/#awc-autocomplete), [Number Field](https://awc-ui.dev/laboratory/#awc-number-field), [OTP Field](https://awc-ui.dev/laboratory/#awc-otp-field), [Search](https://awc-ui.dev/laboratory/#awc-search), [Text Field](https://awc-ui.dev/laboratory/#awc-text-field) |

</details>

## Theming

[Generate a palette](https://awc-ui.dev/theme-generator/) from a brand color. On the web, customize the `--md-sys-*` CSS properties or switch to dark mode with `data-theme="dark"` on the root element.

- [`@awc-ui/tokens`](https://www.npmjs.com/package/@awc-ui/tokens) provides standalone Material Design 3 tokens.
- [`@awc-ui/theme`](https://www.npmjs.com/package/@awc-ui/theme) generates palettes and CSS from a seed color.

## Working with AI assistants

Run these commands in your web project to connect your assistant to the component manuals shipped with your installed version of Core.

```sh
npm install @awc-ui/core
npx --no-install awc-ui ai-setup
```

[Building with AI](https://awc-ui.dev/guides/building-with-ai/) · [Skills and MCP setup](docs/ai-integration.md) · [`@awc-ui/mcp`](https://www.npmjs.com/package/@awc-ui/mcp)

## Development

[![CI](https://github.com/awc-ui/core/actions/workflows/ci.yml/badge.svg)](https://github.com/awc-ui/core/actions/workflows/ci.yml)

Use Node.js `^22.13.0` or `>=24.0.0` with `pnpm@9.5.0`.

```sh
corepack enable
node scripts/check-environment.mjs
pnpm install --frozen-lockfile
pnpm dev
```

Open [Storybook](http://localhost:6006) to work on a component. Use `pnpm dev:docs` for the docs site. Run one preview at a time and stop it before a production build because both write to `packages/core/dist`.

| Source | What you’ll find |
| --- | --- |
| [Core](packages/core/src/components/) | Stencil components, styles, tests, and component manuals |
| [SwiftUI and Android generator](packages/native-compiler/) | Shared compiler, generated contracts, and platform checks |
| [Blazor generator](packages/blazor/generator/) | Razor wrapper generation and diagnostics |
| [Laboratory](apps/docs/public/laboratory/) | Web preview and [data generation scripts](scripts/laboratory/) |

## Contributing

[Contributing guide](CONTRIBUTING.md) · [Report a bug](https://awc-ui.dev/contributing/reporting-a-bug/) · [Request a feature](https://awc-ui.dev/contributing/feature-requests/) · [Suggest a component](https://awc-ui.dev/contributing/new-component-requests/)

## License

[MIT](LICENSE) © AWC UI contributors

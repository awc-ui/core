# Tabs ownership acceptance

The routes `/tabs-acceptance/server`, `/tabs-acceptance/wasm`, and
`/tabs-acceptance/auto` exercise the generated lab `MdTabs` and `MdTab`.
The existing ownership spike remains available on its original routes.

The lab generates both Razor surfaces and adapter metadata from the production
generator model and the local overrides. `MdTabs` renders the production
Shell. Its child declarations render no DOM and register with the same ordered
collector used by Select. Use `Tabs` for data-driven reordering. The Browser-only
lab prerender provider writes encoded light-DOM children with the same keys
that reach the real snapshot channel. The adapter reconciles those children
in place. A surviving active tab reports its new index through
`nonEdit(source: "structure", revision)` after Core processes the slot change.
The existing command carries selection initiated by the user.

The C# lab sources compile through the existing non-packable Testing project.
The lab asset staging builds the adapter under the lab server's own static
assets. The packed Library retains the shared Shell, collector, reconciliation
and delivery code. Core's standalone tab modules remain part of the Core asset set.

Run from the repository root with the workspace Node and .NET versions.

```sh
node apps/test-blazor/tabs/generate.mjs --check
pnpm --filter @awc-ui/blazor exec dotnet test --project tests/Awc.Blazor.Tests -- --filter-class '*TabsLabTests'
pnpm --filter @awc-ui/blazor exec playwright test tabs-acceptance.spec.mjs
```

For an isolated Release publish, build the lab adapter before the .NET publish
with `node apps/test-blazor/tabs/build.mjs`. Set `AWC_BLAZOR_PUBLISHED_DIR`,
`AWC_BLAZOR_URL`, and a unique `AWC_BLAZOR_RENDER_PORT` for the Playwright
runner. The Tabs routes use the local prerender port and make no renderer request.

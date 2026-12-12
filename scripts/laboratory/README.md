# Refresh the Web Laboratory

Run these commands from the repository root with the workspace dependencies
installed. The public Laboratory renders Web Components. The SwiftUI, Android
and Blazor examples are code samples.

```sh
pnpm native:check
node scripts/export-home-samples.mjs
node scripts/laboratory-coverage.mjs --verify
node scripts/build-laboratory.mjs --reuse-coverage
node scripts/verify-laboratory-release.mjs
```

The export command updates the homepage examples from the web recipes and
component metadata. The Laboratory build writes into the built site under
`apps/docs/dist`. It needs the built Storybook index to check every story link.

To refresh the committed Laboratory data after building Storybook, run

```sh
node scripts/build-laboratory.mjs scripts/laboratory apps/docs/public --storybook=apps/docs/dist/storybook/index.json --reuse-coverage
```

The reuse option validates and preserves the saved coverage summaries.
For fresh measurements, run the Core coverage suites first, then run
`node scripts/laboratory-coverage.mjs` to update the public summaries.

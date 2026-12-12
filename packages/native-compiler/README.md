# AWC UI native compiler

This workspace package generates the typed [SwiftUI](../native-ios/) and
[Jetpack Compose](../native-android/) APIs from Core. It reads the custom
elements manifest, component sources and styles, and design tokens. The
[Blazor generator](../blazor/generator/) runs separately.

From the repository root, use the Node and pnpm versions in the root README.

```sh
pnpm install --frozen-lockfile
pnpm native:build
pnpm native:check
pnpm native:test
pnpm native:audit
```

After a Core API change, rebuild Core first to update its manifest. Commit
the generated catalog, token data and per-element records in `generated/`
alongside the generated Swift and Kotlin files. The check command reads
the inputs again and fails if any outputs are stale. The test command
also checks the chart contracts shared with the web wrappers.

The platform implementations live alongside the generated files. Update
[NativeSupport.json](../native-ios/NativeSupport.json) and
[Android support.json](../native-android/support.json) when implementing
properties, events, slots or methods. The audit lists gaps between each
platform and the web API. Passing the generated file check does not
establish device or behavioral parity.

## Platform tests

Use Xcode on macOS for Swift, and an Android SDK with Java 17 for Compose.

```sh
swift test --package-path packages/native-ios
(cd packages/native-android && ./gradlew testDebugUnitTest assembleRelease sourceReleaseJar)
```

## Blazor

```sh
pnpm --filter @awc-ui/blazor generate:diagnostics
pnpm --filter @awc-ui/blazor generate
pnpm --filter @awc-ui/blazor test
```

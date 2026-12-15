# AWC UI for Jetpack Compose

Use AWC UI components in a native Android app. The library uses Compose for layout, input, accessibility and drawing.

## Install

Enable Compose in an Android module with `minSdk` 26 or higher. Include `google()` and `mavenCentral()` in the repositories in `settings.gradle.kts`, then add the dependency to the module’s `build.gradle.kts`.

```kotlin
dependencies {
    implementation("dev.awc-ui:compose:2.1.0")
}
```

## Render a button

```kotlin
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import dev.awc.nativeui.AWCTheme
import dev.awc.nativeui.generated.AWCButton
import dev.awc.nativeui.generated.AWCButtonProperties
import dev.awc.nativeui.generated.AWCButtonVariant

@Composable
fun ContinueButton(onContinue: () -> Unit) {
    AWCTheme {
        AWCButton(
            properties = AWCButtonProperties(variant = AWCButtonVariant.FILLED),
            onEvent = { name, _ -> if (name == "mdClick") onContinue() }
        ) { slot ->
            if (slot.isEmpty()) Text("Continue")
        }
    }
}
```

In 2.0, use `awc-*` tags for dynamic components. Typed functions such as `AWCButton` and event names such as `mdClick` keep their names. To build the same button dynamically inside `AWCTheme`, use `dev.awc.nativeui.AWCComponent`.

```kotlin
AWCComponent(
    tag = "awc-button",
    properties = mapOf("variant" to "filled"),
    onEvent = { name, _ -> if (name == "mdClick") onContinue() }
) { slot ->
    if (slot.isEmpty()) Text("Continue")
}
```

The empty slot name selects the default content. Named slots accept composables. Properties retain the source component’s camelCase names. Event callbacks receive the event name and native data. See [the adapter policy](support.json) for each tag’s supported properties, events, slots and platform differences.

## Build from source

The checked-in Kotlin sources are ready to build. Use JDK 17 or newer, set `ANDROID_HOME` to an Android SDK installation containing platform 36, and run these commands from the repository root.

```sh
cd packages/native-android
./gradlew testDebugUnitTest assembleRelease sourceReleaseJar
```

The Gradle wrapper pins Gradle 8.13. The Android library archive is written under `build/outputs/aar/`. The JVM tests cover component contracts and state transitions. They do not require a device.

## Regenerate Kotlin adapters

After changing a web component or a design token, install workspace dependencies and run the [native compiler](../native-compiler/) from the repository root.

```sh
node packages/native-compiler/src/cli.mjs build
node packages/native-compiler/src/cli.mjs check
node --test packages/native-compiler/test/*.test.mjs
```

The compiler owns `Components.kt`, `ComponentCatalog.kt` and `Tokens.kt` under [generated](src/main/java/dev/awc/nativeui/generated/). Edit the source component, tokens or shared compiler instead of editing these files directly. Implement new behavior in the native adapters and update `support.json` when support changes. Generating a typed property alone does not implement its behavior on Android.

## Licences

AWC UI is [MIT licensed](../../LICENSE). The bundled [Roboto](src/main/assets/awc-font-licenses/roboto-LICENSE.txt) and [Material Symbols](src/main/assets/awc-font-licenses/material-symbols-LICENSE.txt) fonts have separate licences.

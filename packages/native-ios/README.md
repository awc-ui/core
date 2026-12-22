# AWCUI for SwiftUI

AWCUI 2.1.1 brings 84 AWC components to iOS 17 and later and macOS 14 and later. The package includes SwiftUI views, typed properties, light and dark theme tokens, and fonts. It runs without a JavaScript runtime or WebView.

## Add the package in Xcode

1. Choose **File → Add Package Dependencies**.
2. Enter `https://github.com/awc-ui/swiftui.git` in the search field.
3. Choose **Exact Version**, enter `2.1.1`, then click **Add Package**.
4. Add the **AWCUI** library to your app target.

## Add the package in Package.swift

Add the following entry to the package’s `dependencies` array.

```swift
.package(url: "https://github.com/awc-ui/swiftui.git", exact: "2.1.1")
```

Add the library to your target’s `dependencies` array.

```swift
.product(name: "AWCUI", package: "swiftui")
```

## Show a button

```swift
import SwiftUI
import AWCUI

struct ContentView: View {
    var body: some View {
        AWCButton(
            properties: .init(variant: .filled),
            children: [.text("Continue")]
        ) { event in
            print(event.name, event.detail.json)
        }
    }
}
```

## Compose views and handle events

In 2.0, use `awc-*` tags for dynamic nodes and for comparisons with the source tag in event handlers. For example, use `AWCNode(tag: "awc-button", children: [.text("Continue")])`. Typed views such as `AWCButton` and event names such as `mdClick` keep their names.

Use a typed component such as `AWCButton` for a fixed layout. For dynamic content, pass an `AWCNode` to `AWCNativeView(node:)`. Supply properties using their original camelCase names. Keep node IDs stable when updating a tree. Use `AWCNode.text` for text and a child node’s `slot` field for named slots.

Event callbacks receive the event name, source tag, node ID and serializable details. Update component properties to change the view. The library follows system appearance by default. Override colors with `.awcTheme(...)` or customize individual controls with modifiers such as `.awcButtonAppearance(...)`.

See [NativeSupport.json](NativeSupport.json) for the properties, events, slots, methods and platform limitations of each component.

## Use the source archive

Extract `AWCUI-2.1.1.zip` and choose **Add Local** in Xcode’s package dependency dialog. Select the extracted `AWCUI` folder, then add the **AWCUI** library to your app target.

For a local SwiftPM dependency, put the `AWCUI` folder beside your own `Package.swift`. Use `.package(path: "AWCUI")` as the dependency and `.product(name: "AWCUI", package: "AWCUI")` in your target.

## Build and test

With Xcode selected, run `swift build` and `swift test` from the package root on macOS. Generated Swift sources and font resources are included.

## License

AWCUI uses the [MIT license](LICENSE). The bundled fonts have their own [Roboto](Sources/AWCUI/Resources/Fonts/roboto-LICENSE.txt) and [Material Symbols](Sources/AWCUI/Resources/Fonts/material-symbols-LICENSE.txt) licenses.

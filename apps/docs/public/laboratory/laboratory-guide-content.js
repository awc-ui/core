// Source routes stay stable when a guide is renamed or regrouped.
export const installationTechnologies = [
  {
    "id": "html",
    "label": "HTML",
    "summary": "Add a working button to a plain HTML page with Vite.",
    "prerequisites": "Node.js 22.13+ (22.x) or 24+ and npm",
    "sources": [
      "apps/docs/src/content/docs/getting-started/installation.mdx",
      "apps/docs/src/content/docs/getting-started/quick-start.mdx"
    ],
    "steps": [
      {
        "title": "Create a Vite app",
        "body": "Create a project folder and install AWC UI. Vite resolves the package imports when you run the page.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "mkdir awc-example\ncd awc-example\nnpm init -y\nnpm install --save-dev vite@7"
          }
        ]
      },
      {
        "title": "Install AWC UI",
        "body": "Run this from the directory containing `package.json` in your Vite project. Core includes the components and theme tokens.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/core"
          }
        ]
      },
      {
        "title": "Connect the button",
        "body": "Use this page as `index.html` in the starter. For an existing page, copy the contents of `<body>`. The `@awc-ui/core/define` import registers the elements and loads the theme tokens.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title>AWC UI example</title>\n</head>\n<body>\n  <script type=\"module\">\n    import '@awc-ui/core/define';\n    document.querySelector('md-button').addEventListener('mdClick', () => {\n      document.querySelector('output').textContent = 'Created!';\n    });\n  </script>\n  <md-button variant=\"filled\">Create</md-button>\n  <output aria-live=\"polite\">Ready</output>\n</body>\n</html>"
          }
        ]
      },
      {
        "title": "Run and verify",
        "body": "Run the development server from the project directory and open the local address it prints. Use the Vite URL so the browser can resolve the package import.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npx vite"
          }
        ],
        "check": "Press `Create` in your app. The output should read `Created!`."
      }
    ],
    "links": [
      {
        "label": "First interaction",
        "href": "/getting-started/quick-start/"
      },
      {
        "label": "Icons and fonts",
        "href": "/guides/iconography/"
      },
      {
        "label": "Explore Components",
        "href": "/components/"
      }
    ],
    "projectOptions": true
  },
  {
    "id": "react",
    "label": "React",
    "summary": "Render a typed React button and update its output with state.",
    "prerequisites": "React 18+, TypeScript, Node.js 22.13+ (22.x) or 24+ and npm",
    "sources": [
      "apps/docs/src/content/docs/frameworks/react.mdx",
      "apps/docs/src/content/docs/getting-started/quick-start.mdx",
      "packages/react/src/components/MdButton.ts"
    ],
    "steps": [
      {
        "title": "Create a React app",
        "body": "Start a TypeScript project with the Vite template. If prompted to start the development server now, choose No.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm create vite@7 awc-react -- --template react-ts\ncd awc-react"
          }
        ]
      },
      {
        "title": "Install AWC UI",
        "body": "Run this command from the folder containing `package.json`. Keep the framework package and Core on the same release.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/react @awc-ui/core"
          }
        ]
      },
      {
        "title": "Connect the button",
        "body": "Add the tokens import to the existing entry file. Replace `src/App.tsx` in the starter, or use the component below on its own page. The wrapper exposes `mdClick` as `onMdClick`.",
        "blocks": [
          {
            "filename": "src/main.tsx · add to existing file",
            "language": "tsx",
            "code": "import '@awc-ui/core/css/tokens.css';"
          },
          {
            "filename": "src/App.tsx",
            "language": "tsx",
            "code": "import { useState } from 'react';\nimport { MdButton } from '@awc-ui/react';\n\nexport default function App() {\n  const [message, setMessage] = useState('Ready');\n  return (\n    <>\n      <MdButton variant=\"filled\" onMdClick={() => setMessage('Created!')}>\n        Create\n      </MdButton>\n      <output aria-live=\"polite\">{message}</output>\n    </>\n  );\n}"
          }
        ]
      },
      {
        "title": "Run and verify",
        "body": "Run the development server from the project directory and open the local address it prints.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm run dev"
          }
        ],
        "check": "Press `Create` in your app. The output should read `Created!`."
      }
    ],
    "links": [
      {
        "label": "React and Next.js guide",
        "href": "/frameworks/react/"
      },
      {
        "label": "Quick start",
        "href": "/getting-started/quick-start/"
      }
    ],
    "projectOptions": true
  },
  {
    "id": "angular",
    "label": "Angular",
    "summary": "Add a standalone AWC button and handle its click in an Angular template.",
    "prerequisites": "Angular 20.3.31+, Node.js 22.13+ (22.x) or 24+ and npm",
    "sources": [
      "apps/docs/src/content/docs/frameworks/angular.mdx",
      "apps/docs/src/content/docs/getting-started/quick-start.mdx",
      "apps/example-angular-ssr/src/styles.css",
      "apps/example-angular-ssr/src/app/app.component.ts"
    ],
    "steps": [
      {
        "title": "Create a standalone Angular app",
        "body": "Create a standalone Angular application with CSS and client-side rendering.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npx @angular/cli@20 new awc-angular --standalone --routing=false --style=css --ssr=false --defaults\ncd awc-angular"
          }
        ]
      },
      {
        "title": "Install AWC UI",
        "body": "Run this command from the folder containing `package.json`. Keep the framework package and Core on the same release.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/angular @awc-ui/core"
          }
        ]
      },
      {
        "title": "Connect the button",
        "body": "Add the import to your global stylesheet. In the starter, replace `src/app/app.ts`. In an existing project, keep the exported class name that your bootstrap file imports.",
        "blocks": [
          {
            "filename": "src/styles.css · add to existing file",
            "language": "css",
            "code": "@import '@awc-ui/core/css/tokens.css';"
          },
          {
            "filename": "src/app/app.ts",
            "language": "ts",
            "code": "import { Component } from '@angular/core';\nimport { MdButton } from '@awc-ui/angular';\n\n@Component({\n  selector: 'app-root',\n  standalone: true,\n  imports: [MdButton],\n  template: `\n    <md-button variant=\"filled\" (mdClick)=\"created = 'Created!'\">Create</md-button>\n    <output aria-live=\"polite\">{{ created }}</output>\n  `,\n})\nexport class App { created = 'Ready'; }"
          }
        ]
      },
      {
        "title": "Run and verify",
        "body": "Run the development server from the project directory and open the local address it prints.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npx ng serve"
          }
        ],
        "check": "Press `Create` in your app. The output should read `Created!`."
      }
    ],
    "links": [
      {
        "label": "Angular and SSR guide",
        "href": "/frameworks/angular/"
      },
      {
        "label": "Angular SSR reference app",
        "href": "https://github.com/awc-ui/core/tree/main/apps/example-angular-ssr"
      },
      {
        "label": "Angular project setup",
        "href": "https://angular.dev/cli/new"
      }
    ],
    "projectOptions": true
  },
  {
    "id": "vue",
    "label": "Vue",
    "summary": "Render a Vue button and update a reactive message on each click.",
    "prerequisites": "Vue 3, TypeScript, Node.js 22.13+ (22.x) or 24+ and npm",
    "sources": [
      "apps/docs/src/content/docs/frameworks/vue.mdx",
      "apps/docs/src/content/docs/getting-started/quick-start.mdx",
      "packages/vue/lib/components.ts",
      "packages/vue/lib/runtime.ts"
    ],
    "steps": [
      {
        "title": "Create a Vue app",
        "body": "Start a TypeScript project with the Vite template. If prompted to start the development server now, choose No.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm create vite@7 awc-vue -- --template vue-ts\ncd awc-vue"
          }
        ]
      },
      {
        "title": "Install AWC UI",
        "body": "Run this command from the folder containing `package.json`. Keep the framework package and Core on the same release.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/vue @awc-ui/core"
          }
        ]
      },
      {
        "title": "Connect the button",
        "body": "Add the tokens import to `src/main.ts` without removing the app mount. Use the typed wrapper in `src/App.vue` and bind `mdClick` to update the message.",
        "blocks": [
          {
            "filename": "src/main.ts · add to existing file",
            "language": "ts",
            "code": "import '@awc-ui/core/css/tokens.css';"
          },
          {
            "filename": "src/App.vue",
            "language": "vue",
            "code": "<script setup lang=\"ts\">\nimport { ref } from 'vue';\nimport { MdButton } from '@awc-ui/vue';\nconst message = ref('Ready');\n</script>\n\n<template>\n  <MdButton variant=\"filled\" @mdClick=\"message = 'Created!'\">Create</MdButton>\n  <output aria-live=\"polite\">{{ message }}</output>\n</template>"
          }
        ]
      },
      {
        "title": "Run and verify",
        "body": "Run the development server from the project directory and open the local address it prints.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm run dev"
          }
        ],
        "check": "Press `Create` in your app. The output should read `Created!`."
      }
    ],
    "links": [
      {
        "label": "Vue and Nuxt guide",
        "href": "/frameworks/vue/"
      },
      {
        "label": "Quick start",
        "href": "/getting-started/quick-start/"
      }
    ],
    "projectOptions": true
  },
  {
    "id": "svelte",
    "label": "Svelte",
    "summary": "Register a single custom element and handle its click in Svelte.",
    "prerequisites": "Svelte 5.57+, TypeScript, Node.js 22.13+ (22.x) or 24+ and npm",
    "sources": [
      "apps/docs/src/content/docs/frameworks/svelte.mdx",
      "apps/docs/src/content/docs/getting-started/quick-start.mdx",
      "packages/svelte/package.json",
      "packages/svelte/src/index.ts"
    ],
    "steps": [
      {
        "title": "Create a Svelte app",
        "body": "Start a TypeScript project with the Vite template. If prompted to start the development server now, choose No.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm create vite@7 awc-svelte -- --template svelte-ts\ncd awc-svelte"
          }
        ]
      },
      {
        "title": "Install AWC UI",
        "body": "Run this in your Svelte 5.57+ project. Core provides the elements and the Svelte package adds their TypeScript definitions.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/svelte @awc-ui/core"
          }
        ]
      },
      {
        "title": "Connect the button",
        "body": "Add the imports to `src/main.ts`. The Svelte package supplies types, while the Core entry registers the button. Put the event handler in `src/App.svelte`.",
        "blocks": [
          {
            "filename": "src/main.ts · add to existing file",
            "language": "ts",
            "code": "import type {} from '@awc-ui/svelte';\nimport '@awc-ui/core/css/tokens.css';\nimport '@awc-ui/core/components/md-button';"
          },
          {
            "filename": "src/App.svelte",
            "language": "svelte",
            "code": "<script lang=\"ts\">\n  let message = 'Ready';\n</script>\n\n<md-button variant=\"filled\" on:mdClick={() => message = 'Created!'}>Create</md-button>\n<output aria-live=\"polite\">{message}</output>"
          }
        ]
      },
      {
        "title": "Run and verify",
        "body": "Run the development server from the project directory and open the local address it prints.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm run dev"
          }
        ],
        "check": "Press `Create` in your app. The output should read `Created!`."
      }
    ],
    "links": [
      {
        "label": "Svelte and SvelteKit guide",
        "href": "/frameworks/svelte/"
      },
      {
        "label": "SvelteKit SSR reference app",
        "href": "https://github.com/awc-ui/core/tree/main/apps/example-sveltekit"
      }
    ],
    "projectOptions": true
  },
  {
    "id": "swiftui",
    "label": "SwiftUI",
    "summary": "Add AWCUI 1.3.1 with Swift Package Manager and build a native SwiftUI button.",
    "prerequisites": "Xcode with Swift 5.9 or later and an iOS 17+ or macOS 14+ app.",
    "sources": [
      "packages/native-ios/Package.swift",
      "packages/native-ios/README.md",
      "packages/native-ios/Sources/AWCUI/Generated/Components.swift",
      "packages/native-ios/Sources/AWCUI/NativeButton.swift"
    ],
    "steps": [
      {
        "title": "Add the Swift package",
        "body": "In Xcode, choose File → Add Package Dependencies, paste the repository URL, and set Dependency Rule to Exact Version `1.3.1`. If you manage dependencies in `Package.swift`, add the declaration below to the package’s `dependencies` array instead.",
        "blocks": [
          {
            "filename": "Xcode · package URL",
            "language": "text",
            "code": "https://github.com/awc-ui/swiftui.git"
          },
          {
            "filename": "Package.swift · package dependencies",
            "language": "swift",
            "code": ".package(url: \"https://github.com/awc-ui/swiftui.git\", exact: \"1.3.1\")"
          }
        ],
        "check": "Swift Package Manager resolves the swiftui package at version 1.3.1."
      },
      {
        "title": "Link AWCUI to your app",
        "body": "In Xcode, select the `AWCUI` library product for your app target. In a Swift package, add the product below to the target’s `dependencies` array. The package identity is `swiftui` and the module name is `AWCUI`. If Git access is unavailable, you can download the verified source archive instead.",
        "blocks": [
          {
            "filename": "Package.swift · target dependencies",
            "language": "swift",
            "code": ".product(name: \"AWCUI\", package: \"swiftui\")"
          },
          {
            "filename": "Terminal · optional source archive",
            "language": "bash",
            "code": "curl -fLO https://awc-ui.dev/releases/AWCUI-1.3.1.zip\ncurl -fLO https://awc-ui.dev/releases/AWCUI-1.3.1.zip.sha256\nshasum -a 256 -c AWCUI-1.3.1.zip.sha256 && unzip AWCUI-1.3.1.zip"
          }
        ],
        "check": "Your app target can import AWCUI."
      },
      {
        "title": "Create your first button",
        "body": "Use this view in `ContentView.swift`. When `AWCButton` emits `mdClick`, the handler changes the status stored in SwiftUI state.",
        "blocks": [
          {
            "filename": "ContentView.swift",
            "language": "swift",
            "code": "import SwiftUI\nimport AWCUI\n\nstruct ContentView: View {\n    @State private var status = \"Ready\"\n\n    var body: some View {\n        VStack(spacing: 16) {\n            AWCButton(\n                properties: .init(variant: .filled),\n                children: [.text(\"Create\")]\n            ) { event in\n                if event.name == \"mdClick\" {\n                    status = \"Created!\"\n                }\n            }\n            Text(status)\n        }\n        .padding()\n    }\n}"
          }
        ]
      },
      {
        "title": "Run and verify",
        "body": "Select an iOS simulator or My Mac in Xcode, then press Run (⌘R). The app template already displays ContentView. Press Create to verify the event handler.",
        "check": "A native styled button appears, and Ready changes to Created! when you press it."
      }
    ],
    "links": [
      {
        "label": "Explore Components",
        "href": "/components/"
      },
      {
        "label": "Theme essentials",
        "href": "/theming/overview/"
      }
    ]
  },
  {
    "id": "android",
    "label": "Android",
    "summary": "Add AWC UI Compose 1.3.1 to your Android app with Gradle and handle a button press.",
    "prerequisites": "A Jetpack Compose app with compileSdk 36, minSdk 26 or higher, and Java 17 bytecode support.",
    "sources": [
      "packages/native-android/README.md",
      "packages/native-android/build.gradle.kts",
      "packages/native-android/src/main/java/dev/awc/nativeui/generated/Components.kt",
      "apps/native-android-playground/settings.gradle.kts",
      "apps/native-android-playground/app/build.gradle.kts"
    ],
    "steps": [
      {
        "title": "Add the AWC UI Maven repository",
        "body": "Merge the AWC UI Maven entry into the repositories in `settings.gradle.kts`. Keep `google()` and `mavenCentral()` for AndroidX and Kotlin. Limit the AWC UI repository to the library group.",
        "blocks": [
          {
            "filename": "settings.gradle.kts",
            "language": "kotlin",
            "code": "dependencyResolutionManagement {\n    repositories {\n        google()\n        mavenCentral()\n        maven {\n            url = uri(\"https://awc-ui.dev/maven\")\n            content { includeGroup(\"dev.awc-ui\") }\n        }\n    }\n}"
          }
        ],
        "check": "Gradle can resolve dev.awc-ui modules from awc-ui.dev."
      },
      {
        "title": "Add the Compose library",
        "body": "Enable Compose, add the dependency to your app module and sync Gradle. The library uses the Compose BOM 2025.10.01.",
        "blocks": [
          {
            "filename": "app/build.gradle.kts · inside dependencies",
            "language": "kotlin",
            "code": "implementation(\"dev.awc-ui:compose:1.3.1\")"
          }
        ],
        "check": "Android Studio resolves the dev.awc.nativeui package."
      },
      {
        "title": "Add a Compose screen",
        "body": "Create `AwcExample.kt` with your app’s package name. Replace the contents of the activity’s `setContent` call with `AwcExample()`.",
        "blocks": [
          {
            "filename": "AwcExample.kt",
            "language": "kotlin",
            "code": "package com.example.awcexample\n\nimport androidx.compose.foundation.layout.Column\nimport androidx.compose.foundation.layout.padding\nimport androidx.compose.material3.Text\nimport androidx.compose.runtime.*\nimport androidx.compose.ui.Modifier\nimport androidx.compose.ui.unit.dp\nimport dev.awc.nativeui.AWCTheme\nimport dev.awc.nativeui.generated.AWCButton\nimport dev.awc.nativeui.generated.AWCButtonProperties\n\n@Composable\nfun AwcExample() {\n    var status by remember { mutableStateOf(\"Ready\") }\n    AWCTheme {\n        Column(Modifier.padding(24.dp)) {\n            AWCButton(\n                properties = AWCButtonProperties(),\n                onEvent = { name, _ ->\n                    if (name == \"mdClick\") status = \"Created!\"\n                },\n            ) { slot ->\n                if (slot == \"\") Text(\"Create\")\n            }\n            Text(status)\n        }\n    }\n}"
          },
          {
            "filename": "MainActivity.kt · inside onCreate",
            "language": "kotlin",
            "code": "setContent {\n    AwcExample()\n}"
          }
        ]
      },
      {
        "title": "Run and verify",
        "body": "Choose an emulator or connected device running Android 8 (API 26) or newer. Run the app from Android Studio. Press Create to check that the native event updates Compose state.",
        "check": "A native styled button appears, and Ready changes to Created! when you press it."
      }
    ],
    "links": [
      {
        "label": "Explore Components",
        "href": "/components/"
      },
      {
        "label": "Theme essentials",
        "href": "/theming/overview/"
      }
    ]
  },
  {
    "id": "blazor",
    "label": "Blazor",
    "summary": "Use a local NuGet package to build an interactive Razor button with a typed C# callback.",
    "prerequisites": ".NET 10 SDK, Node.js 22.13+ (22.x) or 24+, pnpm 9.5+ and an AWC UI checkout with `packages/blazor`",
    "sources": [
      "packages/blazor/README.md",
      "packages/blazor/Directory.Build.props",
      "packages/blazor/package.json",
      "packages/blazor/src/Awc.Blazor/Awc.Blazor.csproj",
      "packages/blazor/src/Awc.Blazor/Awc.Blazor.Assets.targets",
      "packages/blazor/src/Awc.Blazor/Components/Generated/MdButton.g.cs"
    ],
    "steps": [
      {
        "title": "Create a Blazor app",
        "body": "From the AWC Core repository root, create a .NET 10 Blazor Web App with Interactive Server enabled.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "sh",
            "code": "dotnet new blazor -o examples/blazor-start --interactivity Server"
          }
        ],
        "check": "The template creates examples/blazor-start and its server project."
      },
      {
        "title": "Pack AWCUI.Blazor from source",
        "body": "Build the package from the repository root. The following commands use the local 1.3.1 build. If you have another version, use the number printed by the pack command.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "sh",
            "code": "pnpm install\npnpm --filter @awc-ui/blazor pack:dotnet"
          }
        ],
        "check": "The local feed contains AWCUI.Blazor.1.3.1.nupkg."
      },
      {
        "title": "Install the local package",
        "body": "Move into the new app directory and install the package from the local feed generated in the previous step.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "sh",
            "code": "cd examples/blazor-start\ndotnet add package AWCUI.Blazor --version 1.3.1 --source ../../packages/blazor/artifacts/packages"
          }
        ],
        "check": "The app project references AWCUI.Blazor 1.3.1."
      },
      {
        "title": "Register the library and add its head assets",
        "body": "Register AWC before `builder.Build()` and add the Razor namespace. Move the existing `ImportMap` after `base`, place `MdHead` before the app styles, and add `defer` to the existing Blazor script.",
        "blocks": [
          {
            "filename": "Program.cs · add before builder.Build()",
            "language": "csharp",
            "code": "builder.Services.AddAwcBlazor();"
          },
          {
            "filename": "Components/_Imports.razor · add this namespace",
            "language": "razor",
            "code": "@using Awc.Blazor.Components"
          },
          {
            "filename": "Components/App.razor · inside head, after base",
            "language": "razor",
            "code": "<ImportMap />\n<MdHead />"
          },
          {
            "filename": "Components/App.razor · update the existing script",
            "language": "razor",
            "code": "<script src=\"_framework/blazor.web.js\" defer></script>"
          }
        ],
        "check": "The app builds with the AWC service registered and MdHead loaded in the document head."
      },
      {
        "title": "Run the first button",
        "body": "Replace `Components/Pages/Home.razor` in the starter, then run the server from `examples/blazor-start`. Open the local address it prints.",
        "blocks": [
          {
            "filename": "Components/Pages/Home.razor",
            "language": "razor",
            "code": "@page \"/\"\n@rendermode InteractiveServer\n\n<MdButton Text=\"Create\" OnClick=\"CreateProject\" />\n<output aria-live=\"polite\">@_status</output>\n\n@code {\n    private string _status = \"Ready\";\n\n    private Task CreateProject()\n    {\n        _status = \"Created!\";\n        return Task.CompletedTask;\n    }\n}"
          },
          {
            "filename": "Terminal · examples/blazor-start",
            "language": "sh",
            "code": "dotnet run"
          }
        ],
        "check": "Press `Create`. The C# callback changes the output from `Ready` to `Created!`."
      }
    ],
    "links": [
      {
        "label": "Explore Components",
        "href": "/components/"
      },
      {
        "label": "Theme essentials",
        "href": "/theming/overview/"
      }
    ]
  }
];

export const groups = [
  {
    "id": "start-basics",
    "title": "Essentials",
    "guideIds": [
      "getting-started-installation",
      "index",
      "getting-started-index",
      "getting-started-quick-start"
    ]
  },
  {
    "id": "start-frameworks",
    "title": "Web integrations",
    "guideIds": [
      "frameworks-web-components",
      "frameworks-react",
      "frameworks-angular",
      "frameworks-vue",
      "frameworks-svelte",
      "frameworks-blazor",
      "frameworks-ssr"
    ]
  },
  {
    "id": "start-mobile",
    "title": "Mobile",
    "guideIds": [
      "mobile-swiftui",
      "mobile-android"
    ]
  },
  {
    "id": "guides-practical",
    "title": "Building interfaces",
    "guideIds": [
      "guides-forms",
      "guides-accessibility",
      "guides-iconography",
      "guides-building-with-ai"
    ]
  },
  {
    "id": "guides-behavior",
    "title": "Layout and motion",
    "guideIds": [
      "behaviour-density",
      "behaviour-rtl",
      "behaviour-ripple",
      "behaviour-shape-morph"
    ]
  },
  {
    "id": "guides-contribute",
    "title": "Contributing",
    "guideIds": [
      "contributing-index",
      "contributing-reporting-a-bug",
      "contributing-feature-requests",
      "contributing-new-component-requests"
    ]
  },
  {
    "id": "theme",
    "title": "Palette",
    "guideIds": [
      "theming-overview",
      "theme-generator",
      "theming-custom-theme"
    ]
  },
  {
    "id": "theme-foundations",
    "title": "Foundations",
    "guideIds": [
      "theming-tokens",
      "theming-dark-mode",
      "theming-typography",
      "theming-customization"
    ]
  },
  {
    "id": "examples-recipes",
    "title": "Recipes",
    "guideIds": [
      "recipes-app-shell",
      "recipes-appointment-booking",
      "recipes-async-feedback-patterns",
      "recipes-charts-gallery",
      "recipes-checkout-wizard",
      "recipes-csv-import-wizard",
      "recipes-data-grid-console",
      "recipes-inbox-shell",
      "recipes-kpi-overview",
      "recipes-mobile-filter-sheet",
      "recipes-moderation-queue",
      "recipes-notification-preferences",
      "recipes-order-tracking",
      "recipes-org-chart-explorer",
      "recipes-portfolio-markets",
      "recipes-pricing-page",
      "recipes-product-reviews",
      "recipes-release-health-drilldown",
      "recipes-role-permission-assignment",
      "recipes-server-fleet-status",
      "recipes-survey-nps",
      "recipes-two-factor-verification"
    ]
  },
  {
    "id": "examples-showcase",
    "title": "Showcase",
    "guideIds": [
      "showcase-aero",
      "showcase-banking",
      "showcase-booking",
      "showcase-community",
      "showcase-credit-risk",
      "showcase-design",
      "showcase-encore",
      "showcase-frame",
      "showcase-index",
      "showcase-medflow",
      "showcase-metro-monitor",
      "showcase-music",
      "showcase-pharma",
      "showcase-scada",
      "showcase-smart-home",
      "showcase-social",
      "showcase-wealth"
    ]
  }
];

export const aiPromptExamples = [
  {
    "id": "react-booking",
    "title": "Build a React booking form",
    "summary": "A pair of date pickers with native validation and a predictable submit payload.",
    "prompt": "Add a booking form to the existing React app using the typed wrappers from @awc-ui/react. Read the installed manuals for md-date-picker, md-text-field, and md-button before editing.\n\nUse a required email field and two required date pickers named checkIn and checkOut. Keep date values as ISO YYYY-MM-DD strings. Use the committed onMdChange event to update each picker's min or max from the other date. Submit the booking once from the native form and use FormData to capture email, checkIn, and checkOut. Use the app's existing submit handler or a local confirmation if this route has no booking endpoint.\n\nKeep the existing theme. Stack the fields on narrow screens and announce confirmation in a polite live region. Using the keyboard, verify that Cancel preserves the previous date, invalid or incomplete data blocks submission, and a valid booking produces all three values.",
    "check": "A keyboard-only booking submits one payload with an email and two ISO dates. Cancel keeps the previous date."
  },
  {
    "id": "chart-series",
    "title": "Compare two chart series",
    "summary": "A month-by-month revenue chart with a missing data point and an accessible readout.",
    "prompt": "Add a monthly revenue chart to the existing analytics page. Use md-line-chart with direct md-chart-series children for Actual and Target. Check the installed manuals for md-line-chart and md-chart-series before choosing the API.\n\nUse Jan–Apr on the x-axis. Set Actual to [42, 48, null, 57] and Target to [45, 50, 55, 60], in thousands. Bind xAxis and each series' data as properties. Use marks for Actual and a dashed stroke for Target. Keep the missing Actual value as a visible gap. Reassign the data array when the dashboard refreshes.\n\nUse the current page theme and give the chart a meaningful label and summary. Check that the legend identifies both series, the March readout still shows the Target value, and the plot can be explored using the keyboard. Run the existing story or page at a narrow width as well.",
    "check": "Both lines are identifiable, March Actual stays a gap, and keyboard navigation exposes the values."
  },
  {
    "id": "angular-ssr",
    "title": "Add a form to Angular SSR",
    "summary": "A standalone reactive form that works in the server response and after hydration.",
    "prompt": "Add an email preferences form to the existing Angular SSR route. Use ReactiveFormsModule, MdTextField, TextValueAccessor, and MdButton in the standalone component's imports. Use a labeled email field, formControlName, and Angular's required and email validators. Keep the existing theme and route structure.\n\nRead the Angular and shared SSR guides for the installed Core version. Inspect src/main.server.ts and the server rendering entry. Keep the request-scoped BootstrapContext and the existing @awc-ui/core/hydrate transform so the server returns Declarative Shadow DOM and the client adopts it.\n\nVerify the raw HTML contains the field markup and a declarative shadow template. On a hard reload, verify there are no hydration errors, the reactive form receives edits, reset restores the starting email, and an invalid address cannot be saved.",
    "check": "The HTML response includes a declarative shadow template, and editing, reset, and validation work after hydration."
  },
  {
    "id": "vue-select",
    "title": "Fix a Vue select binding",
    "summary": "A focused bug fix for a selected value that never reaches app state.",
    "prompt": "Fix the priority field on the existing Vue edit form. Reproduce the issue where choosing High changes the select visibly but leaves the saved priority unchanged. Read the installed md-select manual and Vue integration guide before changing code.\n\nKeep the current integration. For the typed MdSelect wrapper, use v-model. For raw md-select, use a value property binding and handle mdChange using the string in event.detail. Keep the existing option values and save handler.\n\nVerify that the initial Low value renders, choosing High updates both the field and the saved value, and reopening the form shows the saved value. If the field is clearable, verify that clearing produces an empty string. Report the cause and the files changed.",
    "check": "Choosing High updates the saved priority and a reopened form displays High."
  },
  {
    "id": "accessibility-review",
    "title": "Review dialog accessibility",
    "summary": "A read-only review of the keyboard path through a real AWC dialog.",
    "prompt": "Review the existing edit dialog and return findings only. Read the installed manuals for md-dialog and the controls inside it. Follow the flow from the icon-only launcher through opening, editing, dismissing, and returning to the page.\n\nCheck the launcher's accessible name, the dialog's title, field labels, initial focus, Tab and Shift+Tab wrapping, and focus restoration to the launcher. Try Escape with an unsaved edit and verify dismissal does not save it. Submit an invalid form and check that its errors can be located and understood with the keyboard and a screen reader.\n\nReport each finding with severity, file or control, steps to reproduce, and the expected behavior from the AWC manual. Mark checks you could not run as unverified. Keep the review read-only.",
    "check": "Each finding includes a reproducible interaction and the expected behavior. Unverified checks are identified."
  }
];

// Dedicated setup articles share the exact instructions and copyable files used
// by Installation. Their own routes keep the sidebar and browser history in sync.
function setupGuide(group, technology) {
  const { label, summary, prerequisites, steps, links } = installationTechnologies.find(item => item.id === technology);
  return {
    id: `${group}-${technology}`, route: `/${group}/${technology}/`, section: 'start',
    technology, title: label, summary, prerequisites, steps, links,
  };
}

export const guides = [
  setupGuide('frameworks', 'blazor'),
  setupGuide('mobile', 'swiftui'),
  setupGuide('mobile', 'android'),
  {
    "id": "behaviour-density",
    "route": "/behaviour/density/",
    "section": "guides",
    "title": "Density",
    "summary": "Tighten a page with one density setting and restore comfortable sizing on selected controls.",
    "source": "apps/docs/src/content/docs/behaviour/density.mdx",
    "steps": [
      {
        "title": "Set the page density",
        "body": "Apply a rung from `0` to `-4` on the document. Lower values reduce component height and spacing together.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<html data-density=\"-2\">\n  <md-button variant=\"filled\">Save</md-button>\n  <md-text-field label=\"Project name\"></md-text-field>\n</html>"
          }
        ]
      },
      {
        "title": "Override a control or region",
        "body": "A host `density` value overrides the inherited rung. Use a wrapper attribute when a whole section needs a different density.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<html data-density=\"-2\">\n  <md-table density=\"-4\"></md-table>\n  <md-button density=\"0\">Comfortable</md-button>\n</html>"
          }
        ],
        "check": "The page uses density -2, while the table is tighter and the button returns to the default size."
      }
    ],
    "links": [
      {
        "label": "Design Tokens",
        "href": "/theming/tokens/"
      },
      {
        "label": "RTL",
        "href": "/behaviour/rtl/"
      },
      {
        "label": "Ripple",
        "href": "/behaviour/ripple/"
      },
      {
        "label": "Shape Morph",
        "href": "/behaviour/shape-morph/"
      }
    ]
  },
  {
    "id": "behaviour-ripple",
    "route": "/behaviour/ripple/",
    "section": "guides",
    "title": "Ripple feedback",
    "summary": "Disable animated ripples globally, then opt specific regions or controls back in.",
    "source": "apps/docs/src/content/docs/behaviour/ripple.mdx",
    "steps": [
      {
        "title": "Disable ripples on the page",
        "body": "Set `data-ripple=\"off\"` on the document or a wrapper. Focus, hover, and pressed state layers remain available.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<html data-ripple=\"off\">\n  <md-button variant=\"filled\">Save</md-button>\n</html>"
          }
        ]
      },
      {
        "title": "Opt selected controls back in",
        "body": "Set `data-ripple=\"on\"` on a region or `ripple=\"on\"` on one component. Respect reduced motion by disabling the ripple animation in CSS.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<html data-ripple=\"off\">\n  <section data-ripple=\"on\">\n    <md-button variant=\"filled\">Animated here</md-button>\n  </section>\n  <md-button variant=\"filled\" ripple=\"on\">Animated here too</md-button>\n</html>"
          },
          {
            "filename": "styles.css",
            "language": "css",
            "code": "@media (prefers-reduced-motion: reduce) {\n  :root, :root * { --md-sys-ripple-enabled: 0 !important; }\n}"
          }
        ],
        "check": "Press and hold both buttons to compare their feedback. Test again with reduced motion enabled."
      }
    ],
    "links": [
      {
        "label": "Shape Morph",
        "href": "/behaviour/shape-morph/"
      },
      {
        "label": "`md-ripple`",
        "href": "/components/ripple/"
      }
    ]
  },
  {
    "id": "behaviour-rtl",
    "route": "/behaviour/rtl/",
    "section": "guides",
    "title": "Right-to-left layouts",
    "summary": "Set text direction for an RTL page and mirror only icons that indicate direction.",
    "source": "apps/docs/src/content/docs/behaviour/rtl.mdx",
    "steps": [
      {
        "title": "Set language and direction",
        "body": "Put `lang` and `dir=\"rtl\"` on the document, or scope `dir` to a region. Components use logical layout properties and follow the inherited direction.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<html lang=\"ar\" dir=\"rtl\">\n  <md-text-field label=\"الاسم\"></md-text-field>\n  <md-button variant=\"filled\">إرسال</md-button>\n</html>"
          }
        ]
      },
      {
        "title": "Mirror directional icons",
        "body": "Add `mirror-icon` when your button supplies an arrow or chevron. Symmetric icons such as `add` and `search` should stay unchanged.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<div dir=\"rtl\">\n  <md-button variant=\"filled\" trailing-icon=\"arrow_forward\" mirror-icon>التالي</md-button>\n  <md-icon-button icon=\"search\" aria-label=\"بحث\"></md-icon-button>\n</div>"
          }
        ],
        "check": "Text and component layout flow right to left, and only the arrow follows the reading direction."
      }
    ],
    "links": []
  },
  {
    "id": "behaviour-shape-morph",
    "route": "/behaviour/shape-morph/",
    "section": "guides",
    "title": "Shape motion",
    "summary": "Freeze expressive shape changes across a page and opt chosen controls back in.",
    "source": "apps/docs/src/content/docs/behaviour/shape-morph.mdx",
    "steps": [
      {
        "title": "Freeze shape changes globally",
        "body": "Set `data-shape-morph=\"off\"` on the document. Controls keep their resting corners while press feedback and ripple continue.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<html data-shape-morph=\"off\">\n  <md-button variant=\"filled\">Press and hold</md-button>\n</html>"
          }
        ]
      },
      {
        "title": "Restore motion where needed",
        "body": "Use `data-shape-morph=\"on\"` on a region or `shape-morph=\"on\"` on a supported host. Disable the animation for reduced-motion preferences.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<html data-shape-morph=\"off\">\n  <section data-shape-morph=\"on\">\n    <md-button variant=\"filled\">Morphs here</md-button>\n  </section>\n  <md-button variant=\"filled\" shape-morph=\"on\">Morphs too</md-button>\n</html>"
          },
          {
            "filename": "styles.css",
            "language": "css",
            "code": "@media (prefers-reduced-motion: reduce) {\n  :root, :root * { --md-sys-shape-morph-enabled: 0 !important; }\n}"
          }
        ],
        "check": "Press and hold both buttons to compare their feedback. Test again with reduced motion enabled."
      }
    ],
    "links": [
      {
        "label": "ripple",
        "href": "/behaviour/ripple/"
      },
      {
        "label": "Design Tokens",
        "href": "/theming/tokens/"
      }
    ]
  },
  {
    "id": "contributing-feature-requests",
    "route": "/contributing/feature-requests/",
    "section": "guides",
    "title": "Request a feature",
    "summary": "Make an existing component request actionable with a user problem, evidence, and edge cases.",
    "source": "apps/docs/src/content/docs/contributing/feature-requests.mdx",
    "steps": [
      {
        "title": "Describe the user problem",
        "body": "State what someone is trying to do, what happens now, and why existing props, slots, CSS parts, or custom properties fall short."
      },
      {
        "title": "Add evidence and boundaries",
        "body": "Include a concrete use case, workaround tried, and a rough API sketch if useful. Link the relevant Material Design guidance and note keyboard, screen reader, RTL, and empty-value behavior."
      },
      {
        "title": "File the request",
        "body": "Choose the Feature request template. If the need is a whole new element rather than an extension, use the component request path.",
        "check": "The issue identifies the affected component, the user outcome, current limitation, and cases maintainers should evaluate."
      }
    ],
    "links": [
      {
        "label": "Requesting a component",
        "href": "/contributing/new-component-requests/"
      },
      {
        "label": "contributing guide",
        "href": "/contributing/"
      },
      {
        "label": "github.com/awc-ui/core/issues/new/choose",
        "href": "https://github.com/awc-ui/core/issues/new/choose"
      },
      {
        "label": "m3.material.io",
        "href": "https://m3.material.io"
      }
    ]
  },
  {
    "id": "contributing-index",
    "route": "/contributing/",
    "section": "guides",
    "title": "Contribute to AWC",
    "summary": "Prepare the workspace, choose the right contribution path, and validate a focused change.",
    "source": "apps/docs/src/content/docs/contributing/index.mdx",
    "steps": [
      {
        "title": "Prepare the workspace",
        "body": "Use Node 22.13+ or 24+ with the repository’s pinned pnpm version. Run the environment check before installing dependencies.",
        "blocks": [
          {
            "filename": "Terminal · repository root",
            "language": "bash",
            "code": "corepack enable\nnode scripts/check-environment.mjs\npnpm install"
          }
        ]
      },
      {
        "title": "Choose a focused change",
        "body": "Start with a reproducible bug report, an existing-component feature request, or a new-component request. For implementation, follow the repository contributor guide and edit source files rather than generated wrappers."
      },
      {
        "title": "Run the relevant checks",
        "body": "Build required packages before their dependent checks, then validate the package or component you changed using the contributor guide.",
        "check": "The change has a clear issue or goal, follows the documented source workflow, and passes its focused validation."
      }
    ],
    "links": [
      {
        "label": "Contributor guide",
        "href": "https://github.com/awc-ui/core/blob/main/CONTRIBUTING.md"
      },
      {
        "label": "Report a bug",
        "href": "/contributing/reporting-a-bug/"
      },
      {
        "label": "Request a feature",
        "href": "/contributing/feature-requests/"
      },
      {
        "label": "Request a component",
        "href": "/contributing/new-component-requests/"
      }
    ]
  },
  {
    "id": "contributing-new-component-requests",
    "route": "/contributing/new-component-requests/",
    "section": "guides",
    "title": "Request a component",
    "summary": "Show why a missing workflow needs a maintained component instead of composition.",
    "source": "apps/docs/src/content/docs/contributing/new-component-requests.mdx",
    "steps": [
      {
        "title": "Search the component catalog",
        "body": "Look through the catalog, including less obvious names such as `md-transfer-list`, `md-otp-field`, and `md-split-button`."
      },
      {
        "title": "Explain the missing capability",
        "body": "Name the Material Design component and user workflow. Show why composing existing elements is insufficient, and include relevant prior art plus a rough props, events, and slots sketch."
      },
      {
        "title": "Submit the request",
        "body": "Use the New component request template. Offer to implement only after maintainers agree on the API, since each component adds docs, tests, examples, and ongoing maintenance.",
        "check": "The request shows a real user need, a catalog check, and why the proposed workflow cannot be composed from current elements."
      }
    ],
    "links": [
      {
        "label": "component list",
        "href": "/components/"
      },
      {
        "label": "contributing guide",
        "href": "/contributing/"
      },
      {
        "label": "github.com/awc-ui/core/issues/new/choose",
        "href": "https://github.com/awc-ui/core/issues/new/choose"
      },
      {
        "label": "Material Web",
        "href": "https://github.com/material-components/material-web"
      },
      {
        "label": "Vaadin",
        "href": "https://vaadin.com/docs/latest/components"
      },
      {
        "label": "Spectrum",
        "href": "https://opensource.adobe.com/spectrum-web-components/"
      },
      {
        "label": "Shoelace",
        "href": "https://shoelace.style"
      }
    ]
  },
  {
    "id": "contributing-reporting-a-bug",
    "route": "/contributing/reporting-a-bug/",
    "section": "guides",
    "title": "Report a bug",
    "summary": "Give maintainers a small reproduction, expected behavior, and the environment details to reproduce it.",
    "source": "apps/docs/src/content/docs/contributing/reporting-a-bug.mdx",
    "steps": [
      {
        "title": "Rule out common setup issues",
        "body": "If icon names appear as text, load the variable Material Symbols font. If controls have no height or clicks fail, check hydration and failed runtime requests.",
        "blocks": [
          {
            "filename": "index.html · document head",
            "language": "html",
            "code": "<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap\">"
          }
        ]
      },
      {
        "title": "Make the issue reproducible",
        "body": "Include the smallest markup or a runnable demo, expected and actual results, Core version, browser, framework, SSR status, and relevant console errors."
      },
      {
        "title": "Choose the right report channel",
        "body": "Use the Bug report template for defects. Send vulnerabilities through GitHub’s private security advisory flow, and use Discussions for usage questions.",
        "check": "A maintainer can run the reproduction and see the same difference between expected and actual behavior."
      }
    ],
    "links": [
      {
        "label": "Iconography",
        "href": "/guides/iconography/"
      },
      {
        "label": "github.com/awc-ui/core/issues/new/choose",
        "href": "https://github.com/awc-ui/core/issues/new/choose"
      },
      {
        "label": "StackBlitz",
        "href": "https://stackblitz.com"
      },
      {
        "label": "security advisory",
        "href": "https://github.com/awc-ui/core/security/advisories/new"
      },
      {
        "label": "Discussions",
        "href": "https://github.com/awc-ui/core/discussions"
      }
    ]
  },
  {
    "id": "frameworks-angular",
    "route": "/frameworks/angular/",
    "section": "start",
    "title": "Angular & SSR",
    "summary": "Bind AWC controls to Angular forms and forward each request context during server rendering.",
    "source": "apps/docs/src/content/docs/frameworks/angular.mdx",
    "steps": [
      {
        "title": "Install the Angular integration",
        "body": "Use Angular 20.3.31 or newer. Keep the Angular wrapper and Core on the same release.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/angular @awc-ui/core"
          }
        ]
      },
      {
        "title": "Load tokens and scope form controls",
        "body": "Import tokens globally, then add each proxy and value accessor to the standalone component imports.",
        "blocks": [
          {
            "filename": "src/styles.css",
            "language": "css",
            "code": "@import '@awc-ui/core/css/tokens.css';"
          },
          {
            "filename": "src/app/app.component.ts",
            "language": "ts",
            "code": "import { Component } from '@angular/core';\nimport { FormsModule } from '@angular/forms';\nimport { MdButton, MdTextField, TextValueAccessor } from '@awc-ui/angular';\n\n@Component({\n  selector: 'app-root',\n  standalone: true,\n  imports: [FormsModule, MdButton, MdTextField, TextValueAccessor],\n  template: `\n    <md-text-field label=\"Email\" type=\"email\" [(ngModel)]=\"email\"></md-text-field>\n    <md-button variant=\"filled\">Continue</md-button>\n  `,\n})\nexport class AppComponent { email = ''; }"
          }
        ]
      },
      {
        "title": "Keep SSR scoped to the request",
        "body": "Pass Angular’s BootstrapContext to bootstrapApplication so the platform injector stays request-scoped. The shared SSR guide covers transforming the rendered HTML.",
        "blocks": [
          {
            "filename": "src/main.server.ts",
            "language": "ts",
            "code": "import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';\nimport { AppComponent } from './app/app.component';\nimport { config } from './app/app.config.server';\n\nexport default (context: BootstrapContext) =>\n  bootstrapApplication(AppComponent, config, context);"
          }
        ],
        "check": "Submit the form and confirm the email value appears in the component model. Verify SSR with two separate requests."
      }
    ],
    "links": [
      {
        "label": "shared SSR guide",
        "href": "/frameworks/ssr/"
      },
      {
        "label": "Angular SSR reference app",
        "href": "https://github.com/awc-ui/core/tree/main/apps/example-angular-ssr"
      },
      {
        "label": "Angular SSR showcase",
        "href": "https://github.com/awc-ui/core/tree/main/apps/showcase/credit-risk/angular-ssr"
      }
    ]
  },
  {
    "id": "frameworks-react",
    "route": "/frameworks/react/",
    "section": "start",
    "title": "React & Next.js",
    "summary": "Use typed React wrappers for forms and the server entry for styled Next.js output.",
    "source": "apps/docs/src/content/docs/frameworks/react.mdx",
    "steps": [
      {
        "title": "Install the wrappers",
        "body": "Keep the React wrapper and Core on the same release.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/react @awc-ui/core"
          }
        ]
      },
      {
        "title": "Load tokens once",
        "body": "Import the stylesheet from the root layout so tokens and first-paint protection apply across routes.",
        "blocks": [
          {
            "filename": "app/layout.tsx",
            "language": "tsx",
            "code": "import '@awc-ui/core/css/tokens.css';\n\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return <html lang=\"en\"><body>{children}</body></html>;\n}"
          }
        ]
      },
      {
        "title": "Render controls on the server",
        "body": "In a Next.js Server Component, import from the server entry to emit Declarative Shadow DOM with component styles in the response.",
        "blocks": [
          {
            "filename": "app/page.tsx",
            "language": "tsx",
            "code": "import { MdButton, MdCard, MdTextField } from '@awc-ui/react/server';\n\nexport default function Page() {\n  return (\n    <MdCard variant=\"elevated\">\n      <form action=\"/projects\">\n        <MdTextField label=\"Project name\" name=\"name\" required />\n        <MdButton variant=\"filled\" type=\"submit\">Create project</MdButton>\n      </form>\n    </MdCard>\n  );\n}"
          }
        ]
      },
      {
        "title": "Allow package transpilation",
        "body": "Next.js must process both workspace packages. Preserve server-rendered hydration markers when adding custom response middleware.",
        "blocks": [
          {
            "filename": "next.config.mjs",
            "language": "js",
            "code": "export default {\n  transpilePackages: ['@awc-ui/react', '@awc-ui/core'],\n};"
          }
        ],
        "check": "Build the Next.js app and inspect its HTML response for the card and text field before browser JavaScript runs."
      }
    ],
    "links": [
      {
        "label": "Web Components SSR guide",
        "href": "/frameworks/ssr/"
      },
      {
        "label": "Next.js SSR reference app",
        "href": "https://github.com/awc-ui/core/tree/main/apps/example-next"
      },
      {
        "label": "Next.js showcase",
        "href": "https://github.com/awc-ui/core/tree/main/apps/showcase/credit-risk/next"
      }
    ]
  },
  {
    "id": "frameworks-ssr",
    "route": "/frameworks/ssr/",
    "section": "start",
    "title": "Server rendering",
    "summary": "Add Declarative Shadow DOM to complete HTML, then register components in the browser for interaction.",
    "source": "apps/docs/src/content/docs/frameworks/ssr.mdx",
    "steps": [
      {
        "title": "Load tokens globally",
        "body": "Import the token stylesheet from the root layout or global stylesheet. Keep the hydrate module on the server.",
        "blocks": [
          {
            "filename": "src/styles.css",
            "language": "css",
            "code": "@import '@awc-ui/core/css/tokens.css';"
          }
        ]
      },
      {
        "title": "Transform complete HTML",
        "body": "Use this for Astro, Node, or integrations without a framework server entry. Set fullDocument false when the framework returns only a body fragment.",
        "blocks": [
          {
            "filename": "server/render-awc.ts",
            "language": "ts",
            "code": "import { renderToString } from '@awc-ui/core/hydrate';\n\nexport async function renderAwcHtml(html: string) {\n  const result = await renderToString(html, {\n    fullDocument: true,\n    serializeShadowRoot: 'declarative-shadow-dom',\n    removeScripts: false,\n    removeHtmlComments: false,\n  });\n  const errors = result.diagnostics.filter((entry) => entry.level === 'error');\n  if (errors.length) throw new Error(errors.map((entry) => entry.messageText).join(' | '));\n  if (!result.html) throw new Error('AWC SSR returned no HTML');\n  return result.html;\n}"
          }
        ]
      },
      {
        "title": "Client registration",
        "body": "Import only the SSR-capable entries used on the page. Do not use components-csr entries to adopt Declarative Shadow DOM.",
        "blocks": [
          {
            "filename": "src/client.ts",
            "language": "ts",
            "code": "import '@awc-ui/core/components/md-button';\nimport '@awc-ui/core/components/md-text-field';"
          }
        ]
      },
      {
        "title": "Choose the framework hook",
        "body": "Next.js uses `@awc-ui/react/server`. Angular transforms the rendered markup. Nuxt uses a Nitro hook, while SvelteKit buffers response chunks and restores hydration annotations.",
        "blocks": [],
        "check": "Look for `<template shadowrootmode=\"open\">` in the HTML response, then verify that the button responds after hydration."
      }
    ],
    "links": [
      {
        "label": "React and Next.js SSR",
        "href": "/frameworks/react/"
      },
      {
        "label": "Angular SSR",
        "href": "/frameworks/angular/"
      },
      {
        "label": "Vue and Nuxt SSR",
        "href": "/frameworks/vue/"
      },
      {
        "label": "SvelteKit SSR",
        "href": "/frameworks/svelte/"
      },
      {
        "label": "Standalone starters",
        "href": "https://github.com/awc-ui/core/tree/main/starters"
      },
      {
        "label": "SvelteKit starter",
        "href": "https://github.com/awc-ui/core/tree/main/starters/sveltekit"
      },
      {
        "label": "reference app",
        "href": "https://github.com/awc-ui/core/tree/main/apps/example-sveltekit"
      }
    ]
  },
  {
    "id": "frameworks-svelte",
    "route": "/frameworks/svelte/",
    "section": "start",
    "title": "Svelte & SvelteKit",
    "summary": "Use native custom elements in Svelte and preserve shadow roots through SvelteKit hydration.",
    "source": "apps/docs/src/content/docs/frameworks/svelte.mdx",
    "steps": [
      {
        "title": "Install the integration",
        "body": "Use Svelte 5.57 or newer and SvelteKit 2.70.3 or newer for the documented initialization hook.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/svelte @awc-ui/core"
          }
        ]
      },
      {
        "title": "Register only the elements you use",
        "body": "Static component entries join Vite’s module graph. Import the Svelte types once and load global tokens.",
        "blocks": [
          {
            "filename": "src/main.ts",
            "language": "ts",
            "code": "import type {} from '@awc-ui/svelte';\nimport '@awc-ui/core/css/tokens.css';\nimport '@awc-ui/core/components/md-text-field';\nimport '@awc-ui/core/components/md-button';"
          }
        ]
      },
      {
        "title": "Sync a custom event",
        "body": "Read the string from `event.detail` on `mdInput`. AWC custom elements emit events instead of implementing Svelte’s `bind:value` contract.",
        "blocks": [
          {
            "filename": "src/App.svelte",
            "language": "svelte",
            "code": "<script lang=\"ts\">\n  let name = '';\n</script>\n\n<md-text-field label=\"Project name\" value={name}\n  on:mdInput={(event) => name = event.detail}></md-text-field>\n<md-button variant=\"filled\">Create project</md-button>"
          }
        ]
      },
      {
        "title": "Restore before component registration",
        "body": "On the client, capture in hooks.client.ts init, then restore in the root layout onMount before dynamically importing SSR-capable entries. Buffer the complete server response with createPageTransform.",
        "blocks": [],
        "check": "Type a project name and verify the Svelte value updates. On a server route, inspect the response for component shadow markup."
      }
    ],
    "links": [
      {
        "label": "shared SSR guide",
        "href": "/frameworks/ssr/"
      },
      {
        "label": "SvelteKit reference app",
        "href": "https://github.com/awc-ui/core/tree/main/apps/example-sveltekit"
      }
    ]
  },
  {
    "id": "frameworks-vue",
    "route": "/frameworks/vue/",
    "section": "start",
    "title": "Vue & Nuxt",
    "summary": "Bind typed Vue wrappers with v-model and configure Nuxt’s server transform for custom elements.",
    "source": "apps/docs/src/content/docs/frameworks/vue.mdx",
    "steps": [
      {
        "title": "Install the Vue integration",
        "body": "Keep the Vue wrapper and Core on the same release.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/vue @awc-ui/core"
          }
        ]
      },
      {
        "title": "Bind a form field",
        "body": "Typed wrappers register their custom elements when imported. Their v-model updates before mdInput or mdChange handlers run.",
        "blocks": [
          {
            "language": "ts",
            "filename": "src/main.ts · add this import",
            "code": "import '@awc-ui/core/css/tokens.css';"
          },
          {
            "filename": "src/App.vue",
            "language": "vue",
            "code": "<script setup lang=\"ts\">\nimport { ref } from 'vue';\nimport { MdButton, MdTextField } from '@awc-ui/vue';\nconst name = ref('');\n</script>\n\n<template>\n  <MdTextField label=\"Project name\" v-model=\"name\" />\n  <MdButton variant=\"filled\">Create project</MdButton>\n  <output>{{ name }}</output>\n</template>"
          }
        ]
      },
      {
        "title": "Configure Nuxt tokens and tags",
        "body": "In Nuxt, configure the compiler for custom elements and load the stylesheet globally. Register the elements in a client plugin.",
        "blocks": [
          {
            "filename": "nuxt.config.ts",
            "language": "ts",
            "code": "export default defineNuxtConfig({\n  vue: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('md-') } },\n  css: ['@awc-ui/core/css/tokens.css'],\n});"
          }
        ]
      },
      {
        "title": "Check the rendered route",
        "body": "Use @awc-ui/core/hydrate from a Nitro render hook to add Declarative Shadow DOM before returning the page.",
        "blocks": [],
        "check": "Open a Nuxt route and confirm the field updates the output and its server HTML includes a declarative shadow root."
      }
    ],
    "links": [
      {
        "label": "Web Components SSR guide",
        "href": "/frameworks/ssr/"
      },
      {
        "label": "Nuxt SSR reference app",
        "href": "https://github.com/awc-ui/core/tree/main/apps/example-nuxt"
      },
      {
        "label": "Nuxt showcase",
        "href": "https://github.com/awc-ui/core/tree/main/apps/showcase/credit-risk/nuxt"
      }
    ]
  },
  {
    "id": "frameworks-web-components",
    "route": "/frameworks/web-components/",
    "section": "start",
    "title": "Web Components",
    "summary": "Use the same custom elements in HTML or frameworks, with all-in-one or per-component registration.",
    "source": "apps/docs/src/content/docs/frameworks/web-components.mdx",
    "steps": [
      {
        "title": "Install Core",
        "body": "The core package includes the custom elements and the bundled design token stylesheet.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npm install @awc-ui/core"
          }
        ]
      },
      {
        "title": "Register all components",
        "body": "The define entry registers every element and loads the bundled tokens. Choose this for the simplest setup.",
        "blocks": [
          {
            "filename": "src/main.ts",
            "language": "ts",
            "code": "import '@awc-ui/core/define';"
          }
        ]
      },
      {
        "title": "Or register selected elements",
        "body": "Per-component imports reduce registration work and make dependencies visible to your bundler. Load tokens separately.",
        "blocks": [
          {
            "filename": "src/main.ts",
            "language": "ts",
            "code": "import '@awc-ui/core/css/tokens.css';\nimport '@awc-ui/core/components/md-button';\nimport '@awc-ui/core/components/md-text-field';"
          },
          {
            "filename": "index.html",
            "language": "html",
            "code": "<md-text-field label=\"Project name\" required></md-text-field>\n<md-button variant=\"filled\">Create project</md-button>"
          }
        ],
        "check": "Open the page and confirm both elements are styled and the browser console has no unresolved custom element warnings."
      }
    ],
    "links": [
      {
        "label": "React components and Next.js SSR",
        "href": "/frameworks/react/"
      },
      {
        "label": "Angular components and Angular SSR",
        "href": "/frameworks/angular/"
      },
      {
        "label": "Vue components and Nuxt SSR",
        "href": "/frameworks/vue/"
      },
      {
        "label": "Svelte components and SvelteKit SSR",
        "href": "/frameworks/svelte/"
      },
      {
        "label": "Server-side rendering",
        "href": "/frameworks/ssr/"
      },
      {
        "label": "complete component library",
        "href": "/components/"
      },
      {
        "label": "installation guide",
        "href": "/getting-started/installation/"
      }
    ]
  },
  {
    "id": "getting-started-index",
    "route": "/getting-started/",
    "section": "start",
    "title": "Choose your setup",
    "summary": "Choose the path that matches your project and where it renders.",
    "source": "apps/docs/src/content/docs/getting-started/index.mdx",
    "steps": [
      {
        "title": "Browser apps",
        "body": "Use HTML for a page without a framework. React, Angular and Vue offer typed wrappers. In Svelte, import the element definitions and listen to their custom events."
      },
      {
        "title": "Server-rendered web apps",
        "body": "For Next.js, Angular SSR, Nuxt or SvelteKit, use the matching web integration. For a .NET app, the Blazor setup uses typed Razor components and Interactive Server."
      },
      {
        "title": "Native apps",
        "body": "Choose SwiftUI to install the AWCUI package in Xcode or Android to add the Compose library with Gradle."
      }
    ],
    "links": [
      {
        "label": "Install AWC UI",
        "href": "/getting-started/installation/"
      },
      {
        "label": "Explore Components",
        "href": "/components/"
      },
      {
        "label": "Choose a theme",
        "href": "/theming/overview/"
      }
    ]
  },
  {
    "id": "getting-started-installation",
    "route": "/getting-started/installation/",
    "section": "start",
    "title": "Installation",
    "summary": "Install AWC UI and test a button in your project.",
    "source": "apps/docs/src/content/docs/getting-started/installation.mdx",
    "steps": installationTechnologies[0].steps,
    "links": [
      {
        "label": "React and Next.js",
        "href": "/frameworks/react/"
      },
      {
        "label": "Angular",
        "href": "/frameworks/angular/"
      },
      {
        "label": "Vue and Nuxt",
        "href": "/frameworks/vue/"
      },
      {
        "label": "Svelte and SvelteKit",
        "href": "/frameworks/svelte/"
      },
      {
        "label": "Quick Start",
        "href": "/getting-started/quick-start/"
      },
      {
        "label": "Web Components",
        "href": "/frameworks/web-components/"
      },
      {
        "label": "Components",
        "href": "/components/"
      },
      {
        "label": "Theming",
        "href": "/theming/overview/"
      }
    ]
  },
  {
    "id": "getting-started-quick-start",
    "route": "/getting-started/quick-start/",
    "section": "start",
    "title": "Your first HTML event",
    "summary": "Register a button, handle mdClick, and announce the result in a complete Vite page.",
    "source": "apps/docs/src/content/docs/getting-started/quick-start.mdx",
    "steps": [
      {
        "title": "Add the button and live result",
        "body": "After installing Core and Vite, replace index.html with this complete page. The define entry registers components and loads bundled tokens.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title>AWC UI example</title>\n</head>\n<body>\n  <md-button variant=\"filled\">Create</md-button>\n  <output aria-live=\"polite\"></output>\n  <script type=\"module\">\n    import '@awc-ui/core/define';\n    document.querySelector('md-button').addEventListener('mdClick', () => {\n      document.querySelector('output').textContent = 'Created!';\n    });\n  </script>\n</body>\n</html>"
          }
        ]
      },
      {
        "title": "Start Vite and verify the event",
        "body": "Run the local server from the project directory and open its printed URL.",
        "blocks": [
          {
            "filename": "Terminal",
            "language": "bash",
            "code": "npx vite"
          }
        ],
        "check": "Press Create and confirm Created! appears in the live output beside the button."
      }
    ],
    "links": [
      {
        "label": "installation",
        "href": "/getting-started/installation/"
      },
      {
        "label": "Components",
        "href": "/components/"
      },
      {
        "label": "Theming",
        "href": "/theming/overview/"
      },
      {
        "label": "Accessibility",
        "href": "/guides/accessibility/"
      }
    ]
  },
  {
    "id": "guides-accessibility",
    "route": "/guides/accessibility/",
    "section": "guides",
    "title": "Accessibility",
    "summary": "Give every control a clear name, preserve keyboard access, and announce changing status.",
    "source": "apps/docs/src/content/docs/guides/accessibility.mdx",
    "steps": [
      {
        "title": "Name every control",
        "body": "Use visible labels for fields and text buttons. Give icon-only buttons an `aria-label` that describes the action.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<md-text-field label=\"Email\" type=\"email\"></md-text-field>\n<md-icon-button icon=\"close\" aria-label=\"Close dialog\"></md-icon-button>"
          }
        ]
      },
      {
        "title": "Check keyboard and focus behavior",
        "body": "Use the components’ expected keys and keep visible focus styling. Prefer `soft-disabled` when users should discover an unavailable action in the tab order."
      },
      {
        "title": "Announce asynchronous updates",
        "body": "Expose changing status with a polite live region instead of relying on color or visual movement alone.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<output aria-live=\"polite\">Saved</output>"
          }
        ],
        "check": "Using only the keyboard, you can reach and operate controls, identify their purpose, and hear the status update."
      }
    ],
    "links": []
  },
  {
    "id": "guides-building-with-ai",
    "route": "/guides/building-with-ai/",
    "section": "guides",
    "title": "Build with AI",
    "summary": "Connect your coding assistant to the AWC UI manuals for your installed version, then use a concrete task and a browser check to guide the work.",
    "source": "apps/docs/src/content/docs/guides/building-with-ai.mdx",
    "steps": [
      {
        "title": "Connect your assistant to the installed manuals",
        "body": "Run this from the app directory that contains its `package.json`. If Core is already installed, start with the dry run. Setup detects the framework from the app manifest and writes instructions for Codex (`AGENTS.md`), Claude Code (`CLAUDE.md`), GitHub Copilot (`.github/copilot-instructions.md`), and Cursor (`.cursor/rules/awc-ui.mdc`).",
        "blocks": [
          {
            "filename": "Terminal · app directory",
            "language": "sh",
            "code": "npm install @awc-ui/core\nnpx --no-install awc-ui ai-setup --dry-run\nnpx --no-install awc-ui ai-setup\nnpx --no-install awc-ui ai-setup --check"
          }
        ],
        "check": "The check reports that all pointers are up to date. Open the generated instructions for your assistant and confirm that the linked `main-llm.md` and component manuals resolve."
      },
      {
        "title": "Give the assistant an acceptance test",
        "body": "Name the screen or file to work on, the behavior you expect, and the project conventions to follow. Include a reproducible interaction and the expected result. For a bug fix, share the error or current behavior. For a review, request findings and reproduction steps before approving edits. Ask the assistant to cite the component manuals it used and report which checks it ran."
      },
      {
        "title": "Check the proposed API against the package",
        "body": "Start with `node_modules/@awc-ui/core/main-llm.md`, then open the component contract, such as `node_modules/@awc-ui/core/src/components/md-date-picker/readme.md`. Check imports, props, slots, CSS parts, and event payloads. `md-date-picker` commits an ISO date in `mdChange.detail.value`, while `md-select` sends the new string directly in `mdChange.detail`. Use property bindings for chart arrays and objects, and use `--md-sys-*` tokens or documented `::part()` hooks for styling.",
        "check": "The app builds with its usual command. Reproduce the requested interaction and compare the submitted values, focus movement, or rendered data with the acceptance test."
      },
      {
        "title": "Refresh or repair the setup",
        "body": "After upgrading Core, rerun setup from the app directory. The instruction links can stay the same between versions because they resolve to the installed package. If the assistant gets the framework wrong in a workspace, run setup where the app declares its dependencies or pass `--framework` explicitly. If a custom element stays blank or unstyled, run `doctor` to check package resolution, token CSS, and component registration. Check SSR output and client hydration separately in the running app.",
        "blocks": [
          {
            "filename": "Terminal · example for a React app",
            "language": "sh",
            "code": "npx --no-install awc-ui ai-setup --framework react\nnpx --no-install awc-ui ai-setup --framework react --check\nnpx --no-install awc-ui doctor --framework react"
          }
        ],
        "check": "`--check` writes nothing and exits with code 1 when pointers are missing or stale. Use the same framework flag in CI if you set one during setup."
      },
      {
        "title": "Add reusable skills (optional)",
        "body": "Install the build and review skills into `.agents/skills/` when you want a repeatable workflow. In assistants that support explicit invocation, use `$awc-ui-build` for implementation or `$awc-ui-review` for an audit. Review the dry-run output first. If a customized skill is reported as a conflict, keep using that copy or move it after reviewing your changes.",
        "blocks": [
          {
            "filename": "Terminal · app directory",
            "language": "sh",
            "code": "npx --no-install awc-ui ai-setup --skills --dry-run\nnpx --no-install awc-ui ai-setup --skills\nnpx --no-install awc-ui ai-setup --skills --check"
          }
        ],
        "check": "Look for `.agents/skills/awc-ui-build/SKILL.md` and `.agents/skills/awc-ui-review/SKILL.md`. The final command verifies the pointers and both skills."
      },
      {
        "title": "Search the docs through MCP (optional)",
        "body": "MCP lets the assistant discover components with `search_components`, read a tag with `get_component`, and find integration guides with `list_guides` and `get_guide`. It requires Node 22.13+ on the 22.x line or Node 24+. Run the command for your client, restart the session, and use `/mcp` to verify the connection.",
        "blocks": [
          {
            "filename": "Terminal · Codex",
            "language": "sh",
            "code": "codex mcp add awc-ui -- npx -y @awc-ui/mcp"
          },
          {
            "filename": "Terminal · Claude Code, app directory",
            "language": "sh",
            "code": "claude mcp add --transport stdio --scope project awc-ui -- npx -y @awc-ui/mcp"
          }
        ],
        "check": "Ask the assistant to look up `md-date-picker` and compare the returned `coreVersion` with `npm ls @awc-ui/core`. If the versions differ, use your installed manuals as the API reference."
      }
    ],
    "links": [
      {
        "label": "Component reference",
        "href": "/components/"
      },
      {
        "label": "Installation guide",
        "href": "/getting-started/installation/"
      },
      {
        "label": "Codex MCP setup guide",
        "href": "https://learn.chatgpt.com/docs/extend/mcp?surface=cli"
      },
      {
        "label": "Claude Code MCP setup guide",
        "href": "https://code.claude.com/docs/en/mcp"
      }
    ]
  },
  {
    "id": "guides-forms",
    "route": "/guides/forms/",
    "section": "guides",
    "title": "Forms and validation",
    "summary": "Build an accessible account form with AWC validation, server errors, success, and reset states.",
    "source": "apps/docs/src/content/docs/guides/forms.mdx",
    "steps": [
      {
        "title": "Build a form with named AWC controls",
        "body": "Start with a native `form`. Give each control a visible label and a unique `name` so `FormData` includes it. AWC fields use `ElementInternals` to participate in validation and submission.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<form id=\"account-form\">\n  <md-text-field id=\"name\" name=\"name\" label=\"Full name\"\n    autocomplete=\"name\" required min-length=\"2\"\n    supporting-text=\"Use the name your team knows you by\"\n    reserve-supporting-space></md-text-field>\n  <md-text-field id=\"email\" name=\"email\" label=\"Work email\"\n    type=\"email\" autocomplete=\"email\" inputmode=\"email\"\n    required reserve-supporting-space></md-text-field>\n  <label class=\"form-terms\">\n    <md-checkbox id=\"terms\" name=\"terms\" value=\"accepted\" required></md-checkbox>\n    I agree to the terms of service\n  </label>\n  <div class=\"form-actions\">\n    <md-button type=\"submit\" variant=\"filled\">Create account</md-button>\n    <md-button type=\"reset\" variant=\"text\">Clear form</md-button>\n  </div>\n  <p id=\"form-status\" role=\"status\" aria-live=\"polite\">Try taken@example.com to see an email error. This example stays in your browser.</p>\n</form>\n<script type=\"module\" src=\"./form.js\"></script>"
          }
        ],
        "check": "Try submitting with empty fields, an invalid email, and an unchecked terms box. Each control blocks submission and shows its own validation feedback."
      },
      {
        "title": "Validate, submit, and report a server error",
        "body": "The browser checks the constraints before calling `submit`. Read the values with `FormData`, attach any rejection to the email field with `setCustomValidity()`, and clear the message as the user edits.",
        "blocks": [
          {
            "filename": "form.js",
            "language": "js",
            "code": "import '@awc-ui/core/define';\n\nconst form = document.querySelector('#account-form');\nconst email = form.querySelector('#email');\nconst status = form.querySelector('#form-status');\n\nemail.addEventListener('mdInput', () => {\n  void email.setCustomValidity('');\n  status.textContent = '';\n});\n\nform.addEventListener('submit', async event => {\n  event.preventDefault();\n  const data = Object.fromEntries(new FormData(form));\n\n  // Replace this example rule with the response from your account API.\n  if (data.email.toLowerCase() === 'taken@example.com') {\n    await email.setCustomValidity('This email already has an account.');\n    await email.reportValidity();\n    status.textContent = 'Review the email address and try again.';\n    return;\n  }\n\n  status.textContent = `Account details ready for ${data.name}.`;\n  // Send `data` to your API here; never treat client validation as security.\n});"
          }
        ],
        "check": "Enter `taken@example.com` with the other fields valid to see a server-style field error. Change the email to clear it, then submit to see the success state."
      },
      {
        "title": "Clear the form and its validation messages",
        "body": "A reset restores the initial field values. Clear any custom validity message as well, then announce the reset through the live status region.",
        "blocks": [
          {
            "filename": "form.js",
            "language": "js",
            "code": "form.addEventListener('reset', () => {\n  void email.setCustomValidity('');\n  queueMicrotask(() => {\n    status.textContent = 'Form cleared. Enter your details to continue.';\n  });\n});"
          }
        ],
        "check": "Select Clear form after success or after an error. Values and required state return to their initial state, and the live status confirms the reset."
      },
      {
        "title": "Connect your account service",
        "body": "When you replace the simulated email check with a request, validate all fields on the server. Disable the submit button while the request is pending and re-enable it in `finally`. Keep the entered values on a network failure so the user can retry.",
        "check": "Test keyboard-only submission, a slow connection and a rejected email. The error should identify the field, explain the fix and disappear when the value changes."
      }
    ],
    "links": [
      {
        "label": "Accessibility guide",
        "href": "/guides/accessibility/"
      },
      {
        "label": "Text field reference",
        "href": "/components/text-field/"
      },
      {
        "label": "Checkbox reference",
        "href": "/components/checkbox/"
      },
      {
        "label": "ElementInternals",
        "href": "https://developer.mozilla.org/docs/Web/API/ElementInternals"
      },
      {
        "label": "WCAG error identification",
        "href": "https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html"
      }
    ]
  },
  {
    "id": "guides-iconography",
    "route": "/guides/iconography/",
    "section": "guides",
    "title": "Icons",
    "summary": "Use Material Symbols by name or bring your own SVG and native Compose icon data.",
    "source": "apps/docs/src/content/docs/guides/iconography.mdx",
    "steps": [
      {
        "title": "Use a Material Symbol",
        "body": "AWC's icon property accepts a Material Symbols name. Use it for the built-in set; use the component's icon slot when you need your own artwork.",
        "blocks": [{ "filename": "index.html", "language": "html", "code": "<md-button variant=\"filled\" icon=\"rocket_launch\">Launch</md-button>" }]
      },
      {
        "title": "Add your own inline SVG",
        "body": "Place the SVG in the button's `leading-icon` slot. Keep it decorative with `aria-hidden` when the visible label already names the action; `currentColor` follows the button's icon color.",
        "blocks": [{
          "filename": "index.html",
          "language": "html",
          "code": "<md-button variant=\"filled\">\n  <svg slot=\"leading-icon\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"currentColor\" aria-hidden=\"true\">\n    <path d=\"M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z\"/>\n  </svg>\n  Continue\n</md-button>"
        }],
        "check": "The live example shows the same custom mark beside Continue. Copy copies the complete button markup."
      },
      {
        "title": "Draw a custom icon in Android",
        "body": "Compose uses native content, not HTML or SVG markup. Define your own `ImageVector`, then provide it in AWCButton's `leading-icon` slot; provide the label in the default slot.",
        "blocks": [{
          "filename": "CustomIconButton.kt",
          "language": "kotlin",
          "code": "import androidx.compose.material3.Icon\nimport androidx.compose.material3.Text\nimport androidx.compose.runtime.Composable\nimport androidx.compose.ui.Modifier\nimport androidx.compose.ui.graphics.Color\nimport androidx.compose.ui.graphics.SolidColor\nimport androidx.compose.ui.graphics.vector.ImageVector\nimport androidx.compose.ui.graphics.vector.path\nimport androidx.compose.ui.unit.dp\nimport androidx.compose.foundation.layout.size\nimport dev.awc.nativeui.AWCTheme\nimport dev.awc.nativeui.generated.AWCButton\nimport dev.awc.nativeui.generated.AWCButtonProperties\n\nprivate val OrbitMark = ImageVector.Builder(\n    name = \"OrbitMark\", defaultWidth = 24.dp, defaultHeight = 24.dp,\n    viewportWidth = 24f, viewportHeight = 24f,\n).apply {\n    path(fill = SolidColor(Color(0xFF6750A4))) {\n        moveTo(12f, 2f); lineTo(15f, 9f); lineTo(22f, 12f)\n        lineTo(15f, 15f); lineTo(12f, 22f); lineTo(9f, 15f)\n        lineTo(2f, 12f); lineTo(9f, 9f); close()\n    }\n}.build()\n\n@Composable\nfun CustomIconButton() {\n    AWCTheme {\n        AWCButton(properties = AWCButtonProperties()) { slot ->\n            when (slot) {\n                \"leading-icon\" -> Icon(OrbitMark, contentDescription = null, modifier = Modifier.size(20.dp))\n                \"\" -> Text(\"Continue\")\n            }\n        }\n    }\n}"
        }],
        "check": "The native button shows the ImageVector next to its accessible Continue label."
      }
    ],
    "links": [{ "label": "Material Symbols", "href": "https://fonts.google.com/icons" }]
  },
  {
    "id": "index",
    "route": "/",
    "section": "start",
    "title": "What is AWC UI?",
    "summary": "AWC UI brings a shared set of Material Design components to web, Apple and Android apps.",
    "source": "apps/docs/src/content/docs/index.mdx",
    "steps": [
      {
        "title": "One button, three rendering paths",
        "body": "On the web, `md-button` is a custom element. The React, Angular, Vue and Blazor integrations expose it through their own APIs. SwiftUI and Jetpack Compose render native controls with the same design language."
      },
      {
        "title": "Find the API for your project",
        "body": "Open Components and choose Button. Change the label or variant in Properties, then switch the language in Usage. The example uses your edits while the preview stays on the platform you selected."
      },
      {
        "title": "Style a whole app or a single control",
        "body": "Use Theme to generate a light and dark palette. For a one-off change, open the component’s Styles tab to inspect its supported CSS properties."
      }
    ],
    "links": []
  },
  {
    "id": "recipes-app-shell",
    "route": "/recipes/app-shell/",
    "section": "examples",
    "title": "Responsive app shell",
    "summary": "Assemble responsive app chrome with an app bar, search, navigation, breadcrumbs, and content.",
    "source": "apps/docs/src/content/docs/recipes/app-shell.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Assemble responsive app chrome with an app bar, search, navigation, breadcrumbs, and content."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<!-- The chrome renders at fixed, token-driven sizes: no layout shift on first paint. -->\n<!-- A slotted md-search draws its own pill, hover overlay and press ripple —\n     blank the app bar's built-in ones (container via custom property, hover\n     state layer via its exported part, ripple via the opacity token that\n     cascades through the part): -->\n<style>\n  md-app-bar::part(search-state-layer) { display: none; }\n  md-app-bar::part(search) { --md-ripple-opacity: 0; }\n</style>\n<md-app-bar variant=\"search\" leading-icon=\"menu\" leading-icon-label=\"Toggle navigation\"\n  style=\"--md-app-bar-search-container-color: transparent; --md-app-bar-search-container-color-scrolled: transparent;\">\n  <md-search slot=\"search\" layout=\"docked\" trigger=\"bar\" full-width debounce=\"200\"\n    placeholder=\"Search projects, files, and people\">\n    <md-list slot=\"results\" label=\"Search results\"></md-list>\n  </md-search>\n  <md-icon-button slot=\"trailing\" id=\"account\" aria-haspopup=\"menu\" aria-label=\"Account: Priya Raman\">\n    <md-avatar initials=\"PR\"></md-avatar>\n  </md-icon-button>\n</md-app-bar>\n<md-menu anchor=\"account\" placement=\"bottom-end\">\n  <md-menu-item headline=\"Profile\"></md-menu-item>\n  <md-menu-item headline=\"Workspace settings\" divider></md-menu-item>\n  <md-menu-item headline=\"Sign out\"></md-menu-item>\n</md-menu>\n\n<!-- Desktop: side rail. Hide with a media query below 600px. -->\n<md-navigation-rail class=\"wide-only\" label=\"Main navigation\" active-index=\"1\">\n  <md-navigation-rail-tab icon=\"home\" label=\"Home\" value=\"home\"></md-navigation-rail-tab>\n  <md-navigation-rail-tab icon=\"folder\" label=\"Projects\" value=\"projects\"></md-navigation-rail-tab>\n  <md-navigation-rail-tab icon=\"rate_review\" label=\"Reviews\" value=\"reviews\" badge-value=\"3\"></md-navigation-rail-tab>\n  <md-navigation-rail-tab icon=\"settings\" label=\"Settings\" value=\"settings\" badge></md-navigation-rail-tab>\n</md-navigation-rail>\n\n<main>\n  <md-breadcrumbs label=\"Breadcrumb\">\n    <md-breadcrumb-item href=\"/\" icon=\"home\">Home</md-breadcrumb-item>\n    <md-breadcrumb-item href=\"/projects\">Projects</md-breadcrumb-item>\n    <md-breadcrumb-item>Atlas ingestion pipeline</md-breadcrumb-item>\n  </md-breadcrumbs>\n  <h1>Atlas ingestion pipeline</h1>\n</main>\n\n<!-- Mobile: bottom bar. Show only below 600px. -->\n<md-navigation-bar class=\"compact-only\" aria-label=\"Main navigation\" active-index=\"1\">\n  <md-navigation-tab icon=\"home\" active-icon=\"home\" label=\"Home\"></md-navigation-tab>\n  <md-navigation-tab icon=\"folder\" active-icon=\"folder\" label=\"Projects\"></md-navigation-tab>\n  <md-navigation-tab icon=\"rate_review\" label=\"Reviews\" badge-value=\"3\"></md-navigation-tab>\n  <md-navigation-tab icon=\"settings\" label=\"Settings\" badge></md-navigation-tab>\n</md-navigation-bar>",
        "language": "html",
        "filename": "app-shell.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-app-bar`",
        "href": "/components/app-bar/"
      },
      {
        "label": "`md-search`",
        "href": "/components/search/"
      },
      {
        "label": "`md-navigation-rail`",
        "href": "/components/navigation-rail/"
      },
      {
        "label": "`md-navigation-bar`",
        "href": "/components/navigation-bar/"
      },
      {
        "label": "`md-breadcrumbs`",
        "href": "/components/breadcrumbs/"
      },
      {
        "label": "`md-menu`",
        "href": "/components/menu/"
      },
      {
        "label": "`md-avatar`",
        "href": "/components/avatar/"
      },
      {
        "label": "`md-icon-button`",
        "href": "/components/icon-button/"
      },
      {
        "label": "Inbox with reading pane",
        "href": "/recipes/inbox-shell/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-appointment-booking",
    "route": "/recipes/appointment-booking/",
    "section": "examples",
    "title": "Appointment booking",
    "summary": "Build a three-step appointment flow with service cards, a bounded date picker, time slots, review, confirmation, and an Add-to-calendar action.",
    "source": "apps/docs/src/content/docs/recipes/appointment-booking.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build a three-step appointment flow with service cards, a bounded date picker, time slots, review, confirmation, and an Add-to-calendar action."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-stepper label=\"Booking progress\" finish-label=\"Book appointment\" next-disabled>\n  <md-step label=\"Service\" description=\"What do you need?\">\n    <md-card interactive variant=\"outlined\" aria-label=\"Choose initial assessment, 60 minutes, 70 euro\">\n      <span>Initial assessment</span>\n      <span>60 min · €70</span>\n    </md-card>\n  </md-step>\n  <md-step label=\"Date &amp; time\" description=\"Pick a free slot\">\n    <md-date-picker label=\"Date\" required clearable\n      min=\"2026-09-01\" max=\"2026-10-30\"\n      locale=\"en-GB\" first-day-of-week=\"1\"\n      supporting-text=\"Monday to Friday\" reserve-supporting-space\n    ></md-date-picker>\n    <md-time-picker label=\"Time\" required\n      format=\"24h\" min=\"09:00\" max=\"16:30\" minute-step=\"30\"\n    ></md-time-picker>\n  </md-step>\n  <md-step label=\"Confirm\" description=\"Review your booking\">\n    Summary rows go here.\n  </md-step>\n</md-stepper>\n\n<md-dialog headline=\"Appointment booked\" icon=\"event_available\" scrim-dismissible=\"false\">\n  <p>Initial assessment on Tuesday 15 September 2026 at 09:30.</p>\n  <md-split-button id=\"cal-split\" variant=\"tonal\" icon=\"event\" label=\"Add to calendar\"\n    menu-label=\"More calendar options\" controls=\"cal-menu\"></md-split-button>\n  <md-button slot=\"actions\" variant=\"text\">Done</md-button>\n</md-dialog>\n\n<md-menu id=\"cal-menu\" anchor=\"cal-split\" placement=\"bottom-start\">\n  <md-menu-item headline=\"Download .ics file\"></md-menu-item>\n  <md-menu-item headline=\"Copy details\"></md-menu-item>\n</md-menu>",
        "language": "html",
        "filename": "appointment-booking.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-stepper`",
        "href": "/components/stepper/"
      },
      {
        "label": "`md-card`",
        "href": "/components/card/"
      },
      {
        "label": "`md-date-picker`",
        "href": "/components/date-picker/"
      },
      {
        "label": "`md-time-picker`",
        "href": "/components/time-picker/"
      },
      {
        "label": "`md-dialog`",
        "href": "/components/dialog/"
      },
      {
        "label": "`md-split-button`",
        "href": "/components/split-button/"
      },
      {
        "label": "`md-menu`",
        "href": "/components/menu/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-async-feedback-patterns",
    "route": "/recipes/async-feedback-patterns/",
    "section": "examples",
    "title": "Async task & feedback patterns",
    "summary": "Use skeletons, task progress, retry and cancel actions, and live status for async work.",
    "source": "apps/docs/src/content/docs/recipes/async-feedback-patterns.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Use skeletons, task progress, retry and cancel actions, and live status for async work."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<!-- Initial load: ONE live region, every skeleton inside it silent -->\n<div role=\"status\" aria-label=\"Loading export jobs\">\n  <md-skeleton variant=\"circular\" width=\"12px\" height=\"12px\" announce=\"false\"></md-skeleton>\n  <md-skeleton variant=\"text\" lines=\"2\" full-width announce=\"false\"></md-skeleton>\n</div>\n\n<md-list label=\"Export jobs\" interaction-mode=\"multi-action\">\n  <!-- RUNNING: live labelled dot + determinate progress + cancel affordance -->\n  <md-list-item headline=\"Usage rollup - July\">\n    <span slot=\"leading\" style=\"position: relative; display: inline-flex; width: 12px; height: 12px;\">\n      <md-status-dot state=\"online\" live label=\"Running\"></md-status-dot>\n    </span>\n    <span slot=\"supporting-text\">\n      <span>Step 3 of 5 - aggregating events (38%)</span>\n      <md-progress-indicator value=\"38\" max=\"100\" label=\"Usage rollup progress\"></md-progress-indicator>\n    </span>\n    <md-icon-button slot=\"trailing\" icon=\"close\" size=\"xs\"\n      aria-label=\"Cancel the usage rollup export\"></md-icon-button>\n  </md-list-item>\n  <!-- QUEUED: indeterminate wait, no fake percentages -->\n  <md-list-item headline=\"Invoice PDF batch (412 files)\"\n    supporting-text=\"Queued behind 1 job - no worker assigned yet\">\n    <span slot=\"leading\" style=\"position: relative; display: inline-flex; width: 12px; height: 12px;\">\n      <md-status-dot state=\"neutral\" label=\"Queued\"></md-status-dot>\n    </span>\n    <md-loading-indicator slot=\"trailing\" label=\"Waiting for a worker\"\n      style=\"--md-loading-indicator-size: 28px;\"></md-loading-indicator>\n  </md-list-item>\n  <!-- FAILED: state as words + an inline retry affordance -->\n  <md-list-item headline=\"Webhook redelivery - order.created\"\n    supporting-text=\"Attempt 2 failed at 09:12 - endpoint returned 503\">\n    <span slot=\"leading\" style=\"position: relative; display: inline-flex; width: 12px; height: 12px;\">\n      <md-status-dot state=\"busy\" label=\"Failed\"></md-status-dot>\n    </span>\n    <md-icon-button slot=\"trailing\" icon=\"refresh\" variant=\"tonal\" size=\"xs\"\n      aria-label=\"Retry webhook redelivery\"></md-icon-button>\n  </md-list-item>\n</md-list>\n\n<!-- ONE snackbar element serves all three conventions -->\n<md-snackbar></md-snackbar>\n\n<!-- Destructive cancellation blocks the flow and cannot be click-away dismissed -->\n<md-dialog headline=\"Cancel this export?\" icon=\"warning\" scrim-dismissible=\"false\">\n  <p>Cancelling discards the partial file.</p>\n  <md-button slot=\"actions\" variant=\"text\">Keep running</md-button>\n  <md-button slot=\"actions\" variant=\"filled\">Cancel export</md-button>\n</md-dialog>",
        "language": "html",
        "filename": "async-feedback-patterns.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-skeleton`",
        "href": "/components/skeleton/"
      },
      {
        "label": "`md-loading-indicator`",
        "href": "/components/loading-indicator/"
      },
      {
        "label": "`md-progress-indicator`",
        "href": "/components/progress-indicator/"
      },
      {
        "label": "`md-status-dot`",
        "href": "/components/status-dot/"
      },
      {
        "label": "`md-dialog`",
        "href": "/components/dialog/"
      },
      {
        "label": "`md-list`",
        "href": "/components/list/"
      },
      {
        "label": "`md-icon-button`",
        "href": "/components/icon-button/"
      },
      {
        "label": "`md-button`",
        "href": "/components/button/"
      },
      {
        "label": "`md-snackbar`",
        "href": "/components/snackbar/"
      },
      {
        "label": "Server fleet status",
        "href": "/recipes/server-fleet-status/"
      },
      {
        "label": "CSV import wizard",
        "href": "/recipes/csv-import-wizard/"
      }
    ]
  },
  {
    "id": "recipes-charts-gallery",
    "route": "/recipes/charts-gallery/",
    "section": "examples",
    "title": "Material 3 charts gallery",
    "summary": "Combine charts, sparklines, meters, and progress indicators in an analytics dashboard.",
    "source": "apps/docs/src/content/docs/recipes/charts-gallery.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Combine charts, sparklines, meters, and progress indicators in an analytics dashboard."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-segmented-button-set aria-label=\"Chart palette preset\">\n  <md-segmented-button value=\"default\" label=\"Baseline\" selected></md-segmented-button>\n  <md-segmented-button value=\"forest\" label=\"Forest\"></md-segmented-button>\n</md-segmented-button-set>\n\n<md-line-chart label=\"Weekly active users\" height=\"240px\" show-marks curve=\"monotone\"></md-line-chart>\n<md-area-chart label=\"Storage by type\" height=\"230px\"></md-area-chart>\n<md-bar-chart label=\"Revenue by region\" height=\"230px\"></md-bar-chart>\n<md-pie-chart label=\"Traffic by source\" inner-radius=\"45%\" legend=\"bottom\" show-labels=\"false\"></md-pie-chart>\n\n<md-sparkline variant=\"bar\" color=\"primary\" height=\"36px\"></md-sparkline>\n<md-meter value=\"62\" label=\"Storage used\" show-label show-value value-text=\"1.24 TB of 2 TB\"></md-meter>\n<md-progress-indicator value=\"412\" max=\"605\" label=\"Nightly export\"></md-progress-indicator>",
        "language": "html",
        "filename": "charts-gallery.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-line-chart`",
        "href": "/components/line-chart/"
      },
      {
        "label": "`md-area-chart`",
        "href": "/components/area-chart/"
      },
      {
        "label": "`md-bar-chart`",
        "href": "/components/bar-chart/"
      },
      {
        "label": "`md-pie-chart`",
        "href": "/components/pie-chart/"
      },
      {
        "label": "`md-sparkline`",
        "href": "/components/sparkline/"
      },
      {
        "label": "`md-meter`",
        "href": "/components/meter/"
      },
      {
        "label": "`md-progress-indicator`",
        "href": "/components/progress-indicator/"
      },
      {
        "label": "`md-segmented-button`",
        "href": "/components/segmented-button/"
      },
      {
        "label": "KPI overview",
        "href": "/recipes/kpi-overview/"
      },
      {
        "label": "Release health drilldown",
        "href": "/recipes/release-health-drilldown/"
      }
    ]
  },
  {
    "id": "recipes-checkout-wizard",
    "route": "/recipes/checkout-wizard/",
    "section": "examples",
    "title": "Checkout wizard",
    "summary": "Build a three-step checkout with shipping, payment, review, and asynchronous validation.",
    "source": "apps/docs/src/content/docs/recipes/checkout-wizard.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build a three-step checkout with shipping, payment, review, and asynchronous validation."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-stepper label=\"Checkout progress\" finish-label=\"Place order\">\n  <md-step label=\"Shipping\" description=\"Address and destination\" editable\n           error-text=\"Complete the highlighted fields\">\n    <md-text-field label=\"Full name\" name=\"name\" required variant=\"outlined\"\n      error-text=\"Enter the recipient's name\" reserve-supporting-space></md-text-field>\n    <md-select label=\"Country\" name=\"country\" required variant=\"outlined\"\n      value-missing-label=\"Select a destination country.\">\n      <md-select-option value=\"ro\">Romania</md-select-option>\n      <md-select-option value=\"de\">Germany</md-select-option>\n    </md-select>\n  </md-step>\n  <md-step label=\"Payment\" description=\"Method and order\" editable\n           error-text=\"Accept the terms of sale to continue\">\n    <label><md-radio name=\"pay-method\" value=\"card\" checked></md-radio> Credit or debit card</label>\n    <label><md-radio name=\"pay-method\" value=\"bank\"></md-radio> Bank transfer</label>\n    <md-card variant=\"outlined\">\n      <md-number-field label=\"Qty\" value=\"1\" min=\"1\" max=\"10\" step=\"1\"\n        variant=\"outlined\" density=\"-2\"></md-number-field>\n    </md-card>\n    <label>\n      <md-checkbox name=\"terms\" required\n        error-text=\"You must accept the terms to place an order\"></md-checkbox>\n      I agree to the terms of sale\n    </label>\n  </md-step>\n  <md-step label=\"Review\">Summary rendered from the entered values.</md-step>\n</md-stepper>\n<md-snackbar message=\"Order OD-58412 placed — a confirmation email is on its way\"></md-snackbar>",
        "language": "html",
        "filename": "checkout-wizard.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-stepper`",
        "href": "/components/stepper/"
      },
      {
        "label": "`md-text-field`",
        "href": "/components/text-field/"
      },
      {
        "label": "`md-select`",
        "href": "/components/select/"
      },
      {
        "label": "`md-radio`",
        "href": "/components/radio/"
      },
      {
        "label": "`md-number-field`",
        "href": "/components/number-field/"
      },
      {
        "label": "`md-card`",
        "href": "/components/card/"
      },
      {
        "label": "`md-checkbox`",
        "href": "/components/checkbox/"
      },
      {
        "label": "`md-snackbar`",
        "href": "/components/snackbar/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-csv-import-wizard",
    "route": "/recipes/csv-import-wizard/",
    "section": "examples",
    "title": "CSV import wizard",
    "summary": "Build a CSV flow for upload, column mapping, validation, and import progress.",
    "source": "apps/docs/src/content/docs/recipes/csv-import-wizard.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build a CSV flow for upload, column mapping, validation, and import progress."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-stepper next-disabled label=\"CSV import progress\">\n  <md-step label=\"Upload\" description=\"Choose your file\">\n    <md-progress-indicator value=\"0\" max=\"2148\" label=\"Uploading contacts.csv\"></md-progress-indicator>\n    <md-button variant=\"tonal\">Upload contacts.csv</md-button>\n  </md-step>\n  <md-step label=\"Map columns\" description=\"Match CSV to fields\">\n    <md-select label=\"email_address\" value=\"email\">\n      <md-select-option value=\"full_name\">Full name</md-select-option>\n      <md-select-option value=\"email\">Email</md-select-option>\n      <md-select-option value=\"company\">Company</md-select-option>\n      <md-select-option value=\"skip\">Do not import</md-select-option>\n    </md-select>\n    <md-table-container>\n      <md-table column-template=\"1fr 1.4fr 1fr\" label=\"CSV preview\" density=\"compact\">\n        <md-table-head>\n          <md-table-row rowgroup=\"head\">\n            <md-table-cell head scope=\"col\">name</md-table-cell>\n            <md-table-cell head scope=\"col\">email_address</md-table-cell>\n            <md-table-cell head scope=\"col\">company</md-table-cell>\n          </md-table-row>\n        </md-table-head>\n        <md-table-body>\n          <md-table-row>\n            <md-table-cell>Priya Raman</md-table-cell>\n            <md-table-cell>priya.raman@northwind.io</md-table-cell>\n            <md-table-cell>Northwind</md-table-cell>\n          </md-table-row>\n        </md-table-body>\n      </md-table>\n    </md-table-container>\n  </md-step>\n  <md-step label=\"Validate\" description=\"Review issues\">\n    <span style=\"position: relative; display: inline-flex; width: 12px; height: 12px;\">\n      <md-status-dot state=\"busy\"></md-status-dot>\n    </span>\n    Error — row 214: invalid email address. The row will be skipped.\n  </md-step>\n  <md-step label=\"Import\" description=\"Bring the data in\">\n    <md-progress-indicator value=\"0\" max=\"2146\" label=\"Importing contacts\"></md-progress-indicator>\n  </md-step>\n</md-stepper>\n<md-snackbar closeable auto-hide-duration=\"6000\"></md-snackbar>",
        "language": "html",
        "filename": "csv-import-wizard.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-stepper`",
        "href": "/components/stepper/"
      },
      {
        "label": "`md-progress-indicator`",
        "href": "/components/progress-indicator/"
      },
      {
        "label": "`md-select`",
        "href": "/components/select/"
      },
      {
        "label": "`md-table`",
        "href": "/components/table/"
      },
      {
        "label": "`md-status-dot`",
        "href": "/components/status-dot/"
      },
      {
        "label": "`md-snackbar`",
        "href": "/components/snackbar/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-data-grid-console",
    "route": "/recipes/data-grid-console/",
    "section": "examples",
    "title": "Bulk-action data grid console",
    "summary": "Create a sortable, filterable table with row selection, bulk actions, and undo.",
    "source": "apps/docs/src/content/docs/recipes/data-grid-console.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Create a sortable, filterable table with row selection, bulk actions, and undo."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-search layout=\"docked\" trigger=\"bar\" full-width debounce=\"200\"\n           placeholder=\"Search name or role\" input-aria-label=\"Search members\">\n  <div slot=\"results\">12 of 12 members match</div>\n</md-search>\n\n<div role=\"group\" aria-label=\"Filter by status\">\n  <md-chip variant=\"filter\" label=\"Active\"></md-chip>\n  <md-chip variant=\"filter\" label=\"Invited\"></md-chip>\n  <md-chip variant=\"filter\" label=\"Suspended\"></md-chip>\n</div>\n\n<md-table-container variant=\"outlined\">\n  <md-table-toolbar slot=\"top\" headline=\"Workspace members\" supporting-text=\"Fabrikam GmbH · 12 seats\" auto-bind>\n    <md-split-button slot=\"actions\" id=\"export-split\" variant=\"tonal\" icon=\"download\"\n                     label=\"Export CSV\" menu-label=\"More export options\" controls=\"export-menu\"></md-split-button>\n    <md-button slot=\"selection-actions\" variant=\"filled\" icon=\"person_off\">Deactivate</md-button>\n  </md-table-toolbar>\n\n  <md-table selection=\"multiple\" striped label=\"Workspace members\"\n            column-template=\"auto 1.6fr 1fr 1.2fr 110px\" min-width=\"620px\"\n            sort-by=\"last-active\" sort-order=\"desc\" row-count=\"12\">\n    <md-table-head>\n      <md-table-row rowgroup=\"head\">\n        <md-table-cell head padding=\"checkbox\"><md-checkbox aria-label=\"Select all members\"></md-checkbox></md-table-cell>\n        <md-table-cell head scope=\"col\"><md-table-sort-label column=\"name\">Member</md-table-sort-label></md-table-cell>\n        <md-table-cell head scope=\"col\">Role</md-table-cell>\n        <md-table-cell head scope=\"col\">Status</md-table-cell>\n        <md-table-cell head scope=\"col\" numeric><md-table-sort-label column=\"last-active\" default-order=\"desc\">Last active</md-table-sort-label></md-table-cell>\n      </md-table-row>\n    </md-table-head>\n    <md-table-body>\n      <md-table-row value=\"u-01\">\n        <md-table-cell padding=\"checkbox\"><md-checkbox aria-label=\"Select Ada Okafor\"></md-checkbox></md-table-cell>\n        <md-table-cell>Ada Okafor</md-table-cell>\n        <md-table-cell>Owner</md-table-cell>\n        <md-table-cell><span style=\"display: inline-flex; align-items: center; gap: 8px;\"><md-status-dot size=\"small\" state=\"online\" inline></md-status-dot>Active</span></md-table-cell>\n        <md-table-cell numeric>1h ago</md-table-cell>\n      </md-table-row>\n      <!-- one md-table-row per record; render them from your data -->\n    </md-table-body>\n    <div slot=\"empty\">No members match the current filters.</div>\n  </md-table>\n\n  <md-table-pagination slot=\"bottom\" count=\"12\" rows-per-page=\"5\" rows-per-page-options=\"5,10,all\"></md-table-pagination>\n</md-table-container>\n\n<md-menu id=\"export-menu\" anchor=\"export-split\" placement=\"bottom-end\">\n  <md-menu-item headline=\"Export filtered rows\"></md-menu-item>\n  <md-menu-item headline=\"Export selected rows\"></md-menu-item>\n  <md-menu-item headline=\"Export all members\"></md-menu-item>\n</md-menu>\n\n<md-snackbar action=\"Undo\"></md-snackbar>",
        "language": "html",
        "filename": "data-grid-console.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-table`",
        "href": "/components/table/"
      },
      {
        "label": "`md-search`",
        "href": "/components/search/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-checkbox`",
        "href": "/components/checkbox/"
      },
      {
        "label": "`md-status-dot`",
        "href": "/components/status-dot/"
      },
      {
        "label": "`md-split-button`",
        "href": "/components/split-button/"
      },
      {
        "label": "`md-menu`",
        "href": "/components/menu/"
      },
      {
        "label": "`md-snackbar`",
        "href": "/components/snackbar/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-inbox-shell",
    "route": "/recipes/inbox-shell/",
    "section": "examples",
    "title": "Inbox with reading pane",
    "summary": "Build a three-zone inbox with unread navigation badges, searchable messages, presence, a side-sheet reading pane, reply actions, and archive undo.",
    "source": "apps/docs/src/content/docs/recipes/inbox-shell.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build a three-zone inbox with unread navigation badges, searchable messages, presence, a side-sheet reading pane, reply actions, and archive undo."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<div style=\"position: relative; display: flex; block-size: clamp(540px, 78vh, 820px);\">\n  <md-navigation-rail label=\"Mailboxes\" active-index=\"0\">\n    <md-navigation-rail-tab icon=\"inbox\" label=\"Inbox\" value=\"inbox\" badge-value=\"3\"></md-navigation-rail-tab>\n    <md-navigation-rail-tab icon=\"star\" label=\"Starred\" value=\"starred\"></md-navigation-rail-tab>\n    <md-navigation-rail-tab icon=\"send\" label=\"Sent\" value=\"sent\"></md-navigation-rail-tab>\n    <md-navigation-rail-tab icon=\"draft\" label=\"Drafts\" value=\"drafts\" badge-value=\"2\"></md-navigation-rail-tab>\n  </md-navigation-rail>\n\n  <div style=\"flex: 1; display: flex; flex-direction: column;\">\n    <md-search layout=\"docked\" trigger=\"bar\" full-width debounce=\"200\"\n               placeholder=\"Search mail\" input-aria-label=\"Search mail\">\n      <md-list slot=\"results\" label=\"Search results\"></md-list>\n    </md-search>\n\n    <md-list selection-mode=\"single-select\" label=\"Inbox conversations\">\n      <md-list-item leading-avatar-name=\"Priya Raghavan\" headline=\"Priya Raghavan\"\n                    supporting-text=\"Q3 budget review — final numbers\" lines=\"2\">\n        <md-status-dot label=\"Unread\" style=\"--md-status-dot-color: var(--md-sys-color-primary);\" inline></md-status-dot>\n      </md-list-item>\n      <md-list-item leading-avatar-name=\"Sofia Lindqvist\" headline=\"Sofia Lindqvist\"\n                    supporting-text=\"Design tokens migration plan\" lines=\"2\"\n                    trailing-supporting-text=\"Yesterday\"></md-list-item>\n    </md-list>\n  </div>\n\n  <md-side-sheet variant=\"standard\" side=\"end\" top-divider bottom-divider>\n    <p>Message body…</p>\n    <md-split-button slot=\"actions\" id=\"reply-split\" icon=\"reply\" label=\"Reply\"\n                     menu-label=\"More reply options\" controls=\"reply-menu\"></md-split-button>\n    <md-button slot=\"actions\" variant=\"text\">Archive</md-button>\n  </md-side-sheet>\n</div>\n\n<md-menu id=\"reply-menu\" anchor=\"reply-split\" placement=\"top-end\">\n  <md-menu-item headline=\"Reply all\"></md-menu-item>\n  <md-menu-item headline=\"Forward\"></md-menu-item>\n</md-menu>\n\n<md-snackbar action=\"Undo\"></md-snackbar>",
        "language": "html",
        "filename": "inbox-shell.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-navigation-rail`",
        "href": "/components/navigation-rail/"
      },
      {
        "label": "`md-list`",
        "href": "/components/list/"
      },
      {
        "label": "`md-status-dot`",
        "href": "/components/status-dot/"
      },
      {
        "label": "`md-search`",
        "href": "/components/search/"
      },
      {
        "label": "`md-side-sheet`",
        "href": "/components/side-sheet/"
      },
      {
        "label": "`md-split-button`",
        "href": "/components/split-button/"
      },
      {
        "label": "`md-snackbar`",
        "href": "/components/snackbar/"
      },
      {
        "label": "`md-avatar`",
        "href": "/components/avatar/"
      },
      {
        "label": "`md-menu`",
        "href": "/components/menu/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-kpi-overview",
    "route": "/recipes/kpi-overview/",
    "section": "examples",
    "title": "KPI overview",
    "summary": "Create KPI cards and charts controlled by a 7, 30, or 90 day range.",
    "source": "apps/docs/src/content/docs/recipes/kpi-overview.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Create KPI cards and charts controlled by a 7, 30, or 90 day range."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-segmented-button-set aria-label=\"Date range\" density=\"-1\">\n  <md-segmented-button value=\"7d\" label=\"7 days\" selected></md-segmented-button>\n  <md-segmented-button value=\"30d\" label=\"30 days\"></md-segmented-button>\n  <md-segmented-button value=\"90d\" label=\"90 days\"></md-segmented-button>\n</md-segmented-button-set>\n\n<md-tooltip text=\"Unique users with at least one session in the period\">\n  <md-card variant=\"outlined\" full-width>\n    <span>Active users</span>\n    <span>24,318</span>\n    <md-status-dot state=\"online\" label=\"Trending up\" inline></md-status-dot>\n    <span>+12.4% vs prior period</span>\n    <md-sparkline show-tooltip=\"false\" height=\"28px\" color=\"primary\"></md-sparkline>\n  </md-card>\n</md-tooltip>\n\n<md-area-chart label=\"Active users\" subtitle=\"Daily\" height=\"280px\"\n  loading loading-label=\"Loading active users\"></md-area-chart>\n<md-bar-chart label=\"Revenue\" subtitle=\"USD, by period\" stack=\"normal\" height=\"280px\"\n  loading loading-label=\"Loading revenue\"></md-bar-chart>",
        "language": "html",
        "filename": "kpi-overview.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-card`",
        "href": "/components/card/"
      },
      {
        "label": "`md-sparkline`",
        "href": "/components/sparkline/"
      },
      {
        "label": "`md-status-dot`",
        "href": "/components/status-dot/"
      },
      {
        "label": "`md-area-chart`",
        "href": "/components/area-chart/"
      },
      {
        "label": "`md-bar-chart`",
        "href": "/components/bar-chart/"
      },
      {
        "label": "`md-segmented-button-set`",
        "href": "/components/segmented-button/"
      },
      {
        "label": "`md-skeleton`",
        "href": "/components/skeleton/"
      },
      {
        "label": "`md-tooltip`",
        "href": "/components/tooltip/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-mobile-filter-sheet",
    "route": "/recipes/mobile-filter-sheet/",
    "section": "examples",
    "title": "Mobile filter bottom sheet",
    "summary": "Build mobile product filters in a bottom sheet with brand multi-select, price range, size chips, sorting, live result counts, and removable filters.",
    "source": "apps/docs/src/content/docs/recipes/mobile-filter-sheet.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build mobile product filters in a bottom sheet with brand multi-select, price range, size chips, sorting, live result counts, and removable filters."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<div style=\"display: flex; justify-content: space-between;\">\n  <h2>Running shoes</h2>\n  <md-button variant=\"tonal\" icon=\"tune\">Filters</md-button>\n</div>\n<div class=\"applied-filters\"><!-- removable md-chip per active filter --></div>\n<div class=\"product-grid\">\n  <md-card variant=\"outlined\">\n    <span>Nike</span>\n    <span>Pegasus 41</span>\n    <span>$130</span>\n  </md-card>\n  <!-- more cards … -->\n</div>\n\n<md-bottom-sheet headline=\"Filter products\" closeable top-divider bottom-divider>\n  <md-multi-select label=\"Brand\" placeholder=\"All brands\" clearable>\n    <md-select-option value=\"Nike\">Nike</md-select-option>\n    <md-select-option value=\"Adidas\">Adidas</md-select-option>\n  </md-multi-select>\n  <md-slider range min=\"100\" max=\"200\" step=\"5\" value-start=\"100\" value-end=\"200\"\n    label-start=\"Minimum price\" label-end=\"Maximum price\"></md-slider>\n  <md-chip variant=\"filter\" label=\"EU 40\"></md-chip>\n  <md-chip variant=\"filter\" label=\"EU 41\"></md-chip>\n  <md-segmented-button-set aria-label=\"Sort by\">\n    <md-segmented-button value=\"featured\" label=\"Featured\" selected></md-segmented-button>\n    <md-segmented-button value=\"price\" label=\"Price\"></md-segmented-button>\n    <md-segmented-button value=\"name\" label=\"Name\"></md-segmented-button>\n  </md-segmented-button-set>\n  <md-button slot=\"actions\" variant=\"text\">Reset</md-button>\n  <md-button slot=\"actions\" variant=\"filled\">Show 6 results</md-button>\n</md-bottom-sheet>",
        "language": "html",
        "filename": "mobile-filter-sheet.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-card`",
        "href": "/components/card/"
      },
      {
        "label": "`md-bottom-sheet`",
        "href": "/components/bottom-sheet/"
      },
      {
        "label": "`md-multi-select`",
        "href": "/components/multi-select/"
      },
      {
        "label": "`md-slider`",
        "href": "/components/slider/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-segmented-button-set`",
        "href": "/components/segmented-button/"
      },
      {
        "label": "`md-button`",
        "href": "/components/button/"
      },
      {
        "label": "Moderation queue",
        "href": "/recipes/moderation-queue/"
      },
      {
        "label": "Role & permission assignment",
        "href": "/recipes/role-permission-assignment/"
      }
    ]
  },
  {
    "id": "recipes-moderation-queue",
    "route": "/recipes/moderation-queue/",
    "section": "examples",
    "title": "Content moderation queue",
    "summary": "Build a content moderation queue with report cards, reason chips, ML confidence, segmented verdicts, removal actions, and snackbar confirmations.",
    "source": "apps/docs/src/content/docs/recipes/moderation-queue.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build a content moderation queue with report cards, reason chips, ML confidence, segmented verdicts, removal actions, and snackbar confirmations."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<div style=\"display: flex; align-items: center; justify-content: space-between;\">\n  <span>Moderation queue</span>\n  <span style=\"position: relative;\">Pending<md-badge value=\"4\"></md-badge></span>\n</div>\n\n<md-card variant=\"outlined\" full-width>\n  <div style=\"display: flex; align-items: center; gap: 12px;\">\n    <md-avatar initials=\"PD\"></md-avatar>\n    <div>\n      <span>Priya Desai</span>\n      <span>Reported @glowdeals · 12 min ago · Report #4821</span>\n    </div>\n  </div>\n  <blockquote>\"FINAL HOURS!! Send a $50 gift card code to claim your prize before midnight.\"</blockquote>\n  <div role=\"group\" aria-label=\"Report reasons\">\n    <md-chip variant=\"assist\" label=\"Scam or fraud\" color=\"error\"></md-chip>\n    <md-chip variant=\"assist\" label=\"Spam\" color=\"warning\"></md-chip>\n  </div>\n  <md-meter label=\"Model confidence — high\" value=\"94\" color=\"error\" show-label show-value></md-meter>\n  <md-divider></md-divider>\n  <md-segmented-button-set aria-label=\"Verdict\">\n    <md-segmented-button value=\"approve\" label=\"Approve\"></md-segmented-button>\n    <md-segmented-button value=\"escalate\" label=\"Escalate\"></md-segmented-button>\n    <md-segmented-button value=\"remove\" label=\"Remove\"></md-segmented-button>\n  </md-segmented-button-set>\n  <md-button variant=\"filled\" disabled>Submit verdict</md-button>\n  <md-split-button id=\"remove-split\" variant=\"filled\" label=\"Remove post\"\n    menu-label=\"More removal options\" controls=\"remove-menu\"></md-split-button>\n  <md-menu id=\"remove-menu\" anchor=\"remove-split\" placement=\"bottom-end\">\n    <md-menu-item headline=\"Remove and warn author\"></md-menu-item>\n    <md-menu-item headline=\"Remove and ban author\"></md-menu-item>\n  </md-menu>\n</md-card>\n\n<md-snackbar></md-snackbar>",
        "language": "html",
        "filename": "moderation-queue.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-card`",
        "href": "/components/card/"
      },
      {
        "label": "`md-avatar`",
        "href": "/components/avatar/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-meter`",
        "href": "/components/meter/"
      },
      {
        "label": "`md-segmented-button-set`",
        "href": "/components/segmented-button/"
      },
      {
        "label": "`md-split-button`",
        "href": "/components/split-button/"
      },
      {
        "label": "`md-snackbar`",
        "href": "/components/snackbar/"
      },
      {
        "label": "`md-badge`",
        "href": "/components/badge/"
      },
      {
        "label": "`md-menu`",
        "href": "/components/menu/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-notification-preferences",
    "route": "/recipes/notification-preferences/",
    "section": "examples",
    "title": "Notification preferences",
    "summary": "Build notification settings with category switches, quiet hours, and save feedback.",
    "source": "apps/docs/src/content/docs/recipes/notification-preferences.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build notification settings with category switches, quiet hours, and save feedback."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<div style=\"display: flex; align-items: center; gap: 12px;\">\n  <span id=\"mute-label\">Mute all notifications</span>\n  <md-chip color=\"warning\" appearance=\"filled\" label=\"Notifications paused\" hidden></md-chip>\n  <md-switch aria-labelledby=\"mute-label\" icons></md-switch>\n</div>\n\n<md-accordion heading-level=\"3\" default-expanded=\"0\">\n  <md-accordion-item headline=\"Product\" supporting-text=\"3 of 6 channels on\" icon=\"rocket_launch\">\n    <div role=\"group\" aria-label=\"Product notification channels\">\n      <!-- one grid row per notification type; every switch is named by\n           its row label AND its column header -->\n      <span id=\"p-em\">Email</span> <span id=\"p-pu\">Push</span> <span id=\"p-sm\">SMS</span>\n      <span id=\"p-feat\">Feature announcements</span>\n      <md-switch selected aria-labelledby=\"p-feat p-em\"></md-switch>\n      <md-switch selected aria-labelledby=\"p-feat p-pu\"></md-switch>\n      <md-switch aria-labelledby=\"p-feat p-sm\"></md-switch>\n    </div>\n  </md-accordion-item>\n  <!-- Billing and Security items follow the same shape -->\n</md-accordion>\n\n<md-multi-select label=\"Weekly digest topics\" clearable\n  supporting-text=\"Bundled into one summary email every Monday at 09:00\">\n  <md-select-option value=\"releases\" selected>Release notes</md-select-option>\n  <md-select-option value=\"advisories\" selected>Security advisories</md-select-option>\n  <md-select-option value=\"roadmap\">Roadmap updates</md-select-option>\n</md-multi-select>\n\n<md-time-picker label=\"Start\" name=\"quiet_start\" format=\"24h\" value=\"22:00\" minute-step=\"15\"></md-time-picker>\n<md-time-picker label=\"End\" name=\"quiet_end\" format=\"24h\" value=\"07:00\" minute-step=\"15\"></md-time-picker>\n\n<md-button variant=\"filled\">Save preferences</md-button>\n<md-snackbar closeable></md-snackbar>",
        "language": "html",
        "filename": "notification-preferences.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-accordion`",
        "href": "/components/accordion/"
      },
      {
        "label": "`md-switch`",
        "href": "/components/switch/"
      },
      {
        "label": "`md-multi-select`",
        "href": "/components/multi-select/"
      },
      {
        "label": "`md-time-picker`",
        "href": "/components/time-picker/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-snackbar`",
        "href": "/components/snackbar/"
      },
      {
        "label": "`md-button`",
        "href": "/components/button/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-order-tracking",
    "route": "/recipes/order-tracking/",
    "section": "examples",
    "title": "Order tracking timeline",
    "summary": "A customer-facing shipment status page: a vertical stepper as the delivery timeline, a live status header, a route-progress meter, and a support side.",
    "source": "apps/docs/src/content/docs/recipes/order-tracking.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "A customer-facing shipment status page: a vertical stepper as the delivery timeline, a live status header, a route-progress meter, and a support side."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<div class=\"order-status\">\n  <header>\n    <h2>Order #48213</h2>\n    <md-chip label=\"In transit\" color=\"info\" appearance=\"filled\"></md-chip>\n    <span style=\"position: relative; display: inline-flex;\">\n      <md-status-dot state=\"online\" live label=\"Carrier feed live\"></md-status-dot>\n    </span>\n  </header>\n\n  <md-meter label=\"Route progress — Bucharest to Cluj-Napoca\"\n    max=\"449\" value=\"302\" value-text=\"302 km of 449 km\"\n    show-label show-value></md-meter>\n\n  <md-stepper orientation=\"vertical\" nav=\"false\" auto-complete=\"false\"\n    active=\"2\" label=\"Shipment timeline\">\n    <md-step label=\"Order placed\" description=\"Mon 18 Aug, 09:14\" completed editable>\n      Payment confirmed. Two items reserved at the Bucharest warehouse.\n    </md-step>\n    <md-step label=\"Packed\" description=\"Mon 18 Aug, 16:40\" completed editable>\n      Sealed in one parcel and handed to Curier Express.\n    </md-step>\n    <md-step label=\"In transit\" description=\"Last scan: Sibiu hub, 07:52\">\n      Departed the Sibiu sorting hub on line-haul RO-114.\n    </md-step>\n    <md-step label=\"Out for delivery\" description=\"Estimated Wed 20 Aug\"></md-step>\n    <md-step label=\"Delivered\" description=\"Signature required\"></md-step>\n  </md-stepper>\n\n  <md-button variant=\"outlined\">Contact support</md-button>\n</div>\n\n<md-side-sheet variant=\"modal\" headline=\"Delivery support\" detached top-divider bottom-divider>\n  <md-list>\n    <md-list-item type=\"link\" href=\"tel:+40723118402\" leading-icon=\"call\"\n      headline=\"Call the courier\" supporting-text=\"Andrei V. — +40 723 118 402\"></md-list-item>\n    <md-list-item type=\"link\" href=\"mailto:support@curierexpress.ro\" leading-icon=\"mail\"\n      headline=\"Email support\" supporting-text=\"Replies within one business day\"></md-list-item>\n    <md-list-item type=\"button\" leading-icon=\"report\"\n      headline=\"Report a problem\" supporting-text=\"Damaged, delayed, or missing parcel\"></md-list-item>\n  </md-list>\n  <md-button slot=\"actions\" variant=\"text\">Done</md-button>\n</md-side-sheet>",
        "language": "html",
        "filename": "order-tracking.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-stepper`",
        "href": "/components/stepper/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-status-dot`",
        "href": "/components/status-dot/"
      },
      {
        "label": "`md-meter`",
        "href": "/components/meter/"
      },
      {
        "label": "`md-side-sheet`",
        "href": "/components/side-sheet/"
      },
      {
        "label": "`md-list`",
        "href": "/components/list/"
      },
      {
        "label": "Checkout wizard",
        "href": "/recipes/checkout-wizard/"
      },
      {
        "label": "Server fleet status",
        "href": "/recipes/server-fleet-status/"
      }
    ]
  },
  {
    "id": "recipes-org-chart-explorer",
    "route": "/recipes/org-chart-explorer/",
    "section": "examples",
    "title": "Org chart explorer",
    "summary": "Build a searchable people directory with md-organization-chart, highlighted matches, profile details, contact actions, and breadcrumb reporting lines.",
    "source": "apps/docs/src/content/docs/recipes/org-chart-explorer.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build a searchable people directory with md-organization-chart, highlighted matches, profile details, contact actions, and breadcrumb reporting lines."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-search id=\"people-search\" layout=\"docked\" trigger=\"bar\" full-width\n  debounce=\"200\" placeholder=\"Search people and roles\"\n  results-label=\"{count} people found\"\n  no-results-label=\"No one matches that search\">\n  <div slot=\"results\" id=\"people-results\"></div>\n</md-search>\n\n<md-organization-chart id=\"org\" selection-mode=\"single\"\n  label=\"Meridian Robotics reporting structure\">\n  <div slot=\"empty\">No people loaded.</div>\n</md-organization-chart>\n\n<md-side-sheet id=\"profile\" variant=\"modal\" headline=\"Profile\">\n  <span style=\"position: relative; display: inline-block;\">\n    <md-avatar id=\"profile-avatar\" size=\"large\"></md-avatar>\n    <md-badge id=\"report-count\"></md-badge>\n  </span>\n  <md-breadcrumbs id=\"reporting-line\" label=\"Reporting line\" separator=\"›\"></md-breadcrumbs>\n  <md-chip id=\"email-chip\" variant=\"assist\" icon=\"mail\"></md-chip>\n  <md-chip id=\"phone-chip\" variant=\"assist\" icon=\"call\"></md-chip>\n</md-side-sheet>",
        "language": "html",
        "filename": "org-chart-explorer.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-organization-chart`",
        "href": "/components/organization-chart/"
      },
      {
        "label": "`md-search`",
        "href": "/components/search/"
      },
      {
        "label": "`md-side-sheet`",
        "href": "/components/side-sheet/"
      },
      {
        "label": "`md-avatar`",
        "href": "/components/avatar/"
      },
      {
        "label": "`md-badge`",
        "href": "/components/badge/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-breadcrumbs`",
        "href": "/components/breadcrumbs/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-portfolio-markets",
    "route": "/recipes/portfolio-markets/",
    "section": "examples",
    "title": "Portfolio & markets",
    "summary": "Portfolio & markets",
    "source": "apps/docs/src/content/docs/recipes/portfolio-markets.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Portfolio & markets"
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<div class=\"portfolio\">\n  <header>\n    <span>Portfolio value</span>\n    <strong>$108,136.40</strong>\n    <md-chip variant=\"assist\" appearance=\"filled\" color=\"success\" label=\"+$1,142.18 today\"></md-chip>\n    <md-status-dot state=\"online\" size=\"small\" inline></md-status-dot>\n    NYSE — Market open\n    <md-segmented-button-set aria-label=\"Chart range\">\n      <md-segmented-button value=\"1w\" label=\"1W\" selected></md-segmented-button>\n      <md-segmented-button value=\"1m\" label=\"1M\"></md-segmented-button>\n      <md-segmented-button value=\"1y\" label=\"1Y\"></md-segmented-button>\n    </md-segmented-button-set>\n  </header>\n\n  <md-line-chart area curve=\"monotone\" legend=\"none\" height=\"240px\"\n    summary=\"Portfolio value over the selected range.\"></md-line-chart>\n\n  <md-table-container>\n    <md-table label=\"Holdings\" column-template=\"1.1fr 0.8fr 1fr 0.9fr 0.9fr 0.7fr\" min-width=\"640px\">\n      <md-table-head>\n        <md-table-row rowgroup=\"head\">\n          <md-table-cell head scope=\"col\">Symbol</md-table-cell>\n          <md-table-cell head scope=\"col\" numeric>Last</md-table-cell>\n          <md-table-cell head scope=\"col\">7 days</md-table-cell>\n          <md-table-cell head scope=\"col\" numeric>Value</md-table-cell>\n          <md-table-cell head scope=\"col\">Gain/loss</md-table-cell>\n          <md-table-cell head scope=\"col\"></md-table-cell>\n        </md-table-row>\n      </md-table-head>\n      <md-table-body>\n        <md-table-row value=\"AAPL\">\n          <md-table-cell><strong>AAPL</strong> Apple Inc.</md-table-cell>\n          <md-table-cell numeric>$232.10</md-table-cell>\n          <md-table-cell><md-sparkline color=\"success\" show-tooltip=\"false\" height=\"24px\"></md-sparkline></md-table-cell>\n          <md-table-cell numeric>$9,284.00</md-table-cell>\n          <md-table-cell><md-chip variant=\"assist\" appearance=\"filled\" color=\"success\" label=\"+18.4%\"></md-chip></md-table-cell>\n          <md-table-cell><md-button variant=\"text\">Trade</md-button></md-table-cell>\n        </md-table-row>\n      </md-table-body>\n    </md-table>\n  </md-table-container>\n</div>\n\n<md-bottom-sheet headline=\"Trade AAPL\" closeable bottom-divider>\n  <md-segmented-button-set aria-label=\"Order side\">\n    <md-segmented-button value=\"buy\" label=\"Buy\" selected></md-segmented-button>\n    <md-segmented-button value=\"sell\" label=\"Sell\"></md-segmented-button>\n  </md-segmented-button-set>\n  <md-number-field name=\"shares\" label=\"Shares\" min=\"1\" max=\"53\" step=\"1\" value=\"10\"\n    supporting-text=\"Market order — executes at the next available price\"></md-number-field>\n  <md-slider aria-label=\"Shares\" min=\"1\" max=\"53\" step=\"1\" value=\"10\" value-indicator></md-slider>\n  <md-button slot=\"actions\" variant=\"text\">Cancel</md-button>\n  <md-button slot=\"actions\" variant=\"filled\">Buy 10 AAPL</md-button>\n</md-bottom-sheet>",
        "language": "html",
        "filename": "portfolio-markets.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-line-chart`",
        "href": "/components/line-chart/"
      },
      {
        "label": "`md-segmented-button-set`",
        "href": "/components/segmented-button/"
      },
      {
        "label": "`md-sparkline`",
        "href": "/components/sparkline/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-status-dot`",
        "href": "/components/status-dot/"
      },
      {
        "label": "`md-bottom-sheet`",
        "href": "/components/bottom-sheet/"
      },
      {
        "label": "`md-number-field`",
        "href": "/components/number-field/"
      },
      {
        "label": "`md-slider`",
        "href": "/components/slider/"
      },
      {
        "label": "`md-table`",
        "href": "/components/table/"
      },
      {
        "label": "`md-button`",
        "href": "/components/button/"
      },
      {
        "label": "KPI overview",
        "href": "/recipes/kpi-overview/"
      },
      {
        "label": "Server fleet status",
        "href": "/recipes/server-fleet-status/"
      }
    ]
  },
  {
    "id": "recipes-pricing-page",
    "route": "/recipes/pricing-page/",
    "section": "examples",
    "title": "Pricing page",
    "summary": "Build a pricing page with billing interval selection, plan cards, and comparison details.",
    "source": "apps/docs/src/content/docs/recipes/pricing-page.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build a pricing page with billing interval selection, plan cards, and comparison details."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-segmented-button-set aria-label=\"Billing period\">\n  <md-segmented-button value=\"monthly\" label=\"Monthly\" selected></md-segmented-button>\n  <md-segmented-button value=\"annual\" label=\"Annual\"></md-segmented-button>\n</md-segmented-button-set>\n\n<md-card variant=\"outlined\" style=\"position: relative;\">\n  <md-badge icon=\"star\"\n    style=\"--md-badge-offset-x: -14px; --md-badge-offset-y: 14px;\"></md-badge>\n  <h3>Pro · Most popular</h3>\n  <p><strong>$49</strong> per month, billed monthly</p>\n  <div role=\"group\" aria-label=\"Pro plan highlights\">\n    <md-chip variant=\"assist\" label=\"SSO\"></md-chip>\n    <md-chip variant=\"assist\" label=\"Priority support\"></md-chip>\n  </div>\n  <md-button variant=\"filled\" full-width>Choose Pro</md-button>\n</md-card>\n\n<md-table-container variant=\"outlined\">\n  <md-table column-template=\"1.5fr 1fr 1fr 1fr\" label=\"Plan comparison\" striped>\n    <md-table-head>\n      <md-table-row rowgroup=\"head\">\n        <md-table-cell head scope=\"col\">Feature</md-table-cell>\n        <md-table-cell head scope=\"col\" align=\"center\">Pro</md-table-cell>\n      </md-table-row>\n    </md-table-head>\n    <md-table-body>\n      <md-table-row value=\"sla\">\n        <md-table-cell head scope=\"row\">\n          <md-tooltip text=\"Measured per calendar month; credits apply automatically.\">\n            <span tabindex=\"0\">Uptime SLA</span>\n          </md-tooltip>\n        </md-table-cell>\n        <md-table-cell align=\"center\">99.9%</md-table-cell>\n      </md-table-row>\n    </md-table-body>\n  </md-table>\n</md-table-container>\n\n<md-accordion exclusive heading-level=\"3\" variant=\"outlined\">\n  <md-accordion-item headline=\"Can I change plans later?\">\n    <p>Yes — upgrades apply immediately and are prorated.</p>\n  </md-accordion-item>\n</md-accordion>",
        "language": "html",
        "filename": "pricing-page.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-segmented-button-set`",
        "href": "/components/segmented-button/"
      },
      {
        "label": "`md-card`",
        "href": "/components/card/"
      },
      {
        "label": "`md-badge`",
        "href": "/components/badge/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-table`",
        "href": "/components/table/"
      },
      {
        "label": "`md-tooltip`",
        "href": "/components/tooltip/"
      },
      {
        "label": "`md-accordion`",
        "href": "/components/accordion/"
      },
      {
        "label": "Checkout wizard",
        "href": "/recipes/checkout-wizard/"
      },
      {
        "label": "Notification preferences",
        "href": "/recipes/notification-preferences/"
      }
    ]
  },
  {
    "id": "recipes-product-reviews",
    "route": "/recipes/product-reviews/",
    "section": "examples",
    "title": "Product reviews & ratings",
    "summary": "Show review totals, rating distributions, an interactive rating form, and review sorting.",
    "source": "apps/docs/src/content/docs/recipes/product-reviews.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Show review totals, rating distributions, an interactive rating form, and review sorting."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<!-- Aggregate score -->\n<md-rating value=\"4.5\" precision=\"0.5\" readonly rating-label=\"Average rating 4.4 out of 5\"></md-rating>\n<md-meter label=\"5 stars\" value=\"82\" max=\"128\" value-text=\"82 reviews\" show-label show-value thickness=\"6\"></md-meter>\n<md-meter label=\"4 stars\" value=\"29\" max=\"128\" value-text=\"29 reviews\" show-label show-value thickness=\"6\"></md-meter>\n\n<!-- Write a review -->\n<form>\n  <md-rating name=\"score\" size=\"lg\" rating-label=\"Rate this product\"></md-rating>\n  <md-text-field name=\"body\" label=\"Your review\" multiline=\"auto-grow\" rows=\"3\"\n    max-length=\"500\" supporting-text=\"What worked, what didn't — be specific.\"\n    variant=\"outlined\"></md-text-field>\n  <md-button type=\"submit\" variant=\"filled\">Post review</md-button>\n</form>\n\n<!-- Sort + review list -->\n<md-segmented-button-set aria-label=\"Sort reviews\">\n  <md-segmented-button value=\"recent\" label=\"Most recent\" selected></md-segmented-button>\n  <md-segmented-button value=\"helpful\" label=\"Most helpful\"></md-segmented-button>\n</md-segmented-button-set>\n<md-list label=\"Customer reviews\">\n  <md-list-item supporting-text=\"Battery lasted my whole work week on one charge.\"\n    trailing-supporting-text=\"Aug 18\">\n    <md-avatar slot=\"leading\" initials=\"MI\"></md-avatar>\n    <span slot=\"headline\">Mara Ionescu\n      <md-chip variant=\"assist\" appearance=\"outlined\" color=\"success\" icon=\"verified\"\n        label=\"Verified purchase\" density=\"-2\"></md-chip>\n    </span>\n    <md-rating slot=\"overline\" readonly size=\"xs\" value=\"5\" rating-label=\"Rated 5 out of 5\"></md-rating>\n  </md-list-item>\n</md-list>",
        "language": "html",
        "filename": "product-reviews.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-rating`",
        "href": "/components/rating/"
      },
      {
        "label": "`md-meter`",
        "href": "/components/meter/"
      },
      {
        "label": "`md-text-field`",
        "href": "/components/text-field/"
      },
      {
        "label": "`md-segmented-button-set`",
        "href": "/components/segmented-button/"
      },
      {
        "label": "`md-list`",
        "href": "/components/list/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-avatar`",
        "href": "/components/avatar/"
      },
      {
        "label": "Moderation queue",
        "href": "/recipes/moderation-queue/"
      },
      {
        "label": "KPI overview",
        "href": "/recipes/kpi-overview/"
      }
    ]
  },
  {
    "id": "recipes-release-health-drilldown",
    "route": "/recipes/release-health-drilldown/",
    "section": "examples",
    "title": "Release health drilldown",
    "summary": "Build a release-health dashboard with environment chips, status dots, error sparklines, adoption metrics, drilldown charts, and rollback actions.",
    "source": "apps/docs/src/content/docs/recipes/release-health-drilldown.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "Build a release-health dashboard with environment chips, status dots, error sparklines, adoption metrics, drilldown charts, and rollback actions."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-table-container variant=\"outlined\">\n  <md-table id=\"deploys\" label=\"Recent deploys\"\n            column-template=\"minmax(130px, 1.1fr) 120px 140px minmax(150px, 1.4fr)\">\n    <md-table-head>\n      <md-table-row rowgroup=\"head\">\n        <md-table-cell head scope=\"col\">Version</md-table-cell>\n        <md-table-cell head scope=\"col\">Environment</md-table-cell>\n        <md-table-cell head scope=\"col\">Status</md-table-cell>\n        <md-table-cell head scope=\"col\">Error rate (24 h)</md-table-cell>\n      </md-table-row>\n    </md-table-head>\n    <md-table-body>\n      <md-table-row value=\"v2.14.0\" clickable>\n        <md-table-cell>v2.14.0</md-table-cell>\n        <md-table-cell><md-chip label=\"Production\" color=\"primary\" appearance=\"filled\"></md-chip></md-table-cell>\n        <md-table-cell>\n          <md-status-dot size=\"small\" state=\"online\" inline></md-status-dot>\n          Healthy\n        </md-table-cell>\n        <md-table-cell>\n          0.4% <md-sparkline color=\"success\" min=\"0\" max=\"6\" height=\"24px\" show-tooltip=\"false\"></md-sparkline>\n        </md-table-cell>\n      </md-table-row>\n    </md-table-body>\n  </md-table>\n</md-table-container>\n\n<md-side-sheet id=\"detail\" variant=\"modal\" headline=\"Deploy detail\" top-divider bottom-divider>\n  <md-area-chart id=\"errors\" label=\"Errors by class\" height=\"200px\" legend=\"bottom\"></md-area-chart>\n  <md-meter id=\"adoption\" label=\"Fleet adoption\" show-label show-value></md-meter>\n  <md-split-button slot=\"actions\" id=\"rollback-btn\" icon=\"undo\" label=\"Roll back\"\n                   menu-label=\"More rollback options\" controls=\"rollback-menu\"></md-split-button>\n</md-side-sheet>\n\n<md-menu id=\"rollback-menu\" anchor=\"rollback-btn\" placement=\"top-start\">\n  <md-menu-item headline=\"Roll back and pause auto-deploy\"></md-menu-item>\n  <md-menu-item headline=\"Roll back canary only\"></md-menu-item>\n</md-menu>",
        "language": "html",
        "filename": "release-health-drilldown.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-table`",
        "href": "/components/table/"
      },
      {
        "label": "`md-chip`",
        "href": "/components/chip/"
      },
      {
        "label": "`md-status-dot`",
        "href": "/components/status-dot/"
      },
      {
        "label": "`md-sparkline`",
        "href": "/components/sparkline/"
      },
      {
        "label": "`md-side-sheet`",
        "href": "/components/side-sheet/"
      },
      {
        "label": "`md-area-chart`",
        "href": "/components/area-chart/"
      },
      {
        "label": "`md-meter`",
        "href": "/components/meter/"
      },
      {
        "label": "`md-split-button`",
        "href": "/components/split-button/"
      },
      {
        "label": "`md-menu`",
        "href": "/components/menu/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-role-permission-assignment",
    "route": "/recipes/role-permission-assignment/",
    "section": "examples",
    "title": "Role & permission assignment",
    "summary": "An admin access screen: a role picker, a dual-list permission editor, a confirmation dialog gating elevated grants, and an undoable save.",
    "source": "apps/docs/src/content/docs/recipes/role-permission-assignment.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "An admin access screen: a role picker, a dual-list permission editor, a confirmation dialog gating elevated grants, and an undoable save."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<md-select id=\"role\" label=\"Role\" value=\"support\">\n  <md-select-option value=\"support\" supporting-text=\"14 members\">Support agent</md-select-option>\n  <md-select-option value=\"billing\" supporting-text=\"3 members\">Billing admin</md-select-option>\n</md-select>\n\n<md-transfer-list id=\"permissions\"\n  source-title=\"Available permissions\"\n  target-title=\"Granted permissions\"\n  move-right-label=\"Grant selected permissions\"\n  move-left-label=\"Revoke selected permissions\"\n  move-all-right-label=\"Grant all permissions\"\n  move-all-left-label=\"Revoke all permissions\"\n  style=\"--md-transfer-list-height: 380px;\"\n></md-transfer-list>\n\n<md-button variant=\"filled\" id=\"save\">Save changes</md-button>\n\n<md-dialog id=\"confirm\" headline=\"Grant elevated access?\" icon=\"warning\" scrim-dismissible=\"false\">\n  <p>This grants <strong id=\"elevated-names\"></strong> to every member of this role.</p>\n  <md-button slot=\"actions\" variant=\"text\" id=\"confirm-cancel\">Cancel</md-button>\n  <md-button slot=\"actions\" variant=\"filled\" id=\"confirm-grant\">Grant access</md-button>\n</md-dialog>\n\n<md-snackbar id=\"saved\" action=\"Undo\" position=\"bottom-start\"></md-snackbar>",
        "language": "html",
        "filename": "role-permission-assignment.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-select`",
        "href": "/components/select/"
      },
      {
        "label": "`md-transfer-list`",
        "href": "/components/transfer-list/"
      },
      {
        "label": "`md-dialog`",
        "href": "/components/dialog/"
      },
      {
        "label": "`md-snackbar`",
        "href": "/components/snackbar/"
      },
      {
        "label": "`md-button`",
        "href": "/components/button/"
      },
      {
        "label": "`md-multi-select`",
        "href": "/components/multi-select/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-server-fleet-status",
    "route": "/recipes/server-fleet-status/",
    "section": "examples",
    "title": "Server fleet status board",
    "summary": "An SRE monitor: a hand-authored table of hosts with status dots, CPU and memory meters, latency sparklines, last-check tooltips, a region filter, and.",
    "source": "apps/docs/src/content/docs/recipes/server-fleet-status.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "An SRE monitor: a hand-authored table of hosts with status dots, CPU and memory meters, latency sparklines, last-check tooltips, a region filter, and."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<div class=\"fleet-toolbar\">\n  <md-loading-indicator hidden label=\"Refreshing readings\"></md-loading-indicator>\n  <md-segmented-button-set aria-label=\"Region filter\" density=\"-1\">\n    <md-segmented-button value=\"all\" label=\"All\" selected></md-segmented-button>\n    <md-segmented-button value=\"us-east\" label=\"us-east\"></md-segmented-button>\n    <md-segmented-button value=\"eu-west\" label=\"eu-west\"></md-segmented-button>\n  </md-segmented-button-set>\n  <md-button variant=\"tonal\" icon=\"refresh\">Refresh</md-button>\n</div>\n\n<md-table-container variant=\"outlined\">\n  <md-table label=\"Server fleet status\" min-width=\"640px\"\n            column-template=\"minmax(130px, 1.2fr) 150px minmax(100px, 1fr) minmax(100px, 1fr) 130px\">\n    <md-table-head>\n      <md-table-row rowgroup=\"head\">\n        <md-table-cell head scope=\"col\">Host</md-table-cell>\n        <md-table-cell head scope=\"col\">Status</md-table-cell>\n        <md-table-cell head scope=\"col\">CPU</md-table-cell>\n        <md-table-cell head scope=\"col\">Memory</md-table-cell>\n        <md-table-cell head scope=\"col\">Latency p95</md-table-cell>\n      </md-table-row>\n    </md-table-head>\n    <md-table-body>\n      <md-table-row value=\"edge-01\">\n        <md-table-cell ellipsis>edge-01.use1</md-table-cell>\n        <md-table-cell>\n          <md-tooltip text=\"Last check 08:40:12 UTC — agent v2.14, HTTP 200 in 38 ms\" position=\"bottom\">\n            <span tabindex=\"0\" class=\"host-status\">\n              <span class=\"dot-anchor\"><md-status-dot state=\"online\"></md-status-dot></span>\n              Healthy\n            </span>\n          </md-tooltip>\n        </md-table-cell>\n        <md-table-cell><md-meter label=\"CPU load, edge-01\" value=\"34\" show-value color=\"success\"></md-meter></md-table-cell>\n        <md-table-cell><md-meter label=\"Memory used, edge-01\" value=\"61\" show-value color=\"success\"></md-meter></md-table-cell>\n        <md-table-cell><md-sparkline min=\"0\" max=\"250\" height=\"24px\"></md-sparkline></md-table-cell>\n      </md-table-row>\n      <md-table-row value=\"cache-01\">\n        <md-table-cell ellipsis>cache-01.euw1</md-table-cell>\n        <md-table-cell>\n          <md-tooltip text=\"Last check 08:40:12 UTC — connection refused after 3 retries\" position=\"bottom\">\n            <span tabindex=\"0\" class=\"host-status\">\n              <span class=\"dot-anchor\"><md-status-dot state=\"busy\" live></md-status-dot></span>\n              Down\n            </span>\n          </md-tooltip>\n        </md-table-cell>\n        <md-table-cell><md-meter label=\"CPU load, cache-01\" value=\"0\" value-text=\"no data\" show-value></md-meter></md-table-cell>\n        <md-table-cell><md-meter label=\"Memory used, cache-01\" value=\"0\" value-text=\"no data\" show-value></md-meter></md-table-cell>\n        <md-table-cell><md-sparkline min=\"0\" max=\"250\" height=\"24px\" color=\"error\"></md-sparkline></md-table-cell>\n      </md-table-row>\n    </md-table-body>\n  </md-table>\n</md-table-container>",
        "language": "html",
        "filename": "server-fleet-status.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-table`",
        "href": "/components/table/"
      },
      {
        "label": "`md-status-dot`",
        "href": "/components/status-dot/"
      },
      {
        "label": "`md-meter`",
        "href": "/components/meter/"
      },
      {
        "label": "`md-sparkline`",
        "href": "/components/sparkline/"
      },
      {
        "label": "`md-tooltip`",
        "href": "/components/tooltip/"
      },
      {
        "label": "`md-loading-indicator`",
        "href": "/components/loading-indicator/"
      },
      {
        "label": "`md-segmented-button-set`",
        "href": "/components/segmented-button/"
      },
      {
        "label": "`md-button`",
        "href": "/components/button/"
      },
      {
        "label": "Two-factor verification",
        "href": "/recipes/two-factor-verification/"
      }
    ]
  },
  {
    "id": "recipes-survey-nps",
    "route": "/recipes/survey-nps/",
    "section": "examples",
    "title": "Multi-step survey with NPS",
    "summary": "A four-question paged survey: star satisfaction, a 0-10 NPS scale, usage questions, a renewal slider, a live progress header, and a thank-you card.",
    "source": "apps/docs/src/content/docs/recipes/survey-nps.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "A four-question paged survey: star satisfaction, a 0-10 NPS scale, usage questions, a renewal slider, a live progress header, and a thank-you card."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<div style=\"display: grid; gap: 8px;\">\n  <span>Quarterly product survey</span>\n  <md-progress-indicator value=\"0\" max=\"4\" label=\"Survey progress\"></md-progress-indicator>\n</div>\n\n<md-stepper label=\"Survey questions\" next-disabled finish-label=\"Submit survey\">\n  <md-step label=\"Satisfaction\" description=\"Overall experience\">\n    <md-rating size=\"lg\" rating-label=\"Overall satisfaction\"></md-rating>\n  </md-step>\n  <md-step label=\"Recommend\" description=\"0-10 scale\">\n    <div role=\"group\" aria-label=\"Likelihood to recommend, 0 to 10\">\n      <md-button variant=\"outlined\" size=\"xs\" toggle value=\"0\">0</md-button>\n      <!-- ...one toggle button per score, 1 through 9... -->\n      <md-button variant=\"outlined\" size=\"xs\" toggle value=\"10\">10</md-button>\n    </div>\n  </md-step>\n  <md-step label=\"Usage\" description=\"How you work\">\n    <div role=\"radiogroup\" aria-label=\"Usage frequency\">\n      <label><md-radio name=\"survey-frequency\" value=\"daily\"></md-radio>Every day</label>\n      <label><md-radio name=\"survey-frequency\" value=\"weekly\"></md-radio>A few times a week</label>\n      <label><md-radio name=\"survey-frequency\" value=\"monthly\"></md-radio>A few times a month</label>\n      <label><md-radio name=\"survey-frequency\" value=\"rarely\"></md-radio>Rarely</label>\n    </div>\n    <md-multi-select label=\"Features you use regularly\" supporting-text=\"Optional — pick any that apply\">\n      <md-select-option value=\"pipelines\">Pipelines</md-select-option>\n      <md-select-option value=\"email-sync\">Email sync</md-select-option>\n      <md-select-option value=\"reports\">Reports</md-select-option>\n      <md-select-option value=\"automations\">Automations</md-select-option>\n      <md-select-option value=\"mobile\">Mobile app</md-select-option>\n    </md-multi-select>\n  </md-step>\n  <md-step label=\"Wrap-up\" description=\"Almost done\">\n    <md-slider min=\"0\" max=\"100\" step=\"10\" stops value=\"60\" value-indicator\n      aria-label=\"Likelihood to renew\" value-text=\"60 percent\"></md-slider>\n    <label><md-checkbox name=\"contact\" value=\"yes\"></md-checkbox>You can contact me about this feedback</label>\n  </md-step>\n</md-stepper>\n\n<md-card variant=\"filled\" hidden>\n  <span>Thanks — your feedback is in.</span>\n</md-card>",
        "language": "html",
        "filename": "survey-nps.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-stepper`",
        "href": "/components/stepper/"
      },
      {
        "label": "`md-progress-indicator`",
        "href": "/components/progress-indicator/"
      },
      {
        "label": "`md-rating`",
        "href": "/components/rating/"
      },
      {
        "label": "`md-button`",
        "href": "/components/button/"
      },
      {
        "label": "segmented set",
        "href": "/components/segmented-button/"
      },
      {
        "label": "`md-slider`",
        "href": "/components/slider/"
      },
      {
        "label": "`md-multi-select`",
        "href": "/components/multi-select/"
      },
      {
        "label": "`md-card`",
        "href": "/components/card/"
      },
      {
        "label": "`md-radio`",
        "href": "/components/radio/"
      },
      {
        "label": "`md-checkbox`",
        "href": "/components/checkbox/"
      },
      {
        "label": "Checkout wizard",
        "href": "/recipes/checkout-wizard/"
      },
      {
        "label": "Product reviews",
        "href": "/recipes/product-reviews/"
      }
    ]
  },
  {
    "id": "recipes-two-factor-verification",
    "route": "/recipes/two-factor-verification/",
    "section": "examples",
    "title": "Two-factor verification",
    "summary": "A complete 2FA screen: OTP entry with paste support, a resend countdown, verification states, and a backup-codes fallback dialog.",
    "source": "apps/docs/src/content/docs/recipes/two-factor-verification.mdx",
    "steps": [
      {
        "title": "Build the workflow",
        "body": "A complete 2FA screen: OTP entry with paste support, a resend countdown, verification states, and a backup-codes fallback dialog."
      },
      {
        "title": "Starter markup",
        "body": "Use this markup as a starting point. Import `@awc-ui/core/define` once in your app entry.",
        "code": "<form>\n  <md-otp-field\n    name=\"code\"\n    length=\"6\"\n    required\n    label=\"Six-digit verification code\"\n    supporting-text=\"The code expires in 10 minutes\"\n    error-text=\"That code didn't match. Check the latest message.\"\n    reserve-supporting-space\n  ></md-otp-field>\n  <md-button type=\"submit\" variant=\"filled\">Verify</md-button>\n  <md-button variant=\"text\" disabled>Resend code (30)</md-button>\n</form>",
        "language": "html",
        "filename": "two-factor-verification.mdx"
      }
    ],
    "links": [
      {
        "label": "`md-otp-field`",
        "href": "/components/otp-field/"
      },
      {
        "label": "`md-button`",
        "href": "/components/button/"
      },
      {
        "label": "`md-loading-indicator`",
        "href": "/components/loading-indicator/"
      },
      {
        "label": "`md-dialog`",
        "href": "/components/dialog/"
      },
      {
        "label": "Checkout wizard",
        "href": "/recipes/checkout-wizard/"
      }
    ]
  },
  {
    "id": "showcase-aero",
    "route": "/showcase/aero/",
    "section": "examples",
    "title": "Aero — Flight Booking",
    "summary": "Compare flights, choose seats and bags, and review a simulated booking in the Aero demo.",
    "source": "apps/docs/src/content/docs/showcase/aero.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "Search simulated flights, compare fares, choose seats and bags, review prices, and manage demo trips in a React application built with existing AWC UI."
      }
    ],
    "links": [
      {
        "label": "Open Aero",
        "href": "/showcase/aero/react/"
      },
      {
        "label": "App bar",
        "href": "/components/app-bar/"
      },
      {
        "label": "Tabs",
        "href": "/components/tabs/"
      },
      {
        "label": "Autocomplete",
        "href": "/components/autocomplete/"
      },
      {
        "label": "Date picker",
        "href": "/components/date-picker/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Button group",
        "href": "/components/button-group/"
      },
      {
        "label": "Card",
        "href": "/components/card/"
      },
      {
        "label": "Segmented buttons",
        "href": "/components/segmented-button/"
      },
      {
        "label": "Button",
        "href": "/components/button/"
      },
      {
        "label": "Icon button",
        "href": "/components/icon-button/"
      },
      {
        "label": "Divider",
        "href": "/components/divider/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "Checkbox",
        "href": "/components/checkbox/"
      },
      {
        "label": "Stepper",
        "href": "/components/stepper/"
      },
      {
        "label": "Tooltip",
        "href": "/components/tooltip/"
      },
      {
        "label": "List",
        "href": "/components/list/"
      },
      {
        "label": "Dialog",
        "href": "/components/dialog/"
      },
      {
        "label": "Loading indicator",
        "href": "/components/loading-indicator/"
      },
      {
        "label": "Aero",
        "href": "/showcase/aero/"
      }
    ]
  },
  {
    "id": "showcase-banking",
    "route": "/showcase/banking/",
    "section": "examples",
    "title": "Money & Investing App",
    "summary": "Explore a complete AWC UI banking and investing app with accounts, statements, currency exchange, a portfolio, and cards in five frameworks.",
    "source": "apps/docs/src/content/docs/showcase/banking.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "Explore a complete AWC UI banking and investing app with accounts, statements, currency exchange, a portfolio, and cards in five frameworks."
      }
    ],
    "links": [
      {
        "label": "/html/",
        "href": "/showcase/banking/html/"
      },
      {
        "label": "/react/",
        "href": "/showcase/banking/react/"
      },
      {
        "label": "/vue/",
        "href": "/showcase/banking/vue/"
      },
      {
        "label": "/angular/",
        "href": "/showcase/banking/angular/"
      },
      {
        "label": "/svelte/",
        "href": "/showcase/banking/svelte/"
      }
    ]
  },
  {
    "id": "showcase-booking",
    "route": "/showcase/booking/",
    "section": "examples",
    "title": "Roam — Travel Booking",
    "summary": "Search stays, save properties, and complete a simulated travel reservation.",
    "source": "apps/docs/src/content/docs/showcase/booking.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "Travel booking with destination search, stay filters, saved properties, demo reservations, login, signup, MFA, and appearance settings using AWC UI co."
      }
    ],
    "links": [
      {
        "label": "Open Roam",
        "href": "/showcase/booking/html/"
      },
      {
        "label": "App bar",
        "href": "/components/app-bar/"
      },
      {
        "label": "Navigation bar and tabs",
        "href": "/components/navigation-bar/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "Date picker",
        "href": "/components/date-picker/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Button",
        "href": "/components/button/"
      },
      {
        "label": "Icon button",
        "href": "/components/icon-button/"
      },
      {
        "label": "Card",
        "href": "/components/card/"
      },
      {
        "label": "Chip",
        "href": "/components/chip/"
      },
      {
        "label": "Checkbox",
        "href": "/components/checkbox/"
      },
      {
        "label": "Number field",
        "href": "/components/number-field/"
      },
      {
        "label": "Dialog",
        "href": "/components/dialog/"
      },
      {
        "label": "Stepper",
        "href": "/components/stepper/"
      },
      {
        "label": "Tooltip",
        "href": "/components/tooltip/"
      },
      {
        "label": "Avatar",
        "href": "/components/avatar/"
      },
      {
        "label": "OTP field",
        "href": "/components/otp-field/"
      },
      {
        "label": "Color picker",
        "href": "/components/color-picker/"
      },
      {
        "label": "Switch",
        "href": "/components/switch/"
      },
      {
        "label": "Side sheet",
        "href": "/components/side-sheet/"
      },
      {
        "label": "Skeleton",
        "href": "/components/skeleton/"
      },
      {
        "label": "Progress indicator",
        "href": "/components/progress-indicator/"
      },
      {
        "label": "Snackbar",
        "href": "/components/snackbar/"
      },
      {
        "label": "Photo credits",
        "href": "/showcase/booking/html/images/CREDITS.md"
      },
      {
        "label": "Roam",
        "href": "/showcase/booking/"
      }
    ]
  },
  {
    "id": "showcase-community",
    "route": "/showcase/community/",
    "section": "examples",
    "title": "Friends & Groups",
    "summary": "A social network for the fictional Corvus — a feed, friends, groups, events and profiles, with reactions and nested comment threads, in the framework.",
    "source": "apps/docs/src/content/docs/showcase/community.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "A social network for the fictional Corvus — a feed, friends, groups, events and profiles, with reactions and nested comment threads, in the framework."
      }
    ],
    "links": [
      {
        "label": "/html/",
        "href": "/showcase/community/html/"
      },
      {
        "label": "/react/",
        "href": "/showcase/community/react/"
      },
      {
        "label": "/vue/",
        "href": "/showcase/community/vue/"
      },
      {
        "label": "/angular/",
        "href": "/showcase/community/angular/"
      },
      {
        "label": "/svelte/",
        "href": "/showcase/community/svelte/"
      }
    ]
  },
  {
    "id": "showcase-credit-risk",
    "route": "/showcase/credit-risk/",
    "section": "examples",
    "title": "Credit Risk Console",
    "summary": "Review portfolio exposure and drill into counterparties, facilities, and covenants.",
    "source": "apps/docs/src/content/docs/showcase/credit-risk.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "A wholesale-banking credit risk workbench for the fictional Aurelia Bank — drill from portfolio exposure down to individual covenants, in the framewor."
      }
    ],
    "links": [
      {
        "label": "/react/",
        "href": "/showcase/credit-risk/react/"
      },
      {
        "label": "/next/",
        "href": "/showcase/credit-risk/next/"
      },
      {
        "label": "/vue/",
        "href": "/showcase/credit-risk/vue/"
      },
      {
        "label": "/nuxt/",
        "href": "/showcase/credit-risk/nuxt/"
      },
      {
        "label": "/angular/",
        "href": "/showcase/credit-risk/angular/"
      },
      {
        "label": "/angular-ssr/",
        "href": "/showcase/credit-risk/angular-ssr/"
      },
      {
        "label": "/svelte/",
        "href": "/showcase/credit-risk/svelte/"
      },
      {
        "label": "/sveltekit/",
        "href": "/showcase/credit-risk/sveltekit/"
      },
      {
        "label": "/astro/",
        "href": "/showcase/credit-risk/astro/"
      },
      {
        "label": "/html/",
        "href": "/showcase/credit-risk/html/"
      }
    ]
  },
  {
    "id": "showcase-design",
    "route": "/showcase/design/",
    "section": "examples",
    "title": "Pictor — Design & Image",
    "summary": "An interactive design studio built with AWC UI in HTML, React, Vue, Angular and Svelte.",
    "source": "apps/docs/src/content/docs/showcase/design.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "An interactive design studio built with AWC UI in HTML, React, Vue, Angular and Svelte."
      }
    ],
    "links": [
      {
        "label": "HTML studio",
        "href": "/showcase/design/html/"
      },
      {
        "label": "React studio",
        "href": "/showcase/design/react/"
      },
      {
        "label": "Vue studio",
        "href": "/showcase/design/vue/"
      },
      {
        "label": "Angular studio",
        "href": "/showcase/design/angular/"
      },
      {
        "label": "Svelte studio",
        "href": "/showcase/design/svelte/"
      },
      {
        "label": "Button group",
        "href": "/components/button-group/"
      },
      {
        "label": "Button",
        "href": "/components/button/"
      },
      {
        "label": "Toolbar",
        "href": "/components/toolbar/"
      },
      {
        "label": "Icon button",
        "href": "/components/icon-button/"
      },
      {
        "label": "Tabs",
        "href": "/components/tabs/"
      },
      {
        "label": "Number field",
        "href": "/components/number-field/"
      },
      {
        "label": "Color picker",
        "href": "/components/color-picker/"
      },
      {
        "label": "Slider",
        "href": "/components/slider/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Dialog",
        "href": "/components/dialog/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "Snackbar",
        "href": "/components/snackbar/"
      },
      {
        "label": "HTML source",
        "href": "https://github.com/awc-ui/core/tree/main/apps/showcase/design/html"
      },
      {
        "label": "React source",
        "href": "https://github.com/awc-ui/core/tree/main/apps/showcase/design/react"
      },
      {
        "label": "Vue source",
        "href": "https://github.com/awc-ui/core/tree/main/apps/showcase/design/vue"
      },
      {
        "label": "Angular source",
        "href": "https://github.com/awc-ui/core/tree/main/apps/showcase/design/angular"
      },
      {
        "label": "Svelte source",
        "href": "https://github.com/awc-ui/core/tree/main/apps/showcase/design/svelte"
      },
      {
        "label": "shared document engine",
        "href": "https://github.com/awc-ui/core/tree/main/apps/showcase/design/shared"
      },
      {
        "label": "the React studio",
        "href": "/showcase/design/react/"
      }
    ]
  },
  {
    "id": "showcase-encore",
    "route": "/showcase/encore/",
    "section": "examples",
    "title": "Encore — Shows & Tickets",
    "summary": "Discover live shows, choose tickets, and complete a demo booking with AWC UI across HTML, React, Vue, Angular, and Svelte.",
    "source": "apps/docs/src/content/docs/showcase/encore.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "Discover live shows, choose tickets, and complete a demo booking with AWC UI across HTML, React, Vue, Angular, and Svelte."
      }
    ],
    "links": [
      {
        "label": "**Open Encore**",
        "href": "/showcase/encore/html/"
      },
      {
        "label": "React",
        "href": "/showcase/encore/react/"
      },
      {
        "label": "Vue",
        "href": "/showcase/encore/vue/"
      },
      {
        "label": "Angular",
        "href": "/showcase/encore/angular/"
      },
      {
        "label": "Svelte",
        "href": "/showcase/encore/svelte/"
      },
      {
        "label": "App bar",
        "href": "/components/app-bar/"
      },
      {
        "label": "Navigation bar",
        "href": "/components/navigation-bar/"
      },
      {
        "label": "Side sheet",
        "href": "/components/side-sheet/"
      },
      {
        "label": "Switch",
        "href": "/components/switch/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Search",
        "href": "/components/search/"
      },
      {
        "label": "Chip",
        "href": "/components/chip/"
      },
      {
        "label": "Card",
        "href": "/components/card/"
      },
      {
        "label": "Icon button",
        "href": "/components/icon-button/"
      },
      {
        "label": "Tooltip",
        "href": "/components/tooltip/"
      },
      {
        "label": "List",
        "href": "/components/list/"
      },
      {
        "label": "Number field",
        "href": "/components/number-field/"
      },
      {
        "label": "Divider",
        "href": "/components/divider/"
      },
      {
        "label": "Stepper",
        "href": "/components/stepper/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "Radio",
        "href": "/components/radio/"
      },
      {
        "label": "Checkbox",
        "href": "/components/checkbox/"
      },
      {
        "label": "Button",
        "href": "/components/button/"
      },
      {
        "label": "Segmented buttons",
        "href": "/components/segmented-button/"
      },
      {
        "label": "Dialog",
        "href": "/components/dialog/"
      },
      {
        "label": "Snackbar",
        "href": "/components/snackbar/"
      },
      {
        "label": "Skeleton",
        "href": "/components/skeleton/"
      },
      {
        "label": "Progress indicator",
        "href": "/components/progress-indicator/"
      }
    ]
  },
  {
    "id": "showcase-frame",
    "route": "/showcase/frame/",
    "section": "examples",
    "title": "Frame — Video & Creators",
    "summary": "A YouTube-inspired video app built with 30 AWC UI component types.",
    "source": "apps/docs/src/content/docs/showcase/frame.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "A YouTube-inspired video app built with 30 AWC UI component types."
      }
    ],
    "links": [
      {
        "label": "HTML",
        "href": "/showcase/frame/html/"
      },
      {
        "label": "React",
        "href": "/showcase/frame/react/"
      },
      {
        "label": "Vue",
        "href": "/showcase/frame/vue/"
      },
      {
        "label": "Angular",
        "href": "/showcase/frame/angular/"
      },
      {
        "label": "Svelte",
        "href": "/showcase/frame/svelte/"
      },
      {
        "label": "App bar",
        "href": "/components/app-bar/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Navigation rail",
        "href": "/components/navigation-rail/"
      },
      {
        "label": "Navigation bar",
        "href": "/components/navigation-bar/"
      },
      {
        "label": "Search",
        "href": "/components/search/"
      },
      {
        "label": "Chip",
        "href": "/components/chip/"
      },
      {
        "label": "Card",
        "href": "/components/card/"
      },
      {
        "label": "List",
        "href": "/components/list/"
      },
      {
        "label": "Avatar",
        "href": "/components/avatar/"
      },
      {
        "label": "Toolbar",
        "href": "/components/toolbar/"
      },
      {
        "label": "Slider",
        "href": "/components/slider/"
      },
      {
        "label": "Icon button",
        "href": "/components/icon-button/"
      },
      {
        "label": "Tooltip",
        "href": "/components/tooltip/"
      },
      {
        "label": "Menu",
        "href": "/components/menu/"
      },
      {
        "label": "Progress indicator",
        "href": "/components/progress-indicator/"
      },
      {
        "label": "Skeleton",
        "href": "/components/skeleton/"
      },
      {
        "label": "Side sheet",
        "href": "/components/side-sheet/"
      },
      {
        "label": "Segmented button set",
        "href": "/components/segmented-button/"
      },
      {
        "label": "Switch",
        "href": "/components/switch/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "Dialog",
        "href": "/components/dialog/"
      },
      {
        "label": "Snackbar",
        "href": "/components/snackbar/"
      },
      {
        "label": "Divider",
        "href": "/components/divider/"
      },
      {
        "label": "Frame",
        "href": "/showcase/frame/"
      },
      {
        "label": "the showcase page",
        "href": "/showcase/frame/"
      }
    ]
  },
  {
    "id": "showcase-index",
    "route": "/showcase/",
    "section": "examples",
    "title": "Showcase",
    "summary": "Explore complete AWC UI applications by industry, from banking and healthcare to travel, media, and industrial operations.",
    "source": "apps/docs/src/content/docs/showcase/index.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "Explore complete AWC UI applications by industry, from banking and healthcare to travel, media, and industrial operations."
      }
    ],
    "links": [
      {
        "label": "Credit risk analysis — Aurelia Bank",
        "href": "/showcase/credit-risk/"
      },
      {
        "label": "Wealth management — Kestrel Private Bank",
        "href": "/showcase/wealth/"
      },
      {
        "label": "Retail banking & investing — Vela",
        "href": "/showcase/banking/"
      },
      {
        "label": "Hospital case management — Medflow",
        "href": "/showcase/medflow/"
      },
      {
        "label": "Laboratory testing & review — Vela",
        "href": "/showcase/pharma/"
      },
      {
        "label": "Accommodation discovery & booking — Roam",
        "href": "/showcase/booking/"
      },
      {
        "label": "Flight search & booking — Aero",
        "href": "/showcase/aero/"
      },
      {
        "label": "Metro station operations — Metro pulse",
        "href": "/showcase/metro-monitor/"
      },
      {
        "label": "Video discovery & creator channels — Frame",
        "href": "/showcase/frame/"
      },
      {
        "label": "Music libraries & studio editing — Cygnus",
        "href": "/showcase/music/"
      },
      {
        "label": "Live events & ticket booking — Encore",
        "href": "/showcase/encore/"
      },
      {
        "label": "Photo sharing & discovery — Lyra",
        "href": "/showcase/social/"
      },
      {
        "label": "Community feeds, groups & events — Corvus",
        "href": "/showcase/community/"
      },
      {
        "label": "Visual design & image editing — Pictor",
        "href": "/showcase/design/"
      },
      {
        "label": "Water-treatment plant monitoring — Sentinel",
        "href": "/showcase/scada/"
      },
      {
        "label": "Home automation & energy monitoring — Habitat's Maple House",
        "href": "/showcase/smart-home/"
      },
      {
        "label": "Open showcase guide",
        "href": "/showcase/"
      }
    ]
  },
  {
    "id": "showcase-medflow",
    "route": "/showcase/medflow/",
    "section": "examples",
    "title": "Medflow — Hospital Cases",
    "summary": "A hospital case-management showcase with clinician assignment, patient worklists, charts, Arabic, and demo MFA, built with existing AWC UI components.",
    "source": "apps/docs/src/content/docs/showcase/medflow.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "A hospital case-management showcase with clinician assignment, patient worklists, charts, Arabic, and demo MFA, built with existing AWC UI components."
      }
    ],
    "links": [
      {
        "label": "Open Medflow",
        "href": "/showcase/medflow/html/"
      },
      {
        "label": "App bar",
        "href": "/components/app-bar/"
      },
      {
        "label": "Navigation rail",
        "href": "/components/navigation-rail/"
      },
      {
        "label": "Navigation bar",
        "href": "/components/navigation-bar/"
      },
      {
        "label": "Table",
        "href": "/components/table/"
      },
      {
        "label": "Chip",
        "href": "/components/chip/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Dialog",
        "href": "/components/dialog/"
      },
      {
        "label": "Side sheet",
        "href": "/components/side-sheet/"
      },
      {
        "label": "Card",
        "href": "/components/card/"
      },
      {
        "label": "Line chart",
        "href": "/components/line-chart/"
      },
      {
        "label": "Bar chart",
        "href": "/components/bar-chart/"
      },
      {
        "label": "Sparkline",
        "href": "/components/sparkline/"
      },
      {
        "label": "Meter",
        "href": "/components/meter/"
      },
      {
        "label": "Avatar",
        "href": "/components/avatar/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "OTP field",
        "href": "/components/otp-field/"
      },
      {
        "label": "Stepper",
        "href": "/components/stepper/"
      },
      {
        "label": "Color picker",
        "href": "/components/color-picker/"
      },
      {
        "label": "Switch",
        "href": "/components/switch/"
      },
      {
        "label": "Skeleton",
        "href": "/components/skeleton/"
      },
      {
        "label": "Progress indicator",
        "href": "/components/progress-indicator/"
      },
      {
        "label": "Button",
        "href": "/components/button/"
      },
      {
        "label": "Snackbar",
        "href": "/components/snackbar/"
      },
      {
        "label": "Medflow",
        "href": "/showcase/medflow/"
      }
    ]
  },
  {
    "id": "showcase-metro-monitor",
    "route": "/showcase/metro-monitor/",
    "section": "examples",
    "title": "Metro pulse — Station Operations",
    "summary": "A React metro-operations showcase with station monitoring, simulated trains, passenger-flow charts, incident workflows, and AWC UI components.",
    "source": "apps/docs/src/content/docs/showcase/metro-monitor.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "A React metro-operations showcase with station monitoring, simulated trains, passenger-flow charts, incident workflows, and AWC UI components."
      }
    ],
    "links": [
      {
        "label": "Open Metro pulse",
        "href": "/showcase/metro-monitor/react/"
      },
      {
        "label": "App bar",
        "href": "/components/app-bar/"
      },
      {
        "label": "Navigation rail",
        "href": "/components/navigation-rail/"
      },
      {
        "label": "Avatar",
        "href": "/components/avatar/"
      },
      {
        "label": "Tooltip",
        "href": "/components/tooltip/"
      },
      {
        "label": "Chip",
        "href": "/components/chip/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Table",
        "href": "/components/table/"
      },
      {
        "label": "Card",
        "href": "/components/card/"
      },
      {
        "label": "Line chart",
        "href": "/components/line-chart/"
      },
      {
        "label": "Sparkline",
        "href": "/components/sparkline/"
      },
      {
        "label": "Meter",
        "href": "/components/meter/"
      },
      {
        "label": "Side sheet",
        "href": "/components/side-sheet/"
      },
      {
        "label": "OTP field",
        "href": "/components/otp-field/"
      },
      {
        "label": "Checkbox",
        "href": "/components/checkbox/"
      },
      {
        "label": "Switch",
        "href": "/components/switch/"
      },
      {
        "label": "Color picker",
        "href": "/components/color-picker/"
      },
      {
        "label": "Button",
        "href": "/components/button/"
      },
      {
        "label": "Snackbar",
        "href": "/components/snackbar/"
      },
      {
        "label": "Metro pulse",
        "href": "/showcase/metro-monitor/"
      }
    ]
  },
  {
    "id": "showcase-music",
    "route": "/showcase/music/",
    "section": "examples",
    "title": "Music & Studio",
    "summary": "Explore a music library and studio timeline with shared playback controls.",
    "source": "apps/docs/src/content/docs/showcase/music.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "A music app for the fictional Cygnus — a listening half and an editing half sharing one shell, with a transport that survives every navigation, in the."
      }
    ],
    "links": [
      {
        "label": "/html/",
        "href": "/showcase/music/html/"
      },
      {
        "label": "/react/",
        "href": "/showcase/music/react/"
      },
      {
        "label": "/vue/",
        "href": "/showcase/music/vue/"
      },
      {
        "label": "/angular/",
        "href": "/showcase/music/angular/"
      },
      {
        "label": "/svelte/",
        "href": "/showcase/music/svelte/"
      }
    ]
  },
  {
    "id": "showcase-pharma",
    "route": "/showcase/pharma/",
    "section": "examples",
    "title": "Vela — Pharmaceutical Testing",
    "summary": "Review fictional compounds, lab samples, test runs, and analyst assignments.",
    "source": "apps/docs/src/content/docs/showcase/pharma.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "A pharmaceutical laboratory showcase with fictional compounds, samples, test runs, analyst assignment, review workflows, and demo login, signup, and M."
      }
    ],
    "links": [
      {
        "label": "Open Vela",
        "href": "/showcase/pharma/html/"
      },
      {
        "label": "App bar",
        "href": "/components/app-bar/"
      },
      {
        "label": "Navigation rail",
        "href": "/components/navigation-rail/"
      },
      {
        "label": "Navigation bar",
        "href": "/components/navigation-bar/"
      },
      {
        "label": "Icon button",
        "href": "/components/icon-button/"
      },
      {
        "label": "Table",
        "href": "/components/table/"
      },
      {
        "label": "Chip",
        "href": "/components/chip/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "Dialog",
        "href": "/components/dialog/"
      },
      {
        "label": "Side sheet",
        "href": "/components/side-sheet/"
      },
      {
        "label": "Button",
        "href": "/components/button/"
      },
      {
        "label": "Card",
        "href": "/components/card/"
      },
      {
        "label": "Area chart",
        "href": "/components/area-chart/"
      },
      {
        "label": "Meter",
        "href": "/components/meter/"
      },
      {
        "label": "Avatar",
        "href": "/components/avatar/"
      },
      {
        "label": "OTP field",
        "href": "/components/otp-field/"
      },
      {
        "label": "Color picker",
        "href": "/components/color-picker/"
      },
      {
        "label": "Switch",
        "href": "/components/switch/"
      },
      {
        "label": "Skeleton",
        "href": "/components/skeleton/"
      },
      {
        "label": "Progress indicator",
        "href": "/components/progress-indicator/"
      },
      {
        "label": "Snackbar",
        "href": "/components/snackbar/"
      }
    ]
  },
  {
    "id": "showcase-scada",
    "route": "/showcase/scada/",
    "section": "examples",
    "title": "Sentinel — SCADA Monitoring",
    "summary": "Monitor simulated plant telemetry, alarms, assets, and operating trends.",
    "source": "apps/docs/src/content/docs/showcase/scada.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "An industrial monitoring showcase for a fictional water-treatment plant, with telemetry, alarms, asset inspection, trends, Arabic, and AWC UI componen."
      }
    ],
    "links": [
      {
        "label": "Open Sentinel",
        "href": "/showcase/scada/html/"
      },
      {
        "label": "App bar",
        "href": "/components/app-bar/"
      },
      {
        "label": "Navigation rail",
        "href": "/components/navigation-rail/"
      },
      {
        "label": "Navigation bar",
        "href": "/components/navigation-bar/"
      },
      {
        "label": "Breadcrumbs",
        "href": "/components/breadcrumbs/"
      },
      {
        "label": "Table",
        "href": "/components/table/"
      },
      {
        "label": "List",
        "href": "/components/list/"
      },
      {
        "label": "Status dot",
        "href": "/components/status-dot/"
      },
      {
        "label": "Chip",
        "href": "/components/chip/"
      },
      {
        "label": "Side sheet",
        "href": "/components/side-sheet/"
      },
      {
        "label": "Dialog",
        "href": "/components/dialog/"
      },
      {
        "label": "Card",
        "href": "/components/card/"
      },
      {
        "label": "Line chart",
        "href": "/components/line-chart/"
      },
      {
        "label": "Sparkline",
        "href": "/components/sparkline/"
      },
      {
        "label": "Meter",
        "href": "/components/meter/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "OTP field",
        "href": "/components/otp-field/"
      },
      {
        "label": "Color picker",
        "href": "/components/color-picker/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Switch",
        "href": "/components/switch/"
      },
      {
        "label": "Skeleton",
        "href": "/components/skeleton/"
      },
      {
        "label": "Progress indicator",
        "href": "/components/progress-indicator/"
      },
      {
        "label": "Button",
        "href": "/components/button/"
      },
      {
        "label": "Snackbar",
        "href": "/components/snackbar/"
      },
      {
        "label": "Sentinel",
        "href": "/showcase/scada/"
      }
    ]
  },
  {
    "id": "showcase-smart-home",
    "route": "/showcase/smart-home/",
    "section": "examples",
    "title": "Maple House — Smart Home",
    "summary": "Explore room controls, scenes, climate, and energy data in a simulated home.",
    "source": "apps/docs/src/content/docs/showcase/smart-home.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "Explore Habitat's Maple House with simulated device controls, scenes, climate, energy, routines, Arabic, and appearance settings built from AWC UI com."
      }
    ],
    "links": [
      {
        "label": "Open Maple House",
        "href": "/showcase/smart-home/html/"
      },
      {
        "label": "Navigation rail",
        "href": "/components/navigation-rail/"
      },
      {
        "label": "Navigation bar",
        "href": "/components/navigation-bar/"
      },
      {
        "label": "App bar",
        "href": "/components/app-bar/"
      },
      {
        "label": "Avatar",
        "href": "/components/avatar/"
      },
      {
        "label": "Card",
        "href": "/components/card/"
      },
      {
        "label": "Switch",
        "href": "/components/switch/"
      },
      {
        "label": "Slider",
        "href": "/components/slider/"
      },
      {
        "label": "Chip",
        "href": "/components/chip/"
      },
      {
        "label": "Status dot",
        "href": "/components/status-dot/"
      },
      {
        "label": "List",
        "href": "/components/list/"
      },
      {
        "label": "Bar chart",
        "href": "/components/bar-chart/"
      },
      {
        "label": "Sparkline",
        "href": "/components/sparkline/"
      },
      {
        "label": "Meter",
        "href": "/components/meter/"
      },
      {
        "label": "Segmented buttons",
        "href": "/components/segmented-button/"
      },
      {
        "label": "Text field",
        "href": "/components/text-field/"
      },
      {
        "label": "Select",
        "href": "/components/select/"
      },
      {
        "label": "Time picker",
        "href": "/components/time-picker/"
      },
      {
        "label": "Color picker",
        "href": "/components/color-picker/"
      },
      {
        "label": "Dialog",
        "href": "/components/dialog/"
      },
      {
        "label": "Side sheet",
        "href": "/components/side-sheet/"
      },
      {
        "label": "Button",
        "href": "/components/button/"
      },
      {
        "label": "Icon button",
        "href": "/components/icon-button/"
      },
      {
        "label": "Skeleton",
        "href": "/components/skeleton/"
      },
      {
        "label": "Tooltip",
        "href": "/components/tooltip/"
      },
      {
        "label": "Snackbar",
        "href": "/components/snackbar/"
      },
      {
        "label": "Maple House",
        "href": "/showcase/smart-home/"
      }
    ]
  },
  {
    "id": "showcase-social",
    "route": "/showcase/social/",
    "section": "examples",
    "title": "Photos & People",
    "summary": "A social photo app for the fictional Lyra — a feed, an explore grid, a composer, notifications and profiles, in the framework of your choice.",
    "source": "apps/docs/src/content/docs/showcase/social.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "A social photo app for the fictional Lyra — a feed, an explore grid, a composer, notifications and profiles, in the framework of your choice."
      }
    ],
    "links": [
      {
        "label": "/html/",
        "href": "/showcase/social/html/"
      },
      {
        "label": "/react/",
        "href": "/showcase/social/react/"
      },
      {
        "label": "/vue/",
        "href": "/showcase/social/vue/"
      },
      {
        "label": "/angular/",
        "href": "/showcase/social/angular/"
      },
      {
        "label": "/svelte/",
        "href": "/showcase/social/svelte/"
      }
    ]
  },
  {
    "id": "showcase-wealth",
    "route": "/showcase/wealth/",
    "section": "examples",
    "title": "Wealth Management Console",
    "summary": "Review households, portfolios, rebalancing proposals, and order tickets.",
    "source": "apps/docs/src/content/docs/showcase/wealth.mdx",
    "steps": [
      {
        "title": "Overview",
        "body": "A private-bank advisory workbench for the fictional Kestrel Private Bank — from a book of households down to a single order ticket, in the framework o."
      }
    ],
    "links": [
      {
        "label": "/html/",
        "href": "/showcase/wealth/html/"
      },
      {
        "label": "/react/",
        "href": "/showcase/wealth/react/"
      },
      {
        "label": "/vue/",
        "href": "/showcase/wealth/vue/"
      },
      {
        "label": "/angular/",
        "href": "/showcase/wealth/angular/"
      },
      {
        "label": "/svelte/",
        "href": "/showcase/wealth/svelte/"
      }
    ]
  },
  {
    "id": "theming-custom-theme",
    "route": "/theming/custom-theme/",
    "section": "theme",
    "title": "Apply a brand theme",
    "summary": "Bring the palette from Theme studio into your app and keep it consistent across pages.",
    "source": "apps/docs/src/content/docs/theming/custom-theme.mdx",
    "steps": [
      {
        "title": "Set the palette",
        "body": "Choose a primary seed, optionally turn off Auto for secondary or tertiary, and select a contrast level."
      },
      {
        "title": "Copy the CSS export",
        "body": "Copy the generated CSS into `theme.css`. It contains role variables for light mode and a `[data-theme=\"dark\"]` override."
      },
      {
        "title": "Load and check the theme",
        "body": "Import tokens before your exported file. Apply `data-theme=\"dark\"` to verify the dark roles, then compare text and controls in both schemes.",
        "blocks": [
          {
            "filename": "app entry",
            "language": "ts",
            "code": "import '@awc-ui/core/css/tokens.css';\nimport './theme.css';"
          }
        ],
        "check": "The app loads the generated palette in both schemes and the dark attribute switches the preview."
      }
    ],
    "links": [
      {
        "label": "**Theme Generator**",
        "href": "/theme-generator/"
      },
      {
        "label": "dark mode",
        "href": "/theming/dark-mode/"
      },
      {
        "label": "Theming Overview",
        "href": "/theming/overview/"
      },
      {
        "label": "Design Tokens",
        "href": "/theming/tokens/"
      },
      {
        "label": "Customization",
        "href": "/theming/customization/"
      }
    ]
  },
  {
    "id": "theming-customization",
    "route": "/theming/customization/",
    "section": "theme",
    "title": "Component styles",
    "summary": "Choose a component-level variable, exposed shadow part, or slot to adjust one component.",
    "source": "apps/docs/src/content/docs/theming/customization.mdx",
    "steps": [
      {
        "title": "Override a single button",
        "body": "Set a documented custom property on the host. This button uses the supported container and label color properties.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<md-button class=\"archive\" variant=\"filled\">Archive</md-button>"
          },
          {
            "filename": "theme.css",
            "language": "css",
            "code": "md-button.archive {\n  --md-button-container-color: #005ac1;\n  --md-button-label-color: #fff;\n}"
          }
        ]
      },
      {
        "title": "Style an exposed part",
        "body": "Use `::part()` only for names published by that component. The button exposes its label part.",
        "blocks": [
          {
            "filename": "theme.css",
            "language": "css",
            "code": "md-button.archive::part(label) {\n  font-weight: 600;\n  letter-spacing: 0.02em;\n}"
          }
        ]
      },
      {
        "title": "Supply your own icon",
        "body": "Place your SVG in the `leading-icon` slot. Keep it decorative when the button text already describes the action.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<md-button class=\"archive\" variant=\"filled\">\n  <svg slot=\"leading-icon\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\"\n       fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" aria-hidden=\"true\">\n    <path d=\"M3 4h18v5H3zM5 9v11h14V9M9 13h6\" />\n  </svg>\n  Archive\n</md-button>"
          }
        ],
        "check": "The Archive button has a blue background and an archive icon. Other buttons still use the app theme."
      }
    ],
    "links": []
  },
  {
    "id": "theming-dark-mode",
    "route": "/theming/dark-mode/",
    "section": "theme",
    "title": "Dark mode",
    "summary": "Apply the dark scheme to a page or region and keep the selected mode in sync with system preference.",
    "source": "apps/docs/src/content/docs/theming/dark-mode.mdx",
    "steps": [
      {
        "title": "Scope the dark scheme",
        "body": "Set the attribute on the document for a full-page scheme, or on a container to affect only its descendants.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<main data-theme=\"dark\">\n  <md-button variant=\"filled\">Dark action</md-button>\n</main>"
          }
        ]
      },
      {
        "title": "Follow the system preference",
        "body": "Set the initial mode from the system setting and listen for changes. Remove the dark attribute when the system switches back to light.",
        "blocks": [
          {
            "filename": "theme.js",
            "language": "js",
            "code": "const preference = window.matchMedia('(prefers-color-scheme: dark)');\nfunction syncMode() {\n  const root = document.documentElement;\n  if (preference.matches) root.dataset.theme = 'dark';\n  else root.removeAttribute('data-theme');\n}\nsyncMode();\npreference.addEventListener('change', syncMode);"
          }
        ],
        "check": "Toggle `data-theme=\"dark\"` on the same ancestor and check surface, text, and controls together. Put app-specific dark overrides under `[data-theme=\"dark\"]`."
      }
    ],
    "links": []
  },
  {
    "id": "theming-overview",
    "route": "/theming/overview/",
    "section": "theme",
    "title": "Theme overview",
    "summary": "Adjust the palette and contrast to see how AWC components look in light and dark modes.",
    "source": "apps/docs/src/content/docs/theming/overview.mdx",
    "steps": [
      {
        "title": "Set app-wide color roles",
        "body": "Define role variables globally to recolor components consistently. Keep foreground roles paired with their matching container or surface.",
        "blocks": [
          {
            "filename": "theme.css",
            "language": "css",
            "code": ":root {\n  --md-sys-color-primary: #005AC1;\n  --md-sys-color-on-primary: #FFFFFF;\n  --md-sys-color-primary-container: #D8E2FF;\n  --md-sys-color-on-primary-container: #001A41;\n}"
          }
        ]
      },
      {
        "title": "Adjust one component",
        "body": "Use the tertiary color pair for this button. Other filled buttons keep the app’s primary color.",
        "blocks": [
          {
            "filename": "index.html",
            "language": "html",
            "code": "<md-button variant=\"filled\" style=\"\n  --md-button-container-color: var(--md-sys-color-tertiary);\n  --md-button-label-color: var(--md-sys-color-on-tertiary);\n\">Save</md-button>"
          }
        ]
      }
    ],
    "links": [
      {
        "label": "Design Tokens",
        "href": "/theming/tokens/"
      },
      {
        "label": "Dark Mode",
        "href": "/theming/dark-mode/"
      },
      {
        "label": "Customization",
        "href": "/theming/customization/"
      }
    ]
  },
  {
    "id": "theming-tokens",
    "route": "/theming/tokens/",
    "section": "theme",
    "title": "Design tokens",
    "summary": "Load the token stylesheet once, then override named roles in your global stylesheet.",
    "source": "apps/docs/src/content/docs/theming/tokens.mdx",
    "steps": [
      {
        "title": "Load the token stylesheet",
        "body": "Add the package stylesheet to the app entry before your own theme rules.",
        "blocks": [
          {
            "filename": "app entry",
            "language": "ts",
            "code": "import '@awc-ui/core/css/tokens.css';\nimport './theme.css';"
          }
        ]
      },
      {
        "title": "Override selected roles",
        "body": "Use semantic role names so components share the change. Pair foreground and background roles and check contrast after edits.",
        "blocks": [
          {
            "filename": "theme.css",
            "language": "css",
            "code": ":root {\n  --md-sys-color-primary: #005AC1;\n  --md-sys-color-on-primary: #FFFFFF;\n  --md-sys-shape-corner-medium: 12px;\n}"
          }
        ],
        "check": "Inspect a filled button and a surface component after loading the stylesheet. Confirm color, shape, and readable labels."
      }
    ],
    "links": []
  },
  {
    "id": "theming-typography",
    "route": "/theming/typography/",
    "section": "theme",
    "title": "Typography",
    "summary": "Apply a typescale role to app text and override shared typography tokens for components.",
    "source": "apps/docs/src/content/docs/theming/typography.mdx",
    "steps": [
      {
        "title": "Apply a typescale role",
        "body": "Use the role shorthand for font family, size, weight, and line height. Add tracking separately when needed.",
        "blocks": [
          {
            "filename": "theme.css",
            "language": "css",
            "code": "h2 {\n  font: var(--md-sys-typescale-headline-small-font);\n  letter-spacing: var(--md-sys-typescale-headline-small-letter-spacing);\n}"
          }
        ]
      },
      {
        "title": "Override shared type tokens",
        "body": "Set only the properties you need at `:root`. Components using these roles inherit the new values.",
        "blocks": [
          {
            "filename": "theme.css",
            "language": "css",
            "code": ":root {\n  --md-sys-typescale-body-large-font-family: \"Inter\", system-ui, sans-serif;\n  --md-sys-typescale-title-large-font-size: 24px;\n  --md-sys-typescale-title-large-line-height: 32px;\n}"
          }
        ],
        "check": "Review headings, body copy, and controls at narrow and wide layouts. Confirm the chosen font is loaded and labels do not clip."
      }
    ],
    "links": [
      {
        "label": "Density",
        "href": "/behaviour/density/"
      }
    ]
  },
  {
    "id": "theme-generator",
    "route": "/theme-generator/",
    "section": "theme",
    "title": "Theme generator",
    "summary": "Set palette seeds and contrast in Theme studio, then copy CSS or JavaScript for your app.",
    "source": "apps/docs/src/pages/theme-generator/index.astro",
    "steps": [
      {
        "title": "Choose the palette",
        "body": "Set the primary seed, keep secondary and tertiary on Auto or choose them separately, then select Standard, Medium, or High contrast."
      },
      {
        "title": "Review role colors",
        "body": "Switch between Light and Dark in the preview above. Check the contrast of labels and icons against each surface. Select a swatch to copy its CSS variable."
      },
      {
        "title": "Copy and apply an export",
        "body": "Copy the CSS or JavaScript for your palette. For CSS, load `@awc-ui/core/css/tokens.css` before `theme.css`. Recheck contrast after manual edits.",
        "blocks": [
          {
            "filename": "app entry",
            "language": "ts",
            "code": "import '@awc-ui/core/css/tokens.css';\nimport './theme.css';"
          }
        ],
        "check": "The copied export matches the selected palette and changing `data-theme=\"dark\"` applies its dark roles."
      }
    ],
    "links": [
      {
        "label": "Open theme generator",
        "href": "/theme-generator/"
      }
    ]
  }
];

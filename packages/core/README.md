# @awc-ui/core

[![npm version](https://img.shields.io/npm/v/%40awc-ui%2Fcore?style=flat-square&label=npm)](https://www.npmjs.com/package/@awc-ui/core)
[![npm downloads](https://img.shields.io/npm/dm/%40awc-ui%2Fcore?style=flat-square&label=downloads)](https://www.npmjs.com/package/@awc-ui/core)
[![Material Design 3](https://img.shields.io/badge/Material%20Design-3-6750A4?style=flat-square&logo=material-design&logoColor=white)](https://m3.material.io/)
[![Web Components](https://img.shields.io/badge/Web%20Components-standard-29ABE2?style=flat-square&logo=webcomponents.org&logoColor=white)](https://awc-ui.dev/frameworks/web-components/)
[![StencilJS](https://img.shields.io/badge/StencilJS-4-16161D?style=flat-square&logo=stencil&logoColor=white)](https://stenciljs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-typed-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![WCAG](https://img.shields.io/badge/accessibility-WCAG%20AA-0B7A53?style=flat-square)](https://awc-ui.dev/guides/accessibility/)
[![Zero dependencies](https://img.shields.io/badge/runtime%20dependencies-0-2E7D32?style=flat-square)](https://www.npmjs.com/package/@awc-ui/core?activeTab=dependencies)

[![React components](https://img.shields.io/badge/React-components-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://awc-ui.dev/frameworks/react/)
[![Angular components](https://img.shields.io/badge/Angular-components-DD0031?style=flat-square&logo=angular&logoColor=white)](https://awc-ui.dev/frameworks/angular/)
[![Vue components](https://img.shields.io/badge/Vue-components-35495E?style=flat-square&logo=vuedotjs&logoColor=4FC08D)](https://awc-ui.dev/frameworks/vue/)
[![Svelte components](https://img.shields.io/badge/Svelte-components-FF3E00?style=flat-square&logo=svelte&logoColor=white)](https://awc-ui.dev/frameworks/svelte/)
[![SSR](https://img.shields.io/badge/SSR-Declarative%20Shadow%20DOM-5C6BC0?style=flat-square)](https://awc-ui.dev/frameworks/ssr/)
[![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)](./LICENSE)

**Material Design 3 Web Components, built with [Stencil](https://stenciljs.com/).**
56 components that ship as standard custom elements, so they work in React,
Angular, Vue, Svelte, or plain HTML, with SSR for Next.js, Nuxt, SvelteKit,
Astro, and Angular.

## Web Component tags and framework imports

The 56 components and their nested elements use 84 `awc-*` tags. For example,
use `<awc-button>` in markup, `document.querySelector('awc-button')` in scripts,
and `@awc-ui/core/components/awc-button` for direct imports. Update them in
the same deployment. Core 2.0 registers no legacy aliases.

Starting with 2.1, import `AwcButton` from `@awc-ui/react`, `@awc-ui/react/server`,
`@awc-ui/angular` or `@awc-ui/vue`. React and Vue use `<AwcButton>`. Angular
templates and Svelte use `<awc-button>`. Event names such as `mdChange` and
CSS tokens such as `--md-sys-color-primary` stay the same.

The [migration guide](https://awc-ui.dev/guides/migrating-to-awc-prefix/) lists every tag and shows how to update imports.

## For AI assistants

This package ships its own documentation. To point your project's assistants at
it — Claude Code, Cursor, Copilot, Codex — run once, after installing:

```bash
npx awc-ui ai-setup
```

That writes a small block into the files those tools already read (`AGENTS.md`,
`CLAUDE.md`, `.cursor/rules/`, `.github/copilot-instructions.md`), leaving your
own instructions in them untouched. Nothing is fetched from the network.

The documentation itself:

| File                             | What it gives you                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| [`main-llm.md`](./main-llm.md)   | **Start here.** Interview, decision matrix, token reference, page recipes, ship checklist |
| `src/components/<tag>/readme.md` | Full manual for one component — API, accessibility contract, anti-patterns                |

Each component's manual has a **When NOT to use** and an **Anti-patterns**
section. Read them: they describe the mistakes assistants actually make with
this library.

## Install

```bash
npm install @awc-ui/core
```

## Start a project or check setup

```bash
npx --package @awc-ui/core awc-ui init my-app --framework next --dry-run
npx --package @awc-ui/core awc-ui init my-app --framework next
```

Bundled starters: `html`, `next`, `nuxt`, `sveltekit`, and `astro`. The command
copies files into an empty directory and prints the install/run commands. It does
not overwrite an existing project or install dependencies. Remove `--dry-run` to
create the files. React, Angular, Vue and Svelte integration guides cover adding
AWC UI to existing applications.

From an existing project:

```bash
npx awc-ui doctor
npx awc-ui doctor --json
```

The doctor checks local package resolution, coordinated package versions and
source-level setup signals. It reports checks that still require a browser,
such as SSR adoption. `--framework` overrides automatic framework detection.

## Use

One import registers every element **and** loads the design tokens:

```js
import "@awc-ui/core/define";
```

```html
<awc-button variant="filled" icon="add">Add item</awc-button>
```

`define` imports `tokens.css`, so it is a **bundler-only** entry. Two cases need
something else:

| Situation                            | Entry                                                                                                                       |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Bundler (Vite, webpack, Next, Nuxt…) | `import '@awc-ui/core/define'`                                                                                              |
| CDN / no bundler                     | load the loader, plus `<link rel="stylesheet" href="…/@awc-ui/tokens/src/tokens.css">`                                      |
| Server-side rendering                | `@awc-ui/core/hydrate` — reference apps for Next.js, Nuxt, SvelteKit, Astro, and Angular SSR live under `apps/` in the repo |

### Smallest bundles: per-component imports

`define` registers the elements for all 56 components, including their nested
sub-components. Apps that want to ship only what they use import per component
instead (the tokens then need one explicit CSS import):

```js
import "@awc-ui/core/css/tokens.css";
import { defineCustomElement } from "@awc-ui/core/components/awc-button";
defineCustomElement();
```

Client-only apps (no SSR) can go one step further: every `components/*` module
also exists under `components-csr/*` — the same element with the
Declarative-Shadow-DOM hydration support compiled out (≈3 kB gz smaller
runtime). Import from there directly, or alias
`@awc-ui/core/dist/components` → `@awc-ui/core/dist/components-csr` in the
bundler to switch a whole app (framework wrappers included) in one line.

Choose one runtime family for each application. Keep `components/*` when
hydrating server-rendered or prerendered HTML; the client-only family cannot
adopt Declarative Shadow DOM.

### Initial rendering and layout

Controls render their initial checked, selected, open, or populated state
without replaying interaction animations during registration or hydration.
The first real action and later updates retain their feedback. Intentional
loading activity still runs, subject to reduced-motion and static options.

For client-rendered applications, the optional stylesheet below reserves
minimum space for layout controls while their implementation loads:

```js
import "@awc-ui/core/css/pre-upgrade.css";
```

Load it with `tokens.css` before the page paints. Its `.hydrated`-gated size
floors do not measure application content or guarantee zero layout shift.
See the [installation guide](https://awc-ui.dev/getting-started/installation/)
for import choices, font geometry, and the scope of startup benchmarks.

For SSR, build the server renderer and client assets from the same Core
version, regenerate prerendered HTML after upgrading, and preserve hydration
metadata. Core keeps nested component classes separate from their parent's
classes, preserving field labels, padding, and fills through adoption.
Frameworks that rewrite host classes also need the integration described in
the [SSR guide](https://awc-ui.dev/frameworks/ssr/).

### Applying a framework snapshot

Integrations can batch initial property writes in one synchronous callback.
Core pauses interaction motion on the host and its composed descendants, then
resumes it after the render and paint fence or on the next genuine input.
Existing input stays in place except for writes made by the callback.

```js
import {
  applyWithoutInteractionMotion,
  restoreInteractionMarkers,
} from "@awc-ui/core/interaction-motion";

const applied = applyWithoutInteractionMotion(field, () => {
  field.label = snapshot.label;
  field.value = snapshot.value;
});

// After a DOM patch to the same live field:
const restored = restoreInteractionMarkers(field);
```

Both calls return `false` when the host is disconnected, lacks compatible Core
support, or is still loading. A `false` snapshot result leaves the callback
unrun so the integration can keep its writes buffered and retry at Core
readiness. Marker repair restores visibility and reflects Core's current motion
state while preserving the host, its input, and its paint schedule.

### Browser-only text field readout

Load `@awc-ui/core/css/pre-upgrade.css` as a same-origin external
stylesheet alongside the token stylesheet. Use this presentation when an
integration renders a single-line text field before Core and its event capture
are ready.

```html
<awc-text-field data-awc-browser-pending>
  <div slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-text-field" aria-busy="true">
    <span data-awc-placeholder-label>Name</span>
    <span data-awc-placeholder-value>Ada Lovelace</span>
  </div>
</awc-text-field>
```

Render the label and value as encoded text or text nodes. Omit a secret value
from both the text and the host markup. Keep the readout inside the live host.
It has no form control, focus target, or draft input and reserves the width
of its layout slot and the height of the single-line field. Core keeps the
live editor hidden while `data-awc-browser-pending` is present.

The readout defaults to the filled layout and inherits ambient density. Set
`data-awc-placeholder-variant="outlined"` or
`data-awc-placeholder-density="-1"` through `"-4"` to mirror the field's
variant or explicit density. Use an empty value span for an empty field.
Set `data-awc-placeholder-floating` when the empty field uses a floating
label. If the field shows or reserves supporting space, include a
`data-awc-placeholder-support` span with a text span and, optionally, a
counter span as its children.

Keep the readout present through Core hydration, the first accepted
snapshot, and the integration's capture readiness. Apply the first snapshot
with `applyWithoutInteractionMotion`. Once the snapshot has rendered and
capture is eligible, remove the readout and the host's
`data-awc-browser-pending` attribute in the same synchronous update.
For a new interactive mount, put the readout in the marked host before
inserting the host into the document.
The same host becomes interactive after the handoff.

## Framework wrappers

The elements work untouched anywhere, but typed wrappers give you props, events
and JSX types:

| Framework | Package                                                            |
| --------- | ------------------------------------------------------------------ |
| React     | [`@awc-ui/react`](https://www.npmjs.com/package/@awc-ui/react)     |
| Angular   | [`@awc-ui/angular`](https://www.npmjs.com/package/@awc-ui/angular) |
| Vue       | [`@awc-ui/vue`](https://www.npmjs.com/package/@awc-ui/vue)         |
| Svelte    | [`@awc-ui/svelte`](https://www.npmjs.com/package/@awc-ui/svelte)   |

## What's in the box

- **56 components** across actions, selection, text inputs, navigation,
  containment, communication and data display.
- **Design tokens** — 200+ `--md-sys-*` custom properties, light and dark, plus
  per-component hooks and `::part()` for anything the props don't cover.
- **Accessibility** — WAI-ARIA roles, keyboard support and focus management,
  verified with axe in CI. See <https://awc-ui.dev/guides/accessibility/>.
- **Form participation** — inputs are form-associated via `ElementInternals`, so
  they land in `FormData` and take part in constraint validation.
- **RTL** — logical properties throughout; directional icons mirror.
- **Density** — a global `data-density` signal, or a per-component `density`
  prop, from 0 down to -4.

## Documentation

- **Docs and live demos** — <https://awc-ui.dev>
- **Component reference** — every component ships a `readme.md` next to its
  source with API, do/don't, patterns and anti-patterns.

## License

[MIT](./LICENSE) © AWC UI

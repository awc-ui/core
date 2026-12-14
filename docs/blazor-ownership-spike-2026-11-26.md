# Blazor element ownership spike (Story 1.3)

Date: 2026-11-26. Scope: FR-57, FR-11, AD-4, NFR-3.

Status: evidence for review. The AD-4 architecture update and the PRD change proposals are made afterwards through `bmad-architecture` and `bmad-correct-course`, not by this report.

Evidence: one complete harness run, `apps/test-blazor/test-results/ownership-spike.json` (git-ignored), generated at 2026-11-26T17:26:44.560Z. Chromium 151.0.7922.34, .NET 10.0.15, Core 1.1.0, darwin-arm64; spike sources SHA-256 `6a06e1ad484d1d71ab6132c6f4125ba584f8e79deb924a1cb444fa20792adbf2`. Every table under [Results](#results) is generated from that JSON by `apps/test-blazor/scripts/verify-ownership-spike.mjs` (`--tables` regenerates them). Every count in the text below comes from those tables.

Core finds dependent elements only as direct children:

- `awc-select` reads its direct `awc-select-option` children (`packages/core/src/utils/select-options.ts:131-133`).
- `awc-tabs` reads the tabs assigned to its default slot (`packages/core/src/components/awc-tabs/tablist-selection.ts:2-13`).
- `awc-text-field` takes `leading-icon` from a direct child that carries `slot` (`packages/core/src/components/awc-text-field/awc-text-field.tsx:288-294,610-630`).

The spike measured which AD-4 ownership mode keeps that true, preserves node identity across activation, follows Razor updates, and meets NFR-3, so the public API does not freeze on a guess.

## Answer in brief

- **Neither mode meets every FR-57 consequence.** Each mode fails a different one. The pattern is the same in all four render modes and both startup orders.
- **Shell-hosted passes identity and first display.** It keeps the prerendered host, its shadow root, and every prerendered child through activation, in all 40 Shell-hosted runs. The children stay direct children that Core reads, and first display passes in all 40, including when Core arrives 3 s after Blazor. Add, Relabel, Remove selected, and Remove first are followed in all 32 Shell-hosted collection runs.
- **Shell-hosted cannot reorder.** Insert first fails with unchanged children (0/16) and passes when the children re-render on every parent render (16/16). **Reverse fails with both techniques (0/32):** every snapshot .NET sent after Reverse kept the previous order. The reorder gap therefore belongs to lifecycle-based registration itself; making the children re-render does not close it.
- **Razor-hosted follows every operation but loses its nodes.** It follows every operation, including Reverse and Relabel, in all 24 runs; Relabel reaches the element as a script property write. **Blazor replaces every prerendered node at activation** (0/24 keep the host). The prerender is light DOM only, and Core's stylesheet hides `awc-*:not(.hydrated)`. So when Blazor attaches before Core, the control is **hidden from first paint until Core upgrades it**, about 3 s, in all 12 Core-delayed runs. With Core first there is **no activation flash**: 0 toggles and CLS 0 in all 12 runs.
- **Selection splits by kind, not by mode.** `awc-select` agrees with .NET in every run. After Remove first, `awc-tabs` keeps its active tab element while .NET keeps its index, in all 24 tab runs and every mode. The spike has no binding, so this is a binding question rather than an ownership one.
- **Recommendation: all three kinds Shell-hosted**, with registration-only children whose parameters always change and with parameter-only slot content. This is AD-4's existing fallback rule, and the Core-delayed evidence triggers it for every Razor-hosted kind. Reordering needs an ordered data parameter or a proven ordering signal. FR-11's `RenderFragment` slots need a PRD change for Shell-hosted kinds. See [Unmet consequences](#unmet-fr-57-and-fr-11-consequences).

## Method

### Prototypes

The prototypes live only in `apps/test-blazor/client/Spike/Ownership/`. They use React's component names and are told apart by namespace:

| Kind | Shell-hosted, unchanged children (`…Spike.Ownership.Shell`) | Shell-hosted, re-rendering children (`…Spike.Ownership.ShellRerender`) | Razor-hosted (`…Spike.Ownership.Razor`) |
|---|---|---|---|
| `MdSelect` + `MdSelectOption` | Razor renders exactly `<awc-spike-shell>`. `MdSelectOption` is registration-only: it renders no DOM and registers `{key, value, label}` with its parent. The script materializes keyed `awc-select-option` children of the Core host. | As Shell-hosted, but each `MdSelectOption` also takes an always-changed `ChildContent`, so it re-renders on every parent render. | Razor renders `<awc-select>` and its `<awc-select-option>` children, each with a frozen attribute set. |
| `MdTextField` `leading-icon` | `LeadingIcon="search"` is a string parameter. The script materializes `<span slot="leading-icon">` as a direct child of the host. | — | `LeadingIcon` is a `RenderFragment`, Razor-rendered inside a `<span slot="leading-icon">` that is a direct child of the host. |
| `MdTabs` + `MdTab` | `MdTab` is registration-only (`label`). The script materializes keyed `awc-tab` children. | As Shell-hosted, with an always-changed `ChildContent` on `MdTab`. | Razor renders `<awc-tabs>` and `<awc-tab>` children. |

- **Shell-hosted**
  - The Shell carries `data-awc-id`, `data-awc-kind`, and `data-awc-mode="shell"`, and has no Razor child frames in interactive render. Registration-only children render next to the Shell, never inside it.
  - Child keys are ordinals per parent instance. This works only if prerendering and the first interactive render register the same initial children, with the same data, in the same order. The spike's initial lists are constants, so the precondition holds here.
  - Registration follows QuickGrid's collect-during-render idiom: a render pass that sees every registered child may reorder them (`client/Spike/Ownership/Shell/ShellHostedBase.cs`, `EndPass`). A child changes its data through `ChildChanged`.
  - In the re-rendering variant, the `ChildContent` parameter always compares as changed, so the child re-renders on every parent render. React's `MdSelectOption` and `MdTab` take children, so the parameter belongs to the parity surface. The child renders no DOM, so its content is never shown.
  - Prerendering sends the parent's and its children's data to a lab-only Node route, `POST /spike/ownership/render` in `apps/test-blazor/scripts/ssr-service.mjs`. That route builds the markup from structured data, escapes every value (`apps/test-blazor/tests/ssr-spike.test.mjs`), and renders it through `@awc-ui/core/hydrate`. The result is the whole subtree: the host with its declarative shadow root, plus the light-DOM children with their own.
- **Razor-hosted**
  - Each Core element's frozen attribute set is the identity attributes plus its first-render values (`id`, `label`, `value`, `active-tab-index`). It is emitted unchanged on every render.
  - A later parameter change, such as Relabel, reaches the element only as a property write by the script (AD-5).
  - Parents persist their `data-awc-id`, so the handoff can pair the prerendered element with its replacement. Children use a per-instance id.
  - Prerendering emits light DOM only (AD-12 `Placeholder`).
- **Spike script** (`apps/test-blazor/server/wwwroot/awc/spike/ownership.mjs`). `bootstrap.mjs` loads it before `Blazor.start()`, and a load failure is logged without stopping the lab.
  - **Shell-hosted:**
    - It retains the prerendered host and moves it into Blazor's new Shell. This copies the bridge's adopt pattern, but without `replaceChildren()` and without the bridge's focus and selection restore.
    - It reconciles keyed children and slots from each .NET snapshot, writing a value only when it changed since the last applied snapshot (AD-24).
  - **Razor-hosted:**
    - A document `MutationObserver` pairs each removed prerendered element with its replacement by `data-awc-id` and hands over Core state (`value`, `activeTabIndex`).
    - `connectRazor` and `updateRazor` then write changed snapshot properties.
  - It moves or replaces no Blazor-owned node.
- **Pages.** `/spike/ownership/{server,wasm,auto}`, prerendering on. `?prototype=<id>` renders one prototype alone.
  - Each collection has Add (append), Relabel selected, Remove selected, Remove first, Insert first, and Reverse; the text field has an icon toggle.
  - .NET's selection is a fixed parameter (`Value="green"`, `ActiveTabIndex="1"`), because this spike has no binding. The model and the selection are printed in `[data-testid="<id>-model"]` and `[data-testid="<id>-selection"]`.

### Matrix

8 prototypes × 4 render modes × 2 startup orders = 64 runs. Each run uses a fresh Chromium context and shows one prototype alone on its page. Every measured page has a pass-through Playwright route, which disables the HTTP cache, so caching is the same for every run.

- **Render modes:**
  - Server.
  - WebAssembly.
  - Auto on a cold visit. The WebAssembly runtime (`.wasm`, `dotnet*.js`) is slowed by 2 s so Auto picks Server, as `apps/test-blazor/scripts/verify-browser.mjs` does. This throttle shapes Auto-cold timings.
  - Auto after `/spike/ownership/wasm` became interactive in the same context (Auto warm).

  The harness records the runtime and the .NET version each run used.
- **Startup orders:**
  - **Core delayed:** every Core *component implementation* (`/awc/esm/*.entry.js`) is held for 3 s from the first request. The Core loader and `defineCustomElements` run normally, so every `awc-*` tag is already defined, as a lazy proxy, when Blazor attaches. `bootstrap.mjs` waits only for `awc-blazor-host > awc-*`, and the spike pages have none, so Blazor starts first.
  - **Core first:** `?blazorDelay=3000` delays `Blazor.start()` by 3 s.

  The harness records the order actually observed.
- **Chromium only.** Cross-engine runs belong to Story 1.4's matrix.

### Measurements

The probe is installed with `addInitScript`, so its observers start before any page script runs.

- **Direct children:** measured after *Blazor-attached* and Core-upgraded. For every `awc-select-option`, `awc-tab`, or `[slot="leading-icon"]` in the prototype, the probe checks whether `parentElement` is the Core host. It also checks Core's own state, read through Stencil's host reference:
  - `awc-select`: the `optionsData` value/label pairs, cross-checked against the rendered menu rows and the trigger label.
  - `awc-tabs`: `tabCount` and `tabs`, and whether those tab elements are the current children.
  - `awc-text-field`: `hasSlottedLeading`, slot assignment, and whether the icon wrapper is displayed.
- **Identity:** the host, its shadow root, and each child by key are captured when parsing ends (`readyState` `interactive`), before any page script. They are compared after activation. *Adopted* means every prerendered child is the same node and present once.
- **Dynamic children:** after each operation the harness waits for the .NET model to change. It then waits, frame by frame and for at most 5 s, for the DOM entries and Core's list to equal the model, and reads them two frames later. Console errors are attributed to the operation that produced them.
- **Selection:** .NET's selection is compared with Core's after *Blazor-attached* and after every operation. For `awc-select` that is the value and the displayed label; for `awc-tabs`, the active index and label. It is reported apart from child order.
- **First display** (first paint to first interaction):
  - **CLS:** the sum of `layout-shift` entries without recent input.
  - **Visibility toggle:** one per sampled `requestAnimationFrame` where a host or child that was visible becomes invisible (`display`, `visibility`, `opacity`, or a zero rect), or becomes visible again after its first visible frame. *Hidden frames* counts the frames from first paint until the host was first visible. `awc-select-option` is a data carrier that Core keeps `display: none`, so select children are excluded from visibility.
  - **Animations:** `animationstart` and `transitionrun` in the document and in every shadow root, plus per-frame `getAnimations()`. Each is classified with Core's own `test:motion` allowlist (`packages/core/scripts/initial-motion.test.mjs:306-315`).
  - **Observation window:** after readiness the harness observes 30 more frames before the first interaction. There are no fixed delays.
- **Provenance:** each result records the .NET runtime of every run and a SHA-256 of the spike sources.
- **Infrastructure:** the harness exits non-zero only on infrastructure or usage failure (`apps/test-blazor/README.md`). A failed check is recorded, never thrown.

## Results

<!-- Generated by scripts/verify-ownership-spike.mjs from ownership-spike.json (2026-11-26T17:26:44.560Z, spike sources sha256 6a06e1ad484d1d71ab6132c6f4125ba584f8e79deb924a1cb444fa20792adbf2). -->

### Summary per prototype

Selection compares .NET's selection (a fixed parameter in this spike, never bound) with Core's after Blazor-attached and after every operation; it is reported apart from child order.

| Prototype | Mode | Runs | Direct children | Identity | Dynamic children | Selection agrees | First display (NFR-3) | Console clean |
|---|---|---|---|---|---|---|---|---|
| MdSelect + MdSelectOption | Shell-hosted, unchanged children | 8 | 8/8 | 8/8 | 0/8 | 8/8 | 8/8 | 8/8 |
| MdSelect + MdSelectOption | Shell-hosted, re-rendering children | 8 | 8/8 | 8/8 | 0/8 | 8/8 | 8/8 | 8/8 |
| MdSelect + MdSelectOption | Razor-hosted | 8 | 8/8 | 0/8 | 8/8 | 8/8 | 4/8 | 8/8 |
| MdTextField leading-icon | Shell-hosted | 8 | 8/8 | 8/8 | 8/8 | n/a | 8/8 | 8/8 |
| MdTextField leading-icon | Razor-hosted | 8 | 8/8 | 0/8 | 8/8 | n/a | 4/8 | 8/8 |
| MdTabs + MdTab | Shell-hosted, unchanged children | 8 | 8/8 | 8/8 | 0/8 | 0/8 | 8/8 | 8/8 |
| MdTabs + MdTab | Shell-hosted, re-rendering children | 8 | 8/8 | 8/8 | 0/8 | 0/8 | 8/8 | 8/8 |
| MdTabs + MdTab | Razor-hosted | 8 | 8/8 | 0/8 | 8/8 | 0/8 | 4/8 | 8/8 |

### Dynamic children per operation

Runs in which the DOM and Core both followed the .NET model after the operation.

| Prototype | Mode | add | relabel | remove-selected | remove-first | insert-first | reorder | icon-off | icon-on |
|---|---|---|---|---|---|---|---|---|---|
| MdSelect + MdSelectOption | Shell-hosted, unchanged children | 8/8 | 8/8 | 8/8 | 8/8 | 0/8 | 0/8 | — | — |
| MdSelect + MdSelectOption | Shell-hosted, re-rendering children | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 | 0/8 | — | — |
| MdSelect + MdSelectOption | Razor-hosted | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 | — | — |
| MdTextField leading-icon | Shell-hosted | — | — | — | — | — | — | 8/8 | 8/8 |
| MdTextField leading-icon | Razor-hosted | — | — | — | — | — | — | 8/8 | 8/8 |
| MdTabs + MdTab | Shell-hosted, unchanged children | 8/8 | 8/8 | 8/8 | 8/8 | 0/8 | 0/8 | — | — |
| MdTabs + MdTab | Shell-hosted, re-rendering children | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 | 0/8 | — | — |
| MdTabs + MdTab | Razor-hosted | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 | — | — |

### Every run

Dynamic cells read "DOM follows / Core follows" the .NET model after each operation. Hidden frames are sampled frames from first paint until the element was first visible.

| Run | Runtime | Observed order | Direct | Host | Children adopted | Duplicated | Dynamic (DOM / Core) | Selection disagreements (.NET · Core) | CLS | Toggles | Host hidden frames | Host empty frames | Animations | Console errors |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `select-shell/server/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+1 allowed) | 0 |
| `select-shell-rerender/server/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+1 allowed) | 0 |
| `select-razor/server/core-delayed` | Server | blazor-attached-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | none | 0 | 0 | 360 | 0 | 0 (+1 allowed) | 0 |
| `text-shell/server/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+1 allowed) | 0 |
| `text-razor/server/core-delayed` | Server | blazor-attached-first | pass | new, no prerendered shadow | no | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 358 | 0 | 0 (+1 allowed) | 0 |
| `tabs-shell/server/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three"; insert-first: 1 "Three" · 0 "Three"; reorder: 1 "Three" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-shell-rerender/server/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-razor/server/core-delayed` | Server | blazor-attached-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 359 | 0 | 0 (+0 allowed) | 0 |
| `select-shell/server/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-shell-rerender/server/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-razor/server/core-first` | Server | core-upgraded-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-shell/server/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-razor/server/core-first` | Server | core-upgraded-first | pass | new, no prerendered shadow | no | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `tabs-shell/server/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three"; insert-first: 1 "Three" · 0 "Three"; reorder: 1 "Three" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-shell-rerender/server/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-razor/server/core-first` | Server | core-upgraded-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `select-shell/wasm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-shell-rerender/wasm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-razor/wasm/core-delayed` | WebAssembly | blazor-attached-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | none | 0 | 0 | 326 | 0 | 0 (+1 allowed) | 0 |
| `text-shell/wasm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-razor/wasm/core-delayed` | WebAssembly | blazor-attached-first | pass | new, no prerendered shadow | no | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 323 | 0 | 0 (+1 allowed) | 0 |
| `tabs-shell/wasm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three"; insert-first: 1 "Three" · 0 "Three"; reorder: 1 "Three" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-shell-rerender/wasm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-razor/wasm/core-delayed` | WebAssembly | blazor-attached-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 322 | 0 | 0 (+0 allowed) | 0 |
| `select-shell/wasm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-shell-rerender/wasm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-razor/wasm/core-first` | WebAssembly | core-upgraded-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-shell/wasm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-razor/wasm/core-first` | WebAssembly | core-upgraded-first | pass | new, no prerendered shadow | no | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `tabs-shell/wasm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three"; insert-first: 1 "Three" · 0 "Three"; reorder: 1 "Three" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-shell-rerender/wasm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-razor/wasm/core-first` | WebAssembly | core-upgraded-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `select-shell/auto-cold/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-shell-rerender/auto-cold/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-razor/auto-cold/core-delayed` | Server | blazor-attached-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | none | 0 | 0 | 360 | 0 | 0 (+1 allowed) | 0 |
| `text-shell/auto-cold/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-razor/auto-cold/core-delayed` | Server | blazor-attached-first | pass | new, no prerendered shadow | no | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 357 | 0 | 0 (+1 allowed) | 0 |
| `tabs-shell/auto-cold/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three"; insert-first: 1 "Three" · 0 "Three"; reorder: 1 "Three" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-shell-rerender/auto-cold/core-delayed` | Server | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-razor/auto-cold/core-delayed` | Server | blazor-attached-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 358 | 0 | 0 (+0 allowed) | 0 |
| `select-shell/auto-cold/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-shell-rerender/auto-cold/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-razor/auto-cold/core-first` | Server | core-upgraded-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-shell/auto-cold/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-razor/auto-cold/core-first` | Server | core-upgraded-first | pass | new, no prerendered shadow | no | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `tabs-shell/auto-cold/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three"; insert-first: 1 "Three" · 0 "Three"; reorder: 1 "Three" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-shell-rerender/auto-cold/core-first` | Server | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-razor/auto-cold/core-first` | Server | core-upgraded-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `select-shell/auto-warm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-shell-rerender/auto-warm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-razor/auto-warm/core-delayed` | WebAssembly | blazor-attached-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | none | 0 | 0 | 330 | 0 | 0 (+1 allowed) | 0 |
| `text-shell/auto-warm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-razor/auto-warm/core-delayed` | WebAssembly | blazor-attached-first | pass | new, no prerendered shadow | no | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 325 | 0 | 0 (+1 allowed) | 0 |
| `tabs-shell/auto-warm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three"; insert-first: 1 "Three" · 0 "Three"; reorder: 1 "Three" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-shell-rerender/auto-warm/core-delayed` | WebAssembly | blazor-attached-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-razor/auto-warm/core-delayed` | WebAssembly | blazor-attached-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 324 | 0 | 0 (+0 allowed) | 0 |
| `select-shell/auto-warm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-shell-rerender/auto-warm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `select-razor/auto-warm/core-first` | WebAssembly | core-upgraded-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | none | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-shell/auto-warm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `text-razor/auto-warm/core-first` | WebAssembly | core-upgraded-first | pass | new, no prerendered shadow | no | no | icon-off pass/pass; icon-on pass/pass | n/a | 0 | 0 | 0 | 0 | 0 (+2 allowed) | 0 |
| `tabs-shell/auto-warm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first FAIL/FAIL; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three"; insert-first: 1 "Three" · 0 "Three"; reorder: 1 "Three" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-shell-rerender/auto-warm/core-first` | WebAssembly | core-upgraded-first | pass | same, same shadow | yes | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder FAIL/FAIL | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |
| `tabs-razor/auto-warm/core-first` | WebAssembly | core-upgraded-first | pass | new, no prerendered shadow | no | no | add pass/pass; relabel pass/pass; remove-selected pass/pass; remove-first pass/pass; insert-first pass/pass; reorder pass/pass | remove-first: 1 "Tab 1" · 0 "Three" | 0 | 0 | 0 | 0 | 0 (+0 allowed) | 0 |

### Startup timeline

Milliseconds from navigation start. Core-upgraded is the first sampled frame in which a host instance had rendered; Core release is when the held entry chunks were let through.

| Run | .NET runtime | First contentful paint | Blazor-attached | Core released | Core-upgraded | Host instances seen | Host replaced at |
|---|---|---|---|---|---|---|---|
| `select-shell/server/core-delayed` | Server, .NET 10.0.15 | 96 | 85 | 3042 | 3065 | 1 | — |
| `select-shell-rerender/server/core-delayed` | Server, .NET 10.0.15 | 92 | 83 | 3039 | 3057 | 1 | — |
| `select-razor/server/core-delayed` | Server, .NET 10.0.15 | 84 | 76 | 3032 | 3049 | 1 | before the first sampled frame |
| `text-shell/server/core-delayed` | Server, .NET 10.0.15 | 88 | 80 | 3033 | 3049 | 1 | — |
| `text-razor/server/core-delayed` | Server, .NET 10.0.15 | 80 | 74 | 3030 | 3046 | 1 | before the first sampled frame |
| `tabs-shell/server/core-delayed` | Server, .NET 10.0.15 | 88 | 78 | 3034 | 3053 | 1 | — |
| `tabs-shell-rerender/server/core-delayed` | Server, .NET 10.0.15 | 88 | 81 | 3036 | 3048 | 1 | — |
| `tabs-razor/server/core-delayed` | Server, .NET 10.0.15 | 84 | 75 | 3031 | 3047 | 1 | before the first sampled frame |
| `select-shell/server/core-first` | Server, .NET 10.0.15 | 92 | 3065 | — | 84 | 1 | — |
| `select-shell-rerender/server/core-first` | Server, .NET 10.0.15 | 92 | 3065 | — | 82 | 1 | — |
| `select-razor/server/core-first` | Server, .NET 10.0.15 | 88 | 3054 | — | 79 | 2 | 3053.5 |
| `text-shell/server/core-first` | Server, .NET 10.0.15 | 88 | 3063 | — | 81 | 1 | — |
| `text-razor/server/core-first` | Server, .NET 10.0.15 | 84 | 3052 | — | 77 | 2 | 3052.1 |
| `tabs-shell/server/core-first` | Server, .NET 10.0.15 | 80 | 3063 | — | 71 | 1 | — |
| `tabs-shell-rerender/server/core-first` | Server, .NET 10.0.15 | 84 | 3063 | — | 75 | 1 | — |
| `tabs-razor/server/core-first` | Server, .NET 10.0.15 | 76 | 3055 | — | 69 | 2 | 3054.9 |
| `select-shell/wasm/core-delayed` | WebAssembly, .NET 10.0.15 | 112 | 501 | 3045 | 3060 | 1 | — |
| `select-shell-rerender/wasm/core-delayed` | WebAssembly, .NET 10.0.15 | 104 | 499 | 3041 | 3064 | 1 | — |
| `select-razor/wasm/core-delayed` | WebAssembly, .NET 10.0.15 | 96 | 489 | 3033 | 3049 | 2 | 488.8 |
| `text-shell/wasm/core-delayed` | WebAssembly, .NET 10.0.15 | 100 | 485 | 3036 | 3051 | 1 | — |
| `text-razor/wasm/core-delayed` | WebAssembly, .NET 10.0.15 | 96 | 489 | 3032 | 3052 | 2 | 489.1 |
| `tabs-shell/wasm/core-delayed` | WebAssembly, .NET 10.0.15 | 100 | 494 | 3037 | 3056 | 1 | — |
| `tabs-shell-rerender/wasm/core-delayed` | WebAssembly, .NET 10.0.15 | 108 | 503 | 3041 | 3057 | 1 | — |
| `tabs-razor/wasm/core-delayed` | WebAssembly, .NET 10.0.15 | 96 | 485 | 3033 | 3051 | 2 | 484.8 |
| `select-shell/wasm/core-first` | WebAssembly, .NET 10.0.15 | 92 | 3545 | — | 85 | 1 | — |
| `select-shell-rerender/wasm/core-first` | WebAssembly, .NET 10.0.15 | 96 | 3531 | — | 86 | 1 | — |
| `select-razor/wasm/core-first` | WebAssembly, .NET 10.0.15 | 88 | 3521 | — | 79 | 2 | 3521.1 |
| `text-shell/wasm/core-first` | WebAssembly, .NET 10.0.15 | 88 | 3513 | — | 81 | 1 | — |
| `text-razor/wasm/core-first` | WebAssembly, .NET 10.0.15 | 88 | 3501 | — | 81 | 2 | 3501.1 |
| `tabs-shell/wasm/core-first` | WebAssembly, .NET 10.0.15 | 84 | 3523 | — | 76 | 1 | — |
| `tabs-shell-rerender/wasm/core-first` | WebAssembly, .NET 10.0.15 | 84 | 3522 | — | 76 | 1 | — |
| `tabs-razor/wasm/core-first` | WebAssembly, .NET 10.0.15 | 84 | 3513 | — | 75 | 2 | 3512.9 |
| `select-shell/auto-cold/core-delayed` | Server, .NET 10.0.15 | 96 | 2078 | 3039 | 3056 | 1 | — |
| `select-shell-rerender/auto-cold/core-delayed` | Server, .NET 10.0.15 | 92 | 2083 | 3038 | 3060 | 1 | — |
| `select-razor/auto-cold/core-delayed` | Server, .NET 10.0.15 | 92 | 2085 | 3035 | 3052 | 2 | 2084.8 |
| `text-shell/auto-cold/core-delayed` | Server, .NET 10.0.15 | 88 | 2075 | 3037 | 3054 | 1 | — |
| `text-razor/auto-cold/core-delayed` | Server, .NET 10.0.15 | 84 | 2070 | 3031 | 3049 | 2 | 2069.8 |
| `tabs-shell/auto-cold/core-delayed` | Server, .NET 10.0.15 | 96 | 2075 | 3039 | 3058 | 1 | — |
| `tabs-shell-rerender/auto-cold/core-delayed` | Server, .NET 10.0.15 | 96 | 2076 | 3039 | 3060 | 1 | — |
| `tabs-razor/auto-cold/core-delayed` | Server, .NET 10.0.15 | 84 | 2070 | 3030 | 3045 | 2 | 2070.4 |
| `select-shell/auto-cold/core-first` | Server, .NET 10.0.15 | 96 | 5082 | — | 85 | 1 | — |
| `select-shell-rerender/auto-cold/core-first` | Server, .NET 10.0.15 | 96 | 5086 | — | 87 | 1 | — |
| `select-razor/auto-cold/core-first` | Server, .NET 10.0.15 | 88 | 5080 | — | 79 | 2 | 5080.4 |
| `text-shell/auto-cold/core-first` | Server, .NET 10.0.15 | 88 | 5077 | — | 79 | 1 | — |
| `text-razor/auto-cold/core-first` | Server, .NET 10.0.15 | 84 | 5068 | — | 78 | 2 | 5067.7 |
| `tabs-shell/auto-cold/core-first` | Server, .NET 10.0.15 | 80 | 5084 | — | 73 | 1 | — |
| `tabs-shell-rerender/auto-cold/core-first` | Server, .NET 10.0.15 | 88 | 5079 | — | 78 | 1 | — |
| `tabs-razor/auto-cold/core-first` | Server, .NET 10.0.15 | 76 | 5075 | — | 69 | 2 | 5074.9 |
| `select-shell/auto-warm/core-delayed` | WebAssembly, .NET 10.0.15 | 100 | 744 | 3040 | 3057 | 1 | — |
| `select-shell-rerender/auto-warm/core-delayed` | WebAssembly, .NET 10.0.15 | 104 | 727 | 3037 | 3063 | 1 | — |
| `select-razor/auto-warm/core-delayed` | WebAssembly, .NET 10.0.15 | 96 | 713 | 3029 | 3048 | 2 | 712.6 |
| `text-shell/auto-warm/core-delayed` | WebAssembly, .NET 10.0.15 | 96 | 688 | 3033 | 3051 | 1 | — |
| `text-razor/auto-warm/core-delayed` | WebAssembly, .NET 10.0.15 | 92 | 709 | 3029 | 3044 | 2 | 709.4 |
| `tabs-shell/auto-warm/core-delayed` | WebAssembly, .NET 10.0.15 | 92 | 735 | 3033 | 3048 | 1 | — |
| `tabs-shell-rerender/auto-warm/core-delayed` | WebAssembly, .NET 10.0.15 | 92 | 697 | 3036 | 3054 | 1 | — |
| `tabs-razor/auto-warm/core-delayed` | WebAssembly, .NET 10.0.15 | 96 | 708 | 3028 | 3046 | 2 | 708.2 |
| `select-shell/auto-warm/core-first` | WebAssembly, .NET 10.0.15 | 92 | 3718 | — | 82 | 1 | — |
| `select-shell-rerender/auto-warm/core-first` | WebAssembly, .NET 10.0.15 | 92 | 3725 | — | 83 | 1 | — |
| `select-razor/auto-warm/core-first` | WebAssembly, .NET 10.0.15 | 88 | 3729 | — | 79 | 2 | 3729 |
| `text-shell/auto-warm/core-first` | WebAssembly, .NET 10.0.15 | 88 | 3698 | — | 79 | 1 | — |
| `text-razor/auto-warm/core-first` | WebAssembly, .NET 10.0.15 | 84 | 3720 | — | 77 | 2 | 3720 |
| `tabs-shell/auto-warm/core-first` | WebAssembly, .NET 10.0.15 | 80 | 3725 | — | 70 | 1 | — |
| `tabs-shell-rerender/auto-warm/core-first` | WebAssembly, .NET 10.0.15 | 80 | 3748 | — | 71 | 1 | — |
| `tabs-razor/auto-warm/core-first` | WebAssembly, .NET 10.0.15 | 76 | 3725 | — | 68 | 2 | 3724.6 |

### Spike diagnostics

From the spike script's `getDiagnostics()` at the end of each run. Shell-hosted counts are children the script created, moved, and removed; Razor-hosted handoffs list the properties each handoff wrote.

| Run | Observed tree (after Blazor-attached) | Shell: created / moved / removed / rehomed | Razor: handoffs (properties written) | Script errors | Blazor error UI |
|---|---|---|---|---|---|
| `select-shell/server/core-delayed` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-shell-rerender/server/core-delayed` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-razor/server/core-delayed` | div > awc-select > awc-select-option | — | 1 (none) | 0 | hidden |
| `text-shell/server/core-delayed` | div > awc-spike-shell > awc-text-field > span | 1 / 0 / 1 / 1 | — | 0 | hidden |
| `text-razor/server/core-delayed` | div > awc-text-field > span | — | 1 (none) | 0 | hidden |
| `tabs-shell/server/core-delayed` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-shell-rerender/server/core-delayed` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-razor/server/core-delayed` | div > awc-tabs > awc-tab | — | 1 (none) | 0 | hidden |
| `select-shell/server/core-first` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-shell-rerender/server/core-first` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-razor/server/core-first` | div > awc-select > awc-select-option | — | 1 (none) | 0 | hidden |
| `text-shell/server/core-first` | div > awc-spike-shell > awc-text-field > span | 1 / 0 / 1 / 1 | — | 0 | hidden |
| `text-razor/server/core-first` | div > awc-text-field > span | — | 1 (none) | 0 | hidden |
| `tabs-shell/server/core-first` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-shell-rerender/server/core-first` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-razor/server/core-first` | div > awc-tabs > awc-tab | — | 1 (none) | 0 | hidden |
| `select-shell/wasm/core-delayed` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-shell-rerender/wasm/core-delayed` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-razor/wasm/core-delayed` | div > awc-select > awc-select-option | — | 1 (none) | 0 | hidden |
| `text-shell/wasm/core-delayed` | div > awc-spike-shell > awc-text-field > span | 1 / 0 / 1 / 1 | — | 0 | hidden |
| `text-razor/wasm/core-delayed` | div > awc-text-field > span | — | 1 (none) | 0 | hidden |
| `tabs-shell/wasm/core-delayed` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-shell-rerender/wasm/core-delayed` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-razor/wasm/core-delayed` | div > awc-tabs > awc-tab | — | 1 (none) | 0 | hidden |
| `select-shell/wasm/core-first` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-shell-rerender/wasm/core-first` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-razor/wasm/core-first` | div > awc-select > awc-select-option | — | 1 (none) | 0 | hidden |
| `text-shell/wasm/core-first` | div > awc-spike-shell > awc-text-field > span | 1 / 0 / 1 / 1 | — | 0 | hidden |
| `text-razor/wasm/core-first` | div > awc-text-field > span | — | 1 (none) | 0 | hidden |
| `tabs-shell/wasm/core-first` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-shell-rerender/wasm/core-first` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-razor/wasm/core-first` | div > awc-tabs > awc-tab | — | 1 (none) | 0 | hidden |
| `select-shell/auto-cold/core-delayed` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-shell-rerender/auto-cold/core-delayed` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-razor/auto-cold/core-delayed` | div > awc-select > awc-select-option | — | 1 (none) | 0 | hidden |
| `text-shell/auto-cold/core-delayed` | div > awc-spike-shell > awc-text-field > span | 1 / 0 / 1 / 1 | — | 0 | hidden |
| `text-razor/auto-cold/core-delayed` | div > awc-text-field > span | — | 1 (none) | 0 | hidden |
| `tabs-shell/auto-cold/core-delayed` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-shell-rerender/auto-cold/core-delayed` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-razor/auto-cold/core-delayed` | div > awc-tabs > awc-tab | — | 1 (none) | 0 | hidden |
| `select-shell/auto-cold/core-first` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-shell-rerender/auto-cold/core-first` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-razor/auto-cold/core-first` | div > awc-select > awc-select-option | — | 1 (none) | 0 | hidden |
| `text-shell/auto-cold/core-first` | div > awc-spike-shell > awc-text-field > span | 1 / 0 / 1 / 1 | — | 0 | hidden |
| `text-razor/auto-cold/core-first` | div > awc-text-field > span | — | 1 (none) | 0 | hidden |
| `tabs-shell/auto-cold/core-first` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-shell-rerender/auto-cold/core-first` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-razor/auto-cold/core-first` | div > awc-tabs > awc-tab | — | 1 (none) | 0 | hidden |
| `select-shell/auto-warm/core-delayed` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-shell-rerender/auto-warm/core-delayed` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-razor/auto-warm/core-delayed` | div > awc-select > awc-select-option | — | 1 (none) | 0 | hidden |
| `text-shell/auto-warm/core-delayed` | div > awc-spike-shell > awc-text-field > span | 1 / 0 / 1 / 1 | — | 0 | hidden |
| `text-razor/auto-warm/core-delayed` | div > awc-text-field > span | — | 1 (none) | 0 | hidden |
| `tabs-shell/auto-warm/core-delayed` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-shell-rerender/auto-warm/core-delayed` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-razor/auto-warm/core-delayed` | div > awc-tabs > awc-tab | — | 1 (none) | 0 | hidden |
| `select-shell/auto-warm/core-first` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-shell-rerender/auto-warm/core-first` | div > awc-spike-shell > awc-select > awc-select-option | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `select-razor/auto-warm/core-first` | div > awc-select > awc-select-option | — | 1 (none) | 0 | hidden |
| `text-shell/auto-warm/core-first` | div > awc-spike-shell > awc-text-field > span | 1 / 0 / 1 / 1 | — | 0 | hidden |
| `text-razor/auto-warm/core-first` | div > awc-text-field > span | — | 1 (none) | 0 | hidden |
| `tabs-shell/auto-warm/core-first` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-shell-rerender/auto-warm/core-first` | div > awc-spike-shell > awc-tabs > awc-tab | 2 / 0 / 2 / 1 | — | 0 | hidden |
| `tabs-razor/auto-warm/core-first` | div > awc-tabs > awc-tab | — | 1 (none) | 0 | hidden |

### What Core read from its children after Blazor-attached

| Run | Children | Parent of each | Core |
|---|---|---|---|
| `select-shell/server/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-shell-rerender/server/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-razor/server/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `text-shell/server/core-delayed` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `text-razor/server/core-delayed` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `tabs-shell/server/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-shell-rerender/server/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-razor/server/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `select-shell/server/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-shell-rerender/server/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-razor/server/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `text-shell/server/core-first` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `text-razor/server/core-first` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `tabs-shell/server/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-shell-rerender/server/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-razor/server/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `select-shell/wasm/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-shell-rerender/wasm/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-razor/wasm/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `text-shell/wasm/core-delayed` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `text-razor/wasm/core-delayed` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `tabs-shell/wasm/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-shell-rerender/wasm/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-razor/wasm/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `select-shell/wasm/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-shell-rerender/wasm/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-razor/wasm/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `text-shell/wasm/core-first` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `text-razor/wasm/core-first` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `tabs-shell/wasm/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-shell-rerender/wasm/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-razor/wasm/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `select-shell/auto-cold/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-shell-rerender/auto-cold/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-razor/auto-cold/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `text-shell/auto-cold/core-delayed` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `text-razor/auto-cold/core-delayed` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `tabs-shell/auto-cold/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-shell-rerender/auto-cold/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-razor/auto-cold/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `select-shell/auto-cold/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-shell-rerender/auto-cold/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-razor/auto-cold/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `text-shell/auto-cold/core-first` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `text-razor/auto-cold/core-first` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `tabs-shell/auto-cold/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-shell-rerender/auto-cold/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-razor/auto-cold/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `select-shell/auto-warm/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-shell-rerender/auto-warm/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-razor/auto-warm/core-delayed` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `text-shell/auto-warm/core-delayed` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `text-razor/auto-warm/core-delayed` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `tabs-shell/auto-warm/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-shell-rerender/auto-warm/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-razor/auto-warm/core-delayed` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `select-shell/auto-warm/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-shell-rerender/auto-warm/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `select-razor/auto-warm/core-first` | 3 | awc-select | options blue=Blue, green=Green, red=Red; menu rows Blue, Green, Red; trigger shows "Green" |
| `text-shell/auto-warm/core-first` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `text-razor/auto-warm/core-first` | 1 | awc-text-field | hasSlottedLeading true; assigned 1; icon wrapper displayed true |
| `tabs-shell/auto-warm/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-shell-rerender/auto-warm/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |
| `tabs-razor/auto-warm/core-first` | 3 | awc-tabs | tab count 3; tabs One, Two, Three; active "Two" |

### Shell-hosted snapshots sent by .NET

Child keys (`c<n>`, the registration ordinal) in the order each snapshot carried them: the connect, then one update per operation.

| Run | Connect | Updates |
|---|---|---|
| `select-shell/server/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `select-shell-rerender/server/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `tabs-shell/server/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `tabs-shell-rerender/server/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `select-shell/server/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `select-shell-rerender/server/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `tabs-shell/server/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `tabs-shell-rerender/server/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `select-shell/wasm/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `select-shell-rerender/wasm/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `tabs-shell/wasm/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `tabs-shell-rerender/wasm/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `select-shell/wasm/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `select-shell-rerender/wasm/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `tabs-shell/wasm/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `tabs-shell-rerender/wasm/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `select-shell/auto-cold/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `select-shell-rerender/auto-cold/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `tabs-shell/auto-cold/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `tabs-shell-rerender/auto-cold/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `select-shell/auto-cold/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `select-shell-rerender/auto-cold/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `tabs-shell/auto-cold/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `tabs-shell-rerender/auto-cold/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `select-shell/auto-warm/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `select-shell-rerender/auto-warm/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `tabs-shell/auto-warm/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `tabs-shell-rerender/auto-warm/core-delayed` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `select-shell/auto-warm/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `select-shell-rerender/auto-warm/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |
| `tabs-shell/auto-warm/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c2,c3,c4 → c2,c3,c4 |
| `tabs-shell-rerender/auto-warm/core-first` | c0,c1,c2 | c0,c1,c2,c3 → c0,c1,c2,c3 → c0,c2,c3 → c2,c3 → c4,c2,c3 → c4,c2,c3 |

### Layout shifts before the first interaction

None in any run.

### Console errors

None in any run.

### Animations and transitions before the first interaction

| Run | At (ms) | Blazor-attached | Type | Name | Owner | Target | Allowed by Core test:motion |
|---|---|---|---|---|---|---|---|
| `select-shell/server/core-delayed` | 85 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/server/core-delayed` | 83 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/server/core-delayed` | 3066 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/server/core-delayed` | 80 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/server/core-delayed` | 3054 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/server/core-first` | 84 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/server/core-first` | 3073 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/server/core-first` | 81 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/server/core-first` | 3072 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/server/core-first` | 79 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/server/core-first` | 3061 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/server/core-first` | 81 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/server/core-first` | 3070 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/server/core-first` | 76 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/server/core-first` | 3061 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/wasm/core-delayed` | 100 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/wasm/core-delayed` | 511 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/wasm/core-delayed` | 95 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/wasm/core-delayed` | 509 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/wasm/core-delayed` | 3068 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/wasm/core-delayed` | 89 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/wasm/core-delayed` | 495 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/wasm/core-delayed` | 3058 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/wasm/core-first` | 85 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/wasm/core-first` | 3556 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/wasm/core-first` | 86 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/wasm/core-first` | 3542 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/wasm/core-first` | 79 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/wasm/core-first` | 3529 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/wasm/core-first` | 81 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/wasm/core-first` | 3522 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/wasm/core-first` | 81 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/wasm/core-first` | 3507 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/auto-cold/core-delayed` | 86 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/auto-cold/core-delayed` | 2086 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/auto-cold/core-delayed` | 84 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/auto-cold/core-delayed` | 2090 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/auto-cold/core-delayed` | 3077 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/auto-cold/core-delayed` | 81 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/auto-cold/core-delayed` | 2083 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/auto-cold/core-delayed` | 3053 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/auto-cold/core-first` | 85 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/auto-cold/core-first` | 5087 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/auto-cold/core-first` | 87 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/auto-cold/core-first` | 5094 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/auto-cold/core-first` | 79 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/auto-cold/core-first` | 5085 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/auto-cold/core-first` | 79 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/auto-cold/core-first` | 5086 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/auto-cold/core-first` | 78 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/auto-cold/core-first` | 5074 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/auto-warm/core-delayed` | 89 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/auto-warm/core-delayed` | 754 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/auto-warm/core-delayed` | 96 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/auto-warm/core-delayed` | 738 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/auto-warm/core-delayed` | 3067 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/auto-warm/core-delayed` | 87 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/auto-warm/core-delayed` | 698 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/auto-warm/core-delayed` | 3052 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/auto-warm/core-first` | 82 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell/auto-warm/core-first` | 3728 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/auto-warm/core-first` | 83 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-shell-rerender/auto-warm/core-first` | 3736 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/auto-warm/core-first` | 79 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `select-razor/auto-warm/core-first` | 3737 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/auto-warm/core-first` | 78 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-shell/auto-warm/core-first` | 3709 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/auto-warm/core-first` | 77 | no | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |
| `text-razor/auto-warm/core-first` | 3726 | yes | animationstart | md-tf-autofill-cancel | awc-text-field | input | yes |

## Findings

### 1. Direct children: every mode, every run

All 64 runs pass. In Shell-hosted mode each child's observed path is `div > awc-spike-shell > awc-select > awc-select-option`, and likewise for `awc-tabs > awc-tab` and `awc-text-field > span`; in Razor-hosted mode it is `div > awc-select > awc-select-option` (see [Spike diagnostics](#spike-diagnostics)). In both, every child's parent is the Core host, and Core reads its children:

- Core's option pairs equal the children, the menu rows read Blue, Green, Red, and the trigger shows "Green" from `Value="green"`.
- The tab count is 3, the tab elements are the current children, and "Two" is active from `ActiveTabIndex="1"`.
- `hasSlottedLeading` is true with one assigned node.

The Shell between the parent and the Core host does not matter: the Core host owns its children.

### 2. Identity and adoption: Shell-hosted keeps every node, Razor-hosted keeps none

- **Shell-hosted:** all 40 runs keep the prerendered host and its declarative shadow root, adopt every prerendered child, and duplicate none. This holds whether the host is moved before Core loads (Core delayed) or after (Core first).
- **Razor-hosted:** 0 of 24 keep the host or any child. Blazor's first interactive render clears prerendered DOM and inserts new elements. This is in [`BrowserRenderer.ts`](https://github.com/dotnet/aspnetcore/blob/release/10.0/src/Components/Web.JS/src/Rendering/BrowserRenderer.ts), where the first render of each root component clears existing content.
- **The Razor-hosted state handoff is unproven.** It ran in all 24 Razor-hosted runs and wrote no property: no input happened before *Blazor-attached*, so it only ever carried state equal to .NET's. A user change made before *Blazor-attached* would be overwritten by the first connect in both modes. The first `connectRazor` writes the snapshot wherever it differs from the element. The first `connectShell` writes it wherever it differs from the prerendered attributes.

### 3. Dynamic children

| Operation | Shell-hosted, unchanged children | Shell-hosted, re-rendering children | Razor-hosted |
|---|---|---|---|
| Add (append), Relabel, Remove selected, Remove first | Followed (16/16 runs each) | Followed (16/16 each) | Followed (16/16 each) |
| Insert first | Not followed (0/16) | Followed (16/16) | Followed (16/16) |
| Reverse | Not followed (0/16) | Not followed (0/16) | Followed (16/16) |

Counts are summed over select and tabs; the [per-operation table](#dynamic-children-per-operation) has them per prototype.

- **Unchanged children.** A registration-only child whose parameters did not change gets no lifecycle call when it moves. The parent's collect pass therefore sees only the children that rendered, and keeps the order it knew. The [snapshot table](#shell-hosted-snapshots-sent-by-net) shows the effect: after Insert first the new key arrived last (`c2,c3` → `c2,c3,c4`), and after Reverse the order did not change.
- **Re-rendering children.** An always-changed `ChildContent` makes every child render on every parent render. Insert first then reaches .NET in tree order (`c2,c3` → `c4,c2,c3`), but the update after Reverse still carried the previous order (`c4,c2,c3`). This prototype cannot tell whether the moved children rendered in their previous order or the pass missed one; either way, neither lifecycle technique delivers a keyed reorder.
- **Razor-hosted.** Blazor moves the keyed elements, and Core refreshes through `slotchange` and `mdSelectOptionChange`. Relabel reaches the element as a script property write; the frozen attribute keeps its first value.
- **Errors:** no run logged a console error or a spike-script error, and Blazor's error UI never appeared ([Spike diagnostics](#spike-diagnostics)).

### 4. Selection

- **`awc-select`:** .NET and Core agree in all 24 select runs, including after Relabel selected (the trigger shows the new label) and after Remove selected (both keep `green`, and the trigger shows nothing). Option churn never changes Core's value.
- **`awc-tabs`:** they disagree after Remove first in all 24 tab runs, in every mode. Core keeps the active tab element and moves it to index 0, while .NET still holds `ActiveTabIndex="1"`, which now names another tab.

  In the unchanged-children Shell mode the disagreement continues through Insert first and Reverse, whose order also failed. In the re-rendering and Razor-hosted modes the indexes agree again after those operations, but only because "Three" happened to land at index 1.

  This needs the bound group selection of AD-24, which this spike does not build. It is a binding finding, independent of ownership mode.

### 5. First display (NFR-3)

- **Shell-hosted:** 40/40 pass. CLS is 0, there are no toggles and no hidden or empty host frames, and the host is visible from first paint in both orders. The only animation observed is awc-text-field's allowlisted `md-tf-autofill-cancel`. It starts again after the host is moved into the new Shell, because reinsertion restarts CSS animations. A kind with a visible running animation would restart it at activation; that was not measured.
- **Razor-hosted, Core first:** 12/12 pass, with no toggle at the replacement. The replacement is already rendered in the first frame after Blazor inserts it, because Stencil schedules a component's initial render with `queueMicrotask` once the component's module is loaded (`scheduleUpdate`, `isInitialLoad`, in the staged Core 1.1.0 runtime chunk `apps/test-blazor/server/wwwroot/awc/esm/index-*.js`).
- **Razor-hosted, Core delayed:** 0/12 pass. The light-DOM-only prerender is hidden from first paint (`visibility`, from `awc-*:not(.hydrated)`) until Core upgrades the replacement, 322–360 frames later. There are no toggles, because the control was never visible before Core. The saved run recorded no layout shift.

### 6. The open question "Razor-hosted activation flash"

- **Core first:** when Core is upgraded before Blazor attaches, Razor-hosted activation produced no visible-then-invisible frame and no layout shift in Chromium (12 runs).
- **Blazor first:** AD-8 permits Blazor attaching first, because Blazor never waits for Core. The replacement element then exists for 2.3–3.0 s before Core upgrades it in Server, WebAssembly, and Auto warm ([timeline](#startup-timeline)), and it is hidden throughout. Auto cold shows about 1 s, but that figure is shaped by the 2 s runtime throttle, so it is left out of the range.
- **What Core delayed held:** only Core's component implementations. The loader had defined every tag before Blazor attached. The loader-late case is not measured: Core not even defined when Blazor creates elements and the script sets properties, which then become own properties that shadow Core's accessors.
- **Subtree SSR (Story 5.5)** could make the prerendered element visible at first paint, but not the replacement. Blazor's interactive render inserts it through DOM APIs, which create no declarative shadow root. Until Core loads, the replacement would be either hidden, which is a toggle, or visible but unrendered. This is an inference from the measured timeline; it is not measured.

So Razor-hosted meets NFR-3 only when Core wins the race. AD-4's rule applies: "A kind whose Razor-hosted activation fails NFR-3 falls back to Shell-hosted with parameter-only content."

## Recommended mode and fallback per kind

| Kind | Recommended | Fallback | Evidence |
|---|---|---|---|
| `MdTextField` (`leading-icon` and other slots) | Shell-hosted; slot content as typed parameters (`LeadingIcon="search"`) | None needed. Razor-hosted is not a fallback: it replaces the element at activation and fails NFR-3 when Core is late. | `text-shell` passes every check in 8/8 runs; `text-razor` identity 0/8, first display 4/8 |
| `MdSelect` + `MdSelectOption` | Shell-hosted `MdSelect`; registration-only `MdSelectOption` with an always-changed parameter, so insertion at any position is followed | Reordering uses an ordered `Options` data parameter, which Core's `awc-select` already accepts (`packages/core/src/components/awc-select/awc-select.tsx:191-199`), unless an ordering signal for declarative children is proven before the freeze | `select-shell-rerender` follows every operation except Reverse (8/8 each); `select-shell` also misses Insert first; `select-razor` identity 0/8, first display 4/8 |
| `MdTabs` + `MdTab` | Shell-hosted `MdTabs`; registration-only `MdTab` with parameter-only content (`Label`, and `Icon`/`Badge` as Core props) and an always-changed parameter | The same: an ordered tab data parameter that the script materializes as `awc-tab` children. Razor-hosted is excluded by AD-4's NFR-3 fallback rule. | `tabs-shell-rerender` follows every operation except Reverse; `tabs-razor` identity 0/8, first display 4/8 |

- **Discovery rule:** AD-4's `discovery: direct` rule holds. `MdSelectOption` and `MdTab` are registration-only under Shell-hosted parents and are never Shell-hosted themselves.
- **Focus:** focus and caret were measured in neither mode. The spike's `adopt` omits the bridge's focus and selection restore (`packages/blazor/client/src/bridge.ts:482-493`). The lab browser suite already shows the bridge's rehome keeping focus inside the moved host across activation (`apps/test-blazor/scripts/verify-browser.mjs:105,112`), which is evidence that Shell-hosted rehoming can keep focus.

## Unmet FR-57 and FR-11 consequences

These are listed for `bmad-correct-course`. None is relaxed here.

| Consequence | Evidence | Proposal for correct-course |
|---|---|---|
| FR-57: "Razor-rendered children are direct children of the Core parent, Razor updates and disposes them" | Under the recommended Shell-hosted mode, children are direct children (64/64), but they are not Razor-rendered. Registration-only components render no DOM, and the script creates, updates, and removes the elements; see the created/removed counts and observed trees in [Spike diagnostics](#spike-diagnostics). Razor-hosted meets the wording but fails NFR-3 when Core is late, and loses identity. | Restate: children declared in Razor (registration-only components) become direct light-DOM children of the Core parent, created, updated, and removed by the Library when their components are added, changed, or disposed. |
| FR-57: "Adding, removing, or re-ordering a child updates Core" | Add, Relabel, and both removals pass in every Shell-hosted run. Insertion at the front passes only with re-rendering children (16/16 against 0/16). A keyed reorder fails with both techniques (0/32): .NET's snapshot keeps the previous order. | Choose one before the API freeze: (a) spike an ordering signal for declarative children, for example inert, DOM-ordered markers that Blazor moves on a keyed reorder and the script mirrors, which amends AD-4's "renders no DOM"; or (b) restate the consequence so declarative children support adding, inserting, changing, and removing, and reordering uses the parent's ordered data parameter. Recommended: (b) for the MVP, and (a) only if declarative reordering is required. Either way, registration-only children need an always-changed parameter. |
| FR-57: "prerendered children are adopted across activation" and "child nodes are the same instances before and after activation" | Met by Shell-hosted (40/40). Unmet by Razor-hosted (0/24), which follows from Blazor's replacement of prerendered DOM. | No change needed if no kind is Razor-hosted. If a later kind is Razor-hosted, identity is unattainable, and a state handoff would have to replace it. The handoff proposal is unproven here: it never carried a change, and the first connect would overwrite a pre-attach change. |
| FR-11: "A developer can supply Razor content for Core slots through `ChildContent` or named `RenderFragment` parameters" | Unmet for Shell-hosted kinds, whose slot content is a parameter (`LeadingIcon` string, 8/8 pass). Razor-hosted `RenderFragment` slots were followed (8/8), but that mode fails NFR-3 when Core is late (4/8). | Restate FR-11 for Shell-hosted kinds: slot content is a typed parameter. `RenderFragment` slots stay deferred until a mode proves them, and FR-11's second consequence applies only to kinds that accept Razor content. |
| FR-11: "Slot content inside overlays or portals keeps event propagation and focus behavior" | Not measured; no overlay kind was in this spike. | No change; family epics decide. |
| FR-57: tab count equals the `MdTab` count, and `MdSelect` reads its options from `MdSelectOption` children, in every Render mode | Met in every measured state in every mode. After a failed reorder the count still matches; only the order is stale. | None. Note that tab *selection* diverges from .NET's `ActiveTabIndex` after Remove first in every mode (24/24); that is for the binding work (AD-24 bound group selection). |
| FR-57: "Blazor reports no unexpected DOM errors" | Met: 0 console errors and 0 spike-script errors in 64 runs. | None. |

No NFR-3 change is proposed. The Shell-hosted recommendation meets every measured NFR-3 criterion, and AD-4's fallback rule already removes the mode that does not.

## Limits of this evidence

- **Coverage:**
  - Chromium only, 1280×900, one run per combination; timings vary between runs. An earlier full run, superseded and not part of this evidence, recorded one layout shift of 3.6 × 10⁻⁵ in `tabs-razor/auto-warm/core-delayed`, at the frame where Core upgraded the hidden host. Zero CLS for Razor-hosted kinds under a late Core is therefore timing-dependent.
  - No input before *Blazor-attached*. Focus, caret, and pre-attach state across activation were measured in neither mode.
  - Not measured:
    - new interactive mounts (local materialization from the snapshot, which is implemented);
    - parent dispose, remount, and navigation;
    - color, text, and geometry changes other than layout shifts;
    - the loader-late case (§6).
- **Preconditions:**
  - Ordinal child keys require prerendering and the first interactive render to register the same initial children with the same data in the same order. This holds here because the initial lists are constants; persisted or request-dependent lists could break it.
  - Selection is .NET's fixed parameter, not a binding.
- **Sampling:** visibility is sampled once per animation frame, before that frame's other callbacks. This can over-report hidden frames but not miss a painted hidden frame that lasted a whole frame.
- **Test-only Core reads:** Core's internal state is read through Stencil's host reference (`__stencil__getHostRef().$lazyInstance$`) of Core 1.1.0, cross-checked against the shadow DOM (menu rows, slot assignment). This is test-only introspection.
- **Lab-only paths:**
  - The Shell-hosted prerender uses a lab Node route. The AD-12 port and SSR provider were not exercised.
  - Auto on a cold visit was steered to Server by slowing the WebAssembly runtime by 2 s.
  - The spike's Shell element is `awc-spike-shell`, not the Library's `awc-shell` (AD-23), so the two do not collide.

## Reproduce

```sh
pnpm --filter @awc-ui/test-blazor dev          # in the background
pnpm --filter @awc-ui/test-blazor spike:ownership
```

The harness writes `apps/test-blazor/test-results/ownership-spike.json` and `ownership-spike-tables.md`. Use `AWC_SPIKE_PROTOTYPES`, `AWC_SPIKE_MODES`, and `AWC_SPIKE_ORDERS` to narrow a diagnostic run; see `apps/test-blazor/README.md`.

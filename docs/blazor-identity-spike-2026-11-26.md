# Blazor Control identity spike (Story 1.20)

Date: 2026-11-26. Scope: FR-30, AD-8, NFR-8.

Status: evidence for review. The AD-8 update and any FR-30 change proposal are made afterwards through `bmad-architecture` and `bmad-correct-course`, not by this report.

Evidence: one complete harness run, `apps/test-blazor/test-results/identity-spike.json` (git-ignored), generated at 2026-11-26T22:28:54.769Z. Its SHA-256 is `9258a6c23de2a414628c06cd6d95fc20a313d9f8445249ba634306b3747a174b`. It ran on Chromium 151.0.7922.34, .NET 10.0.15, Core 1.1.0, darwin-arm64, with spike sources SHA-256 `c33c8c0e12a9bfa997be99557f3083757271643b8d614015aa556ab91075d42d`.

- The lab ran against `apps/test-blazor/server/Components/App.razor` as Story 1.11 was editing it: with `<MdHead />`, SHA-256 `9addffde…`, the same before the lab build and after the run.
- Every table under [Results](#results) is generated from that JSON by `apps/test-blazor/scripts/verify-identity-spike.mjs`, and `--tables` regenerates them.
- Every count in the text below comes from those tables. Tables marked *derived* replay the recorded claim orders; they are not measurements.

Every claim below holds only for Chromium, with Core loading before `Blazor.start()` (`?blazorDelay=3000`), on full page loads (no Enhanced navigation).

Framework sources are cited from [dotnet/aspnetcore](https://github.com/dotnet/aspnetcore) `release/10.0` at commit `500a5c64cbaed3fc78b2e0074aaf5a0211ffa8d8`, relative to `src/Components/`.

AD-8 keys Control identity in `PersistentComponentState` with a key the Library computes, because the framework's declarative key cannot tell un-keyed same-type siblings apart. `[PersistentState]` derives its key from the parent component type, the component type, and the property name, and adds `@key` only when it is serializable (`Components/src/PersistentState/PersistentStateValueProviderKeyResolver.cs:33-56,154-213`). Two values persisted under one key throw (`Components/src/PersistentComponentState.cs:118-121`). The spike measured whether AD-8's key pairs each prerendered control with its interactive successor on FR-30's page, and how it fails when the order or the set of same-key controls changes between prerender and the first interactive render.

## Answer in brief

All results are for Chromium, Core first, and full page loads.

- **FR-30's page passes in every render mode (measured).**
  - In all 12 `stable` runs (Server, WebAssembly, Auto cold, and Auto warm, 3 repetitions each), each of the 28 controls got its own prerender identity. It adopted its own prerendered host with that host's shadow root, and the host still showed the text typed into it before `Blazor.start()`.
  - No two controls shared an identity and neither signal fired.
  - The wrapper's element and attributes differed between the passes (`section` → `div`) in every run.
  - This includes the 21 controls sharing the key `field:Text` (the wrapper's control and the loop of twenty) and the 2 type-only controls.
  - Whether the typed text reaches the .NET model is not measured. Focus was lost at activation in every run, because the spike script moves hosts without restoring focus.
- **Explicit `Id`, explicit `Name`, and distinct field names did not depend on order** in either stress variant (measured).
- **With the measured key, a shared key pairs by initialization order and swaps silently when that order or set changes (measured).**
  - `deferred`: 23 of 28 controls per run took another control's identity, host, and typed text.
  - `interactive-only`: 21 swapped and 1 fresh per run.
  - No identity was ever duplicated.
- **Neither candidate signal works alone (measured).**
  - Signal (a), *a key's persisted and claimed counts differ*, flagged all 264 mis-paired `interactive-only` controls and none of the 276 mis-paired `deferred` ones.
  - Signal (b), *a claim's global position differs from its entry's*, flagged 264 of the 276 in `deferred`, plus 60 correctly paired controls there and 84 in `interactive-only`, where it missed 252 of 264.
- **A member-path key would have kept the loop paired (derived, not measured).**
  - Replaying the recorded claim orders with the value expression's member path in place of the field name (R1) keeps all 312 non-type-only controls of `deferred` correct; only the type-only pair still swaps (24 swaps in 12 runs).
  - It gets all 348 `interactive-only` controls right, the extra control included.
  - Adding the model type to the field name (R2) changes nothing on this page.
  - Claim-time refusal (signal (b) on a shared key, checked in `Claim()`) turns swaps into fresh identities, but it also refuses correctly paired keys whenever another claim moves: with R1 it lost 240 correct pairings in `deferred` and 264 in `interactive-only`.
- **Recommendation:**
  - Key sources in this order: `Id`, then `Name`, then the member path, then the type alone, plus a per-key ordinal. This changes AD-8's listed order and drops `@key`.
  - No global-position refusal.
  - A per-key diagnostic naming the component, its declaring component, the key source, and the ordinal range.
  - The precondition stated: a shared key pairs correctly only if both passes initialize its controls in the same order.
  - This rests on the derived tables, not on a measured run of R1. See [Recommended AD-8 key rule and diagnostic](#recommended-ad-8-key-rule-and-diagnostic) for the proposed AD-8 wording.
- **FR-30 is not met in general.**
  - "Otherwise a diagnostic names the component" is not provided by AD-8 as written.
  - Input preservation is shown only up to the adopted host.
  - "No developer-supplied id" holds only while the precondition holds.
  - Details in [Unmet FR-30 consequences](#unmet-fr-30-consequences). The epic's example remedy, a required `@key` diagnostic, cannot be built, because a component cannot read its `@key`.

## Method

### Prototype

The spike lives only in `apps/test-blazor/client/Spike/Identity/` and the pages `apps/test-blazor/client/Pages/SpikeIdentity{Server,Wasm,Auto}.razor`. It reuses the Story 1.3 Shell script (`apps/test-blazor/server/wwwroot/awc/spike/ownership.mjs`), render route (`apps/test-blazor/scripts/ssr-service.mjs`, `text` kind), bootstrap, and server `Program.cs` unchanged.

- **`MdTextField`** (`…Spike.Identity.MdTextField`) copies the Story 1.3 Shell-hosted text field (`apps/test-blazor/client/Spike/Ownership/Shell/MdTextField.razor`, `ShellHostedBase.cs`). Razor renders exactly `awc-spike-shell` with `data-awc-id` set to the Control identity. Prerendering emits the Core subtree from the render route. Interactively, the spike script moves the prerendered host into the Shell with the same `data-awc-id`; an unknown id becomes a fresh local mount, and a shared id raises `Duplicate spike shell`.
  - It takes `@bind-Value` and optional `Id` and `Name`. `ValueChanged` is accepted and never invoked: the spike builds no binding.
  - It claims its identity in `OnInitialized`, before any await. An expression that `FieldIdentifier.Create` rejects (`ArgumentException`) gives no field source.
  - With each claim it also passes the value expression's member path and the model's type name, which the allocator records and never uses for the key. The path is the chain of `MemberExpression` names back to a constant (a closure or the component), read with the public `System.Linq.Expressions` API: `item.Text`, `_extra.Text`, `_wrapperField.Text`. An indexer or a call gives no path.
  - Each Shell carries `data-spike-truth`, a label set by the page and never passed to the allocator, and `data-spike-key` (key and ordinal).
- **`IdentityAllocator`** (`apps/test-blazor/client/Spike/Identity/IdentityAllocator.cs`) is attached to the scope's `PersistentComponentState` through a `ConditionalWeakTable`, so it needs no service registration.
  - Prerender: each claim gets a fresh GUID, recorded under its key with its global claim order. The first prerender claimer that has a render mode registers the persisting callback with its `AssignedRenderMode`. The lab endpoint has both interactive render modes configured, so the framework persists through a composite store, and that store needs the render mode of a callback that is not a component (`Components/src/PersistentState/ComponentStatePersistenceManager.cs:173-210`, `Endpoints/src/Rendering/EndpointHtmlRenderer.PrerenderingState.cs:61-108`).
  - Interactive: the first claim takes the persisted map and opens the restore window. The first claiming control's first `OnAfterRender` (`firstRender: true`) closes it, and the allocator evaluates both signals then. A claim after the window gets a fresh GUID (*late*), whatever its key.
  - `IdentityReportView` prints the allocator's report as JSON text on the page.

```
key(c)    = TypeName | Id ? "id:"+Id : Name ? "name:"+Name : field ? "field:"+FieldName : "-"
ordinal   = earlier claims of key(c) in this scope
persisted = { key: [ { id, order } ] }        // order = global claim index at prerender
claim k-th of key -> entry[k] ?? fresh GUID   // only while the restore window is open
signal (a): a key's persisted and claimed counts differ
signal (b): a claim's global position differs from its entry's order
```

`TypeName` is the component's full type name. The field name comes from the public `FieldIdentifier.Create(ValueExpression)` (`Forms/src/FieldIdentifier.cs:34-40`); the Library's own `BindingKeys` is internal (`packages/blazor/src/Awc.Blazor/Forms/BindingKeys.cs:13`).

### Page and variants

`/spike/identity/{server,wasm,auto}`, prerendering on, no `@key` anywhere. In page order:

1. A **conditional wrapper**, rendered as `<section aria-label=…>` in prerender and `<div>` interactively. It holds four controls: one bound to `Text` of a loop-type item (`wrapper-field`), one with `Id="identity-explicit-id"` (`wrapper-id`), one with `Name="identity-explicit-name"` (`wrapper-name`), and one unbound (`wrapper-unbound`). The `Id` and `Name` controls are also bound to an item's `Text`, so the key shows that an explicit source wins over the field name.
2. **Three un-keyed siblings** bound to `Given`, `Middle`, and `Family` of one model (`sibling-*`).
3. **Twenty un-keyed loop controls** bound to `item.Text` (`loop-00` … `loop-19`).
4. **One unbound control** (`tail-unbound`).

Labels in parentheses are the truth labels. `?variant=` selects:

- `stable`: FR-30's page.
- `deferred`: in prerender, the wrapper's controls render only after an `await`, so they initialize after every other control. Interactively they initialize first. This changes the claim order and nothing else.
- `interactive-only`: an extra `item.Text` control (`extra-interactive-only`) comes first on the page and renders interactively only. This changes the set of `field:Text` claims.

The wrapper is markup that the lab component renders, not a component of its own. Blazor initializes a child component while diffing its parent's render and queues the child's own render (`Components/src/RenderTree/RenderTreeDiffBuilder.cs:998-1009`, `Components/src/RenderTree/Renderer.cs:718-737`). Controls inside a wrapper component would therefore initialize after all of the page's direct controls in both passes, and a deferral in prerender would not change their order relative to those controls. With the wrapper as markup, every control is the lab's child, so `stable` claims in page order and `deferred` really reorders. Claims are synchronous, so claim order is the renderer's initialization order.

### Measures

The capture is installed with `addInitScript`, so its observers exist before any page script runs.

- **Prerender identity:** when parsing ends (`readyState` `interactive`), for each Shell: its truth label, `data-awc-id`, `data-spike-key`, and its `awc-text-field` host node, plus the allocator's prerender report.
- **Typed text:** every page loads with `?blazorDelay=3000`, so `apps/test-blazor/server/wwwroot/awc/bootstrap.mjs:23-27` delays `Blazor.start()` by 3 s after `data-awc-ready`. Once Core has upgraded every prerendered host, the harness `fill`s each truth label into that control's native input. A document-level `input` listener stamps each fill in page time. The typing window closes at the earliest of the scheduled `Blazor.start()` (`data-awc-ready` + 3000 ms), `data-blazor-started`, and Blazor's first insertion or removal of a Shell. A fill outside the window makes that control's typed check *not measured*, never a pass.
- **After activation:** the harness waits, frame by frame and within bounds, for the interactive lab, the allocator's window to close, and every Shell to be connected or rejected by the spike script. It then observes 30 more frames. For each interactive Shell, by truth label:
  - **Pairing:** *restored* if it has its own prerender identity, *swapped* if it has another control's, *fresh* if it has none. A control with no prerendered counterpart is correct only when fresh.
  - **Own host:** whether its `awc-text-field` is the node its own prerendered Shell held.
  - **Own shadow root:** whether that host's shadow root is the one its own prerendered host had when parsing ended.
  - **Focus:** which Shell holds `document.activeElement` after activation. The harness leaves focus in the last control it filled.
  - **Typed text:** whether the native input shows its own truth label. This reads the host the Shell adopted, so it follows the host result; delivery to the .NET model is not measured (`ValueChanged` never fires).
  - **Uniqueness:** no two interactive Shells, and no two prerendered Shells, share an id, and the spike script raised no `Duplicate spike shell`.
  - **Signals:** (a) and (b) from the allocator's report for the control's claim, matched by key and ordinal. *True positive* means a signal fired for a mis-paired control; *false positive*, for a correctly paired one.
  - **Unclaimed entries:** persisted entries that no claim received.
  - **Wrapper:** its element and attributes when parsing ended and after activation.
- **Run verdict:** a run passes when pairing, own host, typed text, and uniqueness all pass, no signal fired, and the wrapper's element and attributes differ between the passes. Shadow root, focus, and console errors are reported apart.
- **Derived key rules** (*derived from recorded claim orders, not measured*): each run's two claim sequences (truth label, global position, measured key, member path, model type) are replayed under other key rules, with and without claim-time refusal. Pairing is a deterministic function of the keys and the claim orders, so the replay is exact for the allocator's logic; replaying the measured rule must reproduce every measured pairing, and the tables check that it does.
  - **R0**, the measured rule: `Id` > `Name` > field name > type.
  - **R1:** `Id` > `Name` > member path > type.
  - **R2:** `Id` > `Name` > field name plus model type > type.
  - **Claim-time refusal:** signal (b) on a shared key, checked inside `Claim()`. A key is shared at claim time when it has more than one persisted entry or this is not its first claim. An entry whose global order differs from the claim's position is refused, and the claim becomes fresh.

### Matrix

3 variants × 4 render modes × 3 repetitions = 36 runs, each in a fresh Chromium context. Every measured page has `?blazorDelay=3000` and a pass-through route; the Auto-warm warm-up visit has neither.

- **Render modes:** Server; WebAssembly; Auto on a cold visit, with the WebAssembly runtime (`.wasm`, `dotnet*.js`) slowed by 2 s so Auto picks Server, as `apps/test-blazor/scripts/verify-browser.mjs` does; Auto warm, after `/spike/identity/wasm` became interactive in the same context. The runtime each run used is recorded.
- **Startup order:** Core first (`?blazorDelay=3000`) in every run. Keying happens in .NET, and the typing window needs Core first.
- **Navigation:** full page loads only; no Enhanced navigation.
- **Pass definition:** acceptance is judged on `stable`; a cell passes only if all three repetitions pass. Failures in `deferred` and `interactive-only` are findings for the key rule and the diagnostic, not defects.
- **Harness contract** (`apps/test-blazor/README.md`): a failed check is recorded, never thrown. The harness exits non-zero only on infrastructure or usage failure.
  - A preflight failure (missing source, unreachable lab or renderer, Chromium not launched) writes no partial JSON.
  - Losing Chromium, the lab, or the renderer during the runs writes a partial JSON with `"complete": false`.
  - An unknown filter or argument, or an `AWC_IDENTITY_REPETITIONS` outside 1-10, is a usage error.
  - `--tables` reads only the full `identity-spike.json`.

### Not tested, by design

- **`@key`.** A component cannot read its own `@key`, so it cannot be a key source. The public surface checked:
  - `IComponent` receives only `Attach(RenderHandle)` and `SetParametersAsync(ParameterView)` (`Components/src/IComponent.cs:15,27`).
  - `RenderHandle`'s public members are `Dispatcher`, `IsInitialized`, `IsRenderingOnMetadataUpdate`, `RendererInfo`, `RenderMode`, `Assets`, `Render`, and `DispatchExceptionAsync` (`Components/src/RenderHandle.cs:30-109`).
  - `ParameterView` enumerates only the attribute frames that follow the component frame (`Components/src/ParameterView.cs:381-412`). The key is a field of the component frame itself.
  - The framework reads it through `ComponentState.GetComponentKey()`, which is `protected internal` (`Components/src/Rendering/ComponentState.cs:352`). Render-tree frames reach only a renderer, through the protected `Renderer.GetCurrentRenderTreeFrames` (`Components/src/RenderTree/Renderer.cs:252`).
- **`[PersistentState]` baseline.** Not run: AD-8 excludes it on the source evidence above.

## Results

<!-- Generated by scripts/verify-identity-spike.mjs from identity-spike.json (2026-11-26T22:28:54.769Z, spike sources sha256 c33c8c0e12a9bfa997be99557f3083757271643b8d614015aa556ab91075d42d). -->

### Environment

| Item | Value |
|---|---|
| Runs | 36 (36 measured), complete: yes, 2026-11-26T22:28:54.769Z → 2026-11-26T22:31:34.441Z |
| Browser | chromium 151.0.7922.34, headless, 1280x900 |
| .NET runtime | .NET 10.0.15 |
| Core | 1.1.0 |
| Platform | darwin-arm64, Node v25.6.1 |
| Spike sources SHA-256 | `c33c8c0e12a9bfa997be99557f3083757271643b8d614015aa556ab91075d42d` (16 files) |
| `server/Components/App.razor` SHA-256 | `9addffde1844e9f84db8aa91f226c25892f0bcb75f536a149e39a496523bf47c` |
| `server/wwwroot/awc/bridge.mjs` SHA-256 | `2b71e694d61810abe17a8e37f15dad9c2719f4eb24c8e4bfd10e939fe86bfb10` |
| Saved JSON SHA-256 | `9258a6c23de2a414628c06cd6d95fc20a313d9f8445249ba634306b3747a174b` |

### Summary per variant and render mode

A run passes when every control has its own identity (its prerender identity, or a fresh one when it had none), every prerendered control adopted its own prerendered host and kept its typed text, every identity is unique, no signal fired, and the wrapper's element and attributes differed between prerender and the interactive render. A cell passes only if every repetition passes. Acceptance is judged on `stable`.

| Variant | Render mode | Runs | Runtime | Own identity | Own host | Typed text | Unique | No signal | Wrapper differs | Console clean | Cell |
|---|---|---|---|---|---|---|---|---|---|---|---|
| stable | server | 3 | Server ×3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | pass |
| stable | wasm | 3 | WebAssembly ×3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | pass |
| stable | auto-cold | 3 | Server ×3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | pass |
| stable | auto-warm | 3 | WebAssembly ×3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | 3/3 | pass |
| deferred | server | 3 | Server ×3 | 0/3 | 0/3 | 0/3 | 3/3 | 0/3 | 3/3 | 3/3 | FAIL |
| deferred | wasm | 3 | WebAssembly ×3 | 0/3 | 0/3 | 0/3 | 3/3 | 0/3 | 3/3 | 3/3 | FAIL |
| deferred | auto-cold | 3 | Server ×3 | 0/3 | 0/3 | 0/3 | 3/3 | 0/3 | 3/3 | 3/3 | FAIL |
| deferred | auto-warm | 3 | WebAssembly ×3 | 0/3 | 0/3 | 0/3 | 3/3 | 0/3 | 3/3 | 3/3 | FAIL |
| interactive-only | server | 3 | Server ×3 | 0/3 | 0/3 | 0/3 | 3/3 | 0/3 | 3/3 | 3/3 | FAIL |
| interactive-only | wasm | 3 | WebAssembly ×3 | 0/3 | 0/3 | 0/3 | 3/3 | 0/3 | 3/3 | 3/3 | FAIL |
| interactive-only | auto-cold | 3 | Server ×3 | 0/3 | 0/3 | 0/3 | 3/3 | 0/3 | 3/3 | 3/3 | FAIL |
| interactive-only | auto-warm | 3 | WebAssembly ×3 | 0/3 | 0/3 | 0/3 | 3/3 | 0/3 | 3/3 | 3/3 | FAIL |

### Controls per key source

Counts over every measured run of the variant, one row per key source the allocator used. *Restored* is the control's own prerender identity, *swapped* another control's, *fresh* none. The interactive-only control has no prerender identity, so *fresh* is its correct outcome; it is counted in *field, shared*. *Shared an identity* counts controls whose identity another control in the same run also had. *Own shadow root* means the Shell's host carries the shadow root its own prerendered host had; *holds focus* counts controls whose Shell held `document.activeElement` after activation.

| Variant | Key source | Controls | Restored | Swapped | Fresh | Missing | Own host adopted | Own shadow root | Typed pass / fail / n/m | Shared an identity | Holds focus |
|---|---|---|---|---|---|---|---|---|---|---|---|
| stable | id | 12 | 12 | 0 | 0 | 0 | 12/12 | 12/12 | 12 / 0 / 0 | 0 | 0 |
| stable | name | 12 | 12 | 0 | 0 | 0 | 12/12 | 12/12 | 12 / 0 / 0 | 0 | 0 |
| stable | field, distinct | 36 | 36 | 0 | 0 | 0 | 36/36 | 36/36 | 36 / 0 / 0 | 0 | 0 |
| stable | field, shared | 252 | 252 | 0 | 0 | 0 | 252/252 | 252/252 | 252 / 0 / 0 | 0 | 0 |
| stable | type only | 24 | 24 | 0 | 0 | 0 | 24/24 | 24/24 | 24 / 0 / 0 | 0 | 0 |
| deferred | id | 12 | 12 | 0 | 0 | 0 | 12/12 | 12/12 | 12 / 0 / 0 | 0 | 0 |
| deferred | name | 12 | 12 | 0 | 0 | 0 | 12/12 | 12/12 | 12 / 0 / 0 | 0 | 0 |
| deferred | field, distinct | 36 | 36 | 0 | 0 | 0 | 36/36 | 36/36 | 36 / 0 / 0 | 0 | 0 |
| deferred | field, shared | 252 | 0 | 252 | 0 | 0 | 0/252 | 0/252 | 0 / 252 / 0 | 0 | 0 |
| deferred | type only | 24 | 0 | 24 | 0 | 0 | 0/24 | 0/24 | 0 / 24 / 0 | 0 | 0 |
| interactive-only | id | 12 | 12 | 0 | 0 | 0 | 12/12 | 12/12 | 12 / 0 / 0 | 0 | 0 |
| interactive-only | name | 12 | 12 | 0 | 0 | 0 | 12/12 | 12/12 | 12 / 0 / 0 | 0 | 0 |
| interactive-only | field, distinct | 36 | 36 | 0 | 0 | 0 | 36/36 | 36/36 | 36 / 0 / 0 | 0 | 0 |
| interactive-only | field, shared | 264 | 0 | 252 | 12 | 0 | 0/252 | 0/252 | 0 / 252 / 0 | 0 | 0 |
| interactive-only | type only | 24 | 24 | 0 | 0 | 0 | 24/24 | 24/24 | 24 / 0 / 0 | 0 | 0 |

### Candidate mis-pairing signals

Per control and measured run. A control is *mis-paired* when it lacks its own identity (see the summary). Signal (a) fires for every control of a key whose persisted and claimed counts differ when the restore window closes. Signal (b) fires for a control whose global claim position differs from its restored entry's; it cannot fire for a control that got no entry. The last two rows combine the same measured signals; a *shared* key is one persisted or claimed more than once in the run.

| Variant | Signal | Controls | Mis-paired | Fired | True positives | False positives | False negatives | True negatives |
|---|---|---|---|---|---|---|---|---|
| stable | (a) count differs | 336 | 0 | 0 | 0 | 0 | 0 | 336 |
| stable | (b) position differs | 336 | 0 | 0 | 0 | 0 | 0 | 336 |
| stable | (a) or (b) | 336 | 0 | 0 | 0 | 0 | 0 | 336 |
| stable | (a), or (b) on a shared key | 336 | 0 | 0 | 0 | 0 | 0 | 336 |
| deferred | (a) count differs | 336 | 276 | 0 | 0 | 0 | 276 | 60 |
| deferred | (b) position differs | 336 | 276 | 324 | 264 | 60 | 12 | 0 |
| deferred | (a) or (b) | 336 | 276 | 324 | 264 | 60 | 12 | 0 |
| deferred | (a), or (b) on a shared key | 336 | 276 | 264 | 264 | 0 | 12 | 60 |
| interactive-only | (a) count differs | 348 | 264 | 264 | 264 | 0 | 0 | 84 |
| interactive-only | (b) position differs | 348 | 264 | 96 | 12 | 84 | 252 | 0 |
| interactive-only | (a) or (b) | 348 | 264 | 348 | 264 | 84 | 0 | 0 |
| interactive-only | (a), or (b) on a shared key | 348 | 264 | 288 | 264 | 24 | 0 | 60 |

### Signals per key

The same signals read per key and measured run, as a Library diagnostic naming the component and key would report them. A key is *mis-paired* when any of its controls is; it is *flagged* when the signal fired for the key or for any of its claims. *Shared* keys are those persisted or claimed more than once in the run.

| Variant | Keys | Signal | Mis-paired | Flagged | True positives | False positives | False negatives | Shared keys flagged / mis-paired | Unique keys flagged / mis-paired |
|---|---|---|---|---|---|---|---|---|---|
| stable | 84 | (a) | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
| stable | 84 | (b) | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
| stable | 84 | (a) or (b) | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
| stable | 84 | (a), or (b) on a shared key | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
| deferred | 84 | (a) | 24 | 0 | 0 | 0 | 24 | 0 / 24 | 0 / 0 |
| deferred | 84 | (b) | 24 | 84 | 24 | 60 | 0 | 24 / 24 | 60 / 0 |
| deferred | 84 | (a) or (b) | 24 | 84 | 24 | 60 | 0 | 24 / 24 | 60 / 0 |
| deferred | 84 | (a), or (b) on a shared key | 24 | 24 | 24 | 0 | 0 | 24 / 24 | 0 / 0 |
| interactive-only | 84 | (a) | 12 | 12 | 12 | 0 | 0 | 12 / 12 | 0 / 0 |
| interactive-only | 84 | (b) | 12 | 84 | 12 | 72 | 0 | 24 / 12 | 60 / 0 |
| interactive-only | 84 | (a) or (b) | 12 | 84 | 12 | 72 | 0 | 24 / 12 | 60 / 0 |
| interactive-only | 84 | (a), or (b) on a shared key | 12 | 24 | 12 | 12 | 0 | 24 / 12 | 0 / 0 |

### Derived key rules: pairing

*Derived from recorded claim orders, not measured.* Each run's prerender and interactive claim sequences (truth label, position, measured key, member path, model type) are replayed under each rule; pairing is a deterministic function of the keys and claim orders, so this is what the allocator would have paired. *+ refusal* refuses, inside `Claim()`, an entry of a shared key whose global order differs from the claim's position; the claim becomes fresh. Cells are restored / swapped / fresh summed over the runs; *correct* counts controls with their own identity (fresh for a control with no prerender). *R0 replay* checks that replaying the measured rule reproduces every measured pairing.

- R0 (measured): Id > Name > field name > type
- R1: Id > Name > member path > type
- R2: Id > Name > field name plus model type > type

| Variant | Render mode | Runs | R0 replay = measured | R0 | R1 | R2 | R0 + refusal | R1 + refusal | R2 + refusal | Correct R0 / R1 / R2 / R0+r / R1+r / R2+r |
|---|---|---|---|---|---|---|---|---|---|---|
| stable | server | 3 | 3/3 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 84 / 84 / 84 / 84 / 84 of 84 |
| stable | wasm | 3 | 3/3 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 84 / 84 / 84 / 84 / 84 of 84 |
| stable | auto-cold | 3 | 3/3 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 84 / 84 / 84 / 84 / 84 of 84 |
| stable | auto-warm | 3 | 3/3 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 0 / 0 | 84 / 84 / 84 / 84 / 84 / 84 of 84 |
| deferred | server | 3 | 3/3 | 15 / 69 / 0 | 78 / 6 / 0 | 15 / 69 / 0 | 15 / 3 / 66 | 18 / 3 / 63 | 15 / 3 / 66 | 15 / 78 / 15 / 15 / 18 / 15 of 84 |
| deferred | wasm | 3 | 3/3 | 15 / 69 / 0 | 78 / 6 / 0 | 15 / 69 / 0 | 15 / 3 / 66 | 18 / 3 / 63 | 15 / 3 / 66 | 15 / 78 / 15 / 15 / 18 / 15 of 84 |
| deferred | auto-cold | 3 | 3/3 | 15 / 69 / 0 | 78 / 6 / 0 | 15 / 69 / 0 | 15 / 3 / 66 | 18 / 3 / 63 | 15 / 3 / 66 | 15 / 78 / 15 / 15 / 18 / 15 of 84 |
| deferred | auto-warm | 3 | 3/3 | 15 / 69 / 0 | 78 / 6 / 0 | 15 / 69 / 0 | 15 / 3 / 66 | 18 / 3 / 63 | 15 / 3 / 66 | 15 / 78 / 15 / 15 / 18 / 15 of 84 |
| interactive-only | server | 3 | 3/3 | 21 / 63 / 3 | 84 / 0 / 3 | 21 / 63 / 3 | 15 / 60 / 12 | 18 / 0 / 69 | 15 / 60 / 12 | 21 / 87 / 21 / 15 / 21 / 15 of 87 |
| interactive-only | wasm | 3 | 3/3 | 21 / 63 / 3 | 84 / 0 / 3 | 21 / 63 / 3 | 15 / 60 / 12 | 18 / 0 / 69 | 15 / 60 / 12 | 21 / 87 / 21 / 15 / 21 / 15 of 87 |
| interactive-only | auto-cold | 3 | 3/3 | 21 / 63 / 3 | 84 / 0 / 3 | 21 / 63 / 3 | 15 / 60 / 12 | 18 / 0 / 69 | 15 / 60 / 12 | 21 / 87 / 21 / 15 / 21 / 15 of 87 |
| interactive-only | auto-warm | 3 | 3/3 | 21 / 63 / 3 | 84 / 0 / 3 | 21 / 63 / 3 | 15 / 60 / 12 | 18 / 0 / 69 | 15 / 60 / 12 | 21 / 87 / 21 / 15 / 21 / 15 of 87 |

### Derived key rules: claim-time refusal

*Derived from recorded claim orders, not measured.* Per rule and variant, summed over the runs. *Mis-paired keys* have at least one control without its own identity under the rule without refusal; *caught* are those with at least one refusal. *False refusals* are refused keys with no mis-paired control. *Correctly paired lost* are controls with their own identity without refusal that refusal made fresh. *Swaps* are controls holding another control's identity, without → with refusal.

| Variant | Rule | Keys | Mis-paired keys | Caught | False refusals | Refusals | Correctly paired lost | Swaps without → with refusal |
|---|---|---|---|---|---|---|---|---|
| stable | R0 | 84 | 0 | 0 | 0 | 0 | 0 | 0 → 0 |
| stable | R1 | 96 | 0 | 0 | 0 | 0 | 0 | 0 → 0 |
| stable | R2 | 84 | 0 | 0 | 0 | 0 | 0 | 0 → 0 |
| deferred | R0 | 84 | 24 | 24 | 0 | 264 | 0 | 276 → 12 |
| deferred | R1 | 96 | 12 | 12 | 12 | 252 | 240 | 24 → 12 |
| deferred | R2 | 84 | 24 | 24 | 0 | 264 | 0 | 276 → 12 |
| interactive-only | R0 | 84 | 12 | 12 | 12 | 36 | 24 | 252 → 240 |
| interactive-only | R1 | 108 | 0 | 0 | 24 | 264 | 264 | 0 → 0 |
| interactive-only | R2 | 84 | 12 | 12 | 12 | 36 | 24 | 252 → 240 |

### Recorded member paths and model types

What each claim recorded besides its key, across all runs (neither feeds the measured key).

| Controls | Measured key | Member path | Model type |
|---|---|---|---|
| wrapper-field | `field:Text` | `_wrapperField.Text` | `Awc.Blazor.Prototype.Client.Spike.Identity.IdentitySpikeLab+Item` |
| wrapper-id | `id:identity-explicit-id` | `_wrapperId.Text` | `Awc.Blazor.Prototype.Client.Spike.Identity.IdentitySpikeLab+Item` |
| wrapper-name | `name:identity-explicit-name` | `_wrapperName.Text` | `Awc.Blazor.Prototype.Client.Spike.Identity.IdentitySpikeLab+Item` |
| wrapper-unbound, tail-unbound | `-` | — | — |
| sibling-given | `field:Given` | `_person.Given` | `Awc.Blazor.Prototype.Client.Spike.Identity.IdentitySpikeLab+Person` |
| sibling-middle | `field:Middle` | `_person.Middle` | `Awc.Blazor.Prototype.Client.Spike.Identity.IdentitySpikeLab+Person` |
| sibling-family | `field:Family` | `_person.Family` | `Awc.Blazor.Prototype.Client.Spike.Identity.IdentitySpikeLab+Person` |
| 20 loop controls | `field:Text` | `item.Text` | `Awc.Blazor.Prototype.Client.Spike.Identity.IdentitySpikeLab+Item` |
| extra-interactive-only | `field:Text` | `_extra.Text` | `Awc.Blazor.Prototype.Client.Spike.Identity.IdentitySpikeLab+Item` |

### Every run

*Identities* counts controls restored / swapped / fresh / missing. Signal (a) lists each key it fired for as persisted → claimed. *Unclaimed* counts persisted entries no control claimed. *Wrapper* is its element in prerender → interactive render, and whether its attributes differ. *Focus* is the control filled last → the Shell holding `document.activeElement` after activation.

| Run | Runtime | Identities | Own host | Own shadow root | Typed pass / fail / n/m | Unique | Signal (a) | Signal (b) | Unclaimed | Late claims | Wrapper | Focus | Console errors | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `stable/server/r1` | Server | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `stable/server/r2` | Server | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `stable/server/r3` | Server | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `deferred/server/r1` | Server | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `deferred/server/r2` | Server | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `deferred/server/r3` | Server | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/server/r1` | Server | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/server/r2` | Server | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/server/r3` | Server | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `stable/wasm/r1` | WebAssembly | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `stable/wasm/r2` | WebAssembly | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `stable/wasm/r3` | WebAssembly | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `deferred/wasm/r1` | WebAssembly | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `deferred/wasm/r2` | WebAssembly | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `deferred/wasm/r3` | WebAssembly | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/wasm/r1` | WebAssembly | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/wasm/r2` | WebAssembly | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/wasm/r3` | WebAssembly | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `stable/auto-cold/r1` | Server | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `stable/auto-cold/r2` | Server | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `stable/auto-cold/r3` | Server | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `deferred/auto-cold/r1` | Server | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `deferred/auto-cold/r2` | Server | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `deferred/auto-cold/r3` | Server | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/auto-cold/r1` | Server | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/auto-cold/r2` | Server | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/auto-cold/r3` | Server | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `stable/auto-warm/r1` | WebAssembly | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `stable/auto-warm/r2` | WebAssembly | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `stable/auto-warm/r3` | WebAssembly | 28 / 0 / 0 / 0 | 28/28 | 28/28 | 28 / 0 / 0 | pass | none | 0 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | pass |
| `deferred/auto-warm/r1` | WebAssembly | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `deferred/auto-warm/r2` | WebAssembly | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `deferred/auto-warm/r3` | WebAssembly | 5 / 23 / 0 / 0 | 5/28 | 5/28 | 5 / 23 / 0 | pass | none | 27 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/auto-warm/r1` | WebAssembly | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/auto-warm/r2` | WebAssembly | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |
| `interactive-only/auto-warm/r3` | WebAssembly | 7 / 21 / 1 / 0 | 7/28 | 7/28 | 7 / 21 / 0 | pass | `field:Text` 21 → 22 | 8 | 0 | 0 | section → div, attributes differ | tail-unbound → none (body) | 0 | fail |

### Mis-paired controls in `stable`

None in any run.

### Mis-paired controls in the stress variants

Grouped across render modes and repetitions; identities differ per run and are in the JSON. *Took identity of* names the control whose prerender identity it received; *Host of*, the control whose prerendered host its Shell holds; *Shadow of*, the control whose prerendered shadow root that host carries.

| Variant | Control | Prerender key # ordinal | Interactive key # ordinal | Class | Took identity of | Host of | Shadow of | Text shown | Signal (a) | Signal (b) | Runs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| deferred | wrapper-field | `field:Text#20` | `field:Text#0` | swapped | loop-00 | loop-00 | loop-00 | loop-00 | — | fired | 12/12 (all) |
| deferred | wrapper-unbound | `-#1` | `-#0` | swapped | tail-unbound | tail-unbound | tail-unbound | tail-unbound | — | fired | 12/12 (all) |
| deferred | loop-00 | `field:Text#0` | `field:Text#1` | swapped | loop-01 | loop-01 | loop-01 | loop-01 | — | fired | 12/12 (all) |
| deferred | loop-01 | `field:Text#1` | `field:Text#2` | swapped | loop-02 | loop-02 | loop-02 | loop-02 | — | fired | 12/12 (all) |
| deferred | loop-02 | `field:Text#2` | `field:Text#3` | swapped | loop-03 | loop-03 | loop-03 | loop-03 | — | fired | 12/12 (all) |
| deferred | loop-03 | `field:Text#3` | `field:Text#4` | swapped | loop-04 | loop-04 | loop-04 | loop-04 | — | fired | 12/12 (all) |
| deferred | loop-04 | `field:Text#4` | `field:Text#5` | swapped | loop-05 | loop-05 | loop-05 | loop-05 | — | fired | 12/12 (all) |
| deferred | loop-05 | `field:Text#5` | `field:Text#6` | swapped | loop-06 | loop-06 | loop-06 | loop-06 | — | fired | 12/12 (all) |
| deferred | loop-06 | `field:Text#6` | `field:Text#7` | swapped | loop-07 | loop-07 | loop-07 | loop-07 | — | fired | 12/12 (all) |
| deferred | loop-07 | `field:Text#7` | `field:Text#8` | swapped | loop-08 | loop-08 | loop-08 | loop-08 | — | fired | 12/12 (all) |
| deferred | loop-08 | `field:Text#8` | `field:Text#9` | swapped | loop-09 | loop-09 | loop-09 | loop-09 | — | fired | 12/12 (all) |
| deferred | loop-09 | `field:Text#9` | `field:Text#10` | swapped | loop-10 | loop-10 | loop-10 | loop-10 | — | fired | 12/12 (all) |
| deferred | loop-10 | `field:Text#10` | `field:Text#11` | swapped | loop-11 | loop-11 | loop-11 | loop-11 | — | fired | 12/12 (all) |
| deferred | loop-11 | `field:Text#11` | `field:Text#12` | swapped | loop-12 | loop-12 | loop-12 | loop-12 | — | fired | 12/12 (all) |
| deferred | loop-12 | `field:Text#12` | `field:Text#13` | swapped | loop-13 | loop-13 | loop-13 | loop-13 | — | fired | 12/12 (all) |
| deferred | loop-13 | `field:Text#13` | `field:Text#14` | swapped | loop-14 | loop-14 | loop-14 | loop-14 | — | fired | 12/12 (all) |
| deferred | loop-14 | `field:Text#14` | `field:Text#15` | swapped | loop-15 | loop-15 | loop-15 | loop-15 | — | fired | 12/12 (all) |
| deferred | loop-15 | `field:Text#15` | `field:Text#16` | swapped | loop-16 | loop-16 | loop-16 | loop-16 | — | fired | 12/12 (all) |
| deferred | loop-16 | `field:Text#16` | `field:Text#17` | swapped | loop-17 | loop-17 | loop-17 | loop-17 | — | fired | 12/12 (all) |
| deferred | loop-17 | `field:Text#17` | `field:Text#18` | swapped | loop-18 | loop-18 | loop-18 | loop-18 | — | fired | 12/12 (all) |
| deferred | loop-18 | `field:Text#18` | `field:Text#19` | swapped | loop-19 | loop-19 | loop-19 | loop-19 | — | fired | 12/12 (all) |
| deferred | loop-19 | `field:Text#19` | `field:Text#20` | swapped | wrapper-field | wrapper-field | wrapper-field | wrapper-field | — | fired | 12/12 (all) |
| deferred | tail-unbound | `-#0` | `-#1` | swapped | wrapper-unbound | wrapper-unbound | wrapper-unbound | wrapper-unbound | — | — | 12/12 (all) |
| interactive-only | extra-interactive-only | — | `field:Text#0` | swapped | wrapper-field | wrapper-field | wrapper-field | wrapper-field | fired | — | 12/12 (all) |
| interactive-only | wrapper-field | `field:Text#0` | `field:Text#1` | swapped | loop-00 | loop-00 | loop-00 | loop-00 | fired | fired | 12/12 (all) |
| interactive-only | loop-00 | `field:Text#1` | `field:Text#2` | swapped | loop-01 | loop-01 | loop-01 | loop-01 | fired | — | 12/12 (all) |
| interactive-only | loop-01 | `field:Text#2` | `field:Text#3` | swapped | loop-02 | loop-02 | loop-02 | loop-02 | fired | — | 12/12 (all) |
| interactive-only | loop-02 | `field:Text#3` | `field:Text#4` | swapped | loop-03 | loop-03 | loop-03 | loop-03 | fired | — | 12/12 (all) |
| interactive-only | loop-03 | `field:Text#4` | `field:Text#5` | swapped | loop-04 | loop-04 | loop-04 | loop-04 | fired | — | 12/12 (all) |
| interactive-only | loop-04 | `field:Text#5` | `field:Text#6` | swapped | loop-05 | loop-05 | loop-05 | loop-05 | fired | — | 12/12 (all) |
| interactive-only | loop-05 | `field:Text#6` | `field:Text#7` | swapped | loop-06 | loop-06 | loop-06 | loop-06 | fired | — | 12/12 (all) |
| interactive-only | loop-06 | `field:Text#7` | `field:Text#8` | swapped | loop-07 | loop-07 | loop-07 | loop-07 | fired | — | 12/12 (all) |
| interactive-only | loop-07 | `field:Text#8` | `field:Text#9` | swapped | loop-08 | loop-08 | loop-08 | loop-08 | fired | — | 12/12 (all) |
| interactive-only | loop-08 | `field:Text#9` | `field:Text#10` | swapped | loop-09 | loop-09 | loop-09 | loop-09 | fired | — | 12/12 (all) |
| interactive-only | loop-09 | `field:Text#10` | `field:Text#11` | swapped | loop-10 | loop-10 | loop-10 | loop-10 | fired | — | 12/12 (all) |
| interactive-only | loop-10 | `field:Text#11` | `field:Text#12` | swapped | loop-11 | loop-11 | loop-11 | loop-11 | fired | — | 12/12 (all) |
| interactive-only | loop-11 | `field:Text#12` | `field:Text#13` | swapped | loop-12 | loop-12 | loop-12 | loop-12 | fired | — | 12/12 (all) |
| interactive-only | loop-12 | `field:Text#13` | `field:Text#14` | swapped | loop-13 | loop-13 | loop-13 | loop-13 | fired | — | 12/12 (all) |
| interactive-only | loop-13 | `field:Text#14` | `field:Text#15` | swapped | loop-14 | loop-14 | loop-14 | loop-14 | fired | — | 12/12 (all) |
| interactive-only | loop-14 | `field:Text#15` | `field:Text#16` | swapped | loop-15 | loop-15 | loop-15 | loop-15 | fired | — | 12/12 (all) |
| interactive-only | loop-15 | `field:Text#16` | `field:Text#17` | swapped | loop-16 | loop-16 | loop-16 | loop-16 | fired | — | 12/12 (all) |
| interactive-only | loop-16 | `field:Text#17` | `field:Text#18` | swapped | loop-17 | loop-17 | loop-17 | loop-17 | fired | — | 12/12 (all) |
| interactive-only | loop-17 | `field:Text#18` | `field:Text#19` | swapped | loop-18 | loop-18 | loop-18 | loop-18 | fired | — | 12/12 (all) |
| interactive-only | loop-18 | `field:Text#19` | `field:Text#20` | swapped | loop-19 | loop-19 | loop-19 | loop-19 | fired | — | 12/12 (all) |
| interactive-only | loop-19 | `field:Text#20` | `field:Text#21` | fresh | — | new host | new shadow root | (empty) | fired | — | 12/12 (all) |

### Typing window

Page time in milliseconds (`performance.now()` in the measured page). Typing starts once Core has upgraded every prerendered host. The window closes at the earliest of the scheduled `Blazor.start()` (`data-awc-ready` + 3000 ms), `data-blazor-started`, and Blazor's first change to the Shells. A fill whose input event is not inside the window is not measured.

| Run | Core upgraded every host | Typing began | Typing ended | Window closed | Closed by | Fills failed | Typed n/m |
|---|---|---|---|---|---|---|---|
| `stable/server/r1` | 142.4 | 144.1 | 235.5 | 3126 | scheduled Blazor.start() | 0 | 0 |
| `stable/server/r2` | 94.1 | 95.6 | 164.3 | 3082 | scheduled Blazor.start() | 0 | 0 |
| `stable/server/r3` | 89.5 | 91 | 157.5 | 3077 | scheduled Blazor.start() | 0 | 0 |
| `deferred/server/r1` | 99.9 | 101.5 | 166.3 | 3088 | scheduled Blazor.start() | 0 | 0 |
| `deferred/server/r2` | 100.9 | 102.2 | 165.9 | 3088 | scheduled Blazor.start() | 0 | 0 |
| `deferred/server/r3` | 91.8 | 93.3 | 155.8 | 3080 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/server/r1` | 91.8 | 93.3 | 160.9 | 3080 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/server/r2` | 94 | 95.4 | 158.8 | 3082 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/server/r3` | 89 | 90.5 | 154.9 | 3077 | scheduled Blazor.start() | 0 | 0 |
| `stable/wasm/r1` | 94 | 95.3 | 162.1 | 3081 | scheduled Blazor.start() | 0 | 0 |
| `stable/wasm/r2` | 98.1 | 99.6 | 165.9 | 3086 | scheduled Blazor.start() | 0 | 0 |
| `stable/wasm/r3` | 89.8 | 92 | 156.3 | 3078 | scheduled Blazor.start() | 0 | 0 |
| `deferred/wasm/r1` | 92.8 | 94.2 | 159 | 3081 | scheduled Blazor.start() | 0 | 0 |
| `deferred/wasm/r2` | 90.6 | 92 | 157.2 | 3079 | scheduled Blazor.start() | 0 | 0 |
| `deferred/wasm/r3` | 89.3 | 91.5 | 156.9 | 3075 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/wasm/r1` | 90.1 | 91.7 | 154.2 | 3079 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/wasm/r2` | 99.6 | 101 | 164.7 | 3088 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/wasm/r3` | 89.6 | 90.9 | 156.4 | 3076 | scheduled Blazor.start() | 0 | 0 |
| `stable/auto-cold/r1` | 92.4 | 93.8 | 157.5 | 3079 | scheduled Blazor.start() | 0 | 0 |
| `stable/auto-cold/r2` | 96.8 | 98.2 | 163.2 | 3085 | scheduled Blazor.start() | 0 | 0 |
| `stable/auto-cold/r3` | 94.2 | 95.7 | 159.7 | 3083 | scheduled Blazor.start() | 0 | 0 |
| `deferred/auto-cold/r1` | 87.7 | 89.2 | 153.2 | 3076 | scheduled Blazor.start() | 0 | 0 |
| `deferred/auto-cold/r2` | 101.6 | 104 | 167.1 | 3090 | scheduled Blazor.start() | 0 | 0 |
| `deferred/auto-cold/r3` | 90.2 | 92.4 | 155.2 | 3079 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/auto-cold/r1` | 93.3 | 94.6 | 161.8 | 3080 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/auto-cold/r2` | 94.7 | 96.1 | 157.5 | 3083 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/auto-cold/r3` | 89.1 | 91.2 | 153.4 | 3077 | scheduled Blazor.start() | 0 | 0 |
| `stable/auto-warm/r1` | 88.1 | 89.4 | 155.6 | 3075 | scheduled Blazor.start() | 0 | 0 |
| `stable/auto-warm/r2` | 83 | 84.4 | 147.3 | 3072 | scheduled Blazor.start() | 0 | 0 |
| `stable/auto-warm/r3` | 90.3 | 91.5 | 153.8 | 3078 | scheduled Blazor.start() | 0 | 0 |
| `deferred/auto-warm/r1` | 85.3 | 86.8 | 151.8 | 3074 | scheduled Blazor.start() | 0 | 0 |
| `deferred/auto-warm/r2` | 84.1 | 85.6 | 145 | 3072 | scheduled Blazor.start() | 0 | 0 |
| `deferred/auto-warm/r3` | 81.7 | 84 | 144.7 | 3070 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/auto-warm/r1` | 81.5 | 84.5 | 152.4 | 3070 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/auto-warm/r2` | 88.1 | 89.4 | 152.3 | 3076 | scheduled Blazor.start() | 0 | 0 |
| `interactive-only/auto-warm/r3` | 86.1 | 87.6 | 149.9 | 3075 | scheduled Blazor.start() | 0 | 0 |

### Restore window

From the allocator's report: the render mode the prerender map was persisted for, whether the interactive scope found it, and the claims made while the window was open.

| Run | Persisted for | Map found | Restored entries | Claims in window | Late claims | Unclaimed entries |
|---|---|---|---|---|---|---|
| `stable/server/r1` | InteractiveServerRenderMode | yes | 28 | 28 | 0 | none |
| `stable/server/r2` | InteractiveServerRenderMode | yes | 28 | 28 | 0 | none |
| `stable/server/r3` | InteractiveServerRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/server/r1` | InteractiveServerRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/server/r2` | InteractiveServerRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/server/r3` | InteractiveServerRenderMode | yes | 28 | 28 | 0 | none |
| `interactive-only/server/r1` | InteractiveServerRenderMode | yes | 28 | 29 | 0 | none |
| `interactive-only/server/r2` | InteractiveServerRenderMode | yes | 28 | 29 | 0 | none |
| `interactive-only/server/r3` | InteractiveServerRenderMode | yes | 28 | 29 | 0 | none |
| `stable/wasm/r1` | InteractiveWebAssemblyRenderMode | yes | 28 | 28 | 0 | none |
| `stable/wasm/r2` | InteractiveWebAssemblyRenderMode | yes | 28 | 28 | 0 | none |
| `stable/wasm/r3` | InteractiveWebAssemblyRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/wasm/r1` | InteractiveWebAssemblyRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/wasm/r2` | InteractiveWebAssemblyRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/wasm/r3` | InteractiveWebAssemblyRenderMode | yes | 28 | 28 | 0 | none |
| `interactive-only/wasm/r1` | InteractiveWebAssemblyRenderMode | yes | 28 | 29 | 0 | none |
| `interactive-only/wasm/r2` | InteractiveWebAssemblyRenderMode | yes | 28 | 29 | 0 | none |
| `interactive-only/wasm/r3` | InteractiveWebAssemblyRenderMode | yes | 28 | 29 | 0 | none |
| `stable/auto-cold/r1` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `stable/auto-cold/r2` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `stable/auto-cold/r3` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/auto-cold/r1` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/auto-cold/r2` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/auto-cold/r3` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `interactive-only/auto-cold/r1` | InteractiveAutoRenderMode | yes | 28 | 29 | 0 | none |
| `interactive-only/auto-cold/r2` | InteractiveAutoRenderMode | yes | 28 | 29 | 0 | none |
| `interactive-only/auto-cold/r3` | InteractiveAutoRenderMode | yes | 28 | 29 | 0 | none |
| `stable/auto-warm/r1` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `stable/auto-warm/r2` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `stable/auto-warm/r3` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/auto-warm/r1` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/auto-warm/r2` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `deferred/auto-warm/r3` | InteractiveAutoRenderMode | yes | 28 | 28 | 0 | none |
| `interactive-only/auto-warm/r1` | InteractiveAutoRenderMode | yes | 28 | 29 | 0 | none |
| `interactive-only/auto-warm/r2` | InteractiveAutoRenderMode | yes | 28 | 29 | 0 | none |
| `interactive-only/auto-warm/r3` | InteractiveAutoRenderMode | yes | 28 | 29 | 0 | none |

### Spike script errors

None in any run.

### Console errors

None in any run.

## Findings

### 1. FR-30's page (`stable`): measured

- **Cells:** all four `stable` cells pass, each 3/3 ([summary](#summary-per-variant-and-render-mode)).
- **Per run** ([every run](#every-run)), in every `stable` run:
  - identities 28 / 0 / 0 / 0 (restored / swapped / fresh / missing), 28/28 own hosts, and 28/28 own shadow roots;
  - every typed check measured and passed (28 / 0 / 0);
  - no signal, no unclaimed entry, and no late claim.
- **Runtime and persistence:** each run used its configured runtime: Server for Server and Auto cold, WebAssembly for WebAssembly and Auto warm. The prerender map was persisted for the page's render mode (`InteractiveServerRenderMode`, `InteractiveWebAssemblyRenderMode`, or `InteractiveAutoRenderMode`). The interactive scope found it, with 28 entries, in every run ([restore window](#restore-window)).
- **Wrapper:** what was tested is a wrapper that is markup in both passes. It is `<section>` with four attributes in prerender, and `<div>` with three different ones interactively, in all 36 runs. That difference did not change pairing: the interactive render does not diff against the prerendered markup, and no ancestor feeds the key.
  - A wrapper that is markup in one pass and a component in the other would change its controls' initialization order, as `deferred` does. That was not measured; it goes to Story 1.8.
- **Focus:** the harness left focus in `tail-unbound`, the last control it filled. After activation `document.activeElement` was `body` in all 36 runs. The spike script moves the prerendered host into the new Shell without the bridge's focus restore, so this is a property of the spike script, not of the key.

### 2. Per key source: measured

Over the 12 runs of each variant ([controls per key source](#controls-per-key-source)):

| Key source | Controls per variant | `stable` | `deferred` | `interactive-only` |
|---|---|---|---|---|
| `id` (`wrapper-id`) | 12 | 12 restored | 12 restored | 12 restored |
| `name` (`wrapper-name`) | 12 | 12 restored | 12 restored | 12 restored |
| field, distinct (`sibling-*`) | 36 | 36 restored | 36 restored | 36 restored |
| field, shared (`field:Text`) | 252; 264 in `interactive-only` | 252 restored | 252 swapped | 252 swapped, 12 fresh |
| type only (`wrapper-unbound`, `tail-unbound`) | 24 | 24 restored | 24 swapped | 24 restored |

- Every restored control also adopted its own host and shadow root and passed its typed check. Every prerendered control that was swapped or fresh failed all three.
- A field name used by only one control behaves like an explicit key.
- *Shared an identity* is 0 in every variant and key source. A swap never duplicates an identity, so neither AD-8's duplicate rule nor the registry's live-owner rule sees it.

### 3. How the stress variants mis-pair: measured

Every row of [the stress-variant table](#mis-paired-controls-in-the-stress-variants) occurred in all 12 runs of its variant, in every render mode.

- **`deferred`:** the wrapper's controls claim last in prerender (`wrapper-field` is `field:Text#20`, `wrapper-unbound` is `-#1`) and first interactively (`#0`).
  - So `wrapper-field` took `loop-00`'s identity, each `loop-NN` took the next one's, `loop-19` took `wrapper-field`'s, and the two type-only controls exchanged identities.
  - Each swapped Shell holds the other control's prerendered host, with that host's shadow root and typed text.
- **`interactive-only`:** the extra control claims `field:Text#0` and takes `wrapper-field`'s identity, host, and typed text.
  - Each later `field:Text` control moves up one ordinal.
  - `loop-19`, the 22nd claim of a key with 21 entries, gets a fresh identity and an empty new host. Its own host went to `loop-18`.
- **Typed text and model values:** in this page every control starts empty, so a swapped Shell's first snapshot finds its value equal to the adopted host's `value` attribute and writes nothing. The other control's typed text stays visible.
  - With distinct initial values, the first snapshot would write the Shell's own value and label over the adopted host's. The typed text would then be lost silently instead of showing up in the wrong control.
  - That was not measured; it goes to Story 1.8.

### 4. The two candidate signals: measured, on these variants only

Per control, over the 12 runs of each variant ([candidate signals](#candidate-mis-pairing-signals)):

- **(a), count differs,** never fired in `stable` or `deferred`. A reordering leaves the counts equal, so all 276 mis-paired `deferred` controls are false negatives. In `interactive-only` it fired for all 264 `field:Text` controls, each of them mis-paired.
- **(b), position differs:**
  - In `deferred`: 264 true positives and 60 false positives (the restored explicit and distinct-field controls, whose positions moved with the wrapper). It missed `tail-unbound` in all 12 runs, because the entry it took has its own position.
  - In `interactive-only`: 12 true positives and 84 false positives (the restored controls behind the inserted one). It missed 252 mis-paired controls, whose ordinal and position both moved by one.
- **(a), or (b) on a shared key:**
  - `deferred`: 264 true positives and no false positive.
  - `interactive-only`: 264 true positives and 24 false positives (the restored type-only pair).
- **Per key** ([signals per key](#signals-per-key)), that combination flagged every mis-paired key: 24 in `deferred` and 12 in `interactive-only`. It also flagged 12 correctly paired keys (`-` in `interactive-only`).

"(a) had no false positive" holds only for these two variants. Story 1.8 measures the cases where these signals misfire, which were not run here:

- **Appending or removing a control at the end of a shared group:** (a) flags the whole key although every earlier control is correctly paired.
- **A different-key control inserted ahead of a shared group:** (b) flags a shared key whose controls are still correctly paired. The `-` key in `interactive-only` is one measured instance.

In those cases a policy that drops or refuses a flagged key's restored state loses correctly paired input.

### 5. Other key rules: derived from recorded claim orders, not measured

Replaying each run's two claim sequences reproduces every measured pairing under the measured rule (*R0 replay = measured* is 3/3 in every cell). Over the 12 runs of each variant ([derived pairing](#derived-key-rules-pairing), [claim-time refusal](#derived-key-rules-claim-time-refusal), [recorded member paths](#recorded-member-paths-and-model-types)):

| Rule | `stable` correct | `deferred` correct | `deferred` swaps | `interactive-only` correct | `interactive-only` swaps |
|---|---|---|---|---|---|
| R0 (measured) | 336 of 336 | 60 of 336 | 276 | 84 of 348 | 252 |
| R1, member path | 336 | 312 | 24 | 348 | 0 |
| R2, field name plus model type | 336 | 60 | 276 | 84 | 252 |
| R0 + refusal | 336 | 60 | 12 | 60 | 240 |
| R1 + refusal | 336 | 72 | 12 | 84 | 0 |
| R2 + refusal | 336 | 60 | 12 | 60 | 240 |

- **R1** gives the loop its own key, `item.Text`, separate from `_wrapperField.Text` and `_extra.Text`. The loop's order is the same in both passes, so it stays paired. Only the two type-only controls, which have no expression at all, still swap in `deferred`.
- **R2** adds the model type, but every `Text` control here binds the same `Item` type, so it equals R0.
- **Refusal by global position** works against R1. In `deferred` it refuses all 20 loop claims, which are correctly paired but shifted by the wrapper's four claims: 240 lost, and 12 `item.Text` keys falsely refused. In `interactive-only` it refuses every shared-key claim behind the inserted control, the 20 loop controls and the type-only pair: 264 lost. It still misses the coincidental `tail-unbound` swap, which is why 12 swaps remain in `deferred`.
- R1 + refusal has fewer swaps than R0 in both stress variants, and at least as many correct pairings. R1 without refusal is better still: it keeps far more correct pairings, at the cost of 12 more swaps in `deferred`.

The member path comes from the consumer's code, so two loops that both write `item.Text` share a key, as do two instances of one editor component. Those cases were not derived here.

### 6. Typing window, runtimes, and errors: measured

- In every run, Core had upgraded every prerendered host by 81.5–142.4 ms of page time, and typing ended by 144.7–235.5 ms. The window closed at the scheduled `Blazor.start()`, between 3070 and 3126 ms ([typing window](#typing-window)).
- No fill failed and no typed check went unmeasured.
- No spike script error and no console error occurred in any run.

## Recommended AD-8 key rule and diagnostic

The recommendation rests on the measured `stable` and stress results and on the derived replays; R1 itself was not run as the allocator's rule. Story 1.8 builds and tests the real key and diagnostic.

**Key sources.** `Id`, then `Name`, then the value expression's member path, else the component type alone.

- This is R1, the best rule in the derived tables. The member path replaces the field name: it separates `item.Text` from `_extra.Text` and `_wrapperField.Text`, where the field name gives them all `Text`.
- **`Name`** stays a source and keeps its place between `Id` and the member path. A consumer who gives each control a distinct `Name` gets an order-independent key even inside a loop, which the member path cannot give.
  - A `Name` shared by design, as in a radio group or a repeated form, is a shared positional key like any other.
  - So is an `Id` duplicated in one scope. A duplicate `Id` is misuse and should report AWC1xxx.
  - Neither case was measured; both go to Story 1.8.
- **Indexer bindings** (`names[i]`) give unique but positional keys through `FieldIdentifier` (`field:0`, `field:1`, …), which no signal can catch. With the member path they give no path and fall back to the type. Expressions that `FieldIdentifier.Create` rejects now give no field source. Not measured.

**Ordinal and restore window.**

- A per-key ordinal counts the scope's claims of that key in initialization order. Components claim synchronously in `OnInitialized`, before any await.
- The measured window closes at the first claiming control's first `OnAfterRender`, so any later claim is fresh. That includes an `Id` control that initializes after an await in the interactive pass, which undercuts the `Id` remedy.
- Story 1.8 should keep the window for keys persisted more than once, and let a key with exactly one persisted entry claim it whenever it first appears in the scope. Not measured.

**No global-position refusal.** The derived refusal tables show it refuses correctly paired keys whenever an unrelated claim moves, and it cannot remove a coincidental swap.

**Diagnostic (AWC1xxx, per key, when the window closes).**

- It fires when (a) a key's persisted and claimed counts differ, or when (b) any claim of a key persisted or claimed more than once has a global position different from its entry's.
- It carries locating information, never values (AD-17):
  - the component type;
  - the declaring component of the value expression (the component or closure type behind the expression's constant);
  - the key source (`Id`, `Name`, member path, or type only), with the `Id`, `Name`, or member path itself;
  - the affected ordinal range, the persisted and claimed counts, and the render mode.
- It recommends an explicit `Id` or `Name`.
- Under R0 this combination flagged every mis-paired key, with 12 false positives in `interactive-only`. Its behaviour under R1 was not derived. The misfire cases above go to Story 1.8.
- Until Story 1.8 settles a policy, a flagged key's restored state should be reported and kept, not dropped. Dropping it loses correctly paired input in the misfire cases.

**Proposed AD-8 wording (for the `bmad-architecture` Update).**

| | Current AD-8 text (spine) | Proposed |
|---|---|---|
| Key | "persisted through `PersistentComponentState` under a Library-computed per-instance key: component type plus the `FieldIdentifier` field name, or the explicit `Id`/`Name`, or the consumer's serializable `@key`, plus a per-key render-order ordinal. Declarative `[PersistentState]` keys are not used." | "persisted through `PersistentComponentState`, one map per DI scope, under a Library-computed per-instance key: the component type plus the first source present — the explicit `Id`, the explicit `Name`, the value expression's member path (read with `System.Linq.Expressions`), else the type alone — plus a per-key ordinal counting the scope's claims of that key in initialization order. Components claim synchronously before any await. `@key` is not a source (a component cannot read it). Declarative `[PersistentState]` keys are not used." This changes the listed order (the field name came first) and replaces the field name with the member path. |
| Restore | (none) | "The k-th claim of a key takes the k-th persisted entry while the restore window is open (from the scope's first interactive claim until the end of the first interactive render), else a fresh GUID. A key used by more than one control is positional: it restores correctly only if prerender and the first interactive render initialize the same controls of that key in the same order." |
| Diagnostic | "A key collision within one render reports AWC1xxx; the circuit registry rejects a restored identity already owned by a live component and issues a fresh one." | "When the window closes, AWC1xxx reports each key whose persisted and claimed counts differ, or, for a key used by more than one control, any claim whose global position differs from its entry's. It names the component, the declaring component of the value expression, the key source, and the ordinal range, never values, and recommends an explicit `Id` or `Name`. A duplicate explicit `Id` in one scope reports AWC1xxx. The circuit registry rejects a restored identity already owned by a live component and issues a fresh one." Under per-key ordinals every repeated control is a collision, so "a key collision reports AWC1xxx" cannot stay. |

Open Question "Control identity for same-type siblings": answered by Story 1.20 (Chromium, Core first, full page loads).

- The AD-8 key restores every control of FR-30's page in Server, WebAssembly, and Auto.
- A key shared by several controls pairs by initialization order, and swaps silently when that order or set changes between prerender and the first interactive render.
- A member-path source removes the loop case (derived), and the per-key diagnostic above reports the rest.
- The remaining cases move to Story 1.8: appends, removals, different-key insertions, distinct initial values, a wrapper that changes between markup and component, indexers, shared `Name`s, duplicate `Id`s, static SSR islands, several roots, Enhanced navigation, and the Core-delayed order.

**Related, not measured.** AD-25's draft key also ends with "an ordinal among controls with the same key", so it presumably inherits the same order dependence across page loads.

## Unmet FR-30 consequences

FR-30's consequences in the PRD, against this evidence (Chromium, Core first, full page loads):

1. *Same Core element instance and shadow root before and after activation.* Met on FR-30's page: 28/28 own hosts and 28/28 own shadow roots in every `stable` run. In a swap, the instance and its shadow root survive inside another control's Shell.
2. *Focus, caret, and selection survive.* Focus: not met with the spike script, which lost it in all 36 runs. That comes from the script's adoption (no focus restore), not the key, and belongs to the Library's adoption (Stories 1.17 and 2.5). Caret and selection were not measured.
3. *Identity stays stable for repeated same-type siblings without `@key`, in loops, and when an ancestor's markup differs; otherwise a diagnostic names the component; FR-30's page preserves pre-activation input in all of its controls.*
   - **Identity stability:** met on that page.
   - **Input preservation: not marked met.** The typed text stays in the adopted host, but delivery to the model (`ValueChanged`) was not measured; that is Story 2.5.
   - **"Otherwise a diagnostic names the component": unmet.** AD-8 as written has only the duplicate-key AWC1xxx and the registry's live-owner rule, and neither sees a swap (0 shared identities). The per-key diagnostic above would supply it.
4. *Generated by the Library; no developer-supplied id is required.* Met while the precondition holds. Otherwise, with the measured key, only an explicit `Id`/`Name` or a distinct field kept identity correct. With a member-path key (derived), the loop needs no id, but repeated unbound controls still do.

For `bmad-correct-course`:

- **FR-30 consequence 3:**
  - state the precondition for shared keys;
  - require the per-key diagnostic (component, declaring component, key source, ordinal range, no values), recommending an explicit `Id` or `Name`;
  - split input preservation into "kept in the adopted host" (this spike) and "delivered to the model" (Story 2.5).
- **FR-30 consequence 4:** limit it to controls whose key is unique, or whose shared key meets the precondition.
- **Epic 1, Story 1.20:** its example consequence, a required `@key` diagnostic, cannot be built. Replace it with the `Id`/`Name` recommendation.
- **NFR-8:** its "unstable Control identity (FR-30)" diagnostic is the per-key diagnostic above.

## Limits of this evidence

- **Environment:** Chromium 151 only, headless, on one machine (darwin-arm64) over loopback, with .NET 10.0.15. Core loaded first in every run (`?blazorDelay=3000`), and every run was a full page load. Other engines belong to Story 1.4's matrix. The Core-delayed order and Enhanced navigation go to Story 1.8.
- **Restore window:** it closes at the first claiming control's first `OnAfterRender`, and every later claim is fresh whatever its key. An explicit-key control that initializes after an await in the interactive pass would lose its identity. No late claim occurred here.
- **Static SSR and islands:** static SSR controls on a page with interactive islands share the scope's prerender ordinal counter and global positions with the islands' controls, so they shift the islands' shared ordinals. Persistence is now registered by the first prerender claimer that has a render mode. Before this fix, a static first claimer meant nothing was persisted. Not measured.
- **Several roots in one scope:** several interactive roots, or a second page after Enhanced navigation, continue the closed window and the ordinals, so all their claims come back fresh. Not measured.
- **Coverage:** one page shape, plus one constructed reordering and one insertion. Not run:
  - appends, removals, and different-key insertions;
  - distinct initial values and indexer bindings;
  - shared `Name`s and duplicate `Id`s;
  - a wrapper that is markup in one pass and a component in the other;
  - streaming rendering and hot reload.

  All of these go to Story 1.8.
- **The wrapper is markup, not a component**, for the reason given under [Page and variants](#page-and-variants).
- **Typing:** Playwright `fill`, one input event per control. Text was read from the native input of the adopted host; delivery to the model, IME, caret, and selection were not measured.
- **Adoption:** the Story 1.3 spike script, not the Library script, so the focus result is the script's. The Library's registry, capture, and binding are not built.
- **Derived tables:** they replay the allocator's logic exactly, but they are not measurements. In particular, nothing was measured about the DOM, host, or typed-text behaviour of R1 or of refusal.
- **Repetitions:** all three repetitions of every cell gave identical counts. This page has no timing-dependent pairing, so the repetitions show stability, not a timing distribution.
- **Persisted state size and page-source visibility (NFR-6):** not measured.
- **Story 1.3 provenance:** all 26 per-file hashes recorded by the Story 1.3 run still match, and without `client/Spike/Identity/` its source hash is still `6a06e1ad…`. Its harness hashes all of `apps/test-blazor/client/Spike`, though, so a new `spike:ownership` run would now record `08cf9fba…`, and the value changes with every edit under `client/Spike/Identity/`. The harness fix is deferred to Story 5.5.

## Reproduce

Prerequisites as in `apps/test-blazor/README.md`: .NET 10 SDK, a built Core, and the built Library script (`pnpm --filter @awc-ui/blazor build`). From `apps/test-blazor`, with the lab running (`node scripts/start.mjs`):

```sh
pnpm spike:identity                              # 36 runs -> test-results/identity-spike.json and identity-spike-tables.md
node scripts/verify-identity-spike.mjs --tables  # regenerates the tables from the saved identity-spike.json only
```

`AWC_IDENTITY_VARIANTS` (`stable,deferred,interactive-only`), `AWC_IDENTITY_MODES` (`server,wasm,auto-cold,auto-warm`), and `AWC_IDENTITY_REPETITIONS` (an integer from 1 to 10) narrow a diagnostic run, which writes `identity-spike.filtered.json`. The pages are `/spike/identity/{server,wasm,auto}?variant=<variant>`.

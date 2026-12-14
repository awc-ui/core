# Blazor wrappers: adversarial review and implementation plan

Review date: 25 November 2026. Issue: [awc-ui/core #27](https://github.com/awc-ui/core/issues/27).

Reviewed branch: `codex/blazor-wrapper-prototype`, based on `5bd4f175f052e6b7c8dccb5a2f314c502422def4`, including the uncommitted `apps/test-blazor` prototype. Runtime under review: .NET SDK 10.0.404, runtime 10.0.15, local Core 1.1.0, Chromium. The customer's .NET version and hosting constraints are still unknown; .NET 10 is the explicitly agreed starting point.

## Decision

**Do not describe the prototype as production-ready.** It demonstrates a useful ownership model and several successful race protections. Adversarial review also reproduced data loss before Core upgrades, an unrecoverable same-edit retry, a startup failure without visible recovery, and a missing accessible name. These are concrete defects, not simply missing NuGet packaging.

The recommended route is to harden the three-control integration, settle the binding and prerendering contracts, extract a consumable Razor Class Library, and then expand the catalog by component family. A production-quality three-control release would be a partial delivery; issue #27 asks for all components, and should not be considered fully delivered at that point.

This review changes documentation only. Findings below are not marked fixed. No release, deployment, customer message, or package publication is part of this review.

## Evidence and limits

Three independent reviewers inspected binding/lifetime, browser hydration/recovery, and renderer/delivery. The coordinating review examined the issue, tests, accessibility, and integration of the findings. Targeted counterexamples were executed against actual source and the live local lab.

Existing successful validation remains useful:

| Evidence | What it establishes | What it does not establish |
| --- | --- | --- |
| Release build, zero warnings/errors | The current projects compile | RCL packaging, consumer installation, trimming/AOT, deployment compatibility |
| 20 bridge + 3 renderer tests | Selected protocol cases, class ownership, escaping, SSR state | A mock .NET callback does not prove the real C# retry behavior |
| 7 C# binding tests | Reset/sequence protection, cancellation cleanup, normalization | Retry of the same failed sequence, subscriber failures, shared bindings, component lifecycle |
| Server, WASM, Auto cold/Server, Auto warm/WASM in Chromium | Original hosts/shadow roots and early post-Core edits survive Blazor activation | Firefox/Safari, every startup phase, production networks, navigation, complete forms |
| Frame sampling during activation | No sampled missing/empty controls in the measured interval | No flicker throughout the complete navigation, no transient geometry/color/animation changes |
| One unmount/remount scenario | Correct entry count and continued interaction in that path | Long-running memory stability or every disposal failure |

The browser verifier starts its main sampling **after `awcReady` and fonts readiness**, at `apps/test-blazor/scripts/verify-browser.mjs:74`. Its delayed-Core test checks visibility but does not type before releasing the bundle (`:19`, `:32`). Width and height are compared at the beginning and end; intermediate geometry, text/color changes, transitions, and animations are not asserted. These limitations explain why the new pre-upgrade data-loss case passed the original suite.

Firefox and WebKit binaries were not installed in this environment at review time. No claim of cross-browser validation is made. Playwright WebKit would also not replace an actual Safari/iOS smoke test.

## Reproduced defects

P1 means a high-priority correctness/reliability/accessibility blocker for the proposed supported production scope. P2 means a concrete defect or conditional deployment limitation that must be resolved or explicitly excluded before the relevant support claim. No critical vulnerability or external exploitation was established.

### F01 — P1: input typed before Core upgrade is lost

- **Source:** `server/wwwroot/awc/bridge.mjs:293` listens to Core's `mdInput`/`mdChange`, while `bootstrap.mjs:5`–`:13` waits for Core readiness. (Story 1.2 ported the prototype `bridge.mjs` to `packages/blazor/client/src/bridge.ts`; this is the `mdInput`/`mdChange` listener in `createEntry`.) Paths in this section are relative to `apps/test-blazor` unless specified otherwise.
- **Reproduction:** hold the `awc-text-field.entry*.js` response; enter `User typed before Core` in the already-visible native SSR input; release the bundle and allow Blazor to activate.
- **Actual:** both the input and .NET model become `Hello from SSR`. Input after `awcReady` is preserved, which is a different interval.
- **Required change:** capture and version native pre-upgrade edits before the relevant bundles execute. Transfer the draft, selection, and composition state through Core upgrade and Blazor attachment. Deduplicate native and Core notifications so one edit is not delivered twice. Define the policy for autofill and input that predates bridge installation.
- **Acceptance:** keyboard input, paste, replacement, deletion, autofill, and composition during delayed registration/entry downloads; latest text and selection survive; one logical change is committed; a later explicit reset still wins. Test each startup boundary separately.

### F02 — P1: retrying the same failed edit cannot recover

- **Source:** `client/Interop/AwcBinding.cs:37`–`:53`, `server/wwwroot/awc/bridge.mjs:207`–`:220`. (Story 1.2 ported the prototype `bridge.mjs` to `packages/blazor/client/src/bridge.ts`; these lines are the acknowledgement handling and failure `catch` in `pump`.)
- **Reproduction:** accept epoch 0/sequence 1; make `ValidateAsync` throw or cancel; retry the same epoch/sequence after the cause is resolved.
- **Actual:** `_lastReceivedSequence` was already advanced. The retry is discarded before validation and returns an old acknowledgement. The bridge rejects that acknowledgement and remains blocked. Isolated results: `value=initial`, `ack=0`, `validatorCalls=1`, `discarded=1`.
- **Required change:** distinguish receipt, processing, committed/rejected result, and retryable failure. Preserve idempotent terminal results; permit a legitimate retry or return an explicit terminal rejection. Do not roll back a high-water mark blindly: a newer accepted edit must remain protected. Define behavior when the server commits but the response is lost.
- **Acceptance:** same-sequence retry after failure/cancellation; response lost before and after commit; a newer edit during retry; reset during retry; no repeated business side effects; bounded recovery. Include the actual C# state machine in the bridge integration test, not only a mock acknowledgement.

### F03 — P1: one failed Core bundle prevents the entire Blazor app from starting

- **Source:** `server/wwwroot/awc/bootstrap.mjs:6`–`:20` and `server/Components/App.razor:18`.
- **Reproduction:** abort a required Core entry bundle.
- **Actual:** readiness/start flags never complete, the app remains noninteractive, and the existing Blazor error UI is not visible. The exact framework promise behavior may differ by failure; neither a pending wait nor a rejection has a recovery policy here.
- **Required change:** explicit startup error state, deadline, and user-visible retry/reload behavior. Prefer readiness and failure isolation per control, after validating the ownership handoff without the current global barrier. Register shells/capture input before activation. Do not simply remove the `await` without buffering updates and protecting the native input.
- **Acceptance:** blocked, slow, missing, and failed loader/entry requests; unaffected controls and application navigation have a defined outcome; no silent indefinite wait; recovery does not erase drafts or duplicate subscriptions.

### F04 — P1: checkbox has visible text but no accessible name

- **Source:** `client/Wrappers/AwcCheckbox.razor:3`–`:19`.
- **Reproduction:** inspect the real Chromium accessibility snapshot after activation. `getByRole('checkbox', { name: 'Send notifications', exact: true }).count()` is 0. The tree has an unnamed checked checkbox followed by separate text.
- **Nuance:** clicking the visible label does toggle the control. That does not prove its accessible name is correct.
- **Required change:** establish an explicit supported accessible-name association with the Core host, including SSR and dynamic label updates. Extend the renderer/property contract as needed. Preserve visible-label activation, focus, and disabled semantics.
- **Acceptance:** named-role assertion before/after upgrade, after activation, and after label changes; keyboard and screen-reader smoke tests; name, role, checked/mixed, required, disabled, invalid, and description are correct. Test multiple instances and unique label IDs.

### F05 — P2: invalid renderer input is exposed as a server error

- **Source:** `server/Program.cs:27`–`:31`, `client/Interop/IAwcRenderer.cs:18`–`:20`.
- **Reproduction:** POST an unsupported property, or a value of 8,193 characters, to `/api/awc/render` with a valid control kind.
- **Actual:** Node rejects the input with 400; `EnsureSuccessStatusCode` turns it into an uncaught exception at the .NET boundary, producing 500.
- **Required change:** a typed renderer result/error contract. Validate at the public boundary if an endpoint is retained; distinguish malformed input, overload, unavailable upstream, timeout, and internal failure. Avoid stack traces and serialized field values in production errors/logs.
- **Acceptance:** deterministic 400/413/429-or-503/timeout handling, safe problem details, no circuit termination for a recoverable render error.

### F06 — P2, deployment blocker: renderer work is not bounded by the request-size limit

- **Source:** `scripts/ssr-service.mjs:8`, `:23`–`:34`; `scripts/renderer.mjs:24`–`:31`; `server/Program.cs:27`.
- **Evidence:** the service limits each incoming Node body to 64 KiB, but serializes render work into an unbounded promise queue. Cancellation and caller timeouts do not remove queued work. One permitted 100-option Select produced approximately 2.44 MB of rendered HTML in the local experiment. This demonstrates amplification, not a public attack or a production throughput result.
- **Required change:** decide whether to expose a public rendering endpoint at all. Prefer private server prerendering and evaluate local browser creation for new interactive mounts. Enforce input and output limits, admitted queue length, concurrency, time budgets, cancellation, and overload responses even for a private renderer: ordinary concurrent prerenders can also exhaust an unbounded queue. If a public endpoint is retained, add deployment-appropriate access controls. A loopback listener alone does not protect the public .NET proxy.
- **Acceptance:** sustained bounded load, slow/cancelled clients, renderer unavailable, and max-sized inputs; bounded queued jobs and memory; predictable overload; no cross-request state leakage. Never cache user-specific rendered values under a shared incomplete cache key.

### F07 — P2: a throwing change subscriber leaves processing permanently active

- **Source:** `client/Interop/AwcBinding.cs:43`–`:47`.
- **Reproduction:** attach a throwing `Changed` subscriber, then call `AcceptAsync`.
- **Actual:** `_activeRequests` increments, the notification throws before entering `try/finally`, and `IsProcessing` remains true.
- **Required change:** protect lifecycle bookkeeping independently of observer delivery, and define how observer exceptions are reported. Ensure one subscriber cannot prevent essential cleanup or strand another subscriber silently.
- **Acceptance:** throwing observer before processing, after commit, after cancellation, and during reset; processing returns to idle and error reporting is deterministic.

### F08 — P2: unexpected JS cleanup failure skips .NET cleanup

- **Source:** `client/Wrappers/AwcControlBase.cs:123`–`:149`.
- **Reproduction:** an `IJSObjectReference` throws `JSException` from `disconnect` during disposal.
- **Actual:** only disconnected/cancelled exceptions are caught; `.NET` reference/CTS cleanup is skipped. `_disposed` is already true, so a second disposal returns without correcting it. The isolated repro could still read the `DotNetObjectReference.Value` after both disposal attempts.
- **Required change:** unconditional .NET resource cleanup, independently attempted module cleanup, bounded async cleanup, and client-owned DOM cleanup. Retain the existing protection against late connect/import completion.
- **Acceptance:** failed import/connect/update/disconnect/module dispose; disposal while requests are pending; repeated mount/unmount and removal of ancestor roots; no retained .NET references, listeners, or control entries.

### F09 — P2, conditional: strict CSP breaks the initial SSR appearance

- **Source:** `server/Components/App.razor` import map, Core DSD inline styles generated by `scripts/renderer.mjs`.
- **Reproduction policy:** `script-src 'self' 'wasm-unsafe-eval'; style-src 'self'`.
- **Actual:** the browser refuses the inline import map, 12 shadow style blocks, and 6 style attributes in the tested page. In JS-disabled SSR, measured heights changed from 56→39 px for Text Field, 48→21 px for Checkbox, and 56→146.59 px for Select. Styles recovered after JS upgrade in the interactive experiment.
- **Scope:** this is evidence for that policy, not proof that every CSP breaks the app or that the default lab is broken.
- **Required change:** define supported CSP configurations and an asset/import-map/nonce or hash strategy compatible with Core shadow styles. Verify limitations at the Core layer too. Do not advertise strict-CSP compatibility by adding a blanket unsafe exception without explaining the contract.
- **Acceptance:** first render and hydration with the declared policy, no unexpected policy violations, assets available under the consumer's base path, correct appearance before JavaScript.

## Important gaps that are not demonstrated universal failures

1. **Reconnect:** forced WebSocket interruption during a delayed callback recovered in the real Server experiment; a subsequent edit worked. Ordinary offline testing also recovered. However, a genuinely rejected JS→.NET invocation sets `blocked=true`, and `retryPending()` has no application lifecycle caller. Recovery after a rejected call, a retained circuit, an expired circuit, and a new circuit must be designed/tested separately. Do not report all reconnections as broken.
2. **Shared binding and replacement:** two controls sharing one `AwcBinding` use independent local sequences against one `_lastReceivedSequence`, so equal sequences collide. The README currently asks for a stable binding instance. Specify either enforced single-owner binding or a protocol with source/session identity and a shared model revision. Replacing a binding with epoch 0 also needs a new generation, not comparison against a previous object's epoch.
3. **Normal Blazor forms:** no complete `Value`/`ValueChanged`/`ValueExpression`, `EditContext`, validation messages, field state, or submit synchronization contract exists. A callback-delay demo is not an `EditForm` integration.
4. **Runtime properties:** current updates cover value/checked/indeterminate, class, and disabled. Labels and Select options are initial-only; stable IDs are required. A public parameter must either update correctly or be explicitly immutable with diagnostics. Silently ignoring changed parameters is unsuitable for a general wrapper.
5. **Navigation:** the lab explicitly disables enhanced navigation for its links. Streaming SSR, enhanced navigation, dynamic roots, route reuse, keyed list reordering, and virtualization are not validated by the full-navigation tests.
6. **Packaging:** the projects use Web and WebAssembly app SDKs and a private npm lab; there is no consumable RCL/NuGet library or packed-consumer test. The test project is a small executable linked directly to the binding source, not a comprehensive component test suite.
7. **Generation:** the current Core manifest has 81 elements and 189 method entries, but no method return metadata. `scripts/generate-custom-elements-manifest.mjs:108`–`:113` emits method names and parameters only. Fully typed wrappers require a richer source of truth or an explicit maintained mapping.
8. **CI:** the root Blazor test shortcut runs Node tests, and root `pnpm test` can discover the workspace's Node suite through Turbo. The current CI workflow invokes neither a Blazor command nor that generic test path. There is no .NET build/binding/browser/packaging matrix or .NET SDK setup for this prototype. A passing repository CI badge would not certify these integration paths.
9. **Deployment:** root-absolute `/awc/...` imports and `<base href="/">` assume root hosting. The browser renderer endpoint is actually relative (`api/awc/render`), but inherits the hardcoded base. Asset hashes/version checks, CSP, subpaths, reverse proxies, production data-protection setup, and publish output need consumer-level verification.

## Contract decisions before scaling the wrappers

### D01 — Public binding and form semantics

Prefer an idiomatic Blazor-facing adapter with `Value`, `ValueChanged`, `ValueExpression`, and normal synchronous model assignment for ordinary editing. Keep the versioned browser projection behind that adapter. For explicit external resets and asynchronous acceptance, expose a documented revision/intent contract rather than infer intent from value equality.

**An arbitrary delayed application setter cannot be made universally safe by a wrapper:** writing an earlier value can be an obsolete callback or an intentional reset. The API needs a rule that distinguishes them. Do not market the prototype's `AwcBinding<T>` as a transparent fix for every existing `@bind-Value` handler. Keep the advanced object internal/experimental until the API decision is exercised in a realistic form.

Define these semantics in executable examples:

- Draft versus committed value; when the application model changes; whether async validation delays commitment or reports validity after commitment.
- Accepted, rejected, superseded, retryable failure, disposed, and unknown/lost-response outcomes. An error must not masquerade as an old success snapshot.
- Identity of control instance, binding generation, authoritative reset revision, and client edit sequence. Use separate identities where required; do not conflate a new binding with a reset or another control's edit.
- Idempotent retries; duplicate callbacks; response loss; reset with the same value; normalization after newer input; cancellation before and after commit.
- Single-owner versus shared binding. Default to a clear supported policy, with diagnostics for unsupported composition.
- Form submission while a draft/validation is pending: settle the latest required edits or present a bounded pending state; do not silently submit the old model. Avoid a JS/.NET mutual-await deadlock in any flush mechanism.
- No coalescing of command events such as clicks, close requests, or actions. Latest-value coalescing is a policy for suitable input values, not a universal event adapter.

Microsoft documents the responsibilities of custom inputs and `EditContext`; use those contracts as the baseline for the form adapter. [Blazor forms binding](https://learn.microsoft.com/en-us/aspnet/core/blazor/forms/binding?view=aspnetcore-10.0).

### D02 — DOM ownership and complete startup

Keep Razor responsible for the shell and JavaScript responsible for the Core subtree. Preserve Core-owned classes and styles; reconcile only consumer-owned values. Do not reintroduce Razor attribute writes that overwrite internal hydration or state classes.

Model SSR availability, capture/ownership readiness, Core registration/upgrade, and Blazor attachment as independent readiness states with explicit failure/abort paths. Core readiness and Blazor attachment may occur in either order in the proposed architecture. Capture/ownership must exist before a destructive handoff; value reconciliation must wait for the necessary per-control prerequisites. Install capture early enough for supported editable SSR. Validate whether native drafts can be reconciled before Core's first value write; if not, make the pre-interactive state explicit rather than silently accept and discard input. Test both readiness orderings rather than reinstating a global startup barrier implicitly.

Use per-control readiness/error state where possible. Validate independent Blazor startup in an experimental branch before adopting it: the same-host strategy suggests it can work, but this review has not proved every lifecycle interaction. Keep nested DSD, focus/caret, composition, and existing-node adoption tests.

For library integration, use supported JS initialization hooks and idempotent enhanced-navigation handling rather than owning the consumer app's `Blazor.start()` unconditionally. DOM cleanup must also work when .NET can no longer call JS. [JS interop and DOM cleanup](https://learn.microsoft.com/en-us/aspnet/core/blazor/javascript-interoperability/?view=aspnetcore-10.0), [enhanced-navigation initialization](https://learn.microsoft.com/en-us/aspnet/core/blazor/javascript-interoperability/static-server-rendering?view=aspnetcore-10.0).

### D03 — Prerendering and deployment architecture

Keep actual Core SSR behind a renderer interface. The first supported full-SSR provider can use a private, version-pinned Node renderer, if the customer's hosting allows it. A pure-.NET-only deployment requirement would materially change the plan and must be investigated before promising full SSR there.

For new interactive mounts, evaluate constructing the Core host locally with typed properties before attachment. Prefer it where measurements demonstrate equal initial appearance and interaction readiness with less work. A delayed lazy implementation can make bare local creation paint later or differently than supplied DSD. Compare both paths under delayed Core/CSS downloads before removing the existing SSR fallback or the public rendering endpoint from the default integration.

Do not create a second hand-maintained renderer for Core's internal shadow markup. It would duplicate component behavior/styles and create version-drift risk. A browser-only fallback may be supported, but must have its own documented startup contract; an empty custom element is not full component SSR.

### D04 — Packaging, versioning, and ownership

Proposed structure, subject to the API spike:

- `packages/blazor/src/Awc.Blazor`: RCL with public wrappers, event DTOs, binding/form adapters, JS assets, and initialization entry points.
- `packages/blazor/tests`: protocol, Razor/component, serialization, API/packaging, and consumer tests.
- `packages/blazor/generator`: metadata normalization, generated wrappers, family-specific overrides, and generation checks.
- `apps/test-blazor`: executable consumer and adversarial laboratory, using the packaged/library API.
- A separate optional SSR integration package/provider and renderer distribution, if needed; browser consumers must not accidentally depend on server-only APIs.

Bundle or explicitly pin matching Core browser assets; version the SSR provider and protocol together. A deployment must not mix a new server renderer with stale browser files. Validate the version manifest at build/startup, not merely write a version string. Include license notices, package readme, symbols/SourceLink where appropriate, repository metadata, deterministic packing, and an upgrade policy.

Library registration must not take over the consumer's Data Protection storage, environment, authentication, or transport policy. The lab's temporary key storage and forced Development environment are host-only demonstration settings, not library defaults.

Separate process liveness from SSR dependency readiness. The current `.NET /health` always reports `ok`, and Node `/health` reports `ready` without exercising rendering. Production checks must accurately expose a missing/unavailable configured renderer or incompatible assets. A consumer using only supported browser rendering must not require Node merely to pass its health checks.

Razor Class Libraries provide the supported component/static-asset packaging mechanism. [Microsoft RCL guidance](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/class-libraries?view=aspnetcore-10.0).

### D05 — Component coverage and metadata

Use generated definitions for mechanical API surface, with explicit runtime adapters for semantics. Extend metadata with method return types, event detail DTOs, nullability, enums/unions, property-vs-attribute behavior, mutable/readonly status, slots, and default values. Do not map every TypeScript type to `object` or silently drop unsupported members.

Inventory all 81 manifest elements and mark each as generated, supported/tested, dependent/internal, or explicitly deferred. Review event frequency and synchronous cancellation requirements. A .NET async callback cannot retroactively cancel a native event that already completed; client-side policies are needed where applicable.

Slots and nested components are a distinct ownership problem. Establish how Razor-rendered `RenderFragment` children can coexist with the JS-owned subtree, including updates and disposal, before generating containers, menus, tables, and overlays. Event propagation, focus trapping/restoration, portals, imperative method results, and virtualization need family-specific tests.

## Implementation sequence and acceptance gates

| Phase / suggested PR | Deliverables | Dependencies | Exit gate |
| --- | --- | --- | --- |
| 1. Characterization and contract | Turn F01–F09 into durable regressions; settle binding/reset/retry/submit semantics; support matrix and SSR-provider decision | None | Each reproduced defect has a test that fails for the current reason; decisions written and reviewed |
| 2. Startup and recovery | Native early-edit capture; readiness/failure policy; focus/IME handoff; recovery wiring; enhanced-navigation initialization | Startup contract from 1 | No lost draft at any tested startup boundary; failed assets show recoverable state; actual reconnect outcomes distinguished |
| 3. Binding and lifecycle | Idempotent result protocol; error/cancel/retry; binding generation; single-owner/shared policy; observer and disposal fixes | Binding contract from 1 | Real C#↔JS fault-injection suite passes; no stuck state or retained disposed reference |
| 4. Three production-quality form controls | `Value` API/advanced reset contract, `EditContext`, validation, pending submit, dynamic properties, accessibility, focus methods | 2 + 3 | Real forms, accepted/rejected values, keyboard/a11y, runtime labels/options, remount/navigation all pass |
| 5. RCL and SSR delivery | Library extraction, packed assets, supported initializers, private/bounded renderer, path-base/CSP/version strategy, production consumer app | Contract from 1; integrate 2–4 | Fresh app outside monorepo installs packed NuGet and publishes/runs; local mounts match the promised appearance/readiness under delayed Core/CSS before replacing SSR fallback |
| 6. Catalog generation | Rich metadata, generated typed APIs, compile examples, family adapters and complete inventory | Public API and ownership stabilized in 4/5 | No unaccounted manifest members; generated API check and family behavior tests pass |
| 7. Production qualification | Browser/mode matrix, first-paint/load budgets, lifecycle soak, renderer limits, security/CSP, release workflow and docs | 4 + 5; each family from 6 | Supported scope passes mandatory gates with reproducible artifacts |
| 8. Customer validation and stable release | Prerelease in customer's actual hosting/SDK/form flow; resolve feedback; publish/announce supported version | 7 | Customer-critical reproduction passes; clean release artifact verified; known limits and upgrade instructions published |

Phases 2 and 3 can run in parallel after the protocol/ownership decisions. Packaging, metadata inventory, and CI scaffolding can start alongside them, but public generated signatures should wait for the binding/slot contract. Do not expand 81 wrappers while changing their common state protocol underneath them.

Recommended responsibilities: one owner for .NET binding/forms, one for JS startup/recovery/ownership, one for renderer/packaging/metadata, and an independent reviewer who runs counterexamples against each integrated milestone. Separate file ownership and freeze shared interfaces before parallel implementation. Re-review changed behavior; do not count repeated green runs as independent adversarial passes.

## Required regression matrix

| Area | Minimum scenarios | Assertions |
| --- | --- | --- |
| Render modes | Server, WASM, Auto cold and warm; prerender on/off; full navigation and declared enhanced-navigation modes | Actual renderer identity, no duplicate startup, correct initial state, supported cleanup |
| Startup timing | Before bridge, before Core registration, delayed entry, Core-ready/pre-Blazor, attach, first interaction | Draft/selection/name survive; no silent edits discarded; explicit noninteractive/failure state if needed |
| Value protocol | Rapid edits, same-value reset, normalization, rejection, cancelled/throwing validator, old/new epochs, duplicate/retried/lost response | Latest intent wins; acknowledgement is coherent; no double commit or infinite blocked state |
| Connection | Slow RTT, brief socket loss, invocation rejection, never-settling callback, recovered retained circuit, expired circuit/new session | Bounded operation lifetime/logical abandonment; reset/rebind/new edit can progress; no stale replay or late abandoned result across generations |
| Composition | IME composition, cancellation, blur without end, reset during composition, paste, autofill, selection/caret | Native and model state agree; no duplicate logical events or stolen focus |
| Forms | Required/nullable values, field naming, dirty/touched/modified, validation, reset, model/EditContext replacement, pending submit | Correct model at submit and correct errors; no stale validation applied to new input |
| Properties/classes | All public parameters, changing options and selected value, class replacement, ARIA/data attributes, disabled/readonly | Core classes retained; no ignored mutable parameter; selected-value policy explicit |
| Lifecycle | Dispose during every await, failed JS cleanup, repeated remount, keyed reorder, ancestor removal, dynamic roots | Counts/resources return to baseline; no late mutation of disposed instance |
| Navigation | Enhanced load/streamed updates, back/forward, route reuse, multiple roots, subpath hosting | No orphan/reused wrong host; correct assets and stable identity |
| Accessibility | Accessible names/descriptions/states, label activation, keyboard, focus management, zoom, RTL and declared localization | Automated checks plus manual screen-reader/Safari smoke; SSR and interactive output agree |
| SSR boundary | Escaping, bounded props/options/output, invalid JSON/input, timeout/cancel, unavailable renderer, mixed-version cache | Safe deterministic errors, bounded work, no cross-user state or unsanitized HTML |
| Packaging | Fresh consumer of packed NuGet, published assets, root/subpath, supported CSP, Release trim/AOT where promised | No monorepo-relative imports; exact assets; no missing methods after publish |

Run the data-loss/reset/retry tests in all declared render modes. Run a core subset in Chromium, Firefox, and WebKit on PRs once supported; use broader/soak matrices for scheduled or release qualification. Avoid an impractical full Cartesian product: cover critical interactions deliberately and record which combinations were actually exercised. Keep at least one real .NET+browser test for every protocol boundary that previously used a mock.

## Performance plan without reintroducing flicker

Local observations are diagnostic, not an SLA: three warm sequential `/server` responses were approximately 180.8 KB of raw HTML and 13–21 ms to read completely on this machine. The reviewer measured approximately 29.9 KB for one text control, 12.0 KB for a checkbox, 95.9 KB for a two-option Select, and 2.44 MB at 100 options. These figures include generated SSR content; they are not compressed network sizes or user-perceived startup times.

Measure separate phases: server queue time, render time, HTML bytes (raw and compressed), first visible content, Core readiness, Blazor readiness, first successful interaction, input latency, and draft-to-model acknowledgement. Record local versus throttled network/CPU and cold versus warm cache. Separate .NET runtime download cost from wrapper overhead.

Compare an equivalent plain Blazor page, native Core page, and wrapper page with 1/10/50/100 controls and representative Select sizes. Record p50/p95 and distributions over repeated runs. Set numerical budgets from the controlled baseline; do not promise an arbitrary millisecond target from the local lab.

Prioritize eliminating avoidable work:

1. Local client creation for new interactive mounts where delayed-Core/CSS comparisons prove the same promised appearance/readiness, reducing per-control HTTP/SSR requests without introducing empty mounts.
2. Bounded/batched server prerendering where compatible with Stencil's renderer; prove request isolation before adding parallelism.
3. Reduce repeated DSD/styles only with a verified styling/adoption strategy. Removing SSR content, hiding controls, or adding a fixed delay does not count as a first-display optimization.
4. Preserve single logically active value callbacks and latest-value coalescing where semantically appropriate. Define a bounded lifetime and generation-safe logical abandonment for a callback that never settles, so reset/rebind can progress. A timeout does not prove the server stopped: reconcile acknowledgements and reject late abandoned results rather than blindly duplicate side effects. Avoid per-keystroke large metadata snapshots, unnecessary .NET renders, and whole-property rewrites.
5. Share modules/assets and component styles where supported, fingerprint them, and test both matching and deliberately mismatched versions.
6. Track memory/listeners/interop references during repeated navigation and editing; a stable bridge entry count alone is insufficient.

The full first-paint regression must begin before client bootstrap, observe actual text and visual state as well as geometry, and include failed/delayed CSS, fonts, Core entry files, and Blazor assets. Preserve issue #26's rule: interaction animations must not run as initialization side effects. Explicitly test animations at upgrade, Blazor attachment, and subsequent legitimate user actions.

## Release checklist for the declared supported scope

- All reproduced data-loss/retry/accessibility defects fixed with durable regression tests; no unresolved P1 in the declared scope.
- Public binding, async validation, reset, shared ownership, and pending-submit behavior documented and exercised in real forms.
- Complete parameter/event/method/slot inventory for every advertised component; no statement that all components are supported while only three are qualified.
- Supported browser/render-mode/SDK matrix recorded; unsupported behavior is explicit, not inferred from a green Chromium run.
- NuGet artifact installed in an external clean consumer; production `dotnet publish` output tested, including matching static assets and chosen SSR provider.
- CSP, base path, failure recovery, renderer resource limits, version/cache compatibility, and deployment documentation validated.
- CI runs .NET, JS, browser, generated API, accessibility, and packed-consumer checks with retained logs/traces/screenshots.
- Upgrade guidance, license/notices, changelog, prerelease policy, rollback procedure, and maintainer ownership are ready.
- Customer hosting constraints and actual reproduction checked before promising a stable ETA or calling #27 fully delivered.

## Evidence locations and reproduction notes

These temporary paths are local review evidence, not committed regression tests:

- `/private/tmp/awc-blazor-hydration-review.mjs` and `.log`: delayed-Core input loss, failed-entry behavior, and successful forced-socket recovery.
- `/private/tmp/awc-blazor-binding-adversarial/`: C# failure/cancellation retry, subscriber exception, and shared-binding experiments.
- `/private/tmp/awc-blazor-disposal-adversarial/`: unexpected JS disconnect failure and retained .NET reference.
- `/private/tmp/awc-blazor-browser-final.log`: earlier four-scenario passing integration matrix.
- `/private/tmp/awc-blazor-unit-final.log`: earlier 23 passing Node tests.

For the accessible-name repro, navigate to `/server`, wait for `[data-interactive=true]`, then inspect the accessibility tree or execute `page.getByRole('checkbox', { name: 'Send notifications', exact: true }).count()`. Expected 1; observed 0. Keep this assertion in the future browser suite rather than rely on screenshot appearance.

For F02, a minimal reproducer creates `AwcBinding<string>("initial")`, makes `ValidateAsync` fail once, calls `AcceptAsync(new(0, 1, "edited"))`, then retries that exact change with a working validator. The current implementation retains `AckSequence == 0` and never calls the validator again.

Reference material consulted: [issue #27 and its scope](https://github.com/awc-ui/core/issues/27), [Blazor synchronization/reentrancy](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/synchronization-context?view=aspnetcore-10.0), [SignalR and reconnection](https://learn.microsoft.com/en-us/aspnet/core/blazor/fundamentals/signalr?view=aspnetcore-10.0), [CSP guidance](https://learn.microsoft.com/en-us/aspnet/core/blazor/security/content-security-policy?view=aspnetcore-10.0). Source references support framework contracts; the defects and measurements above come from the reviewed code and local experiments.

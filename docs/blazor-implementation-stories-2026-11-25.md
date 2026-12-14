# Blazor wrapper library: implementation stories

> **Superseded (2026-11-26).** The BMAD epic and story breakdown replaces this
> backlog: 13 epics and 108 stories derived from the final PRD and
> architecture spine. It is kept locally in
> `_bmad-output/planning-artifacts/epics.md`, which is excluded from git. Story
> IDs below (P1.S1 …) are historical and do not match the BMAD numbering; the
> status notes remain a record of the prototype work.

Started: 2026-11-25. Issue: [awc-ui/core #27](https://github.com/awc-ui/core/issues/27). Branch: `codex/blazor-wrapper-prototype`.

This is a dependency-ordered backlog derived from
[`docs/blazor-production-readiness-2026-11-25.md`](./blazor-production-readiness-2026-11-25.md).
Each story is small enough to review and merge independently, and names its exit
gate. Stories marked **IN PROGRESS** or **DONE** have code and evidence in this
branch; everything else is open work.

## Public API baseline

The public component surface uses `Md*` names to match the React wrapper
(`packages/react/src/components/Md*.ts`, 81 components). Examples: `MdTextField`,
`MdCheckbox`, `MdSelect`, `MdButton`, `MdDialog`. The package root and namespace
are `Awc.Blazor` / `Awc.Blazor.Components`. The prototype's current `AwcTextField`
/ `AwcCheckbox` / `AwcSelect` names in `apps/test-blazor/client/Wrappers/` remain
internal to the laboratory until story P5.S1 replaces them with the packaged
`Md*` types.

## Story index

Severity labels: **P1** = correctness/reliability/accessibility blocker for the
declared support scope, **P2** = a concrete defect or conditional deployment
limitation, **Spec** = architectural decision or contract work, **Ship** =
packaging/release work. Each story names its source finding (F01–F09) or
contract decision (D01–D05) where applicable.

### Phase 1 — Characterization and contracts

- **P1.S1** (D01) — Public binding and form contract. Write executable examples
  that fix draft-vs-committed semantics, reset policy, observer behavior,
  shared-binding rules, and submit-while-pending behavior. Exit: contract
  reviewed and merged as prose + compile-checked examples. Status: OPEN.
- **P1.S2** (D02) — Startup/hydration state machine. Specify SSR, capture,
  Core-upgrade, and Blazor-attach as distinct per-control readiness states with
  explicit failure paths. Exit: state diagram + enumerated invariants merged.
  Status: OPEN.
- **P1.S3** (D03) — SSR provider contract. Document the renderer interface and
  the version/compatibility rules between .NET, JS bridge, browser Core, and
  SSR Core. Exit: renderer interface + version-manifest spec merged. Status:
  OPEN.
- **P1.S4** (D05) — Metadata inventory for the 81 manifest elements. Audit the
  current manifest, add method-return metadata, and mark each component as
  generated / supported / dependent / deferred. Exit: machine-readable
  inventory committed. Status: OPEN.
- **P1.S5** (F02) — Durable regression for same-sequence retry after a failed
  or cancelled validation. Exit: failing test reproduces the defect for the
  current code reason, passing test after the fix. Status: **IN PROGRESS** —
  tests added and fix landed in this slice.
- **P1.S6** (F07) — Durable regression for a throwing `Changed` observer
  leaving `IsProcessing=true`. Exit: same shape as P1.S5. Status: **IN
  PROGRESS** — tests added and fix landed in this slice.
- **P1.S7** (F08) — Durable regression for unexpected JS disconnect exception
  during disposal skipping .NET cleanup. Exit: same shape, exercised against
  an `IJSObjectReference` fake that throws from `disconnect`. Status: **IN
  PROGRESS** — code fix landed in this slice; no durable regression test yet
  (needs a component test host).
- **P1.S8** (F04) — Durable accessibility regression for `MdCheckbox` named
  role. Exit: Playwright `getByRole('checkbox', { name })` assertion in the
  browser suite covers SSR, post-upgrade, and dynamic label change. Status:
  **IN PROGRESS** — the host now references its visible label through
  `aria-labelledby`, with the wrapping `<label>` kept for click activation; a
  renderer test checks the attribute. A first attempt (passing a `label`
  property, which `awc-checkbox` does not have) removed the visible text and was
  corrected on 2026-11-26. The browser named-role assertion is open work.
- **P1.S9** (F01) — Pre-upgrade native edit capture characterization. Exit:
  failing test reproduces input loss when a required Core entry is held, and a
  definition of the expected capture/replay policy. Status: **IN PROGRESS** —
  two jsdom bridge tests added (capture before Core upgrade; no capture after
  upgrade), confirmed failing before the fix and passing after. A minimal
  document-level `input` capture landed in `bridge.mjs` for text fields only
  (ported to `packages/blazor/client/src/bridge.ts` in Story 1.2, where it is
  `onPreUpgradeInput`).
  Selection/caret, paste, deletion, autofill, composition, checkbox/select, and
  a real-browser delayed-entry test remain open under P2.S1, P2.S2 and P2.S5.
- **P1.S10** (F03) — Failed-bundle startup recovery characterization. Exit:
  failing test establishes the current indefinite-wait path and the required
  visible recovery outcome. Status: OPEN.
- **P1.S11** (F05) — Renderer error contract characterization. Exit: failing
  test covering 400/413/429/503/timeout classes from the Node renderer back
  through the .NET boundary. Status: OPEN.
- **P1.S12** (F06) — Renderer bounded-work characterization. Exit: tests
  covering input size, output size, concurrency, admission queue length, and
  cancellation. Status: OPEN.
- **P1.S13** (F09) — Strict CSP compatibility characterization. Exit:
  documented supported CSP with a reproducible failure for the current import
  map and inline shadow styles. Status: OPEN.

### Phase 2 — Startup and browser recovery (F01, F03, D02)

- **P2.S1** — Native pre-upgrade input capture at the shell boundary, with
  draft, selection, and composition carried through Core upgrade and Blazor
  attach. Depends on P1.S2, P1.S9. Status: **IN PROGRESS** — minimal
  text-field value capture landed (see P1.S9); selection, composition, and
  other control kinds are open.
- **P2.S2** — Deduplication of native and Core events to avoid double commits
  after capture. Depends on P2.S1.
- **P2.S3** — Per-control readiness/error policy with user-visible,
  accessibility-correct recovery for failed Core assets. Depends on P1.S2,
  P1.S10.
- **P2.S4** — Integration through supported Blazor initialization hooks for
  both normal navigation and enhanced-navigation modes. Depends on P2.S3.
- **P2.S5** — IME/autofill/composition coverage in the characterization suite
  for the capture boundary. Depends on P2.S1.

### Phase 3 — Binding, retry, and lifecycle (D01, F02, F07, F08)

- **P3.S1** — Idempotent result protocol with explicit receipt, processing,
  committed, rejected, superseded, cancelled, and retryable-failure states.
  Depends on P1.S1, P1.S5.
- **P3.S2** — Generation-safe reset and model replacement (`Set`, binding
  replacement, EditContext model replacement). Depends on P3.S1.
- **P3.S3** — Lost-response handling (before commit and after commit), with
  bounded recovery that does not duplicate business side effects. Depends on
  P3.S1.
- **P3.S4** — Shared-binding policy: either enforce single owner with
  diagnostics, or support shared bindings with source/session identity.
  Depends on P3.S1.
- **P3.S5** — Observer exception reporting and lifecycle bookkeeping (closes
  P1.S6 and defines the observer error channel). Status: **IN PROGRESS** —
  bookkeeping fix landed and a minimal `ObserverFailed` event exists; the
  full reporting policy (who logs, how often, production redaction) is open.
- **P3.S6** — Disposal correctness under failing JS cleanup; late
  import/connect/update completion safe (closes P1.S7). Status: **IN
  PROGRESS** — disposal fix landed.
- **P3.S7** — Rejected-interop and never-settling-callback recovery. Depends
  on P3.S1.

### Phase 4 — Three complete form controls (MdTextField, MdCheckbox, MdSelect)

- **P4.S1** — Public binding API (`Value`, `ValueChanged`, `ValueExpression`)
  mapped onto the versioned protocol. Depends on P3.S1.
- **P4.S2** — `EditContext`/`EditForm` integration with validation messages,
  field state, modified/touched, reset, and pending-submit semantics. Depends
  on P4.S1.
- **P4.S3** — Dynamic public parameter updates (labels, Select options,
  disabled, class, aria-*, data-*). A changed public parameter must take
  effect or diagnose explicitly. Depends on P3.S1, P4.S1.
- **P4.S4** — Accessibility: named role, description, states, keyboard,
  focus/blur methods; smoke covered by screen readers on Safari/iOS and
  NVDA/Firefox (closes P1.S8). Depends on P4.S1, P4.S3.
- **P4.S5** — Nullable/empty values, checked/indeterminate, selected-value
  behavior when options change, focus methods. Depends on P4.S1, P4.S3.

### Phase 5 — RCL/NuGet and SSR delivery

- **P5.S1** — Extract `packages/blazor/src/Awc.Blazor/` Razor Class Library.
  Public API uses `Md*` names. Rename prototype types internally; keep the
  `apps/test-blazor` sample consuming the packaged API. Depends on P4.S1.
- **P5.S2** — Packaging: XML docs, SourceLink, deterministic pack, license and
  notices, repository metadata, NuGet symbols. Depends on P5.S1.
- **P5.S3** — Minimal documented initialization that works at root and subpath
  hosting, under supported CSP, without taking over `Blazor.start()`. Depends
  on P2.S4.
- **P5.S4** — Optional SSR integration package (version-pinned Node renderer)
  with bounded input, output, admission queue, concurrency, deadlines,
  cancellation, and typed renderer errors (closes P1.S11, P1.S12, F05, F06).
  Depends on P1.S3.
- **P5.S5** — Accurate readiness checks: liveness distinct from renderer
  readiness; browser-only consumers must not require Node. Depends on P5.S4.
- **P5.S6** — Fresh external-consumer test: `dotnet publish` of a project
  outside the monorepo that installs the generated `.nupkg` and uses `Md*`
  components in a real form, with no repository-relative source dependencies.
  Depends on P5.S2, P5.S3.

### Phase 6 — Full catalog

- **P6.S1** — Metadata normalization pipeline with explicit type/enum/event
  overrides and no silent `object` fallback. Depends on P1.S4, P4.S1.
- **P6.S2** — Generated `Md*` wrappers for basic presentation and actions
  (buttons, badges, chips, dividers, icons). Depends on P6.S1.
- **P6.S3** — Form controls beyond the three (autocomplete, date/time, color,
  slider, switch, radio, segmented). Depends on P4, P6.S1.
- **P6.S4** — Nested/slot-based components (card, list, accordion, tabs, tree)
  with explicit `RenderFragment` ownership rules. Depends on P6.S1.
- **P6.S5** — Navigation and selection (app bar, bottom sheet, tabs, menu).
  Depends on P6.S1.
- **P6.S6** — Overlays (dialog, menu, tooltip, snackbar, popover) with portals
  and focus management. Depends on P6.S1.
- **P6.S7** — Tables/data (table, data grid, pagination). Depends on P6.S1.
- **P6.S8** — Charts and imperative integrations with method result and
  Promise handling. Depends on P6.S1.

### Phase 7 — Qualification and documentation

- **P7.S1** — CI matrix: .NET build/tests, JS protocol tests, real C#↔JS
  integration tests, SSR validation, Playwright on Chromium/Firefox/WebKit,
  accessibility, generated API consistency, NuGet pack, clean external
  consumer publish. Depends on P5.S6, P6.
- **P7.S2** — Performance: separate SSR queue, raw/compressed HTML, first
  visible content, Core readiness, Blazor readiness, first interaction,
  input latency, draft-to-model ack, interop traffic, retained memory. Budgets
  derived from measured baselines, not promised milliseconds. Depends on P6.
- **P7.S3** — Documentation: install, imports, Md examples, forms and
  validation, async binding/reset, render modes, SSR provider setup, CSP and
  base-path requirements, failure recovery, known limits, upgrade guidance.
  Depends on P5, P6.

### Phase 8 — Customer validation and release

- **P8.S1** — Prerelease artifact + customer validation instructions in the
  customer's own hosting/SDK/form flow. Depends on P7.
- **P8.S2** — Resolve feedback; publish/announce supported version. Out of
  scope for this task, but tracked here for completeness.

## Ownership freeze points

The following interfaces are the "freeze shared contracts before parallel
implementation" boundaries from the review:

1. **Binding/result protocol** (`AwcBinding<T>` + `AwcClientChange<T>` + the
   JSON payload on the JS side). Must freeze after P3.S1.
2. **Shell protocol** (`<awc-blazor-host>` attributes + bridge
   `connect`/`update`/`disconnect` signatures + `Snapshot`). Must freeze after
   P2.S3.
3. **Renderer protocol** (`IAwcRenderer` + Node service request/response
   schema + typed errors). Must freeze after P5.S4.

Changes to any of these three require coordinated updates across .NET, JS, and
SSR, and should be reviewed as single units.

## Completion criteria (reproduced here for convenience)

A milestone is complete only when: implementation exists; required tests
actually ran and passed; known failures resolved or explicitly out of scope;
documentation matches behavior; review findings closed with evidence.

The production-ready milestone additionally requires: no unresolved P1 in the
declared support scope; packed NuGet consumer works outside the monorepo;
public API and binding/reset semantics stable; supported components have
complete API inventories; deployment and recovery behavior verified;
performance and first-display gates pass; CI exercises the advertised support
matrix.

Do not declare issue #27 complete while only three controls are qualified.

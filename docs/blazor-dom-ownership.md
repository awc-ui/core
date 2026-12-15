# Blazor DOM ownership: who writes the Core element

Scope: AD-5, FR-28, FR-29, FR-60 (Story 1.16). Applies to every Shell-hosted kind, starting with `MdTextField`.

A Shell-hosted Md component renders only its Shell, `<awc-shell>`. Blazor never renders the Core element inside it. The Library script owns that element, and one reconciler per control is the only code that writes consumer metadata to it (`packages/blazor/client/src/reconcile.ts`). Core writes its own state: its classes, its reflected attributes, its inline custom properties, and its shadow root. The two never write the same name: Core's classes, attributes, and inline declarations are reserved names (see [Reserved names](#reserved-names)), which the reconciler never writes.

## Where consumer metadata goes

Everything a consumer sets on an Md component goes to the Core host, never to the Shell.

| Consumer input | Lands on the Core host as |
| --- | --- |
| `class` | class tokens, added and removed one token at a time |
| `style` | inline declarations, set and removed one property at a time; a shorthand without `var()` is written as its longhands, and a shorthand whose value holds `var()` is written under the shorthand's own name |
| `id` | the host's `id` attribute |
| other attributes (`AdditionalAttributes`, `aria-*`, `data-*`, `title`, ...) | host attributes |
| Md parameters | Core properties of class `consumer` or `semantic` (AD-24) |
| forwarded events (`@onfocus`, `@onblur`, `@onkeydown`, ...) | one passive listener per event name on the host |

Each snapshot of a control carries its complete `presentation`: `class`, `style`, `attributes`, `properties`, and `events` (`packages/blazor/client/src/protocol/presentation.ts`, fixtures in `packages/blazor/protocol/fixtures/presentation.json`). The reconciler writes only what changed since the last snapshot it applied, so re-rendering a component with the same values writes nothing.

The rules it follows:

- **Class tokens are owned one by one.** On the first snapshot, the tokens already on the prerendered host that are not reserved are taken as the consumer's. After that, the reconciler owns only those tokens the consumer keeps and the tokens it added itself. A token another writer placed is never owned, so it is never removed, and a token another writer removed is no longer the reconciler's.
- **An attribute or declaration is written only while the host holds no value or the value the reconciler last wrote**, and removed only while that is still true. On the first snapshot only, a host value equal to the snapshot's is adopted. A value another writer holds is neither overwritten nor removed.
- **Properties are assigned only when they change** (on the first snapshot, only when they differ from the element). A value Core changed itself is not set again, and a parameter that is no longer set is not reset. A null enum parameter reaches Core as the value Core uses for "none" (the kind's `falsy` table, such as `false` for `clearable`).
- **Forwarded event listeners are passive.** `preventDefault()` in a forwarded handler has no effect, so no handler can cancel Core behavior such as Enter-to-submit. The Shell and the document get no listener. Focus moving inside the shadow root raises no `focus` or `blur` on the host. A handler that throws is reported as `EventNotForwarded` and never reaches Core's event dispatch.
- **Markup is data.** A value reaches the DOM only as attribute, property, or declaration text; no node or handler is ever created from it.
- **One writer per host.** Only one live reconciler may hold a Core element. What it owns outlives its release, and the next reconciler created for that element takes it over, so it can still remove a value the first one wrote.

The reconciler never replaces `className` or the whole inline style, never writes the Shell, and never creates, moves, or removes a node.

## Reserved names

The reconciler never writes, adopts, or removes a name that Core reserves:

- **Classes** follow Core's own rule, `reserved()` in `packages/core/ssr/classes-internal.mjs`: `hydrated`, the internal host class (`md-text-field` on `<awc-text-field>`), any `<host class>--*` modifier (`md-text-field--error`), and any `sc-awc-*` scoping class. The generator writes this rule for every kind, and a test checks it against Core's `reserved()`; it is not read from Core's metadata.
- **Attributes** are every attribute of a Core property of the kind, read from Core's metadata (`label`, `disabled`, `supporting-text`, and so on), Stencil's hydration annotations `s-id` and `c-id`, `slot`, the Library's own `data-awc-*` namespace, and inline handlers `on*`. A name that is not a valid ASCII attribute name is not written either. `class` and `style` are members of their own, never attributes.
- **Declarations** are the inline declarations Core writes on its host, listed by hand in the kind's generator override and checked by a test against the Core component's source. For `awc-text-field` they are `--md-text-field-focus-border-width` and `--md-text-field-focus-inset`, which Core writes when `FocusBorderWidth` is not 3. Set them through that parameter.

The generator emits the three lists for every kind as `reserved: { classes, attributes, declarations }` in `packages/blazor/client/src/generated/metadata.ts`, where a trailing `*` marks a prefix. That table is the list; regenerate it with `pnpm --filter @awc-ui/blazor generate`, never by hand.

A skipped name is reported as `ConsumerMetadataIgnored` with the component, the member (`class`, `style`, or `attribute`), and the reason, never the consumer's text:

- `reserved`: Core owns the name.
- `invalid`: the name is not a valid attribute name, or a declaration cannot be written (see the limits below).
- `held`: another writer holds the value.

Each name is reported once per control: a problem that goes away and comes back is not reported again, so a toggled class cannot use up the control's diagnostic budget. Set a Core state through its Md parameter instead (for example `Error`, not a `md-text-field--error` class).

## Selectors: the Shell sits between a container and the Core element

`awc-shell` is layout-neutral. The Library stylesheet (`packages/blazor/client/src/awc-blazor.css`, shipped as `awc-blazor.css` beside the Library script under `_content/Awc.Blazor/v/<version>/`) holds one rule, `awc-shell { display: contents }`. With it, the Shell generates no box and the Core element lays out as a child of the Shell's parent, so grid and flex containers place each field exactly as they place a raw `awc-text-field`. The Library's head component links the stylesheet (Story 1.11). Without that link, `awc-shell` is an ordinary inline element (`display: inline`), and a grid or flex container lays out the Shell instead of the field.

The DOM still has the Shell between the container and the Core element, which is a deviation from a page that writes Core elements directly. Selectors that depend on the parent or on siblings change:

| Selector | Raw `awc-text-field` | Inside `awc-shell` |
| --- | --- | --- |
| `.form > awc-text-field` | matches | **does not match** |
| `.form > awc-shell > awc-text-field` | does not match | matches |
| `.form awc-text-field` | matches | matches |
| `awc-text-field + awc-text-field`, `awc-text-field ~ awc-text-field` | match the later fields | **do not match**: the fields are not siblings |
| `awc-text-field:first-child`, `:last-child`, `:only-child`, `:nth-child()`, `:first-of-type` | match by position in the container | **match every field**: each one is the only child of its Shell |
| a Core parent's `::slotted(awc-*)` rules and `slot.assignedElements()` | see the field | **see `awc-shell`**, not the field |

Write a descendant selector (`.form awc-text-field`), or name the Shell (`.form > awc-shell > awc-text-field`, `awc-shell + awc-shell > awc-text-field`). Style the Md component through its `class` and `style`, which land on the Core host. Styles on `awc-shell` itself have no box to apply to: width, margin, padding, borders, and backgrounds on the Shell do nothing, while inherited properties such as `color` and `font` still reach the Core element. Placing a Shell-hosted field in a Core parent's slot is not supported yet (Epic 4).

## Limits

- **A consumer value that changed between prerender and activation.** The prerendered host already carries the consumer's attributes and declarations from the server render. At activation, the reconciler cannot tell those apart from values another writer put there, so it adopts only a value that equals the first snapshot's. If a consumer attribute or declaration changed between prerender and activation, the host holds a value the reconciler did not write. It is reported as `ConsumerMetadataIgnored` (`held`) and **not overwritten**.
- **A consumer value removed between prerender and activation.** An attribute or declaration the prerender wrote and the first snapshot no longer has stays on the host, and nothing reports it, for the same reason. Story 1.17 decides how the prerender hands its values over.
- Class tokens have neither limit: the host's non-reserved tokens are the baseline, and the reconciler owns them from the first snapshot.
- **A `var()` shorthand whose longhands do not share its name.** The engine leaves each longhand of such a shorthand without a value. The reconciler finds the shorthand by the longhand's hyphen prefixes (`padding-left` finds `padding`; `border-top-width` finds `border-top`, then `border`). A shorthand none of its longhands names this way, such as `inset`, `gap`, `place-items`, or `grid-area`, is reported as `invalid` and not written when its value holds `var()`. Write its longhands instead (`top`, `row-gap`, `align-items`, `grid-row-start`, ...). A declaration the engine itself rejects, such as `colr: red`, is dropped without a report, as a raw `style` attribute drops it.

## Evidence

- Script tests (Node and jsdom): `packages/blazor/tests/client/reconcile.test.mjs` covers each row of the Story 1.16 input and edge-case matrix and the review findings, replays the presentation fixtures, and scans the reconciler bundle and sources. `packages/blazor/tests/generator/generator.test.mjs` checks the reserved lists against Core's metadata, Core's `reserved()`, and the Core component's `<Host style>`.
- Browser tests: `packages/blazor/tests/browser/reconcile.spec.mjs` runs the single-writer, layout, events, markup, and `var()` shorthand checks against real Core on a fixture page without Blazor. Each scenario declares Chromium, Firefox, and WebKit. Executed on 2026-11-27 in Chromium only (Playwright 1.62.1), where all five passed. Not executed: Firefox and WebKit, whose Playwright 1.62.1 builds were not installed on that machine. Until they run, `test:browser` reports those pairs as not passed, and the claims above about focus inside the shadow root and `var()` shorthands are verified in Chromium only.
- Story 1.17 repeats these checks through Blazor and Razor: writes over 100 Razor re-renders, `@onfocus` and `@onblur` invoked through .NET, an `id` from a Razor parameter, and layout with Md components.

# AWCUI.Blazor changelog

## 2.1.3

Disconnecting a component just as a large edit finishes no longer throws
`ObjectDisposedException`. The packages now match Core 2.1.3. Update both
NuGet packages together when using server-side rendering.

## 2.1.2

Pressing Tab immediately after a selection now skips the closing menu and
moves to the next field. Reopening a menu starts a fresh typeahead search.
Update both NuGet packages together when using server-side rendering.

## 2.1.1

After you select an option with Enter or Space, `awc-select` now closes and
returns focus to its trigger, even if you select the same value again.
Pressing Tab moves to the next field. Update `AWCUI.Blazor` and
`AWCUI.Blazor.Ssr` together if you use server-side rendering.

## 2.1.0

The Core elements rendered by Blazor now use the `awc-*` prefix. Upgrade
`AWCUI.Blazor` and `AWCUI.Blazor.Ssr` together. Update direct HTML, DOM
queries, selectors and integration hooks in the same deployment. Old tag
aliases are unavailable. Razor component names, events and CSS tokens stay
the same. Use the .NET 10.0.16 servicing update or later.

## 1.3.2

Prepared first official NuGet release of the implemented typed component catalog.
The extended catalog supports Interactive Server with prerender enabled or
disabled. TextField, Checkbox, Select and Button additionally support
WebAssembly and Auto. Full Core SSR uses the matching optional AWCUI.Blazor.Ssr
package. The supported API inventory and documented limitations are unchanged
from rc.2; this release does not add the deferred advanced members or hosting
combinations.

- Install as `AWCUI.Blazor` and `AWCUI.Blazor.Ssr`. Assemblies, namespaces,
  project filenames and the `Md` API remain unchanged. Versioned static assets
  remain under `_content/Awc.Blazor/v/...`; the Blazor initializer is now
  `AWCUI.Blazor.lib.module.js`. Older `Awc.Blazor.*` candidate archives and
  qualification reports remain historical evidence, not renamed release inputs.
- Integrate current Core with a reserved 1.3.2 asset identity; the candidate
  workflow stamps Core and .NET together. Earlier local 1.1.0 archives were
  never published and are not official promotion inputs.
- Recover retained Server circuits when an edit or notification completion is
  lost, preserving subsequent edits without replaying application callbacks.
  Observe the host's default or configured reconnection handler through the
  supported Blazor initializer while retaining its UI and retry policy.

## 1.1.0-rc.2 — local candidate (not published)

- Extend the implemented typed catalog to Interactive Server with prerendering
  enabled. The matching optional SSR package supplies Core's initial shadow
  markup, values, ordered children and chart plots. Existing Server, WebAssembly
  and Auto contracts for the four baseline controls remain unchanged.
- Adopt initial hosts and keyed declarations, preserve captured native drafts,
  and expose local readiness and asset recovery. Command controls remain
  guarded until their handlers are available.
- Align Core's initial accessible names, nested editor state and table layout
  with interactive rendering. Suppress initialization entrance effects while
  preserving later interaction and ambient loading behavior.
- Validate bounded catalog snapshots and scalar render-work expansion before
  private Node rendering. Oversized snapshots use the documented fallback;
  authored values are not truncated.
- Add actual managed-to-worker, before-bootstrap, delayed-activation, input,
  appearance and clean NuGet consumer checks for the extended SSR profile.
  Record executed results against the exact two package digests.
- Keep existing typed member deferrals and non-Server catalog hosting outside
  this release. Physical device, screen-reader and hosted CI checks require
  separate evidence.

## 1.1.0-rc.1 — local candidate (not published)

- Promote the implemented typed Md catalog for Interactive Server with
  prerendering disabled. Application warning suppressions are no longer part
  of normal catalog usage. Keep all public names Md-cased.
- Retain the baseline TextField, Checkbox, Select and Button contracts for
  Server, WebAssembly and Auto, with prerendering enabled or disabled.
- Keep `Awc.Blazor` and optional `Awc.Blazor.Ssr` at the exact same version.
  The private SSR provider retains its bounded baseline projection.
- Add an independent NuGet-only catalog compile and browser smoke consumer,
  separate from the existing baseline and exhaustive qualification runners.
- Document the minimum local delivery evidence contract. Package checksums
  identify candidate execution; previous `.6` results remain baseline evidence.
- Advanced slots, exported JavaScript engine references, chart export,
  editable virtualization and further hosting combinations remain deferred.
  No physical-device, screen-reader or hosted CI result is implied.

### Implemented functionality

- `MdNumberField<TValue>` and `MdSlider<TValue>` with localized draft input, invariant numeric binding, and Core keyboard and pointer handling.

- `MdRating<TValue>` with invariant numeric form binding, nullable scores, and Core keyboard and pointer handling.

- `MdSearch` with typed query and Enter events, Core debounce, and a docked search bar.

- `MdOtpField` with masked cells, paste and completion handling, form validation, and no persisted code drafts.

- `MdAutocomplete` for Interactive Server with single-value form binding, Core filtering, typed query and selection events, and authoritative reset.

- `MdStatusDot` with typed state, size and shape, inline and logical corner layout, and labelled or decorative semantics.

- `MdSkeleton` with typed shape and loading animation, responsive sizing, and announced or decorative states.

- `MdMeter` with linear and circular geometry, named and clamped readings, and browser Intl formatting.

- `MdProgressIndicator` with linear and circular progress, accessible range and Core completion notifications.

- `MdLoadingIndicator` with typed variants, accessible labels, and Core reduced-motion behavior.

- `MdDivider` for Interactive Server with Core separator semantics, orientation, and logical insets.

- `MdAvatar` for Interactive Server with Core image fallbacks, custom sizing, and typed image notifications.

- `MdBadge` for Interactive Server with reactive Core counts, glyphs and named status.

- `MdChip` for Interactive Server with typed selection and Razor-owned removal.

- Pending buttons build their interactive content from the first accepted snapshot. Reconnect keeps the button inert until its replacement is ready, and stylesheet recovery preserves consumer-owned inertness.
- TextField and Button apply already validated presentations, and control-only DOM changes skip stylesheet rescans.
- Browser-safe Razor Class Library with typed `MdTextField`, `MdCheckbox`, `MdSelect<TValue>`, and `MdButton` wrappers over AWC Core.
- Blazor form binding, explicit asynchronous TextField acceptance and revisioned resets, submit flushing, and typed control events.
- Versioned Core and bridge assets, Browser-only prerendering, and an optional server-only `Awc.Blazor.Ssr` package for private Node rendering.
- Per-control diagnostic and recovery behavior for pre-registered Core definitions. The wrapper leaves the page's existing registration in place.
- Checkbox sends checked and mixed state in one ordered edit. Retry confirms a known acceptance without replaying a callback. This requires matching browser assets; the current control channel uses protocol 3.
- Checkbox and Select show recovery for failed edits. A late failure from a pre-reset revision leaves the current binding active.
- The SSR deployment guide documents the fresh .NET 11 publish and .NET 10 full-navigation paths for route-local WebAssembly.
- SSR queue residence and worker exchange measurements, separate from the full provider duration.
- See the [prerelease validation procedure](../../docs/blazor-prerelease-validation.md) for customer checks and rollback.

Support is limited to the implemented typed members and declared profiles. Detailed Core member deferrals remain in the catalog inventory; additional qualification is tracked separately.

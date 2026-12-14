# awc-segmented-button-set

<!-- llm:meta
tag: awc-segmented-button-set
category: actions
status: md3-mapped
m3-guidelines: https://m3.material.io/components/segmented-buttons/guidelines
form-associated: false
depends-on: none
used-by: none
accepts-children: awc-segmented-button
-->

**A choice between 2–5 exclusive options, all visible at once.** Wraps
`awc-segmented-button` children, owns the selection, and stamps each child with
its position so the fused container renders correct end caps.

> Setup, theming, density and i18n are configured once for the whole library —
> see [`main-llm.md`](../../../../../main-llm.md) at the repo root.

---

## When to use

- **2–5** mutually exclusive options that the user should see side by side:
  Day / Week / Month, List / Grid, All / Unread.
- Switching a **view or mode**, where the current state should stay visible.
- Multi-select over a small, closed set of filters (`multiselect`).

## When NOT to use

| Situation | Use instead |
|---|---|
| More than five choices | `awc-chip` set, `awc-select`, or `awc-menu` |
| Navigating between destinations or panels | `awc-tabs` / `awc-navigation-bar` |
| Running actions rather than choosing a state | `awc-button-group` |
| A form field that must submit | `awc-radio` / `awc-checkbox` |
| One default action plus variants | `awc-split-button` |
| Choosing from a long or dynamic list | `awc-select` |
| Free-form multi-select of many tags | `awc-multi-select`, `awc-chip` |

## Decision cues

| Need | Setting |
|---|---|
| One choice at a time | default (`multiselect` off) → `role="radiogroup"` |
| Several at once, and clicking again clears a choice | `multiselect` → `role="group"` |
| Compact rows | `density="-1"`…`"-4"` (0 = 40px, −4 = 24px) |
| Hide the selected checkmark | `no-checkmark` on the children |
| Pre-select an option | `selected` on that child, or assign the set’s `value` property |

## API contract

```html
<awc-segmented-button-set multiselect aria-label="View mode">
  <awc-segmented-button value="day"   label="Day" selected></awc-segmented-button>
  <awc-segmented-button value="week"  label="Week"></awc-segmented-button>
  <awc-segmented-button value="month" label="Month"></awc-segmented-button>
</awc-segmented-button-set>
```

| Prop | Attribute | Type | Default | Purpose |
|---|---|---|---|---|
| `multiselect` | `multiselect` | `boolean` | `false` | Allow several selections, and allow clearing one |
| `value` | — | `string[] \| null` | `null` | Selection model for direct children with unique, nonempty values |
| `density` | `density` | `-1` … `-4` | `0` | 0 = 40px, −1 = 36px, −2 = 32px, −3 = 28px, −4 = 24px |

Rung `0` is the uncompacted default and has no CSS rule, so `density="0"` does
nothing — it does **not** opt the set out of an inherited `data-density`
ancestor. Use `style="--md-sys-density-scale: 0"` for that.

**Slots** — `(default)`: `awc-segmented-button` children. No named slots.

**Methods** — none.

**Parts** — none; the set renders only a `<slot>`.

**Events**

| Event | Detail | Bubbles / composed | Fires |
|---|---|---|---|
| `mdChange` | `string[]` — the `value` of every selected segment, in DOM order | yes / yes | On every segment activation |

### Behavioral contract worth knowing

- Use direct `awc-segmented-button` children. The set updates positions, density
  and accessibility when its membership or mode changes.
- In the default `value = null` mode, use `selected` on children for initial
  selection. Assign an array to the set’s JavaScript `value` property for
  programmatic control. Assign `[]` to clear the selection. Assigning `null`
  keeps the current selection and returns control of initial state to the children.
- In single-select, the first direct member in DOM order whose key appears in
  the array is selected. In multiselect, each matching member is selected.
  Missing keys stay in the model until a user changes the selection. A selection
  change replaces the model with the selected keys in DOM order.
- Use `mdChange` to read the selected values after a segment activates.
  Activating an already-selected single-select segment still emits `mdChange`.
  Model assignments and membership changes are silent.
- Give the set an `aria-label`. Single-select uses a `radiogroup` with one Tab
  stop and multiselect uses a `group` with a Tab stop on each focusable segment.
  Arrow keys wrap, and Home and End move to the first and last focusable segments.
  Navigation also selects in single-select when the destination can be activated.
  Hard-disabled segments are skipped. Soft-disabled segments can receive focus
  and cannot be activated.
- The set shrink-wraps an inline row. Columns share available space and
  preserve each segment's label width. If the labels need more room, the row
  scrolls inside the set.

---

## Do / Don't

Sourced from [M3 · Segmented buttons · Guidelines](https://m3.material.io/components/segmented-buttons/guidelines).

| ✅ Do | ❌ Don't |
|---|---|
| Use for **2–5** choices | Don't exceed five segments — scope the choices or switch to chips |
| Keep labels short and similar in length | Don't let segments wrap onto a new line |
| Use a consistent label type across all segments | Don't mix icon-only and text segments in one set |
| Use icons instead of labels only when the meaning is unmistakable | Don't use ambiguous icon-only segments |
| Leave adequate margin around the set | Don't let the container reach the viewport edge |
| Cap the padding inside segments on large screens | Don't let the set span the full width of a wide pane — it becomes hard to use |
| Give the set an `aria-label` for what it controls | Don't leave a radiogroup unnamed |

---

## Patterns

```html
<!-- Single-select view switch -->
<awc-segmented-button-set aria-label="Calendar view">
  <awc-segmented-button value="day"   label="Day" selected></awc-segmented-button>
  <awc-segmented-button value="week"  label="Week"></awc-segmented-button>
  <awc-segmented-button value="month" label="Month"></awc-segmented-button>
</awc-segmented-button-set>

<script type="module">
  document.querySelector('awc-segmented-button-set')
    .addEventListener('mdChange', (e) => {
      const [view] = e.detail;   // single-select always reports exactly one
      console.log('view is now', view);
    });
</script>
```

```html
<!-- Multi-select filters: e.detail can be [] here -->
<awc-segmented-button-set multiselect aria-label="Filters" id="filters">
  <awc-segmented-button value="unread"  label="Unread"  icon="mark_email_unread"></awc-segmented-button>
  <awc-segmented-button value="starred" label="Starred" icon="star"></awc-segmented-button>
  <awc-segmented-button value="mine"    label="Mine"    icon="person"></awc-segmented-button>
</awc-segmented-button-set>

<script type="module">
  document.getElementById('filters').addEventListener('mdChange', (e) => {
    console.log('active filters:', e.detail);   // [] when nothing is on
  });
</script>
```

```html
<!-- Compact, in a dense region -->
<awc-segmented-button-set density="-2" aria-label="Layout">
  <awc-segmented-button value="list" icon="view_list" label="List" selected></awc-segmented-button>
  <awc-segmented-button value="grid" icon="grid_view" label="Grid"></awc-segmented-button>
</awc-segmented-button-set>
```

## Anti-patterns

| ❌ Wrong | ✅ Right | Why |
|---|---|---|
| Six or more segments | Cap at five, or use `awc-chip` / `awc-select` | M3's hard limit for this component. |
| `<awc-segmented-button-set value="week">` | Assign `set.value = ['week']` in JavaScript | The model is a property. |
| Setting `segment-index` / `segment-total` by hand | Let the set stamp them | Set-owned; wrong values break the end caps. |
| Wrapping children in a `<div>` for layout | Keep them direct children | Only direct children become columns and participate in selection. |
| Expecting single-select to become empty | Guard only in `multiselect` | A single-select click always ends with exactly one selection. |
| Assuming `mdChange` means the selection differed | Compare against your own state | It fires on every activation, including a no-op re-click. |
| Using it for tabs | `awc-tabs` | Segmented buttons choose a state, not a panel. |
| Mixing an icon-only segment with text segments | Pick one label type | M3 explicitly warns against this. |
| Full-width set on a wide screen | Constrain the width | M3: too much padding makes it less usable. |
| Listening to children's `mdSegmentClick` | Listen to the set's `mdChange` | The set stops that event before it can bubble to you. |
| Toggling a child's `selected` in the `mdChange` handler | Let the set own it | You would fight the write the set just made. |

## Accessibility, RTL, density, i18n

**Accessibility**
- `radiogroup` (single) / `group` (multi). Give the **set** an `aria-label`
  naming what it controls — the children name themselves via their labels.
- Icon-only segments need their own `aria-label`.
- The selected segment shows a checkmark by default, so selection isn't
  conveyed by color alone. Think twice before `no-checkmark`, especially in
  multiselect.

**RTL** — segment order and end-cap rounding flip with `dir="rtl"`.
Directional icons need swapping yourself.

**Density** — `density` maps to concrete heights: 0 = 40px, −1 = 36px,
−2 = 32px, −3 = 28px, −4 = 24px, and tapers icon size, gap and label type with
them. Below −2, verify touch targets. A child's own `density` attribute
overrides the rung the set stamps.

**i18n** — translate child `label`s. Translated labels vary in length and M3
requires similar-length, non-wrapping labels: re-check the set per locale.
On narrow layouts, users can scroll the row to reach longer labels.

## Related components

`awc-segmented-button` · `awc-button-group` · `awc-tabs` · `awc-chip` ·
`awc-radio` · `awc-select`

## Theming

The set itself reads no custom properties and exposes no CSS parts. Theme the
children with the `--md-segmented-button-*` properties documented in
[`awc-segmented-button`](../awc-segmented-button); they inherit, so setting them
on the set applies to every segment.

```css
awc-segmented-button-set.brand {
  --md-segmented-button-selected-container-color: var(--md-sys-color-tertiary-container);
  --md-segmented-button-selected-label-color: var(--md-sys-color-on-tertiary-container);
}
```

<!-- Auto Generated Below -->


## Properties

| Property      | Attribute     | Description                                                   | Type                        | Default |
| ------------- | ------------- | ------------------------------------------------------------- | --------------------------- | ------- |
| `density`     | `density`     | Density: 0 = 40px, -1 = 36px, -2 = 32px, -3 = 28px, -4 = 24px | `-1 \| -2 \| -3 \| -4 \| 0` | `0`     |
| `multiselect` | `multiselect` | Single-select or multi-select mode                            | `boolean`                   | `false` |
| `value`       | —             | Selection model for direct segments                          | `string[] \| null`         | `null`  |


## Events

| Event      | Description                                           | Type                    |
| ---------- | ----------------------------------------------------- | ----------------------- |
| `mdChange` | Reports the selection after each segment activation. | `CustomEvent<string[]>` |


----------------------------------------------

*Built with [StencilJS](https://stenciljs.com/)*

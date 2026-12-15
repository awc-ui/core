# awc-table-row

<!-- llm:meta
tag: awc-table-row
category: data
status: sub-component
parent: awc-table-head, awc-table-body, awc-table-foot
standalone: false
m3-guidelines: none — M3 has no data-table page
form-associated: false
depends-on: none
used-by: none
accepts-children: awc-table-cell
-->

**One row of a `awc-table`.** A real grid box that spans the table's tracks and
lays its `awc-table-cell` children onto them with `grid-template-columns:
subgrid`, so hover, stripes, dividers, selection tint, sticky rows and focus
rings all paint on the row itself.

> 🧩 **Sub-component.** Belongs inside `awc-table-head`, `awc-table-body` or
> `awc-table-foot` (a row loose under `awc-table` is treated as a body row).

---

## When to use

- Every row of a hand-authored `awc-table`, including header and footer rows —
  the parents that own it are `awc-table-head`, `awc-table-body` and
  `awc-table-foot`.

## When NOT to use

| Situation | Use instead |
|---|---|
| A list row | `awc-list-item` |
| A collapsible section outside a table | `awc-accordion-item` |
| A card in a grid | `awc-card` |

## Decision cues

| Need | Setting |
|---|---|
| Row identity in selection events | `value="…"` |
| Row is clickable as a whole | `clickable` (+ listen for `mdRowClick`) |
| Row is excluded from the selection totals | `selectable="false"` |
| Row reveals detail | `expandable` + content in the `expanded` slot |
| Open that detail programmatically | `expanded` or `await row.toggle()` |
| Draw attention to one row | `highlight` |
| Row is inert | `disabled` |
| Head/foot styling for a row used outside `awc-table` | `rowgroup="head"` / `"foot"` |

## API contract

```html
<awc-table-body>
  <awc-table-row
    rowgroup="head|body|foot"   <!-- default: body; awc-table stamps this -->
    value="inv-1"               <!-- default: "" -->
    selected                    <!-- default: false -->
    selectable="false"          <!-- default: true -->
    clickable                   <!-- default: false -->
    disabled                    <!-- default: false -->
    expandable                  <!-- default: false -->
    expanded                    <!-- default: false -->
    highlight                   <!-- default: false -->
  >
    <awc-table-cell>Acme</awc-table-cell>
    <div slot="expanded">…detail…</div>
  </awc-table-row>
</awc-table-body>
```

**Events** (all bubble and cross shadow boundaries) — `mdRowClick`
`{ value, row }`, `mdRowSelectionChange` `{ selected, value }`,
`mdRowExpandedChange` `{ expanded }`.

**Methods** — `toggle(): Promise<void>` — flips `expanded`. It is a no-op unless
`expandable` is set.

**Slots** — the default slot takes the `awc-table-cell` children; `expanded`
takes the detail panel (rendered only when `expandable`).

**Parts** — `expanded` (the detail panel).

### Behavioral contract worth knowing

- **`rowgroup` is stamped by `awc-table`** from the wrapping rowgroup, on load and
  on every slot change — you do not have to set it. Keeping it in markup is
  still worth it for head/foot rows: the prop reflects its `body` default until
  the first stamp, so explicit markup avoids a first-paint flash.
- **`value` is the row's identity** in `awc-table`'s selection state. Without it
  the table falls back to the row's index *within the selected set*, which is
  unstable — always set a `value` on selectable rows.
- **`mdRowClick` only fires when `clickable` is set**, and it is suppressed for
  clicks that land on an interactive descendant (`awc-checkbox`, `awc-radio`,
  `awc-button`, `awc-icon-button`, `awc-switch`, `awc-fab`, `awc-chip`, `button`,
  `a`, `input`, `select`, `textarea`). A `clickable` row is a tab stop
  (`tabindex="0"`) and Enter / Space activate it when the row itself has focus.
  Keys from nested controls, links, custom elements, or editable content stay
  with that control, including across shadow roots. Already-prevented keyboard
  events are left alone; consumers do not need `stopPropagation()` on each
  action button.
- `disabled` removes the tab stop, blocks click and key activation, sets
  `aria-disabled="true"` and kills pointer events.
- **`mdRowSelectionChange` fires on every change to `selected`, programmatic
  ones included** — the parent table uses it to coordinate selection, so in
  `selection="single"` setting `selected` on one row deselects the others.
- **`selectable="false"` excludes a body row from the selection *totals*, not
  from `selectAll()`.** It drops out of `count`, `total`, `values`, `all` and
  `indeterminate` in `mdSelectionChange` / `getSelection()`, and it stops
  carrying `aria-selected`. But `selectAll()` and the select-all checkbox still set
  `selected` on it (only `disabled` is skipped), so it *will* tick and take the
  selected background. Use `disabled` for a row that must stay unchecked under
  select-all. Head and foot rows are excluded from selection automatically; you
  do not need `selectable` there.
- The row **is a real grid box** spanning all the table's tracks, unlike the
  rowgroups, which are `display: contents`. Any direct child that is not an
  `awc-table-cell` consumes a column track — put toggles, checkboxes and links
  *inside a cell*, and detail content in the `expanded` slot.
- The `expanded` panel is exposed as a full-width `role="cell"` with
  `aria-colspan` equal to the row's cell count. While collapsed it is `inert`
  and `aria-hidden`, so focusable content inside it is not tab-reachable.
- An `expandable` row carries `aria-expanded`, which is only valid inside a
  `treegrid` — `awc-table` therefore promotes itself from `role="table"` to
  `role="treegrid"` as soon as any row is expandable.
- `awc-table` also stamps `data-stripe`, `data-sticky`, `data-last`,
  `data-adjacent-foot`, `aria-rowindex` and `aria-selected` on rows. Those are
  the table's to write; do not set them yourself.

---

## Do / Don't

House rules, informed by the WAI table patterns — M3 has no data-table page.

| ✅ Do | ❌ Don't |
|---|---|
| Give every selectable row a stable `value` | Don't rely on DOM index for identity |
| Put detail content in the `expanded` slot | Don't inject a second row as the detail panel |
| Use `clickable` for a row-level action | Don't nest an `<a>` that wraps the whole row |
| Put interactive controls inside a cell | Don't drop them in as bare row children |
| Use `highlight` for one row at a time | Don't highlight half the table |
| Keep every row's cell count equal to the column count | Don't leave a short row — subgrid skews it |
| Pair `expandable` with an `awc-table-expand-toggle` | Don't leave the disclosure state unreachable |

## Patterns

```html
<awc-table id="invoices" column-template="auto 2fr 1fr" selection="multiple" label="Invoices">
  <awc-table-head>
    <awc-table-row rowgroup="head">
      <awc-table-cell head padding="checkbox"><awc-checkbox></awc-checkbox></awc-table-cell>
      <awc-table-cell head scope="col">Client</awc-table-cell>
      <awc-table-cell head scope="col" numeric>Amount</awc-table-cell>
    </awc-table-row>
  </awc-table-head>

  <awc-table-body>
    <awc-table-row value="inv-1" clickable>
      <awc-table-cell padding="checkbox"><awc-checkbox></awc-checkbox></awc-table-cell>
      <awc-table-cell>Acme Corp</awc-table-cell>
      <awc-table-cell numeric>$1,200</awc-table-cell>
    </awc-table-row>
  </awc-table-body>
</awc-table>

<script type="module">
  document.getElementById('invoices').addEventListener('mdRowClick', (e) => {
    console.log('open', e.detail.value);
  });
</script>
```

```html
<!-- Expandable detail row -->
<awc-table column-template="auto 2fr 1fr" label="Invoices">
  <awc-table-body>
    <awc-table-row value="inv-1" expandable>
      <awc-table-cell padding="checkbox">
        <awc-table-expand-toggle></awc-table-expand-toggle>
      </awc-table-cell>
      <awc-table-cell>Acme Corp</awc-table-cell>
      <awc-table-cell numeric>$1,200</awc-table-cell>
      <div slot="expanded">Line items, notes, anything.</div>
    </awc-table-row>
  </awc-table-body>
</awc-table>
```

```html
<!-- Open a detail row from code -->
<script type="module">
  const row = document.querySelector('awc-table-row[expandable]');
  await customElements.whenDefined('awc-table-row');
  await row.toggle();
  row.addEventListener('mdRowExpandedChange', (e) => console.log(e.detail.expanded));
</script>
```

## Anti-patterns

| ❌ Wrong | ✅ Right | Why |
|---|---|---|
| Selectable rows without `value` | Set a stable `value` | Otherwise `getSelection().values` reports positional indexes. |
| `awc-table-expand-toggle` as a bare row child | Put it inside an `awc-table-cell` | A non-cell child consumes a column track and skews the row. |
| Wrapping cells in a `<div>` | Cells as direct children | The subgrid only sees direct children. |
| A second row used as the detail panel | The `expanded` slot | Keeps the detail owned by, and inert with, its row. |
| `<a>` wrapping the whole row | `clickable` + `mdRowClick` | Nested interactive controls; also the row is already the tab stop. |
| Expecting `mdRowClick` from a checkbox click or nested-control keypress | Listen for the control's own event | Controls own their interaction; Enter / Space activate the row only when the row itself is focused. |
| `selectable="false"` on a foot row | Nothing needed | Foot rows are already outside the selection model. |
| Setting `aria-selected` / `data-stripe` yourself | Let `awc-table` stamp them | The table rewrites them on every sync. |
| Expecting a `density` prop here | Set `density` on `awc-table` | Row height is the table's decision. |

## Accessibility, RTL, density, i18n

**Accessibility** — the host is `role="row"`; its cells supply the cell and
columnheader roles. `aria-disabled` follows `disabled`, and `aria-expanded`
appears only on `expandable` rows (inside the `treegrid` the table promotes
itself to). `aria-selected` and `aria-rowindex` are written by `awc-table`, only
on selectable body rows of a selection-enabled table. A `clickable` row is
keyboard-activatable and shows a 2px inset focus ring — check that a sticky
header or footer does not cover it while scrolling.

**RTL** — cell order, dividers and pinning mirror with the table; the row itself
uses logical properties throughout.

**Density** — no prop here; row height comes from `awc-table`'s `density` and the
`--md-table-row-height-*` properties.

**i18n** — cell content is yours. The `expanded` panel is plain slotted content.

## Related components

`awc-table` · `awc-table-cell` · `awc-table-head` · `awc-table-body` ·
`awc-table-foot` · `awc-table-expand-toggle` · `awc-list-item`

## Theming

The row reads two custom properties directly; everything else it inherits from
`awc-table` (set the knobs there).

| Custom property | Purpose | Default |
|---|---|---|
| `--md-table-row-hover-color` | Hover state-layer color, also blended into pinned cells | `--md-sys-color-on-surface` |
| `--md-table-surface` | Opaque base behind pinned (sticky) cells | `--md-sys-color-surface` (set per variant by `awc-table-container`) |

The row **casts** `--md-table-cell-sticky-bg`, `--md-table-cell-sticky-transition`
and `--md-table-cell-pin-display` down to its slotted cells so a pinned column
matches the row's stripe / selection / hover tint. Override those on
`awc-table-cell`, not here — the row recomputes them per state.

**CSS parts** — `expanded` (the detail panel; style its padding or background
with `awc-table-row::part(expanded)`).

```css
awc-table-row::part(expanded) {
  background: var(--md-sys-color-surface-container-low);
}
```

<!-- Auto Generated Below -->


## Overview

Material Design 3 — Table Row.

A row inside a `<awc-table>` that contains `<awc-table-cell>` children.
The host is a REAL grid box that spans the table's tracks and lays its
cells on them via `grid-template-columns: subgrid` — so row hover,
stripes, dividers, selection tint, sticky rows and focus rings all work
on the row itself, and a wrong cell count skews one row, never the table.

The parent `<awc-table>` stamps context (`rowgroup`, stripe parity,
stickiness) onto the row; the row casts typography/color context down to
its cells with `::slotted()` custom properties — no observers.

Behaviors:
- `selected` — selection state (visual + ARIA)
- `disabled` — non-interactive
- `clickable` — adds keyboard activation (Enter / Space) + emits `mdRowClick`
- `expandable` — toggles an "expanded details" zone (use the `expanded` slot),
  spring-animated via the grid-rows height pattern

## Properties

| Property     | Attribute    | Description                                                                                                                                                       | Type                         | Default  |
| ------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------- |
| `clickable`  | `clickable`  | When true, treat the entire row as a button (Enter/Space activates `mdRowClick`).                                                                                 | `boolean`                    | `false`  |
| `disabled`   | `disabled`   | Disabled — row receives no hover/click handlers.                                                                                                                  | `boolean`                    | `false`  |
| `expandable` | `expandable` | Render an "expandable details" zone toggleable via `toggle()`.                                                                                                    | `boolean`                    | `false`  |
| `expanded`   | `expanded`   | Whether the expandable zone is open.                                                                                                                              | `boolean`                    | `false`  |
| `highlight`  | `highlight`  | Highlights the row using primary-container (e.g. for the focused row).                                                                                            | `boolean`                    | `false`  |
| `rowgroup`   | `rowgroup`   | Which rowgroup this row belongs to. Stamped automatically by the parent `<awc-table>` (head / body / foot) — set it manually only when using rows outside a table. | `"body" \| "foot" \| "head"` | `'body'` |
| `selectable` | `selectable` | Whether this row counts as selectable (used by `<awc-table>` selection coordination).                                                                              | `boolean`                    | `true`   |
| `selected`   | `selected`   | Selected (highlighted) state. Reflected.                                                                                                                          | `boolean`                    | `false`  |
| `value`      | `value`      | Identifier attached to selection / click events. Defaults to row index.                                                                                           | `string`                     | `''`     |


## Events

| Event                  | Description                                                                                | Type                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| `mdRowClick`           | Fired when the user clicks (or Enter/Space-activates) the row.                             | `CustomEvent<{ value: string; row: HTMLElement; }>`  |
| `mdRowExpandedChange`  | Fired when the row's expanded state changes.                                               | `CustomEvent<{ expanded: boolean; }>`                |
| `mdRowSelectionChange` | Fired when the `selected` state changes (used by `<awc-table>` for selection coordination). | `CustomEvent<{ selected: boolean; value: string; }>` |


## Methods

### `toggle() => Promise<void>`

Toggle the expanded zone.

#### Returns

Type: `Promise<void>`




## Shadow Parts

| Part         | Description |
| ------------ | ----------- |
| `"expanded"` |             |


----------------------------------------------

*Built with [StencilJS](https://stenciljs.com/)*

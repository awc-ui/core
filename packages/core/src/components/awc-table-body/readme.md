# awc-table-body

<!-- llm:meta
tag: awc-table-body
category: data
status: sub-component
parent: awc-table
standalone: false
m3-guidelines: none — M3 has no data-table page
form-associated: false
depends-on: none
used-by: none
accepts-children: awc-table-row
-->

**The data rowgroup — `<tbody>` for `awc-table`.** A marker element that groups
the data rows. `awc-table` reads it to decide which rows are body rows (striping,
selection and hover apply only to them), and it is the group the built-in FLIP
motion animates. It has no author-settable props and no box of its own.

> 🧩 **Sub-component.** Only valid inside `awc-table`.

---

## When to use

- Wrapping the data rows of a hand-authored `awc-table` — the parent that owns
  it is `awc-table`.

## When NOT to use

| Situation | Use instead |
|---|---|
| Header rows | `awc-table-head` |
| Totals / summary rows | `awc-table-foot` |
| A scroll box around the table | `awc-table-container[max-height]` |

## API contract

```html
<awc-table column-template="2fr 1fr" label="People">
  <awc-table-body>
    <awc-table-row value="1">
      <awc-table-cell>Ada</awc-table-cell>
      <awc-table-cell>Eng</awc-table-cell>
    </awc-table-row>
  </awc-table-body>
</awc-table>
```

**No author-settable props, no events, no methods and no CSS parts.**

**Slots** — one unnamed default slot; put `awc-table-row` elements in it.

**Internal props — never set these by hand:** `presentational`. `awc-table`
stamps it in `frozen-header` mode, where the body renders inside a wrapper that
is already the `role="rowgroup"`; the attribute drops this element to
`role="presentation"` so rowgroups do not nest. Setting or removing it yourself
desynchronises the ARIA tree.

### Behavioral contract worth knowing

- **`display: contents`** — the rows land on the table's own grid tracks. Do not
  try to size, pad, or scroll this element; bound `awc-table-container` (or use
  `frozen-header` on the table) instead.
- A row is a **body row** unless it sits inside `awc-table-head` or
  `awc-table-foot` — including a row placed loose under `awc-table`. Striping
  parity, hover, `aria-selected` and the selection model (`getSelection()`,
  `selectAll()`) cover exactly those rows; head and foot rows are excluded
  automatically.
- `awc-table` stamps `rowgroup="body"` on every row inside it, on load and on
  every slot change. That is also the row's default, so plain markup is already
  correct.
- The table's expressive motion (`motion="expressive"`, the default) FLIPs the
  rows of **the first `awc-table-body`** around sort and pagination changes.
- Several `awc-table-body` elements in one table are allowed, but each is a real
  rowgroup for assistive tech — and only the first one is FLIP-animated.
- Internally it relays its shadow `slotchange` as a bubbling
  `mdRowgroupSlotChange` event so `awc-table` notices row additions and reorders
  (`slotchange` is not composed). That is plumbing; you do not listen to it.

---

## Do / Don't

House rules, informed by the WAI table patterns — M3 has no data-table page.

| ✅ Do | ❌ Don't |
|---|---|
| Wrap data rows in `awc-table-body` | Don't leave rows loose under `awc-table` |
| Give each row a stable `value` | Don't rely on DOM position for identity |
| Scroll via `awc-table-container[max-height]` or `frozen-header` | Don't try to scroll this element |
| Keep one body per logical dataset | Don't split one dataset into many rowgroups for looks |
| Let it stay `display: contents` | Don't give it padding, height or `overflow` |
| Keep every row's cell count equal to the column count | Don't mix row shapes — pinning and subgrid depend on it |

## Patterns

```html
<awc-table column-template="2fr 1fr" label="People">
  <awc-table-head>
    <awc-table-row rowgroup="head">
      <awc-table-cell head scope="col">Name</awc-table-cell>
      <awc-table-cell head scope="col">Team</awc-table-cell>
    </awc-table-row>
  </awc-table-head>

  <awc-table-body>
    <awc-table-row value="1">
      <awc-table-cell head scope="row">Ada</awc-table-cell>
      <awc-table-cell>Eng</awc-table-cell>
    </awc-table-row>
    <awc-table-row value="2">
      <awc-table-cell head scope="row">Grace</awc-table-cell>
      <awc-table-cell>Research</awc-table-cell>
    </awc-table-row>
  </awc-table-body>
</awc-table>
```

```html
<!-- Rows replaced from data; the table FLIP-animates the body on sort/paging -->
<awc-table id="people" column-template="2fr 1fr" label="People">
  <awc-table-head>
    <awc-table-row rowgroup="head">
      <awc-table-cell head scope="col">Name</awc-table-cell>
      <awc-table-cell head scope="col">Team</awc-table-cell>
    </awc-table-row>
  </awc-table-head>
  <awc-table-body id="people-body"></awc-table-body>
</awc-table>

<script type="module">
  const body = document.getElementById('people-body');
  const render = (rows) => {
    body.innerHTML = rows
      .map(
        (r) =>
          `<awc-table-row value="${r.id}">` +
          `<awc-table-cell>${r.name}</awc-table-cell>` +
          `<awc-table-cell>${r.team}</awc-table-cell>` +
          `</awc-table-row>`,
      )
      .join('');
  };
  render([
    { id: '1', name: 'Ada', team: 'Eng' },
    { id: '2', name: 'Grace', team: 'Research' },
  ]);
</script>
```

## Anti-patterns

| ❌ Wrong | ✅ Right | Why |
|---|---|---|
| Padding or borders on `awc-table-body` | Style the rows/cells | It is `display: contents` — it has no box. |
| `overflow: auto` here | Bound `awc-table-container` | This element can never be a scroll box. |
| Setting `presentational` yourself | Leave it alone | It is internal; `awc-table` owns it in frozen mode. |
| Header rows inside the body | `awc-table-head` | They would be striped, hoverable and selectable. |
| Rows loose under `awc-table` | Wrap them in `awc-table-body` | They still behave as body rows, but the FLIP motion and the frozen-header rowgroup wiring both key off `awc-table-body`. |
| Expecting props | It has none you set | Marker element by design. |

## Accessibility, RTL, density, i18n

**Accessibility** — the element carries `role="rowgroup"` (or
`role="presentation"` in `frozen-header` mode, where the table's scroll wrapper
is the rowgroup instead). Row and cell semantics come from `awc-table-row` and
`awc-table-cell`; `aria-selected` is stamped by `awc-table` only on selectable
body rows of a selection-enabled table.

**RTL** — nothing of its own; the table mirrors.

**Density** — nothing of its own; row height follows `awc-table`.

**i18n** — cell text is your content.

## Related components

`awc-table` · `awc-table-head` · `awc-table-foot` · `awc-table-row` ·
`awc-table-cell`

## Theming

No custom properties of its own — its stylesheet only sets `display: contents`.
Body appearance is themed on `awc-table`:

| Custom property | Purpose | Default |
|---|---|---|
| `--md-table-stripe-color` | `striped` alternate-row overlay | `on-surface` at half the hover-layer opacity |
| `--md-table-divider-color` | Rule between rows | `--md-sys-color-outline-variant` |
| `--md-table-row-hover-color` | Row hover state-layer color | `--md-sys-color-on-surface` |
| `--md-table-row-height-standard` | Body row height | `calc(52px + density scale × 4px)` |

**CSS parts** — none.

<!-- Auto Generated Below -->


## Overview

Material Design 3 — Table Body (`<tbody>`).

Pure presentational rowgroup. Children flow into the parent grid via
`display: contents`.

----------------------------------------------

*Built with [StencilJS](https://stenciljs.com/)*

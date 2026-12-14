/**
 * Axe (WCAG 2.1 A/AA) sweep + ARIA-contract checks for the composable
 * awc-table family, mapped to the W3C WAI Tables tutorial patterns:
 *   - one header row (columnheader roles)
 *   - two headers (row headers via head scope="row")
 *   - irregular / multi-level headers (colspan groups → aria-colspan)
 *   - caption & summary association
 *   - selection state exposure (aria-selected only where meaningful)
 *   - pagination positions (aria-rowcount / aria-rowindex)
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdTable } from './awc-table';
import { MdTableHead } from '../awc-table-head/awc-table-head';
import { MdTableBody } from '../awc-table-body/awc-table-body';
import { MdTableFoot } from '../awc-table-foot/awc-table-foot';
import { MdTableRow } from '../awc-table-row/awc-table-row';
import { MdTableCell } from '../awc-table-cell/awc-table-cell';
import { MdTableSortLabel } from '../awc-table-sort-label/awc-table-sort-label';
import { runAxe, toHaveNoViolations } from '../awc-accordion/test-utils/axe-spec';

expect.extend(toHaveNoViolations);

const COMPONENTS = [
  MdTable,
  MdTableHead,
  MdTableBody,
  MdTableFoot,
  MdTableRow,
  MdTableCell,
  MdTableSortLabel,
];
const wrap = (inner: string) => `<body><h1>Page</h1><main>${inner}</main></body>`;

const create = (html: string) => newSpecPage({ components: COMPONENTS, html });

/** The table ROLE lives on the shadow structural wrapper (the host also
 *  carries caption/live-region/overlays, which the table content model
 *  forbids as children). */
const tableEl = (page: { root?: HTMLElement | null }) =>
  page.root!.shadowRoot!.querySelector('[role="table"]')!;


const ONE_HEADER = `
  <awc-table caption="Concerts">
    <awc-table-head>
      <awc-table-row>
        <awc-table-cell head>Date</awc-table-cell>
        <awc-table-cell head>Event</awc-table-cell>
        <awc-table-cell head>Venue</awc-table-cell>
      </awc-table-row>
    </awc-table-head>
    <awc-table-body>
      <awc-table-row>
        <awc-table-cell>12 Feb</awc-table-cell>
        <awc-table-cell>Waltz with Strauss</awc-table-cell>
        <awc-table-cell>Main Hall</awc-table-cell>
      </awc-table-row>
    </awc-table-body>
  </awc-table>
`;

const TWO_HEADERS = `
  <awc-table label="Delivery slots">
    <awc-table-head>
      <awc-table-row>
        <awc-table-cell></awc-table-cell>
        <awc-table-cell head>Monday</awc-table-cell>
        <awc-table-cell head>Tuesday</awc-table-cell>
      </awc-table-row>
    </awc-table-head>
    <awc-table-body>
      <awc-table-row>
        <awc-table-cell head scope="row">09:00 – 11:00</awc-table-cell>
        <awc-table-cell>Closed</awc-table-cell>
        <awc-table-cell>Open</awc-table-cell>
      </awc-table-row>
    </awc-table-body>
  </awc-table>
`;

const IRREGULAR = `
  <awc-table label="Poster availability" summary="Columns are grouped by size under each poster name." columns="4">
    <awc-table-head>
      <awc-table-row>
        <awc-table-cell></awc-table-cell>
        <awc-table-cell head scope="colgroup" colspan="3">Sizes</awc-table-cell>
      </awc-table-row>
      <awc-table-row>
        <awc-table-cell head>Poster</awc-table-cell>
        <awc-table-cell head>A2</awc-table-cell>
        <awc-table-cell head>A3</awc-table-cell>
        <awc-table-cell head>A4</awc-table-cell>
      </awc-table-row>
    </awc-table-head>
    <awc-table-body>
      <awc-table-row>
        <awc-table-cell head scope="row">Zen garden</awc-table-cell>
        <awc-table-cell>Yes</awc-table-cell>
        <awc-table-cell>Yes</awc-table-cell>
        <awc-table-cell>No</awc-table-cell>
      </awc-table-row>
    </awc-table-body>
  </awc-table>
`;

describe('awc-table · axe (WAI tables tutorial patterns)', () => {
  it('one-header table — no violations', async () => {
    const page = await create(ONE_HEADER);
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('two-headers table (row headers) — no violations', async () => {
    const page = await create(TWO_HEADERS);
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('irregular (grouped colspan) table — no violations', async () => {
    const page = await create(IRREGULAR);
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('selectable + sortable table — no violations', async () => {
    const page = await create(`
      <awc-table label="Employees" selection="multiple">
        <awc-table-head>
          <awc-table-row>
            <awc-table-cell head>
              <awc-table-sort-label column="name">Name</awc-table-sort-label>
            </awc-table-cell>
          </awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row selected><awc-table-cell>Ada</awc-table-cell></awc-table-row>
          <awc-table-row><awc-table-cell>Alan</awc-table-cell></awc-table-row>
        </awc-table-body>
      </awc-table>
    `);
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  // Expandable rows stamp aria-expanded on the ROW host — a conditional row
  // property that is valid only inside a treegrid (axe aria-conditional-attr
  // flags it on a plain table row). So the structural element promotes from
  // role="table" to role="treegrid" whenever any row is expandable.
  it('expandable-rows table promotes to role="treegrid" (rows may carry aria-expanded) — no violations', async () => {
    const page = await create(`
      <awc-table label="Files">
        <awc-table-head>
          <awc-table-row>
            <awc-table-cell head>Details</awc-table-cell>
            <awc-table-cell head>Name</awc-table-cell>
          </awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row expandable>
            <awc-table-cell></awc-table-cell>
            <awc-table-cell>Report.pdf</awc-table-cell>
            <div slot="expanded">Details about Report.pdf</div>
          </awc-table-row>
          <awc-table-row>
            <awc-table-cell></awc-table-cell>
            <awc-table-cell>Notes.txt</awc-table-cell>
          </awc-table-row>
        </awc-table-body>
      </awc-table>
    `);
    const sr = page.root!.shadowRoot!;
    expect(sr.querySelector('[role="treegrid"]')).toBeTruthy();
    expect(sr.querySelector('[role="table"]')).toBeNull();
    // aria-expanded stays on the row host (the expand-toggle mirrors it too).
    const bodyRow = page.body.querySelector('awc-table-body awc-table-row');
    expect(bodyRow!.getAttribute('aria-expanded')).toBe('false');
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  // A table with NO expandable rows stays a plain role="table".
  it('non-expandable table keeps role="table"', async () => {
    const page = await create(ONE_HEADER);
    const sr = page.root!.shadowRoot!;
    expect(sr.querySelector('[role="table"]')).toBeTruthy();
    expect(sr.querySelector('[role="treegrid"]')).toBeNull();
  });

  // Frozen header splits the table into a separate (clipped) header grid and a
  // scrollable body grid. The body scroller is a focusable tab stop (keyboard
  // scroll of the capped body), and a focusable element may not be a bare child
  // of role="table" — only rowgroup/row are allowed (axe aria-required-children).
  // So the body scroller IS the body rowgroup, and the slotted body/foot drop to
  // presentation so their rows promote into it rather than nesting a rowgroup.
  it('frozen-header table (rowgroup scroll wrapper) — valid content model, no violations', async () => {
    const page = await create(`
      <awc-table frozen-header label="Employees" column-template="1.5fr 1fr 1fr">
        <awc-table-head>
          <awc-table-row>
            <awc-table-cell head scope="col">
              <awc-table-sort-label column="name">Name</awc-table-sort-label>
            </awc-table-cell>
            <awc-table-cell head scope="col">Role</awc-table-cell>
            <awc-table-cell head scope="col" numeric>Salary</awc-table-cell>
          </awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row><awc-table-cell>Ada</awc-table-cell><awc-table-cell>Eng</awc-table-cell><awc-table-cell numeric>100</awc-table-cell></awc-table-row>
          <awc-table-row><awc-table-cell>Alan</awc-table-cell><awc-table-cell>Eng</awc-table-cell><awc-table-cell numeric>90</awc-table-cell></awc-table-row>
        </awc-table-body>
        <awc-table-foot>
          <awc-table-row><awc-table-cell>Total</awc-table-cell><awc-table-cell></awc-table-cell><awc-table-cell numeric>190</awc-table-cell></awc-table-row>
        </awc-table-foot>
      </awc-table>
    `);
    const sr = page.root!.shadowRoot!;
    // The focusable body scroller carries the body rowgroup role...
    expect(sr.querySelector('.md-table__body-scroll')!.getAttribute('role')).toBe('rowgroup');
    // ...its inner grid is layout-only...
    expect(sr.querySelector('.md-table__grid--body')!.getAttribute('role')).toBe('presentation');
    // ...and the slotted body/foot step down to presentation (no nested rowgroup)
    // while the head — in the presentational header wrapper — keeps its rowgroup.
    expect(page.body.querySelector('awc-table-body')!.getAttribute('role')).toBe('presentation');
    expect(page.body.querySelector('awc-table-foot')!.getAttribute('role')).toBe('presentation');
    expect(page.body.querySelector('awc-table-head')!.getAttribute('role')).toBe('rowgroup');
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  // Toggling frozen off must restore the slotted body/foot to real rowgroups
  // (they are then direct children of role="table").
  it('non-frozen table keeps slotted body/foot as rowgroups', async () => {
    const page = await create(ONE_HEADER);
    expect(page.body.querySelector('awc-table-body')!.getAttribute('role')).toBe('rowgroup');
  });
});

describe('awc-table · ARIA contract', () => {
  it('caption names the table when no explicit label is set', async () => {
    const page = await create(ONE_HEADER);
    expect(tableEl(page).getAttribute('aria-label')).toBe('Concerts');
  });

  it('summary is exposed as aria-description', async () => {
    const page = await create(IRREGULAR);
    expect(tableEl(page).getAttribute('aria-description')).toContain('grouped by size');
  });

  it('spanning header cells expose aria-colspan', async () => {
    const page = await create(IRREGULAR);
    const group = page.body.querySelector('awc-table-cell[colspan="3"]');
    expect(group?.getAttribute('aria-colspan')).toBe('3');
    expect(group?.getAttribute('role')).toBe('columnheader');
  });

  it('head scope="row" renders role="rowheader"', async () => {
    const page = await create(TWO_HEADERS);
    const rh = page.body.querySelector('awc-table-cell[scope="row"]');
    expect(rh?.getAttribute('role')).toBe('rowheader');
  });

  it('aria-sort is stamped on the columnheader cell, not the sort button', async () => {
    const page = await create(`
      <awc-table label="E" sort-by="name" sort-order="asc">
        <awc-table-head>
          <awc-table-row>
            <awc-table-cell head>
              <awc-table-sort-label column="name">Name</awc-table-sort-label>
            </awc-table-cell>
            <awc-table-cell head>
              <awc-table-sort-label column="role">Role</awc-table-sort-label>
            </awc-table-cell>
          </awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row><awc-table-cell>a</awc-table-cell><awc-table-cell>b</awc-table-cell></awc-table-row>
        </awc-table-body>
      </awc-table>
    `);
    const cells = page.body.querySelectorAll('awc-table-cell[head]');
    expect(cells[0].getAttribute('aria-sort')).toBe('ascending');
    expect(cells[1].getAttribute('aria-sort')).toBe('none');
    const label = page.body.querySelector('awc-table-sort-label');
    expect(label?.hasAttribute('aria-sort')).toBe(false);
  });

  it('aria-selected appears only on body rows of a selection-enabled table', async () => {
    const page = await create(`
      <awc-table label="E" selection="multiple">
        <awc-table-head>
          <awc-table-row><awc-table-cell head>Name</awc-table-cell></awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row selected><awc-table-cell>Ada</awc-table-cell></awc-table-row>
          <awc-table-row><awc-table-cell>Alan</awc-table-cell></awc-table-row>
        </awc-table-body>
      </awc-table>
    `);
    const rows = page.body.querySelectorAll('awc-table-row');
    expect(rows[0].hasAttribute('aria-selected')).toBe(false); // head row
    expect(rows[1].getAttribute('aria-selected')).toBe('true');
    expect(rows[2].getAttribute('aria-selected')).toBe('false');
  });

  it('read-only tables expose NO aria-selected anywhere', async () => {
    const page = await create(ONE_HEADER);
    expect(page.body.querySelector('awc-table-row[aria-selected]')).toBeNull();
  });

  it('row-count + row-offset stamp aria-rowcount / aria-rowindex', async () => {
    const page = await create(`
      <awc-table label="E" row-count="100" row-offset="40">
        <awc-table-head>
          <awc-table-row><awc-table-cell head>Name</awc-table-cell></awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row><awc-table-cell>a</awc-table-cell></awc-table-row>
          <awc-table-row><awc-table-cell>b</awc-table-cell></awc-table-row>
        </awc-table-body>
      </awc-table>
    `);
    // 100 data rows + 1 header row
    expect(tableEl(page).getAttribute('aria-rowcount')).toBe('101');
    const rows = page.body.querySelectorAll('awc-table-row');
    expect(rows[0].getAttribute('aria-rowindex')).toBe('1'); // header
    expect(rows[1].getAttribute('aria-rowindex')).toBe('42'); // 1 head + offset 40 + 1
    expect(rows[2].getAttribute('aria-rowindex')).toBe('43');
  });
});

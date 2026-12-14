import { newSpecPage } from '@stencil/core/testing';
import { MdTable } from './awc-table';
import { MdTableHead } from '../awc-table-head/awc-table-head';
import { MdTableFoot } from '../awc-table-foot/awc-table-foot';
import { MdTableBody } from '../awc-table-body/awc-table-body';
import { MdTableRow } from '../awc-table-row/awc-table-row';
import { MdTableCell } from '../awc-table-cell/awc-table-cell';

const create = (html: string) =>
  newSpecPage({
    components: [MdTable, MdTableHead, MdTableBody, MdTableRow, MdTableCell],
    html,
  });

describe('awc-table', () => {
  it('sets row context before the first SSR render of header, body and footer rows', async () => {
    const first = new Map<string, string>();
    const render = MdTableRow.prototype.render;
    const spy = jest.spyOn(MdTableRow.prototype, 'render').mockImplementation(function (this: MdTableRow) {
      if (!first.has(this.el.id)) first.set(this.el.id, this.rowgroup);
      return render.call(this);
    });
    try {
      const page = await newSpecPage({
        components: [MdTable, MdTableHead, MdTableBody, MdTableFoot, MdTableRow, MdTableCell],
        hydrateServerSide: true,
        html: `<awc-table columns="1">
          <awc-table-head><awc-table-row id="head"><awc-table-cell head>Item</awc-table-cell></awc-table-row></awc-table-head>
          <awc-table-body><awc-table-row id="body"><awc-table-cell>A</awc-table-cell></awc-table-row></awc-table-body>
          <awc-table-foot><awc-table-row id="foot"><awc-table-cell>Total</awc-table-cell></awc-table-row></awc-table-foot>
        </awc-table>`,
      });
      expect(Object.fromEntries(first)).toEqual({ head: 'head', body: 'body', foot: 'foot' });
      for (const group of ['head', 'body', 'foot']) {
        expect(page.root!.querySelector(`#${group}`)).toHaveClass(`md-table-row--${group}`);
      }
    } finally { spy.mockRestore(); }
  });

  it('updates absolute row indices when only the window coordinates change', async () => {
    const page = await create(`
      <awc-table row-count="100" row-offset="10">
        <awc-table-head><awc-table-row><awc-table-cell head>Item</awc-table-cell></awc-table-row></awc-table-head>
        <awc-table-body><awc-table-row><awc-table-cell>A</awc-table-cell></awc-table-row></awc-table-body>
        <awc-table-foot><awc-table-row><awc-table-cell>Total</awc-table-cell></awc-table-row></awc-table-foot>
      </awc-table>
    `);
    const host = page.root as HTMLAwcTableElement;
    const body = host.querySelector('awc-table-body awc-table-row');
    const foot = host.querySelector('awc-table-foot awc-table-row');
    const role = () => host.shadowRoot?.querySelector('[role="table"]');
    expect(body?.getAttribute('aria-rowindex')).toBe('12');
    expect(foot?.getAttribute('aria-rowindex')).toBe('102');
    host.rowOffset = 20;
    host.rowCount = 101;
    await page.waitForChanges();
    expect(body?.getAttribute('aria-rowindex')).toBe('22');
    expect(foot?.getAttribute('aria-rowindex')).toBe('103');
    expect(role()?.getAttribute('aria-rowcount')).toBe('103');
    host.rowCount = 0;
    await page.waitForChanges();
    expect(body?.hasAttribute('aria-rowindex')).toBe(false);
    expect(role()?.hasAttribute('aria-rowcount')).toBe(false);
  });

  describe('rendering', () => {
    it('renders with defaults', async () => {
      const page = await create('<awc-table></awc-table>');
      expect(page.root).toBeTruthy();
      expect(page.root).toHaveClass('md-table');
      expect(page.root).toHaveClass('md-table--density-standard');
    });

    it('reflects density', async () => {
      const page = await create('<awc-table density="compact"></awc-table>');
      expect(page.root).toHaveClass('md-table--density-compact');
    });

    it('reflects sticky-header', async () => {
      const page = await create('<awc-table sticky-header></awc-table>');
      expect(page.root).toHaveClass('md-table--sticky-header');
    });

    it('reflects striped', async () => {
      const page = await create('<awc-table striped></awc-table>');
      expect(page.root).toHaveClass('md-table--striped');
    });

    it('hoverable defaults to true and class is applied', async () => {
      const page = await create('<awc-table></awc-table>');
      expect(page.root).toHaveClass('md-table--hoverable');
    });

    it('renders caption when set', async () => {
      const page = await create('<awc-table caption="Users"></awc-table>');
      const caption = page.root?.shadowRoot?.querySelector('.md-table__caption');
      expect(caption?.textContent).toBe('Users');
    });

    it('renders the loading overlay when loading', async () => {
      const page = await create('<awc-table loading></awc-table>');
      const overlay = page.root?.shadowRoot?.querySelector('.md-table__loading');
      expect(overlay).toBeTruthy();
    });

    it('renders the empty state when empty', async () => {
      const page = await create('<awc-table empty></awc-table>');
      const empty = page.root?.shadowRoot?.querySelector('.md-table__empty');
      expect(empty).toBeTruthy();
    });

    it('hides empty state while loading', async () => {
      const page = await create('<awc-table empty loading></awc-table>');
      expect(page.root?.shadowRoot?.querySelector('.md-table__empty')).toBeFalsy();
    });
  });

  describe('accessibility', () => {
    // role="table" lives on the shadow STRUCTURAL wrapper — the host also
    // carries the caption, live region and overlays, which the table content
    // model forbids as children (axe aria-required-children).
    const tableEl = (page: { root?: HTMLElement | null }) =>
      page.root!.shadowRoot!.querySelector('[role="table"]');

    it('exposes role=table on the structural wrapper (not the host)', async () => {
      const page = await create('<awc-table></awc-table>');
      expect(page.root?.hasAttribute('role')).toBe(false);
      expect(tableEl(page)).toBeTruthy();
    });

    it('reflects label as aria-label', async () => {
      const page = await create('<awc-table label="My Data"></awc-table>');
      expect(tableEl(page)?.getAttribute('aria-label')).toBe('My Data');
    });

    it('sets aria-busy when loading', async () => {
      const page = await create('<awc-table loading></awc-table>');
      expect(tableEl(page)?.getAttribute('aria-busy')).toBe('true');
    });
  });

  describe('grid template', () => {
    it('uses repeat() when columns prop is set', async () => {
      const page = await create('<awc-table columns="3"></awc-table>');
      const style = (page.root as HTMLElement).getAttribute('style') || '';
      expect(style).toContain('--_columns-template');
      expect(style).toContain('repeat(3, minmax(0, 1fr))');
    });

    it('uses column-template verbatim when set', async () => {
      const page = await create('<awc-table column-template="auto 1fr 120px"></awc-table>');
      const style = (page.root as HTMLElement).getAttribute('style') || '';
      expect(style).toContain('auto 1fr 120px');
    });
  });

  describe('sort coordination', () => {
    it('handles mdSortRequest by toggling asc -> desc -> none', async () => {
      const page = await create('<awc-table></awc-table>');
      const event = (column: string) =>
        new CustomEvent('mdSortRequest', { detail: { column }, bubbles: true, composed: true });

      page.root?.dispatchEvent(event('name'));
      await page.waitForChanges();
      expect(page.rootInstance.sortBy).toBe('name');
      expect(page.rootInstance.sortOrder).toBe('asc');

      page.root?.dispatchEvent(event('name'));
      await page.waitForChanges();
      expect(page.rootInstance.sortOrder).toBe('desc');

      page.root?.dispatchEvent(event('name'));
      await page.waitForChanges();
      expect(page.rootInstance.sortBy).toBe('');
    });

    it('emits mdSortChange', async () => {
      const page = await create('<awc-table></awc-table>');
      const spy = jest.fn();
      page.root?.addEventListener('mdSortChange', spy);
      page.root?.dispatchEvent(
        new CustomEvent('mdSortRequest', { detail: { column: 'name' }, bubbles: true, composed: true }),
      );
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
      expect(spy.mock.calls[0][0].detail).toEqual({ column: 'name', order: 'asc' });
    });

    it('setSort programmatically changes sort and emits', async () => {
      const page = await create('<awc-table></awc-table>');
      const spy = jest.fn();
      page.root?.addEventListener('mdSortChange', spy);
      await page.rootInstance.setSort('age', 'desc');
      await page.waitForChanges();
      expect(page.rootInstance.sortBy).toBe('age');
      expect(page.rootInstance.sortOrder).toBe('desc');
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('selection coordination', () => {
    it('emits mdSelectionChange on row selection change', async () => {
      const page = await create(`
        <awc-table selection="multiple">
          <awc-table-body>
            <awc-table-row value="1"></awc-table-row>
            <awc-table-row value="2"></awc-table-row>
          </awc-table-body>
        </awc-table>
      `);
      const spy = jest.fn();
      page.root?.addEventListener('mdSelectionChange', spy);

      const row = page.root?.querySelector('awc-table-row') as HTMLElement & { selected: boolean };
      row.selected = true;
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
    });

    it('selectAll selects all selectable rows', async () => {
      const page = await create(`
        <awc-table selection="multiple">
          <awc-table-body>
            <awc-table-row value="1"></awc-table-row>
            <awc-table-row value="2"></awc-table-row>
            <awc-table-row value="3" disabled></awc-table-row>
          </awc-table-body>
        </awc-table>
      `);
      await page.rootInstance.selectAll();
      await page.waitForChanges();
      const rows = Array.from(page.root!.querySelectorAll('awc-table-row')) as Array<
        HTMLElement & { selected: boolean }
      >;
      expect(rows[0].selected).toBe(true);
      expect(rows[1].selected).toBe(true);
      // disabled row should NOT be selected
      expect(rows[2].selected).toBe(false);
    });

    it('deselectAll deselects every row', async () => {
      const page = await create(`
        <awc-table selection="multiple">
          <awc-table-body>
            <awc-table-row value="1" selected></awc-table-row>
            <awc-table-row value="2" selected></awc-table-row>
          </awc-table-body>
        </awc-table>
      `);
      await page.rootInstance.deselectAll();
      await page.waitForChanges();
      const rows = Array.from(page.root!.querySelectorAll('awc-table-row')) as Array<
        HTMLElement & { selected: boolean }
      >;
      expect(rows.every((r) => !r.selected)).toBe(true);
    });

    it('single selection mode deselects others', async () => {
      const page = await create(`
        <awc-table selection="single">
          <awc-table-body>
            <awc-table-row value="1" selected></awc-table-row>
            <awc-table-row value="2"></awc-table-row>
          </awc-table-body>
        </awc-table>
      `);
      const rows = Array.from(page.root!.querySelectorAll('awc-table-row')) as Array<
        HTMLElement & { selected: boolean }
      >;

      rows[1].selected = true;
      await page.waitForChanges();
      // single-mode should deselect the previously selected row when another is selected
      expect(rows[1].selected).toBe(true);
      expect(rows[0].selected).toBe(false);
    });

    it('getSelection returns the current snapshot', async () => {
      const page = await create(`
        <awc-table selection="multiple">
          <awc-table-body>
            <awc-table-row value="a" selected></awc-table-row>
            <awc-table-row value="b"></awc-table-row>
          </awc-table-body>
        </awc-table>
      `);
      const sel = await page.rootInstance.getSelection();
      expect(sel.count).toBe(1);
      expect(sel.values).toEqual(['a']);
      expect(sel.indeterminate).toBe(true);
      expect(sel.all).toBe(false);
    });
  });

  describe('RTL', () => {
    it('renders inside dir=rtl', async () => {
      const page = await newSpecPage({
        components: [MdTable],
        html: '<div dir="rtl"><awc-table></awc-table></div>',
      });
      expect(page.body.querySelector('awc-table')).toBeTruthy();
    });
  });

  describe('selection="single" (radio-like)', () => {
    const SINGLE = `
      <awc-table label="t" selection="single" columns="1">
        <awc-table-head>
          <awc-table-row><awc-table-cell head padding="checkbox"><awc-checkbox aria-label="Select all"></awc-checkbox></awc-table-cell></awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row><awc-table-cell>a</awc-table-cell></awc-table-row>
          <awc-table-row><awc-table-cell>b</awc-table-cell></awc-table-row>
          <awc-table-row><awc-table-cell>c</awc-table-cell></awc-table-row>
        </awc-table-body>
      </awc-table>
    `;
    type Row = HTMLElement & { selected: boolean };

    it('selecting a second row deselects the first', async () => {
      const page = await create(SINGLE);
      const rows = Array.from(page.body.querySelectorAll('awc-table-body awc-table-row')) as Row[];
      rows[0].selected = true;
      await page.waitForChanges();
      rows[2].selected = true;
      await page.waitForChanges();
      expect(rows.map((r) => !!r.selected)).toEqual([false, false, true]);
    });

    it('selectAll() is inert (bulk select would violate the invariant)', async () => {
      const page = await create(SINGLE);
      const table = page.root as HTMLAwcTableElement;
      await table.selectAll();
      await page.waitForChanges();
      const rows = Array.from(page.body.querySelectorAll('awc-table-body awc-table-row')) as Row[];
      expect(rows.filter((r) => r.selected).length).toBe(0);
    });

    it('disables + clears the select-all checkbox', async () => {
      const page = await create(SINGLE);
      const rows = Array.from(page.body.querySelectorAll('awc-table-body awc-table-row')) as Row[];
      rows[1].selected = true;
      await page.waitForChanges();
      const head = page.body.querySelector('awc-table-head awc-checkbox') as HTMLElement & {
        disabled: boolean;
        checked: boolean;
      };
      expect(head.disabled).toBe(true);
      expect(head.checked).toBeFalsy(); // never set truthy in single mode
    });
  });


  describe('auto-wired selection checkboxes (zero consumer wiring)', () => {
    const UNWIRED = `
      <awc-table label="t" selection="multiple" columns="1">
        <awc-table-head>
          <awc-table-row><awc-table-cell head padding="checkbox"><awc-checkbox aria-label="Select all"></awc-checkbox></awc-table-cell></awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row><awc-table-cell padding="checkbox"><awc-checkbox aria-label="Select a"></awc-checkbox></awc-table-cell></awc-table-row>
          <awc-table-row><awc-table-cell padding="checkbox"><awc-checkbox aria-label="Select b"></awc-checkbox></awc-table-cell></awc-table-row>
        </awc-table-body>
      </awc-table>
    `;
    type Row = HTMLElement & { selected: boolean };
    const change = (el: Element, checked: boolean) =>
      el.dispatchEvent(new CustomEvent('mdChange', { detail: { checked }, bubbles: true, composed: true }));

    it('head checkbox mdChange selects/deselects every row with NO handlers', async () => {
      const page = await create(UNWIRED);
      const head = page.body.querySelector('awc-table-head awc-checkbox')!;
      change(head, true);
      await page.waitForChanges();
      const rows = Array.from(page.body.querySelectorAll('awc-table-body awc-table-row')) as Row[];
      expect(rows.every((r) => r.selected)).toBe(true);
      change(head, false);
      await page.waitForChanges();
      expect(rows.every((r) => !r.selected)).toBe(true);
    });

    it('row checkbox mdChange selects its row with NO handlers', async () => {
      const page = await create(UNWIRED);
      const rowCb = page.body.querySelectorAll('awc-table-body awc-checkbox')[1]!;
      change(rowCb, true);
      await page.waitForChanges();
      const rows = Array.from(page.body.querySelectorAll('awc-table-body awc-table-row')) as Row[];
      expect(rows.map((r) => !!r.selected)).toEqual([false, true]);
    });
  });


  describe('selection mode TRANSITIONS (no re-mount)', () => {
    type Row = HTMLElement & { selected: boolean };
    type Cb = HTMLElement & { disabled: boolean; checked: boolean };
    const WIRED = `
      <awc-table label="t" selection="multiple" columns="1">
        <awc-table-head>
          <awc-table-row><awc-table-cell head padding="checkbox"><awc-checkbox aria-label="Select all"></awc-checkbox></awc-table-cell></awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row><awc-table-cell>a</awc-table-cell></awc-table-row>
          <awc-table-row><awc-table-cell>b</awc-table-cell></awc-table-row>
        </awc-table-body>
      </awc-table>
    `;

    it('multiple -> single trims selection to one and disables the select-all box', async () => {
      const page = await create(WIRED);
      const table = page.root as HTMLAwcTableElement;
      const rows = Array.from(page.body.querySelectorAll('awc-table-body awc-table-row')) as Row[];
      rows[0].selected = true;
      rows[1].selected = true;
      await page.waitForChanges();
      table.selection = 'single';
      await page.waitForChanges();
      expect(rows.filter((r) => r.selected).length).toBe(1);
      expect((page.body.querySelector('awc-table-head awc-checkbox') as Cb).disabled).toBe(true);
    });

    it('single -> multiple re-enables the select-all box (was permanently dead)', async () => {
      const page = await create(WIRED.replace('selection="multiple"', 'selection="single"'));
      const table = page.root as HTMLAwcTableElement;
      await page.waitForChanges();
      const head = page.body.querySelector('awc-table-head awc-checkbox') as Cb;
      // trigger a sync so single-mode disables it (as a real session would)
      (page.body.querySelector('awc-table-body awc-table-row') as Row).selected = true;
      await page.waitForChanges();
      expect(head.disabled).toBe(true);
      table.selection = 'multiple';
      await page.waitForChanges();
      expect(head.disabled).toBe(false);
      // and the auto-wire selects all rows again
      head.dispatchEvent(new CustomEvent('mdChange', { detail: { checked: true }, bubbles: true, composed: true }));
      await page.waitForChanges();
      const rows = Array.from(page.body.querySelectorAll('awc-table-body awc-table-row')) as Row[];
      expect(rows.every((r) => r.selected)).toBe(true);
    });

    it('ENTERING single disables the select-all box immediately (no event needed)', async () => {
      const page = await create(WIRED);
      const table = page.root as HTMLAwcTableElement;
      table.selection = 'single';
      await page.waitForChanges();
      expect((page.body.querySelector('awc-table-head awc-checkbox') as Cb).disabled).toBe(true);
    });
  });


  it('pin-icon casts to pinned header cells; author-set values win', async () => {
    const page = await create(`
      <awc-table label="t" pin-icon="anchor" columns="3">
        <awc-table-head>
          <awc-table-row>
            <awc-table-cell head sticky="start">A</awc-table-cell>
            <awc-table-cell head sticky="end" pin-icon="star">B</awc-table-cell>
            <awc-table-cell head>C</awc-table-cell>
          </awc-table-row>
        </awc-table-head>
        <awc-table-body><awc-table-row><awc-table-cell>1</awc-table-cell><awc-table-cell>2</awc-table-cell><awc-table-cell>3</awc-table-cell></awc-table-row></awc-table-body>
      </awc-table>
    `);
    const cells = page.body.querySelectorAll('awc-table-head awc-table-cell');
    expect(cells[0].getAttribute('pin-icon')).toBe('anchor'); // cast
    expect(cells[1].getAttribute('pin-icon')).toBe('star'); // author override kept
    expect(cells[2].hasAttribute('pin-icon')).toBe(false); // not pinned
    // clearing the table prop removes only OUR cast
    (page.root as HTMLAwcTableElement).pinIcon = '';
    await page.waitForChanges();
    expect(cells[0].hasAttribute('pin-icon')).toBe(false);
    expect(cells[1].getAttribute('pin-icon')).toBe('star');
  });

});

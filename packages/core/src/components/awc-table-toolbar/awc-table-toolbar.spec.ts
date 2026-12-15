import { newSpecPage } from '@stencil/core/testing';
import { MdTableToolbar } from './awc-table-toolbar';

const create = (html: string) =>
  newSpecPage({ components: [MdTableToolbar], html });

describe('awc-table-toolbar', () => {
  it('renders with role=toolbar', async () => {
    const page = await create('<awc-table-toolbar headline="Users"></awc-table-toolbar>');
    expect(page.root?.getAttribute('role')).toBe('toolbar');
  });

  it('shows headline by default', async () => {
    const page = await create('<awc-table-toolbar headline="Users"></awc-table-toolbar>');
    const h = page.root?.shadowRoot?.querySelector('[part="headline"]');
    expect(h?.textContent).toContain('Users');
  });

  it('shows supporting text when set', async () => {
    const page = await create('<awc-table-toolbar headline="Users" supporting-text="All accounts"></awc-table-toolbar>');
    const p = page.root?.shadowRoot?.querySelector('[part="supporting-text"]');
    expect(p?.textContent).toContain('All accounts');
  });

  it('switches to selection mode when num-selected > 0', async () => {
    const page = await create('<awc-table-toolbar headline="Users" num-selected="3"></awc-table-toolbar>');
    expect(page.root).toHaveClass('md-table-toolbar--selection-mode');
    const cap = page.root?.shadowRoot?.querySelector('[part="selection-caption"]');
    expect(cap?.textContent).toBe('3 selected');
  });

  it('honours custom label-selected with %count% token', async () => {
    const page = await create(
      '<awc-table-toolbar num-selected="5" label-selected="Selected %count% items"></awc-table-toolbar>',
    );
    const cap = page.root?.shadowRoot?.querySelector('[part="selection-caption"]');
    expect(cap?.textContent).toBe('Selected 5 items');
  });

  it('starts with the authored body selection before the table and rows upgrade', async () => {
    const page = await create(`
      <awc-table-container>
        <awc-table-toolbar auto-bind headline="Users"></awc-table-toolbar>
        <awc-table selection="multiple">
          <awc-table-head><awc-table-row selected></awc-table-row></awc-table-head>
          <awc-table-body>
            <awc-table-row selected></awc-table-row>
            <awc-table-row selected disabled></awc-table-row>
            <awc-table-row selected selectable="false"></awc-table-row>
          </awc-table-body>
        </awc-table>
      </awc-table-container>`);
    const toolbar = page.body.querySelector('awc-table-toolbar')!;
    const caption = () => toolbar.shadowRoot!.querySelector('[part="selection-caption"]');
    expect(caption()?.textContent).toBe('1 selected');
    expect(caption()).not.toHaveClass('md-table-toolbar__selection-caption--entering');

    page.body.querySelector('awc-table')!.dispatchEvent(new CustomEvent('mdSelectionChange', { detail: { count: 2 } }));
    await page.waitForChanges();
    expect(caption()?.textContent).toBe('2 selected');
  });

  it('keeps newer selection events when an initial table snapshot resolves later', async () => {
    const page = await create('<awc-table-container><awc-table></awc-table></awc-table-container>');
    const table = page.body.querySelector('awc-table')!;
    let resolveSelection!: (selection: Awaited<ReturnType<typeof table.getSelection>>) => void;
    table.getSelection = jest.fn(() => new Promise(resolve => { resolveSelection = resolve; }));
    const toolbar = page.doc.createElement('awc-table-toolbar');
    toolbar.setAttribute('auto-bind', '');
    table.parentElement!.prepend(toolbar);
    await page.waitForChanges();

    table.dispatchEvent(new CustomEvent('mdSelectionChange', { detail: { count: 2 } }));
    resolveSelection({ count: 1, total: 3, all: false, indeterminate: true, values: ['1'] });
    await page.waitForChanges();
    expect(toolbar.shadowRoot!.querySelector('[part="selection-caption"]')?.textContent).toBe('2 selected');
  });

  it('exposes parts', async () => {
    const page = await create('<awc-table-toolbar headline="x"></awc-table-toolbar>');
    const shadow = page.root?.shadowRoot;
    expect(shadow?.querySelector('[part="leading"]')).toBeTruthy();
    expect(shadow?.querySelector('[part="main"]')).toBeTruthy();
    expect(shadow?.querySelector('[part="actions"]')).toBeTruthy();
  });
});

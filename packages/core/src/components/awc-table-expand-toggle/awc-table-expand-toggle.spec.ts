import { newSpecPage } from '@stencil/core/testing';
import { MdTableExpandToggle } from './awc-table-expand-toggle';
import { MdTableRow } from '../awc-table-row/awc-table-row';
import { MdIconButton } from '../awc-icon-button/awc-icon-button';
import { MdTable } from '../awc-table/awc-table';
import { MdTableBody } from '../awc-table-body/awc-table-body';
import { MdTableCell } from '../awc-table-cell/awc-table-cell';

const create = (html: string) =>
  newSpecPage({ components: [MdTableExpandToggle, MdTableRow, MdIconButton], html });

describe('awc-table-expand-toggle', () => {
  it('renders the standard xs caret with aria wiring', async () => {
    const page = await create(`
      <awc-table-row expandable>
        <awc-table-expand-toggle></awc-table-expand-toggle>
      </awc-table-row>`);
    const btn = page.body.querySelector('awc-table-expand-toggle')!.shadowRoot!.querySelector('awc-icon-button')!;
    // size/icon are set as JSX properties (awc-icon-button doesn't reflect them)
    expect((btn as any).size).toBe('xs'); // ONE size across all tables
    expect((btn as any).icon).toBe('chevron_right');
    expect(btn.getAttribute('aria-label')).toBe('Expand row');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it('click toggles the owning row and rotates via the expanded class', async () => {
    const page = await create(`
      <awc-table-row expandable>
        <awc-table-expand-toggle></awc-table-expand-toggle>
        <div slot="expanded">Details</div>
      </awc-table-row>`);
    const row = page.body.querySelector('awc-table-row') as HTMLElement & { expanded: boolean };
    const toggle = page.body.querySelector('awc-table-expand-toggle')!;
    const btn = toggle.shadowRoot!.querySelector('awc-icon-button')!;

    (btn as HTMLElement).click();
    // row.toggle() resolves through the @Method proxy on a microtask in the
    // spec env, so the expanded-change cascade needs a second flush.
    await page.waitForChanges();
    await page.waitForChanges();
    expect(row.expanded).toBe(true);
    expect(toggle).toHaveClass('md-table-expand-toggle--expanded');
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    (btn as HTMLElement).click();
    await page.waitForChanges();
    await page.waitForChanges();
    expect(row.expanded).toBe(false);
    expect(toggle).not.toHaveClass('md-table-expand-toggle--expanded');
  });

  it('mirrors a row expanded programmatically (external toggle())', async () => {
    const page = await create(`
      <awc-table-row expandable>
        <awc-table-expand-toggle></awc-table-expand-toggle>
      </awc-table-row>`);
    const row = page.body.querySelector('awc-table-row') as HTMLElement & {
      toggle: () => Promise<void>;
    };
    await row.toggle();
    await page.waitForChanges();
    expect(page.body.querySelector('awc-table-expand-toggle')).toHaveClass(
      'md-table-expand-toggle--expanded',
    );
  });

  it('supports a custom button label', async () => {
    const page = await create(`
      <awc-table-row expandable>
        <awc-table-expand-toggle button-label="Show order details"></awc-table-expand-toggle>
      </awc-table-row>`);
    const btn = page.body.querySelector('awc-table-expand-toggle')!.shadowRoot!.querySelector('awc-icon-button')!;
    expect(btn.getAttribute('aria-label')).toBe('Show order details');
  });

  it('starts expanded when the row is already open', async () => {
    const page = await create(`
      <awc-table-row expandable expanded>
        <awc-table-expand-toggle></awc-table-expand-toggle>
      </awc-table-row>`);
    expect(page.body.querySelector('awc-table-expand-toggle')).toHaveClass(
      'md-table-expand-toggle--expanded',
    );
  });

  it('reads the authored expanded state before the row is defined', async () => {
    const page = await newSpecPage({
      components: [MdTableExpandToggle, MdIconButton],
      html: `
        <awc-table-row expandable expanded>
          <awc-table-expand-toggle></awc-table-expand-toggle>
        </awc-table-row>`,
    });
    const toggle = page.body.querySelector('awc-table-expand-toggle')!;
    const button = toggle.shadowRoot!.querySelector('awc-icon-button')!;
    expect(toggle).toHaveClass('md-table-expand-toggle--expanded');
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('survives a row re-append (sort/page reorder) and still toggles', async () => {
    const page = await newSpecPage({
      components: [MdTable, MdTableBody, MdTableRow, MdTableCell, MdTableExpandToggle, MdIconButton],
      html: `
        <awc-table label="t" columns="2">
          <awc-table-body id="b">
            <awc-table-row expandable id="r1">
              <awc-table-cell><awc-table-expand-toggle></awc-table-expand-toggle></awc-table-cell>
              <awc-table-cell>one</awc-table-cell>
            </awc-table-row>
            <awc-table-row expandable id="r2">
              <awc-table-cell>x</awc-table-cell><awc-table-cell>two</awc-table-cell>
            </awc-table-row>
          </awc-table-body>
        </awc-table>
      `,
    });
    const body = page.body.querySelector('#b')!;
    const r1 = page.body.querySelector('#r1') as HTMLElement & { expanded: boolean };
    // Reorder exactly like the documented sort pattern: re-append r1.
    body.appendChild(r1);
    await page.waitForChanges();
    const toggle = r1.querySelector('awc-table-expand-toggle')!;
    const btn = toggle.shadowRoot!.querySelector('awc-icon-button') as HTMLElement;
    btn.click();
    await page.waitForChanges();
    await page.waitForChanges();
    // willLoad-only binding left this permanently false after re-append.
    expect(r1.expanded).toBe(true);
  });


  it('icon prop reaches the inner icon-button', async () => {
    const page = await newSpecPage({
      components: [MdTableExpandToggle, MdTableRow, MdIconButton],
      html: '<awc-table-row expandable><awc-table-expand-toggle icon="add_circle"></awc-table-expand-toggle></awc-table-row>',
    });
    const btn = page.body.querySelector('awc-table-expand-toggle')!.shadowRoot!.querySelector('awc-icon-button') as HTMLElement & { icon: string };
    expect(btn.icon).toBe('add_circle');
  });

});

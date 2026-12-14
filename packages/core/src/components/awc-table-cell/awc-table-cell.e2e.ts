import { newE2EPage } from '@stencil/core/testing';

describe('awc-table-cell e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-table-cell>data</awc-table-cell>');
    const el = await page.find('awc-table-cell');
    expect(el).toBeTruthy();
    expect(el.getAttribute('role')).toBe('cell');
  });

  it('inherits row state via cast custom properties (selected row recolors its cells)', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-table column-template="1fr">
        <awc-table-body>
          <awc-table-row id="plain"><awc-table-cell>data</awc-table-cell></awc-table-row>
          <awc-table-row id="sel" selected><awc-table-cell>data</awc-table-cell></awc-table-row>
        </awc-table-body>
      </awc-table>
    `);
    await page.waitForChanges();
    const colors = await page.evaluate(() => {
      const color = (rowId: string) =>
        getComputedStyle(document.querySelector(`#${rowId} awc-table-cell`)!).color;
      return { plain: color('plain'), selected: color('sel') };
    });
    expect(colors.selected).not.toBe(colors.plain); // on-secondary-container cast
    const bg = await page.evaluate(
      () => getComputedStyle(document.getElementById('sel')!).backgroundColor,
    );
    expect(bg).not.toBe('rgba(0, 0, 0, 0)'); // the row itself paints the selection
  });
});

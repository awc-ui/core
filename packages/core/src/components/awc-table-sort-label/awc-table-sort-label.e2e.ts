import { newE2EPage } from '@stencil/core/testing';

describe('awc-table-sort-label e2e', () => {
  it('renders and emits mdSortRequest on click', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-table-sort-label column="name">Name</awc-table-sort-label>');
    const label = await page.find('awc-table-sort-label');
    const ev = await label.spyOnEvent('mdSortRequest');
    await label.click();
    await page.waitForChanges();
    expect(ev).toHaveReceivedEvent();
    expect(ev).toHaveReceivedEventDetail({ column: 'name', defaultOrder: 'asc' });
  });

  it('renders inside awc-table and shows active state when sort-by matches', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-table sort-by="name" sort-order="desc">
        <awc-table-head>
          <awc-table-row>
            <awc-table-cell head>
              <awc-table-sort-label column="name">Name</awc-table-sort-label>
            </awc-table-cell>
          </awc-table-row>
        </awc-table-head>
      </awc-table>
    `);
    await page.waitForChanges();
    const label = await page.find('awc-table-sort-label');
    const cls = await label.getProperty('className');
    expect(cls).toContain('md-table-sort-label--active');
  });
});

import { newE2EPage } from '@stencil/core/testing';

describe('awc-table-container e2e', () => {
  it.each(['ltr', 'rtl'])('keeps top and bottom controls stationary while a mobile table scrolls (%s)', async (direction) => {
    const page = await newE2EPage();
    await page.setViewport({ width: 390, height: 844 });
    await page.setContent(`<awc-table-container dir="${direction}" style="width:100%;min-width:0">
      <awc-table-toolbar slot="top" headline="Records"></awc-table-toolbar>
      <awc-table style="min-width:900px"><awc-table-body><awc-table-row>
        <awc-table-cell>Wide record</awc-table-cell><awc-table-cell>Details</awc-table-cell>
      </awc-table-row></awc-table-body></awc-table>
      <awc-table-pagination slot="bottom" count="20" rows-per-page="10"></awc-table-pagination>
    </awc-table-container>`);
    const measure = () => page.evaluate(() => {
      const host = document.querySelector('awc-table-container')!;
      const scroll = host.shadowRoot!.querySelector('[part="scroll"]')!;
      const top = document.querySelector('awc-table-toolbar')!.getBoundingClientRect();
      const bottom = document.querySelector('awc-table-pagination')!.getBoundingClientRect();
      return { top: top.left, bottom: bottom.left, scroll: scroll.scrollLeft,
        available: scroll.scrollWidth - scroll.clientWidth,
        page: document.documentElement.scrollWidth, viewport: innerWidth };
    });
    const before = await measure();
    await page.$eval('awc-table-container', (host, dir: string) => {
      host.shadowRoot!.querySelector('[part="scroll"]')!.scrollLeft = dir === 'rtl' ? -240 : 240;
    }, direction);
    const after = await measure();
    expect(before.available).toBeGreaterThan(200);
    expect(Math.abs(after.scroll)).toBeGreaterThan(100);
    expect(after.top).toBeCloseTo(before.top, 0);
    expect(after.bottom).toBeCloseTo(before.bottom, 0);
    expect(after.page).toBeLessThanOrEqual(after.viewport);
  });

  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-table-container><div>content</div></awc-table-container>');
    const el = await page.find('awc-table-container');
    expect(el).toBeTruthy();
  });
});

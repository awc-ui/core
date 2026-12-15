import { newE2EPage } from '@stencil/core/testing';

describe('awc-menu-item e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-menu-item headline="Item"></awc-menu-item>');
    const el = await page.find('awc-menu-item');
    expect(el).toBeTruthy();
  });

  describe('divider', () => {
    /** Two rows in an open menu, the first carrying `divider`. */
    async function measure() {
      const page = await newE2EPage();
      await page.setContent(`
        <awc-menu open variant="standard">
          <awc-menu-item id="a" headline="Documentation and support" divider></awc-menu-item>
          <awc-menu-item id="b" headline="Sign out"></awc-menu-item>
        </awc-menu>
      `);
      await page.waitForChanges();

      return page.evaluate(() => {
        const a = document.querySelector('#a') as HTMLElement;
        const b = document.querySelector('#b') as HTMLElement;
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const after = getComputedStyle(a, '::after');
        return {
          dividerRowHeight: ra.height,
          plainRowHeight: rb.height,
          gapBelowLine: rb.top - ra.bottom,
          lineHeight: after.height,
          lineColor: after.backgroundColor,
        };
      });
    }

    it('does not take the line out of its own row height', async () => {
      const m = await measure();
      // `min-block-size` is border-box: vertical padding on a divider row used
      // to shrink its content to 40px against every other row's 48px, lifting
      // the label off the list's rhythm and shortening its hit area.
      expect(m.dividerRowHeight).toBe(m.plainRowHeight);
    });

    it('sits flush between the two rows', async () => {
      const m = await measure();
      // Space belongs to the separate `gap` prop, not to `divider`. A margin
      // here left dead menu background that no row's hover surface could reach.
      expect(m.gapBelowLine).toBe(0);
    });

    it('still paints a 1px outline-variant line', async () => {
      const m = await measure();
      expect(m.lineHeight).toBe('1px');
      expect(m.lineColor).toBe('rgb(202, 196, 208)');
    });
  });
});

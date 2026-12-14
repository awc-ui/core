import { newE2EPage } from '@stencil/core/testing';

describe('awc-table-body e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-table-body></awc-table-body>');
    const el = await page.find('awc-table-body');
    expect(el).toBeTruthy();
    expect(el.getAttribute('role')).toBe('rowgroup');
  });
});

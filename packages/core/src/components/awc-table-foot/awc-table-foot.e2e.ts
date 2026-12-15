import { newE2EPage } from '@stencil/core/testing';

describe('awc-table-foot e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-table-foot></awc-table-foot>');
    const el = await page.find('awc-table-foot');
    expect(el).toBeTruthy();
    expect(el.getAttribute('role')).toBe('rowgroup');
  });
});

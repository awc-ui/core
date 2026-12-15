import { newE2EPage } from '@stencil/core/testing';

describe('awc-table-head e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-table-head></awc-table-head>');
    const el = await page.find('awc-table-head');
    expect(el).toBeTruthy();
    expect(el.getAttribute('role')).toBe('rowgroup');
  });
});

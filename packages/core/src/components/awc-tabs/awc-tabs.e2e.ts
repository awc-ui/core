import { newE2EPage } from '@stencil/core/testing';

describe('awc-tabs e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-tabs></awc-tabs>');
    const el = await page.find('awc-tabs');
    expect(el).toBeTruthy();
  });
});

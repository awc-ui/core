import { newE2EPage } from '@stencil/core/testing';

describe('awc-list e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-list></awc-list>');
    const el = await page.find('awc-list');
    expect(el).toBeTruthy();
  });
});

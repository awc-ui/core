import { newE2EPage } from '@stencil/core/testing';

describe('awc-divider e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-divider></awc-divider>');
    const el = await page.find('awc-divider');
    expect(el).toBeTruthy();
  });
});

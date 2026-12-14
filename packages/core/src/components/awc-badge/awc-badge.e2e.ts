import { newE2EPage } from '@stencil/core/testing';

describe('awc-badge e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-badge value="3"></awc-badge>');
    const el = await page.find('awc-badge');
    expect(el).toBeTruthy();
  });
});

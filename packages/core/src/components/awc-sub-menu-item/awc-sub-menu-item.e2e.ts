import { newE2EPage } from '@stencil/core/testing';

describe('awc-sub-menu-item e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-sub-menu-item headline="Item"></awc-sub-menu-item>');
    const el = await page.find('awc-sub-menu-item');
    expect(el).toBeTruthy();
  });
});

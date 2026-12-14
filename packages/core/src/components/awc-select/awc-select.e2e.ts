import { newE2EPage } from '@stencil/core/testing';

describe('awc-select e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-select label="Color"></awc-select>');
    const el = await page.find('awc-select');
    expect(el).not.toBeNull();
  });
});

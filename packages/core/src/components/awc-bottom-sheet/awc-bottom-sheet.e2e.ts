import { newE2EPage } from '@stencil/core/testing';

describe('awc-bottom-sheet e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-bottom-sheet></awc-bottom-sheet>');
    const el = await page.find('awc-bottom-sheet');
    expect(el).toBeTruthy();
  });
});

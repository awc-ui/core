import { newE2EPage } from '@stencil/core/testing';

describe('awc-select-option e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-select-option value="red">Red</awc-select-option>');
    const el = await page.find('awc-select-option');
    expect(el).not.toBeNull();
  });
});

import { newE2EPage } from '@stencil/core/testing';

describe('awc-snackbar e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-snackbar message="Hello world"></awc-snackbar>');
    const el = await page.find('awc-snackbar');
    expect(el).not.toBeNull();
  });

  it('opens via show() and emits nothing wrong', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-snackbar message="Hello" auto-hide="false"></awc-snackbar>');
    const el = await page.find('awc-snackbar');
    await el.callMethod('show');
    await page.waitForChanges();
    expect(el).toHaveClass('md-snackbar--open');
  });
});

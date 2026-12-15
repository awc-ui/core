import { newE2EPage } from '@stencil/core/testing';

describe('awc-button e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-button>Click</awc-button>');
    const el = await page.find('awc-button');
    expect(el).not.toBeNull();
    expect(el).toHaveClass('md-button--filled');
  });

  it('fires mdClick on click', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-button>Click</awc-button>');
    const el = await page.find('awc-button');
    const spy = await el.spyOnEvent('mdClick');
    await el.click();
    await page.waitForChanges();
    expect(spy).toHaveReceivedEvent();
  });

  it('is keyboard accessible with Enter', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-button>Click</awc-button>');
    const el = await page.find('awc-button');
    const spy = await el.spyOnEvent('mdClick');
    await el.press('Enter');
    await page.waitForChanges();
    expect(spy).toHaveReceivedEvent();
  });
});

import { newE2EPage } from '@stencil/core/testing';

describe('awc-navigation-rail-tab e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-navigation-rail-tab label="Home" icon="home"></awc-navigation-rail-tab>');
    const tab = await page.find('awc-navigation-rail-tab');
    expect(tab).toBeTruthy();
    expect(tab.getAttribute('role')).toBe('tab');
  });

  it('emits mdTabClick on user click', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-navigation-rail-tab label="Home" value="home"></awc-navigation-rail-tab>');
    const tab = await page.find('awc-navigation-rail-tab');
    const ev = await tab.spyOnEvent('mdTabClick');
    await tab.click();
    await page.waitForChanges();
    expect(ev).toHaveReceivedEvent();
    expect(ev).toHaveReceivedEventDetail({ value: 'home' });
  });

  it('does not emit mdTabClick when disabled', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-navigation-rail-tab label="Home" disabled></awc-navigation-rail-tab>');
    const tab = await page.find('awc-navigation-rail-tab');
    const ev = await tab.spyOnEvent('mdTabClick');
    await tab.click();
    await page.waitForChanges();
    expect(ev).not.toHaveReceivedEvent();
  });

  it('renders link semantics when href is set', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-navigation-rail-tab label="Home" href="/home" active></awc-navigation-rail-tab>');
    const tab = await page.find('awc-navigation-rail-tab');
    expect(tab.getAttribute('role')).toBe('link');
    expect(tab.getAttribute('aria-current')).toBe('page');
  });

  it('keyboard Enter emits mdTabClick', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-navigation-rail-tab label="Home" active></awc-navigation-rail-tab>');
    const tab = await page.find('awc-navigation-rail-tab');
    const ev = await tab.spyOnEvent('mdTabClick');
    await tab.focus();
    await page.keyboard.press('Enter');
    await page.waitForChanges();
    expect(ev).toHaveReceivedEvent();
  });

  it('keyboard Space emits mdTabClick', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-navigation-rail-tab label="Home" active></awc-navigation-rail-tab>');
    const tab = await page.find('awc-navigation-rail-tab');
    const ev = await tab.spyOnEvent('mdTabClick');
    await tab.focus();
    await page.keyboard.press('Space');
    await page.waitForChanges();
    expect(ev).toHaveReceivedEvent();
  });
});

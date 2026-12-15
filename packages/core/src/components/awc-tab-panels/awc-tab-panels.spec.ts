import { newSpecPage } from '@stencil/core/testing';
import { MdTabPanels } from './awc-tab-panels';
import { MdTabPanel } from '../awc-tab-panel/awc-tab-panel';
import { MdTabs } from '../awc-tabs/awc-tabs';
import { MdTab } from '../awc-tab/awc-tab';

const COMPONENTS = [MdTabs, MdTab, MdTabPanels, MdTabPanel];

const FIXTURE = `
  <awc-tabs aria-label="Sections" active-tab-index="1">
    <awc-tab label="One"></awc-tab>
    <awc-tab label="Two"></awc-tab>
    <awc-tab label="Three"></awc-tab>
  </awc-tabs>
  <awc-tab-panels>
    <awc-tab-panel>first</awc-tab-panel>
    <awc-tab-panel>second</awc-tab-panel>
    <awc-tab-panel>third</awc-tab-panel>
  </awc-tab-panels>
`;

describe('awc-tab-panels', () => {
  it('follows the tabs initial activeTabIndex and manages active/inert', async () => {
    const page = await newSpecPage({ components: COMPONENTS, html: FIXTURE });
    await page.waitForChanges();
    const panels = Array.from(page.body.querySelectorAll('awc-tab-panel'));
    expect(panels.map((p) => p.hasAttribute('active'))).toEqual([false, true, false]);
    expect(panels.map((p) => p.hasAttribute('inert'))).toEqual([true, false, true]);
  });

  it('follows mdTabChange', async () => {
    const page = await newSpecPage({ components: COMPONENTS, html: FIXTURE });
    await page.waitForChanges();
    await (page.body.querySelector('awc-tabs') as HTMLAwcTabsElement).selectTab(2);
    await page.waitForChanges();
    const panels = Array.from(page.body.querySelectorAll('awc-tab-panel'));
    expect(panels.map((p) => p.hasAttribute('active'))).toEqual([false, false, true]);
  });

  it('does not rebind when a move is followed by removal in the same task', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: FIXTURE.replace('<awc-tabs ', '<awc-tabs id="tablist" ').replace('<awc-tab-panels>', '<awc-tab-panels for="tablist">'),
    });
    const tablist = page.body.querySelector('awc-tabs')!;
    const region = page.body.querySelector('awc-tab-panels')!;
    const panels = Array.from(region.querySelectorAll('awc-tab-panel'));
    const listen = jest.spyOn(tablist, 'addEventListener');

    page.body.appendChild(region);
    region.remove();
    await Promise.resolve();
    expect(listen).not.toHaveBeenCalledWith('mdTabChange', expect.any(Function));

    await tablist.selectTab(2);
    expect(panels.map(panel => panel.hasAttribute('active'))).toEqual([false, true, false]);
    listen.mockRestore();
  });

  it('keeps panels inert while all tabs are disabled and resumes the requested tab when enabled', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: FIXTURE.replace(/<awc-tab label=/g, '<awc-tab disabled label='),
      flushQueue: false,
    });
    const tablist = page.body.querySelector('awc-tabs')!;
    const change = jest.fn();
    tablist.addEventListener('mdTabChange', change);
    await page.waitForChanges();

    const tabs = Array.from(tablist.querySelectorAll('awc-tab'));
    const panels = Array.from(page.body.querySelectorAll('awc-tab-panel'));
    const state = () => panels.map(panel => [panel.hasAttribute('active'), panel.hasAttribute('inert'), panel.tabIndex]);
    const inactive = [false, true, -1];
    expect(tablist.activeTabIndex).toBe(1);
    expect(state()).toEqual([inactive, inactive, inactive]);
    expect(change).not.toHaveBeenCalled();

    await tablist.selectTab(0);
    expect(tablist.activeTabIndex).toBe(1);
    expect(change).not.toHaveBeenCalled();

    tabs[1].disabled = false;
    await page.waitForChanges();
    expect(state()).toEqual([inactive, [true, false, 0], inactive]);
    expect(change.mock.calls[0][0].detail).toEqual({ index: 1, previousIndex: -1 });

    tabs[1].disabled = true;
    await page.waitForChanges();
    expect(state()).toEqual([inactive, inactive, inactive]);
    expect(change.mock.calls[1][0].detail).toEqual({ index: -1, previousIndex: 1 });
  });

  it('links panels only to tabs in the managed default slot', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: FIXTURE.replace('<awc-tab label="One">', `
        <awc-tab id="named" label="Named" slot="unused"></awc-tab>
        <div><awc-tab id="nested" label="Nested"></awc-tab></div>
        <awc-tab label="One">`),
    });
    const [, , ...tabs] = Array.from(page.body.querySelectorAll('awc-tab'));
    const panels = Array.from(page.body.querySelectorAll('awc-tab-panel'));
    expect(page.body.querySelector('#named')!.getAttribute('aria-controls')).toBeNull();
    expect(page.body.querySelector('#nested')!.getAttribute('aria-controls')).toBeNull();
    expect(tabs.map(tab => tab.getAttribute('aria-controls'))).toEqual(panels.map(panel => panel.id));
    expect(panels.map(panel => panel.getAttribute('aria-labelledby'))).toEqual(tabs.map(tab => tab.id));
  });

  it('wires ARIA both ways: tab controls -> panel, panel aria-labelledby -> tab', async () => {
    const page = await newSpecPage({ components: COMPONENTS, html: FIXTURE });
    await page.waitForChanges();
    const tabs = Array.from(page.body.querySelectorAll('awc-tab'));
    const panels = Array.from(page.body.querySelectorAll('awc-tab-panel'));
    panels.forEach((panel, i) => {
      expect(panel.id.length).toBeGreaterThan(0);
      expect(panel.getAttribute('aria-labelledby')).toBe(tabs[i].id);
      expect(tabs[i].getAttribute('controls')).toBe(panel.id);
      expect(panel.getAttribute('role')).toBe('tabpanel');
    });
    // active panel focusable, inactive not
    expect(panels[1].getAttribute('tabindex')).toBe('0');
    expect(panels[0].getAttribute('tabindex')).toBe('-1');
  });

  it('keeps separate tab groups uniquely linked and stable when selection changes', async () => {
    // Repeated Math.random values used to give both groups the same ids.
    const random = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      const page = await newSpecPage({ components: COMPONENTS, html: FIXTURE + FIXTURE });
      await page.waitForChanges();
      const tabs = Array.from(page.body.querySelectorAll('awc-tab'));
      const panels = Array.from(page.body.querySelectorAll('awc-tab-panel'));
      const ids = [...tabs, ...panels].map((element) => element.id);

      expect(ids.every(Boolean)).toBe(true);
      expect(new Set(ids).size).toBe(ids.length);
      panels.forEach((panel, i) => {
        expect(panel.getAttribute('aria-labelledby')).toBe(tabs[i].id);
        expect(tabs[i].getAttribute('controls')).toBe(panel.id);
      });

      await (page.body.querySelector('awc-tabs') as HTMLAwcTabsElement).selectTab(2);
      await page.waitForChanges();
      expect([...tabs, ...panels].map((element) => element.id)).toEqual(ids);
      expect(panels.map((panel) => panel.hasAttribute('active'))).toEqual([
        false, false, true, false, true, false,
      ]);
    } finally {
      random.mockRestore();
    }
  });

  it('for="" resolves the tabs by id when not a sibling', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-tabs id="远tabs" aria-label="t"><awc-tab label="A" active></awc-tab><awc-tab label="B"></awc-tab></awc-tabs>
        <div><awc-tab-panels for="远tabs"><awc-tab-panel>a</awc-tab-panel><awc-tab-panel>b</awc-tab-panel></awc-tab-panels></div>
      `,
    });
    await page.waitForChanges();
    await (page.body.querySelector('awc-tabs') as HTMLAwcTabsElement).selectTab(1);
    await page.waitForChanges();
    const panels = Array.from(page.body.querySelectorAll('awc-tab-panel'));
    expect(panels.map((p) => p.hasAttribute('active'))).toEqual([false, true]);
  });
});

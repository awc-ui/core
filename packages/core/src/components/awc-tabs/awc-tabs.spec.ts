import { newSpecPage, SpecPage } from '@stencil/core/testing';
import { MdTabs } from './awc-tabs';
import { MdTab } from '../awc-tab/awc-tab';

describe('awc-tabs', () => {
  async function create(html: string): Promise<SpecPage> {
    return newSpecPage({ components: [MdTabs, MdTab], html });
  }

  // ─── Rendering ───────────────────────────────────────────

  describe('rendering', () => {
    it('renders with defaults', async () => {
      const page = await create('<awc-tabs></awc-tabs>');
      expect(page.root).toBeTruthy();
      expect(page.root).toHaveClass('md-tabs');
    });

    it('renders container part', async () => {
      const page = await create('<awc-tabs></awc-tabs>');
      expect(page.root?.shadowRoot?.querySelector('[part="container"]')).toBeTruthy();
    });

    it('renders slot for tab children', async () => {
      const page = await create('<awc-tabs></awc-tabs>');
      expect(page.root?.shadowRoot?.querySelector('slot')).toBeTruthy();
    });
  });

  // ─── Variants ────────────────────────────────────────────

  describe('variants', () => {
    it('applies primary variant class', async () => {
      const page = await create('<awc-tabs variant="primary"></awc-tabs>');
      expect(page.root).toHaveClass('md-tabs--primary');
    });

    it('applies secondary variant class', async () => {
      const page = await create('<awc-tabs variant="secondary"></awc-tabs>');
      expect(page.root).toHaveClass('md-tabs--secondary');
    });
  });

  // ─── Props ───────────────────────────────────────────────

  describe('props', () => {
    it('defaults activeTabIndex to 0', async () => {
      const page = await create('<awc-tabs></awc-tabs>');
      expect(page.rootInstance.activeTabIndex).toBe(0);
    });

    it('defaults variant to primary', async () => {
      const page = await create('<awc-tabs></awc-tabs>');
      expect(page.rootInstance.variant).toBe('primary');
    });
  });

  // ─── Accessibility ──────────────────────────────────────

  describe('accessibility', () => {
    it('has role="tablist"', async () => {
      const page = await create('<awc-tabs></awc-tabs>');
      expect(page.root?.getAttribute('role')).toBe('tablist');
    });

    it('has aria-orientation="horizontal"', async () => {
      const page = await create('<awc-tabs></awc-tabs>');
      expect(page.root?.getAttribute('aria-orientation')).toBe('horizontal');
    });

    it('has default aria-label', async () => {
      const page = await create('<awc-tabs></awc-tabs>');
      expect(page.root?.getAttribute('aria-label')).toBe('tabs');
    });

    it('accepts custom aria-label', async () => {
      const page = await create('<awc-tabs aria-label="Navigation tabs"></awc-tabs>');
      expect(page.root?.getAttribute('aria-label')).toBe('Navigation tabs');
    });
  });

  // ─── Events ─────────────────────────────────────────────

  describe('events', () => {
    it('emits mdTabChange via selectTab', async () => {
      const page = await create(`
        <awc-tabs>
          <awc-tab label="Tab 1"></awc-tab>
          <awc-tab label="Tab 2"></awc-tab>
        </awc-tabs>
      `);
      const spy = jest.fn();
      page.root?.addEventListener('mdTabChange', spy);
      await page.rootInstance.selectTab(1);
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
    });
  });

  // ─── Methods ────────────────────────────────────────────

  describe('methods', () => {
    it('selectTab sets activeTabIndex', async () => {
      const page = await create(`
        <awc-tabs>
          <awc-tab label="Tab 1"></awc-tab>
          <awc-tab label="Tab 2"></awc-tab>
        </awc-tabs>
      `);
      await page.rootInstance.selectTab(1);
      expect(page.rootInstance.activeTabIndex).toBe(1);
    });
  });

  // ─── Tab IDs ─────────────────────────────────────────────

  describe('auto-generated IDs', () => {
    it('assigns auto IDs to tabs without IDs', async () => {
      const page = await create(`
        <awc-tabs>
          <awc-tab label="Tab 1"></awc-tab>
          <awc-tab label="Tab 2"></awc-tab>
        </awc-tabs>
      `);
      const tabs = page.root?.querySelectorAll('awc-tab');
      expect(tabs?.[0]?.id).toMatch(/^md-tabs-.*-tab-0$/);
      expect(tabs?.[1]?.id).toMatch(/^md-tabs-.*-tab-1$/);
    });

    it('preserves user-set IDs', async () => {
      const page = await create(`
        <awc-tabs>
          <awc-tab id="my-tab" label="Tab 1"></awc-tab>
          <awc-tab label="Tab 2"></awc-tab>
        </awc-tabs>
      `);
      const tabs = page.root?.querySelectorAll('awc-tab');
      expect(tabs?.[0]?.id).toBe('my-tab');
      expect(tabs?.[1]?.id).toMatch(/^md-tabs-.*-tab-1$/);
    });
  });

  // ─── Parts ──────────────────────────────────────────────

  describe('parts', () => {
    it('exposes container part', async () => {
      const page = await create('<awc-tabs></awc-tabs>');
      expect(page.root?.shadowRoot?.querySelector('[part="container"]')).toBeTruthy();
    });
  });

  // ─── RTL ────────────────────────────────────────────────

  describe('RTL', () => {
    it('renders in RTL context', async () => {
      const page = await newSpecPage({
        components: [MdTabs, MdTab],
        html: '<div dir="rtl"><awc-tabs><awc-tab label="Tab"></awc-tab></awc-tabs></div>',
      });
      expect(page.root).toBeTruthy();
    });
  });

  describe('API contract guards (readiness audit)', () => {
    const setup = async (html: string) => {
      const page = await newSpecPage({ components: [MdTabs, MdTab], html });
      await page.waitForChanges();
      return page;
    };

    it('selectTab out-of-bounds is a no-op (no emit, no state change)', async () => {
      const page = await setup('<awc-tabs aria-label="t"><awc-tab label="A" active></awc-tab><awc-tab label="B"></awc-tab></awc-tabs>');
      const spy = jest.fn();
      page.root!.addEventListener('mdTabChange', spy);
      await (page.root as HTMLAwcTabsElement).selectTab(99);
      await (page.root as HTMLAwcTabsElement).selectTab(-1);
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
      expect((page.root as HTMLAwcTabsElement).activeTabIndex).toBe(0);
    });

    it('re-selecting the active tab does not re-emit', async () => {
      const page = await setup('<awc-tabs aria-label="t"><awc-tab label="A" active></awc-tab><awc-tab label="B"></awc-tab></awc-tabs>');
      const spy = jest.fn();
      page.root!.addEventListener('mdTabChange', spy);
      await (page.root as HTMLAwcTabsElement).selectTab(0);
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
    });

    it('mdTabChange payload = { index, previousIndex }', async () => {
      const page = await setup('<awc-tabs aria-label="t"><awc-tab label="A" active></awc-tab><awc-tab label="B"></awc-tab></awc-tabs>');
      const spy = jest.fn();
      page.root!.addEventListener('mdTabChange', spy);
      await (page.root as HTMLAwcTabsElement).selectTab(1);
      await page.waitForChanges();
      expect(spy.mock.calls[0][0].detail).toEqual({ index: 1, previousIndex: 0 });
    });

    it('initial active-tab-index attribute is honored and roved', async () => {
      const page = await setup('<awc-tabs aria-label="t" active-tab-index="1"><awc-tab label="A"></awc-tab><awc-tab label="B"></awc-tab></awc-tabs>');
      const tabs = page.body.querySelectorAll('awc-tab');
      expect(tabs[1].hasAttribute('active')).toBe(true);
      expect(tabs[1].getAttribute('tabindex')).toBe('0');
      expect(tabs[0].getAttribute('tabindex')).toBe('-1');
    });

    it.each([
      { index: 99, disabled: [], selected: 2 },
      { index: 1, disabled: [1], selected: 2 },
      { index: 1, disabled: [0, 1, 2], selected: -1 },
    ])('normalizes initial index $index with disabled tabs $disabled without emitting', async ({ index, disabled, selected }) => {
      const html = ['A', 'B', 'C'].map((label, i) => `<awc-tab label="${label}" ${disabled.includes(i) ? 'disabled' : ''}></awc-tab>`).join('');
      const page = await newSpecPage({
        components: [MdTabs, MdTab],
        html: `<awc-tabs active-tab-index="${index}">${html}</awc-tabs>`,
        flushQueue: false,
      });
      const tablist = page.body.querySelector('awc-tabs')!;
      const change = jest.fn();
      tablist.addEventListener('mdTabChange', change);
      await page.waitForChanges();

      const tabs = Array.from(tablist.querySelectorAll('awc-tab'));
      expect(tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true')).toBe(selected);
      expect(tabs.findIndex(tab => tab.tabIndex === 0)).toBe(selected);
      expect(change).not.toHaveBeenCalled();
    });

    it('leaves the requested index intact before a forwarded slot resolves', async () => {
      const render = MdTabs.prototype.render;
      const beforeRender = jest.fn();
      const spy = jest.spyOn(MdTabs.prototype, 'render').mockImplementation(function (this: MdTabs) {
        beforeRender(this.activeTabIndex);
        return render.call(this);
      });
      try {
        await setup('<awc-tabs active-tab-index="1"><awc-tab label="Direct"></awc-tab><slot></slot></awc-tabs>');
        expect(beforeRender).toHaveBeenNthCalledWith(1, 1);
      } finally {
        spy.mockRestore();
      }
    });

    it('variant propagates to every child tab (incl. late prop change)', async () => {
      const page = await setup('<awc-tabs aria-label="t" variant="secondary"><awc-tab label="A" active></awc-tab><awc-tab label="B"></awc-tab></awc-tabs>');
      let variants = Array.from(page.body.querySelectorAll('awc-tab')).map((t) => t.getAttribute('variant'));
      expect(variants).toEqual(['secondary', 'secondary']);
      (page.root as HTMLAwcTabsElement).variant = 'primary';
      await page.waitForChanges();
      variants = Array.from(page.body.querySelectorAll('awc-tab')).map((t) => t.getAttribute('variant'));
      expect(variants).toEqual(['primary', 'primary']);
    });

    it('out-of-range activeTabIndex prop CLAMPS (no stranded tablist)', async () => {
      const page = await setup('<awc-tabs aria-label="t"><awc-tab label="A" active></awc-tab><awc-tab label="B"></awc-tab></awc-tabs>');
      (page.root as HTMLAwcTabsElement).activeTabIndex = 99;
      await page.waitForChanges();
      expect((page.root as HTMLAwcTabsElement).activeTabIndex).toBe(1);
      const tabs = page.body.querySelectorAll('awc-tab');
      expect(tabs[1].hasAttribute('active')).toBe(true);
      expect(tabs[1].getAttribute('tabindex')).toBe('0');
    });
  });

});

import { newSpecPage } from '@stencil/core/testing';
import { MdTableRow } from './awc-table-row';

const create = (html: string) =>
  newSpecPage({ components: [MdTableRow], html });

describe('awc-table-row', () => {
  describe('rendering', () => {
    it('renders with role=row', async () => {
      const page = await create('<awc-table-row></awc-table-row>');
      expect(page.root?.getAttribute('role')).toBe('row');
    });

    it('reflects selected', async () => {
      const page = await create('<awc-table-row selected></awc-table-row>');
      expect(page.root).toHaveClass('md-table-row--selected');
      // aria-selected is NOT rendered by the row itself — awc-table stamps it
      // only on selectable body rows of a selection-enabled table (a bare row
      // must not announce "not selected" in read-only tables).
      expect(page.root?.hasAttribute('aria-selected')).toBe(false);
    });

    it('reflects disabled', async () => {
      const page = await create('<awc-table-row disabled></awc-table-row>');
      expect(page.root?.getAttribute('aria-disabled')).toBe('true');
    });

    it('renders the expanded region when expandable', async () => {
      const page = await create('<awc-table-row expandable></awc-table-row>');
      const region = page.root?.shadowRoot?.querySelector('.md-table-row__expanded');
      expect(region).toBeTruthy();
      // A row may only own cells/headers in the ARIA table content model —
      // the panel is exposed as a full-width cell (aria-colspan spans all
      // columns); collapsed panels are inert + aria-hidden.
      expect(region?.getAttribute('role')).toBe('cell');
    });

    it('keeps the expanded region in the tree (animatable) but closed + aria-hidden when not expanded', async () => {
      const page = await create('<awc-table-row expandable></awc-table-row>');
      const region = page.root?.shadowRoot?.querySelector('.md-table-row__expanded');
      expect(region).toBeTruthy();
      expect(region?.classList.contains('md-table-row__expanded--open')).toBe(false);
      expect(region?.getAttribute('aria-hidden')).toBe('true');
    });

    it('marks the expanded region open when expanded', async () => {
      const page = await create('<awc-table-row expandable expanded></awc-table-row>');
      const region = page.root?.shadowRoot?.querySelector('.md-table-row__expanded');
      expect(region?.classList.contains('md-table-row__expanded--open')).toBe(true);
      expect(region?.hasAttribute('aria-hidden')).toBe(false);
    });
  });

  describe('events', () => {
    it('emits mdRowSelectionChange when selected toggles', async () => {
      const page = await create('<awc-table-row value="a"></awc-table-row>');
      const spy = jest.fn();
      page.root?.addEventListener('mdRowSelectionChange', spy);
      page.rootInstance.selected = true;
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
      expect(spy.mock.calls[0][0].detail).toEqual({ selected: true, value: 'a' });
    });

    it('emits mdRowExpandedChange', async () => {
      const page = await create('<awc-table-row expandable></awc-table-row>');
      const spy = jest.fn();
      page.root?.addEventListener('mdRowExpandedChange', spy);
      page.rootInstance.expanded = true;
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
    });

    it('emits mdRowClick on click when clickable', async () => {
      const page = await create('<awc-table-row clickable value="x"></awc-table-row>');
      const spy = jest.fn();
      page.root?.addEventListener('mdRowClick', spy);
      page.root?.click();
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
      expect(spy.mock.calls[0][0].detail.value).toBe('x');
    });

    it('does NOT emit mdRowClick when disabled', async () => {
      const page = await create('<awc-table-row clickable disabled></awc-table-row>');
      const spy = jest.fn();
      page.root?.addEventListener('mdRowClick', spy);
      page.root?.click();
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
    });

    it('Enter key activates clickable row', async () => {
      const page = await create('<awc-table-row clickable></awc-table-row>');
      const spy = jest.fn();
      page.root?.addEventListener('mdRowClick', spy);
      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
    });

    it('Space key activates clickable row', async () => {
      const page = await create('<awc-table-row clickable></awc-table-row>');
      const spy = jest.fn();
      page.root?.addEventListener('mdRowClick', spy);
      page.root?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      await page.waitForChanges();
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('keyboard ownership', () => {
    it.each(['Enter', ' '])('activates the focused row exactly once with %s', async (key) => {
      const page = await create('<awc-table-row clickable></awc-table-row>');
      const onRow = jest.fn();
      page.root!.addEventListener('mdRowClick', onRow);
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      page.root!.dispatchEvent(event);
      expect(onRow).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(true);
    });

    it.each([
      '<button>Action</button>', '<a href="#target">Link</a>', '<input>',
      '<select><option>A</option></select>', '<textarea></textarea>',
      '<awc-button>Action</awc-button>', '<awc-checkbox></awc-checkbox>',
      '<awc-select></awc-select>', '<awc-text-field></awc-text-field>',
      '<div contenteditable="true">Edit</div>', '<div role="button" tabindex="0">Action</div>',
    ])('leaves descendant keyboard behavior intact: %s', async (control) => {
      const page = await create(`<awc-table-row clickable><awc-table-cell>${control}</awc-table-cell></awc-table-row>`);
      const onRow = jest.fn();
      page.root!.addEventListener('mdRowClick', onRow);
      const target = page.root!.querySelector('awc-table-cell')!.firstElementChild!;
      for (const key of ['Enter', ' ']) {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
        target.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
      }
      expect(onRow).not.toHaveBeenCalled();
    });

    it('uses the composed origin when a nested shadow control is retargeted', async () => {
      const page = await create('<awc-table-row clickable></awc-table-row>');
      const onRow = jest.fn();
      page.root!.addEventListener('mdRowClick', onRow);
      const button = document.createElement('button');
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      // The host-facing target alone cannot identify the shadow control.
      Object.defineProperty(event, 'composedPath', { value: () => [button, page.root!] });
      page.root!.dispatchEvent(event);
      expect(onRow).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
    });

    it('respects keyboard handling that already prevented the default', async () => {
      const page = await create('<awc-table-row clickable></awc-table-row>');
      const onRow = jest.fn();
      page.root!.addEventListener('mdRowClick', onRow);
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      event.preventDefault();
      page.root!.dispatchEvent(event);
      expect(onRow).not.toHaveBeenCalled();
    });
  });

  describe('methods', () => {
    it('toggle() flips expanded', async () => {
      const page = await create('<awc-table-row expandable></awc-table-row>');
      await page.rootInstance.toggle();
      expect(page.rootInstance.expanded).toBe(true);
      await page.rootInstance.toggle();
      expect(page.rootInstance.expanded).toBe(false);
    });

    it('toggle() is a no-op when not expandable', async () => {
      const page = await create('<awc-table-row></awc-table-row>');
      await page.rootInstance.toggle();
      expect(page.rootInstance.expanded).toBe(false);
    });
  });
});

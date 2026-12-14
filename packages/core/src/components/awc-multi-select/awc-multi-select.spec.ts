import { Build, h } from '@stencil/core';
import { MdTextField } from '../awc-text-field/awc-text-field';
import { MdChip } from '../awc-chip/awc-chip';
import { newSpecPage } from '@stencil/core/testing';
import { MdMultiSelect } from './awc-multi-select';
import { MdSelectOption } from '../awc-select-option/awc-select-option';

// Ordinary spec pages model the browser; explicit SSR cases opt in below.
beforeEach(() => { Build.isServer = false; });

async function create(html: string) {
  return newSpecPage({ components: [MdMultiSelect], html });
}

describe('awc-multi-select', () => {
  describe('rendering', () => {
    it('renders host with default classes', async () => {
      const page = await create('<awc-multi-select label="Tags"></awc-multi-select>');
      expect(page.root).toBeTruthy();
      expect(page.root).toHaveClass('md-multi-select');
      expect(page.root).toHaveClass('md-multi-select--outlined');
      expect(page.root).toHaveClass('md-multi-select--display-chips');
    });

    it('reflects variant', async () => {
      const page = await create('<awc-multi-select variant="outlined"></awc-multi-select>');
      expect(page.root).toHaveClass('md-multi-select--outlined');
      expect(page.root?.getAttribute('variant')).toBe('outlined');
    });

    it('renders the inner trigger field', async () => {
      const page = await create('<awc-multi-select label="X"></awc-multi-select>');
      const field = page.root?.shadowRoot?.querySelector('awc-text-field');
      expect(field).toBeTruthy();
      expect(field?.getAttribute('label')).toBe('X');
    });

    it('renders the inner menu anchored to the trigger', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      const field = page.root?.shadowRoot?.querySelector('awc-text-field');
      const menu = page.root?.shadowRoot?.querySelector('awc-menu');
      expect(menu?.getAttribute('anchor')).toBe(field?.getAttribute('id'));
    });

    it('exposes parts', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      const shadow = page.root?.shadowRoot;
      expect(shadow?.querySelector('[part="field"]')).toBeTruthy();
      expect(shadow?.querySelector('[part="caret"]')).toBeTruthy();
      expect(shadow?.querySelector('[part="menu"]')).toBeTruthy();
    });
  });

  describe('options + selection', () => {
    it('renders one awc-menu-item per option', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      (page.root as unknown as { options: unknown[] }).options = [
        { value: 'a', label: 'Alpha' },
        { value: 'b', label: 'Beta' },
        { value: 'c', label: 'Gamma' },
      ];
      await page.waitForChanges();
      const items = page.root?.shadowRoot?.querySelectorAll('awc-menu-item');
      expect(items?.length).toBe(3);
    });

    it('applies per-option iconColor as an inline style on the leading icon', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      (page.root as unknown as { options: unknown[] }).options = [
        { value: 'red', label: 'Red', icon: 'circle', iconColor: '#E53935' },
        { value: 'green', label: 'Green', icon: 'circle' },
      ];
      await page.waitForChanges();
      const icons = Array.from(
        page.root?.shadowRoot?.querySelectorAll('.md-multi-select__option-icon') ?? [],
      ) as HTMLElement[];
      expect(icons).toHaveLength(2);
      expect(icons[0].style.color).toBeTruthy();
      expect((icons[0].getAttribute('style') || '').toLowerCase()).toContain('#e53935');
      expect(icons[1].style.color).toBeFalsy();
    });

    it('marks options as selected based on `value` array', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      const root = page.root as unknown as { options: unknown[]; value: string[] };
      root.options = [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ];
      root.value = ['b'];
      await page.waitForChanges();
      const items = page.root?.shadowRoot?.querySelectorAll('awc-menu-item');
      expect(items?.[0].hasAttribute('selected')).toBe(false);
      expect(items?.[1].hasAttribute('selected')).toBe(true);
    });

    it('renders chips for selected options in chips mode', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      const root = page.root as unknown as { options: unknown[]; value: string[] };
      root.options = [{ value: 'a', label: 'Alpha' }];
      root.value = ['a'];
      await page.waitForChanges();
      const chips = page.root?.shadowRoot?.querySelectorAll('awc-chip');
      expect(chips?.length).toBe(1);
      expect(chips?.[0].getAttribute('label')).toBe('Alpha');
    });

    it('renders count text in count mode', async () => {
      const page = await create('<awc-multi-select display-mode="count"></awc-multi-select>');
      const root = page.root as unknown as { options: unknown[]; value: string[] };
      root.options = [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ];
      root.value = ['a', 'b'];
      await page.waitForChanges();
      const field = page.root?.shadowRoot?.querySelector('awc-text-field');
      expect(field?.getAttribute('value')).toBe('2 selected');
    });

    it('honours max-selected', async () => {
      const page = await create('<awc-multi-select max-selected="2"></awc-multi-select>');
      const root = page.root as unknown as {
        options: unknown[];
        value: string[];
      };
      root.options = [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
        { value: 'c', label: 'C' },
      ];
      root.value = ['a', 'b'];
      await page.waitForChanges();
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);
      const items = page.root?.shadowRoot?.querySelectorAll('awc-menu-item') as
        unknown as NodeListOf<HTMLElement>;
      items[2].dispatchEvent(new CustomEvent('mdClick'));
      await page.waitForChanges();
      expect((page.root as unknown as { value: string[] }).value).toEqual(['a', 'b']);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('slotted options', () => {
    it('projects slotted <awc-select-option> children into menu items', async () => {
      const page = await newSpecPage({
        components: [MdMultiSelect, MdSelectOption],
        html: `<awc-multi-select label="Topics">
          <awc-select-option value="a">Alpha</awc-select-option>
          <awc-select-option value="b">Beta</awc-select-option>
        </awc-multi-select>`,
      });
      const items = page.root?.shadowRoot?.querySelectorAll('awc-menu-item');
      expect(items?.length).toBe(2);
    });

    it('adopts preselected slotted options when value is empty', async () => {
      const page = await newSpecPage({
        components: [MdMultiSelect, MdSelectOption],
        html: `<awc-multi-select label="Topics">
          <awc-select-option value="a" selected>Alpha</awc-select-option>
          <awc-select-option value="b">Beta</awc-select-option>
          <awc-select-option value="c" selected>Gamma</awc-select-option>
        </awc-multi-select>`,
      });
      expect((page.root as unknown as { value: string[] }).value).toEqual(['a', 'c']);
    });
  });

  describe('events', () => {
    it('emits mdChange when an option is toggled', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      const root = page.root as unknown as { options: unknown[]; value: string[] };
      root.options = [{ value: 'a', label: 'A' }];
      await page.waitForChanges();
      const spy = jest.fn();
      page.root?.addEventListener('mdChange', spy);
      const item = page.root?.shadowRoot?.querySelector('awc-menu-item') as HTMLElement;
      item.dispatchEvent(new CustomEvent('mdClick'));
      await page.waitForChanges();
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ detail: ['a'] }));
    });
  });

  describe('accessibility', () => {
    it('exposes aria-haspopup on the host but NOT aria-expanded', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      expect(page.root?.getAttribute('aria-haspopup')).toBe('listbox');
      // The host has no role, so aria-expanded there is ignored by AT (and axe
      // flags it). The expanded state lives on the real trigger controls: the
      // button trigger (role=button) and the filterable search (role=combobox).
      expect(page.root?.getAttribute('aria-expanded')).toBeNull();
    });

    it('the button trigger flips its aria-expanded when open changes', async () => {
      const page = await create('<awc-multi-select trigger="button"></awc-multi-select>');
      const btn = () => page.root?.shadowRoot?.querySelector('awc-button');
      expect(btn()?.getAttribute('aria-expanded')).toBe('false');
      (page.root as unknown as { open: boolean }).open = true;
      await page.waitForChanges();
      expect(btn()?.getAttribute('aria-expanded')).toBe('true');
    });
  });

  describe('slotted trigger', () => {
    const withTrigger = (attrs = '') =>
      create(
        `<awc-multi-select ${attrs}><button slot="trigger" id="">Add tags</button></awc-multi-select>`,
      );

    it('replaces the built-in field entirely', async () => {
      const page = await withTrigger();
      const shadow = page.root?.shadowRoot;
      expect(shadow?.querySelector('awc-text-field')).toBeNull();
      expect(shadow?.querySelector('awc-button')).toBeNull();
      expect(shadow?.querySelector('slot[name="trigger"]')).toBeTruthy();
    });

    it('keeps the built-in trigger when nothing is slotted', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      expect(page.root?.shadowRoot?.querySelector('awc-text-field')).toBeTruthy();
    });

    it('stamps the anchor id and advertises the popup on the consumer element', async () => {
      const page = await withTrigger();
      const trigger = page.root?.querySelector('[slot="trigger"]') as HTMLElement;
      const menu = page.root?.shadowRoot?.querySelector('awc-menu');
      expect(trigger.id).toBeTruthy();
      expect(menu?.getAttribute('anchor')).toBe(trigger.id);
      expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
      // No aria-controls: the listbox is in this shadow root and the trigger is
      // not, so the IDREF could never resolve.
      expect(trigger.getAttribute('aria-controls')).toBeNull();
    });

    it('opens on a click of the consumer element', async () => {
      const page = await withTrigger();
      const trigger = page.root?.querySelector('[slot="trigger"]') as HTMLElement;
      trigger.click();
      await page.waitForChanges();
      expect((page.root as unknown as { open: boolean }).open).toBe(true);
    });

    it('shows chips beside it without display-mode="chips" being set', async () => {
      const page = await withTrigger('chip-position="right"');
      (page.root as unknown as { options: unknown[] }).options = [
        { value: 'a', label: 'Alpha' },
      ];
      (page.root as unknown as { value: string[] }).value = ['a'];
      await page.waitForChanges();
      expect(page.root).toHaveClass('md-multi-select--slotted-trigger');
      expect(page.root).toHaveClass('md-multi-select--chips-right');
      expect(page.root?.shadowRoot?.querySelector('[part="chips"]')).toBeTruthy();
    });
  });

  describe('select all', () => {
    async function withOptions(attrs = '') {
      const page = await create(`<awc-multi-select show-select-all ${attrs}></awc-multi-select>`);
      (page.root as unknown as { options: unknown[] }).options = [
        { value: 'a', label: 'Alpha' },
        { value: 'b', label: 'Beta' },
        { value: 'c', label: 'Gamma' },
      ];
      await page.waitForChanges();
      return page;
    }

    it('renders a pinned role=checkbox toggle (not a heavy awc-checkbox) in the header', async () => {
      const page = await withOptions();
      const group = page.root?.shadowRoot?.querySelector('[part="select-all"]');
      expect(group?.getAttribute('slot')).toBe('header');
      const item = group?.querySelector('awc-menu-item');
      expect(item).toBeTruthy();
      expect(item?.getAttribute('type')).toBe('checkbox');
      expect(item?.getAttribute('check-position')).toBe('start');
      // role="checkbox" (a bulk toggle, not a menu item) via role-override
      expect(item?.getAttribute('role-override')).toBe('checkbox');
      // no heavy checkbox square anymore
      expect(group?.querySelector('awc-checkbox')).toBeNull();
    });

    it('is absent without show-select-all', async () => {
      const page = await create('<awc-multi-select></awc-multi-select>');
      (page.root as unknown as { options: unknown[] }).options = [{ value: 'a', label: 'Alpha' }];
      await page.waitForChanges();
      expect(page.root?.shadowRoot?.querySelector('[part="select-all"]')).toBeNull();
    });

    it('toggleSelectAll selects every eligible value, then clears', async () => {
      const page = await withOptions();
      const inst = page.rootInstance as unknown as { toggleSelectAll: (e?: unknown) => void; value: string[] };
      inst.toggleSelectAll();
      await page.waitForChanges();
      expect(inst.value).toEqual(['a', 'b', 'c']);
      inst.toggleSelectAll();
      await page.waitForChanges();
      expect(inst.value).toEqual([]);
    });
  });

  describe('RTL', () => {
    it('renders inside an RTL container', async () => {
      const page = await newSpecPage({
        components: [MdMultiSelect],
        html: `<div dir="rtl"><awc-multi-select></awc-multi-select></div>`,
      });
      expect(page.root).toBeTruthy();
    });
  });

  // Form participation is form-associated (ElementInternals.setFormValue
  // with a FormData payload of repeated name=value pairs), not shadow-DOM
  // hidden inputs (which FormData can't see). Real submission is covered by
  // the e2e suite; here we assert the contract: name reflects to the host
  // and no hidden inputs are rendered.
  describe('form participation', () => {
    it('reflects name to the host and renders no hidden inputs', async () => {
      const page = await create('<awc-multi-select name="topics"></awc-multi-select>');
      const root = page.root as unknown as { options: unknown[]; value: string[] };
      root.options = [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ];
      root.value = ['a', 'b'];
      await page.waitForChanges();
      expect(page.root?.getAttribute('name')).toBe('topics');
      expect(page.root?.shadowRoot?.querySelectorAll('input[type="hidden"]').length).toBe(0);
    });
  });
});


describe('awc-multi-select nested SSR initialization', () => {
  it('serializes initial child content before independent child upgrade', async () => {
    const server = Build.isServer;
    try {
      Build.isServer = true;
      const page = await newSpecPage({
        components: [MdMultiSelect, MdTextField, MdChip], hydrateServerSide: true,
        template: () => h('awc-multi-select', { label: 'Tags', value: ['one'], options: [{ value: 'one', label: 'One' }] }),
      });
      const field = (page.root!.shadowRoot ?? page.root!).querySelector('awc-text-field')!;
      expect(field.getAttribute('label')).toBe('Tags');
      expect(field.getAttribute('value')).toBe('1 selected');
      expect((page.root!.shadowRoot ?? page.root!).querySelector('awc-chip')!.getAttribute('label')).toBe('One');
    } finally { Build.isServer = server; }
  });

  it('does not reflect later client values onto the nested host', async () => {
    const server = Build.isServer;
    try {
      Build.isServer = false;
      const page = await newSpecPage({ components: [MdMultiSelect, MdTextField, MdChip],
        template: () => h('awc-multi-select', { label: 'Tags', value: ['one'], options: [{ value: 'one', label: 'One' }] }),
      });
      const field = (page.root!.shadowRoot ?? page.root!).querySelector('awc-text-field')!;
      expect(field.hasAttribute('value')).toBe(false);
      (page.root as HTMLAwcMultiSelectElement).value = [];
      await page.waitForChanges();
      expect(field.hasAttribute('value')).toBe(false);
    } finally { Build.isServer = server; }
  });
});


describe('awc-multi-select initial nested validation appearance', () => {
  it.each([true, false])('seeds the field support row before independent upgrade (error=%s)', async (error) => {
    const server = Build.isServer;
    try {
      Build.isServer = true;
      const page = await newSpecPage({
        components: [MdMultiSelect, MdTextField], hydrateServerSide: true,
        template: () => h('awc-multi-select', {
          label: 'Tags', placeholder: 'Choose tags', value: [], error,
          errorText: 'Unavailable tag', supportingText: 'Pick a tag', reserveSupportingSpace: true,
        }),
      });
      const field = (page.root!.shadowRoot ?? page.root!).querySelector('awc-text-field')!;
      expect(field.hasAttribute('error')).toBe(error);
      expect(field.getAttribute('error-text')).toBe('Unavailable tag');
      expect(field.getAttribute('supporting-text')).toBe('Pick a tag');
      expect(field.getAttribute('placeholder')).toBe('Choose tags');
      expect(field.hasAttribute('reserve-supporting-space')).toBe(true);
    } finally { Build.isServer = server; }
  });
});

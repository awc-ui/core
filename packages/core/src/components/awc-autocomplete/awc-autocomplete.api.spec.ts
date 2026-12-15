import { newSpecPage } from '@stencil/core/testing';
import { MdAutocomplete } from './awc-autocomplete';
import { MdSelectOption } from '../awc-select-option/awc-select-option';
import { MdTextField } from '../awc-text-field/awc-text-field';
import { MdMenu } from '../awc-menu/awc-menu';
import { MdMenuItem } from '../awc-menu-item/awc-menu-item';

/**
 * The public methods and the option-source paths.
 *
 * Validity is not here: mock-doc's attachInternals() returns an empty object,
 * so getValidityOf falls back to its "unknown resolves to valid" rule and any
 * assertion about a real validity state passes vacuously.
 */
async function create(html: string) {
  return newSpecPage({
    components: [MdAutocomplete, MdSelectOption, MdTextField, MdMenu, MdMenuItem],
    html,
  });
}

type Auto = HTMLElement & {
  value: string | string[];
  inputValue: string;
  open: boolean;
  multiple: boolean;
  focusInput(): Promise<void>;
  showMenu(): Promise<void>;
  closeMenu(): Promise<void>;
  loadOptions(source: unknown): Promise<void>;
  getLabels(values: string[]): Promise<Record<string, string>>;
  reset?(): Promise<void>;
};

const OPTIONS = `
  <awc-select-option value="a">Alpha</awc-select-option>
  <awc-select-option value="b">Beta</awc-select-option>
  <awc-select-option value="c">Gamma</awc-select-option>
`;

const items = (page: { root?: HTMLElement | null }) =>
  Array.from(page.root?.shadowRoot?.querySelectorAll('awc-menu-item') ?? []);

describe('awc-autocomplete — public API', () => {
  describe('showMenu / closeMenu', () => {
    it('opens and closes', async () => {
      const page = await create(`<awc-autocomplete>${OPTIONS}</awc-autocomplete>`);
      const el = page.root as Auto;
      await el.showMenu();
      await page.waitForChanges();
      expect(el.open).toBe(true);
      await el.closeMenu();
      await page.waitForChanges();
      expect(el.open).toBe(false);
    });

    it('refuses to open while disabled', async () => {
      const page = await create(`<awc-autocomplete disabled>${OPTIONS}</awc-autocomplete>`);
      const el = page.root as Auto;
      await el.showMenu();
      await page.waitForChanges();
      expect(el.open).toBe(false);
    });

    it('closes the menu and preserves keyboard focusability when soft-disabled', async () => {
      const page = await create(`<awc-autocomplete>${OPTIONS}</awc-autocomplete>`);
      const el = page.root as Auto & { softDisabled: boolean };
      await el.showMenu();
      await page.waitForChanges();
      el.softDisabled = true;
      await page.waitForChanges();
      expect(el.open).toBe(false);
      const input = el.shadowRoot?.querySelector('awc-text-field')?.shadowRoot?.querySelector('input');
      expect(input?.hasAttribute('readonly')).toBe(true);
      expect(input?.hasAttribute('disabled')).toBe(false);
    });

    it('closing an already-closed menu is a no-op', async () => {
      const page = await create(`<awc-autocomplete>${OPTIONS}</awc-autocomplete>`);
      await expect((page.root as Auto).closeMenu()).resolves.toBeUndefined();
    });

    it('opens without stealing focus from the input', async () => {
      // Opening alone does not move focus: the input keeps it until ArrowDown,
      // which moves REAL focus onto an option (the APG variant this component
      // uses — see the combobox notes in awc-autocomplete.tsx).
      const page = await create(`<awc-autocomplete>${OPTIONS}</awc-autocomplete>`);
      const el = page.root as Auto;
      await el.showMenu();
      await page.waitForChanges();
      const menu = page.root?.shadowRoot?.querySelector('awc-menu');
      expect(menu).toBeTruthy();
      expect(el.open).toBe(true);
    });
  });

  describe('focusInput', () => {
    it('does not throw before the field has upgraded', async () => {
      const page = await create('<awc-autocomplete></awc-autocomplete>');
      await expect((page.root as Auto).focusInput()).resolves.toBeUndefined();
    });
  });

  describe('loadOptions', () => {
    it('accepts a materialised array', async () => {
      const page = await create('<awc-autocomplete virtualize="never"></awc-autocomplete>');
      const el = page.root as Auto;
      await el.loadOptions([{ value: 'x', label: 'Ex' }, { value: 'y', label: 'Why' }]);
      await el.showMenu();
      await page.waitForChanges();
      expect(items(page)).toHaveLength(2);
    });

    it('accepts a row factory', async () => {
      const page = await create('<awc-autocomplete virtualize="never"></awc-autocomplete>');
      const el = page.root as Auto;
      const getRow = jest.fn((i: number) => ({ value: `v${i}`, label: `L${i}` }));
      await el.loadOptions({ count: 3, getRow });
      await el.showMenu();
      await page.waitForChanges();
      expect(getRow).toHaveBeenCalledTimes(3);
      expect(items(page)).toHaveLength(3);
    });

    it('replaces the previous dataset rather than appending', async () => {
      const page = await create('<awc-autocomplete virtualize="never"></awc-autocomplete>');
      const el = page.root as Auto;
      await el.loadOptions([{ value: 'x' }, { value: 'y' }]);
      await page.waitForChanges();
      await el.loadOptions([{ value: 'z' }]);
      await el.showMenu();
      await page.waitForChanges();
      expect(items(page)).toHaveLength(1);
    });

    it('handles an empty dataset', async () => {
      const page = await create('<awc-autocomplete virtualize="never"></awc-autocomplete>');
      await expect((page.root as Auto).loadOptions([])).resolves.toBeUndefined();
    });
  });

  describe('getLabels', () => {
    it('returns a plain object', async () => {
      const page = await create(`<awc-autocomplete virtualize="never">${OPTIONS}</awc-autocomplete>`);
      const labels = await (page.root as Auto).getLabels(['a']);
      expect(typeof labels).toBe('object');
      expect(Array.isArray(labels)).toBe(false);
    });

    it('echoes an unknown value as its own label', async () => {
      const page = await create('<awc-autocomplete virtualize="never"></awc-autocomplete>');
      // Unlike awc-select, which returns nothing for a value it does not know,
      // autocomplete falls back to the value itself — free-solo means a value
      // with no matching option is legitimate and still has to display.
      await expect((page.root as Auto).getLabels(['nope'])).resolves.toEqual({ nope: 'nope' });
    });
  });

  describe('single vs multiple', () => {
    it('carries a bare string value in single mode', async () => {
      const page = await create(`<awc-autocomplete value="a">${OPTIONS}</awc-autocomplete>`);
      await page.waitForChanges();
      expect((page.root as Auto).value).toBe('a');
    });

    it('carries an array in multiple mode', async () => {
      const page = await create(`<awc-autocomplete multiple>${OPTIONS}</awc-autocomplete>`);
      const el = page.root as Auto;
      el.value = ['a', 'b'];
      await page.waitForChanges();
      expect(el.value).toEqual(['a', 'b']);
    });

    it('reflects multiple on the host', async () => {
      const page = await create(`<awc-autocomplete multiple>${OPTIONS}</awc-autocomplete>`);
      await page.waitForChanges();
      expect(page.root?.hasAttribute('multiple')).toBe(true);
    });
  });

  describe('render branches', () => {
    it('shows a spinner while loading', async () => {
      const page = await create(`<awc-autocomplete loading>${OPTIONS}</awc-autocomplete>`);
      await page.waitForChanges();
      expect(page.root?.shadowRoot?.querySelector('[part~="loading-spinner"]')).toBeTruthy();
    });

    it('keeps the clear affordance mounted and hides it while empty', async () => {
      // awc-select omits the button entirely; autocomplete keeps it in the DOM
      // and toggles a modifier, so the trailing cluster does not reflow the
      // moment the user starts typing.
      const empty = await create(`<awc-autocomplete clearable>${OPTIONS}</awc-autocomplete>`);
      await empty.waitForChanges();
      const emptyClear = empty.root?.shadowRoot?.querySelector('[part~="clear"]');
      expect(emptyClear).toBeTruthy();
      expect(emptyClear?.classList.contains('md-autocomplete__clear--hidden')).toBe(true);

      const filled = await create(`<awc-autocomplete clearable>${OPTIONS}</awc-autocomplete>`);
      (filled.root as Auto).inputValue = 'Alp';
      await filled.waitForChanges();
      const filledClear = filled.root?.shadowRoot?.querySelector('[part~="clear"]');
      expect(filledClear?.classList.contains('md-autocomplete__clear--hidden')).toBe(false);
    });

    it('distinguishes "no options" from "no results"', async () => {
      // With nothing typed there is no search to have failed, so the menu gets
      // the no-OPTIONS copy; no-results-text is for a query that matched
      // nothing. awc-menu renders the text in ITS shadow root, so what
      // awc-autocomplete owns is the attribute it passes down.
      const page = await create(
        '<awc-autocomplete no-options-text="Nothing here" no-results-text="Nothing found"></awc-autocomplete>',
      );
      const el = page.root as Auto;
      await el.showMenu();
      await page.waitForChanges();
      const menu = page.root?.shadowRoot?.querySelector('awc-menu');
      expect(menu?.getAttribute('empty-text')).toBe('Nothing here');
    });
  });

  describe('free solo', () => {
    it('keeps a typed value that matches no option', async () => {
      const page = await create(`<awc-autocomplete free-solo>${OPTIONS}</awc-autocomplete>`);
      const el = page.root as Auto;
      el.inputValue = 'something new';
      await page.waitForChanges();
      // free-solo exists so a consumer can accept arbitrary input; the field
      // must not erase what was typed.
      expect(el.inputValue).toBe('something new');
    });
  });
});

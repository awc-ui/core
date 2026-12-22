import { newSpecPage, SpecPage } from '@stencil/core/testing';
import { MdSelect } from './awc-select';
import { MdSelectOption } from '../awc-select-option/awc-select-option';
import { MdTextField } from '../awc-text-field/awc-text-field';
import { MdMenu } from '../awc-menu/awc-menu';
import { MdMenuItem } from '../awc-menu-item/awc-menu-item';

/**
 * The interaction layer: opening from the keyboard, choosing a value, and
 * clearing. The existing specs cover rendering and the public methods; nothing
 * drove the trigger the way a user does.
 */
async function create(html: string) {
  const page = await newSpecPage({
    components: [MdSelect, MdSelectOption, MdTextField, MdMenu, MdMenuItem],
    html,
  });
  await page.waitForChanges();
  return page;
}

type Select = HTMLElement & { open: boolean; value: string; disabled: boolean };

const OPTIONS = `
  <awc-select-option value="a">Alpha</awc-select-option>
  <awc-select-option value="b">Beta</awc-select-option>
  <awc-select-option value="c">Gamma</awc-select-option>
`;

const key = (page: SpecPage, k: string) => {
  const ev = new KeyboardEvent('keydown', { key: k, bubbles: true });
  page.root!.dispatchEvent(ev);
  return ev;
};

const el = (page: SpecPage) => page.root as Select;
const items = (page: SpecPage) =>
  Array.from(page.root!.shadowRoot!.querySelectorAll('awc-menu-item')) as HTMLElement[];

describe('awc-select — interaction', () => {
  describe('opening from the keyboard', () => {
    it.each(['ArrowDown', 'Enter', ' '])('opens on %s', async (k) => {
      const page = await create(`<awc-select>${OPTIONS}</awc-select>`);
      const ev = key(page, k);
      await page.waitForChanges();
      expect(el(page).open).toBe(true);
      // Otherwise Space scrolls the page and Enter submits the surrounding form.
      expect(ev.defaultPrevented).toBe(true);
    });

    it('closes on Escape', async () => {
      const page = await create(`<awc-select>${OPTIONS}</awc-select>`);
      el(page).open = true;
      await page.waitForChanges();
      key(page, 'Escape');
      await page.waitForChanges();
      expect(el(page).open).toBe(false);
    });

    it('ignores Escape while already closed', async () => {
      const page = await create(`<awc-select>${OPTIONS}</awc-select>`);
      const ev = key(page, 'Escape');
      await page.waitForChanges();
      expect(el(page).open).toBe(false);
      expect(ev.defaultPrevented).toBe(false);
    });

    it('stays shut while disabled', async () => {
      const page = await create(`<awc-select disabled>${OPTIONS}</awc-select>`);
      key(page, 'ArrowDown');
      await page.waitForChanges();
      expect(el(page).open).toBe(false);
    });

    it('leaves other keys alone', async () => {
      const page = await create(`<awc-select>${OPTIONS}</awc-select>`);
      const ev = key(page, 'x');
      await page.waitForChanges();
      expect(el(page).open).toBe(false);
      expect(ev.defaultPrevented).toBe(false);
    });
  });

  describe('choosing a value', () => {
    it('takes the clicked option and closes', async () => {
      const page = await create(`<awc-select>${OPTIONS}</awc-select>`);
      el(page).open = true;
      await page.waitForChanges();
      const onChange = jest.fn();
      page.root!.addEventListener('mdChange', onChange);

      items(page)[1].click();
      await page.waitForChanges();

      expect(el(page).value).toBe('b');
      expect(el(page).open).toBe(false);
      expect(onChange).toHaveBeenCalledTimes(1);
    });

    // The pick closes the select before the option's keydown has finished
    // bubbling, so the host's own "Enter/Space opens" must not see that keydown
    // as a request to open: it reopened the menu and took focus off the trigger.
    it.each(['Enter', ' '])('stays closed after an option is picked with %p', async (k) => {
      const page = await create(`<awc-select>${OPTIONS}</awc-select>`);
      el(page).open = true;
      await page.waitForChanges();

      const option = items(page)[1];
      const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true });
      // What awc-menu-item does with the key, then the same event reaching the host.
      option.addEventListener('keydown', () => option.click(), { once: true });
      option.dispatchEvent(ev);
      await page.waitForChanges();

      expect(el(page).value).toBe('b');
      expect(el(page).open).toBe(false);
    });

    it('still opens on a key pressed on the trigger after a pick', async () => {
      const page = await create(`<awc-select>${OPTIONS}</awc-select>`);
      el(page).open = true;
      await page.waitForChanges();
      items(page)[1].click();
      await page.waitForChanges();
      expect(el(page).open).toBe(false);

      key(page, 'Enter');
      await page.waitForChanges();
      expect(el(page).open).toBe(true);
    });

    it('hands focus back to the trigger when the same option is picked again', async () => {
      const page = await create(`<awc-select value="b">${OPTIONS}</awc-select>`);
      el(page).open = true;
      await page.waitForChanges();
      const field = page.root!.shadowRoot!.querySelector('awc-text-field') as HTMLElement;
      const focus = jest.spyOn(field, 'focus');

      items(page)[1].click();
      await page.waitForChanges();

      expect(el(page).open).toBe(false);
      expect(focus).toHaveBeenCalled();
    });

    it('closes without re-announcing when the same option is picked again', async () => {
      const page = await create(`<awc-select value="b">${OPTIONS}</awc-select>`);
      el(page).open = true;
      await page.waitForChanges();
      const onChange = jest.fn();
      page.root!.addEventListener('mdChange', onChange);

      items(page)[1].click();
      await page.waitForChanges();

      expect(el(page).open).toBe(false);
      // Re-picking the current value is a dismissal, not a change.
      expect(onChange).not.toHaveBeenCalled();
    });

    it('ignores a disabled option', async () => {
      const page = await create(`<awc-select>
        <awc-select-option value="a">Alpha</awc-select-option>
        <awc-select-option value="b" disabled>Beta</awc-select-option>
      </awc-select>`);
      el(page).open = true;
      await page.waitForChanges();
      items(page)[1].click();
      await page.waitForChanges();
      expect(el(page).value).not.toBe('b');
    });
  });

  describe('clearing', () => {
    it('empties the value and announces it', async () => {
      const page = await create(`<awc-select clearable value="a">${OPTIONS}</awc-select>`);
      const onChange = jest.fn();
      page.root!.addEventListener('mdChange', onChange);
      const clear = page.root!.shadowRoot!.querySelector('[part~="clear"]') as HTMLElement;
      clear.click();
      await page.waitForChanges();
      expect(el(page).value).toBe('');
      expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('does not open the menu on its way through', async () => {
      // The clear button sits inside the trigger, so its click must not also
      // reach the field's toggle.
      const page = await create(`<awc-select clearable value="a">${OPTIONS}</awc-select>`);
      (page.root!.shadowRoot!.querySelector('[part~="clear"]') as HTMLElement).click();
      await page.waitForChanges();
      expect(el(page).open).toBe(false);
    });

    it('does nothing while disabled', async () => {
      const page = await create(`<awc-select clearable value="a" disabled>${OPTIONS}</awc-select>`);
      const clear = page.root!.shadowRoot!.querySelector('[part~="clear"]') as HTMLElement | null;
      clear?.click();
      await page.waitForChanges();
      expect(el(page).value).toBe('a');
    });
  });

  describe('toggling by click', () => {
    it('opens and closes on the trigger', async () => {
      const page = await create(`<awc-select>${OPTIONS}</awc-select>`);
      const field = page.root!.shadowRoot!.querySelector('awc-text-field') as HTMLElement;
      field.click();
      await page.waitForChanges();
      expect(el(page).open).toBe(true);
      field.click();
      await page.waitForChanges();
      expect(el(page).open).toBe(false);
    });

    it('does not toggle while disabled', async () => {
      const page = await create(`<awc-select disabled>${OPTIONS}</awc-select>`);
      (page.root!.shadowRoot!.querySelector('awc-text-field') as HTMLElement).click();
      await page.waitForChanges();
      expect(el(page).open).toBe(false);
    });
  });
});

/**
 * Axe (WCAG 2.1 A/AA + best-practice) sweep for the non-virtualized `awc-select`.
 *
 * Renders the declarative select in its common configurations, hydrates the
 * Declarative Shadow DOM into JSDOM, and runs axe-core inside that realm. The
 * WASM-virtualized combobox/listbox path needs a real browser, so its ARIA +
 * axe coverage lives in `virtualized-a11y.e2e.ts`.
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdSelect } from './awc-select';
import { MdSelectOption } from '../awc-select-option/awc-select-option';
import { MdMenu } from '../awc-menu/awc-menu';
import { MdMenuItem } from '../awc-menu-item/awc-menu-item';
import { MdTextField } from '../awc-text-field/awc-text-field';
import { MdIconButton } from '../awc-icon-button/awc-icon-button';
import { MdRipple } from '../awc-ripple/awc-ripple';
import { runAxe, toHaveNoViolations } from '../awc-accordion/test-utils/axe-spec';

expect.extend(toHaveNoViolations);

const COMPONENTS = [
  MdSelect,
  MdSelectOption,
  MdMenu,
  MdMenuItem,
  MdTextField,
  MdIconButton,
  MdRipple,
];

const OPTIONS = `
  <awc-select-option value="red">Red</awc-select-option>
  <awc-select-option value="green">Green</awc-select-option>
  <awc-select-option value="blue">Blue</awc-select-option>
`;

// A heading gives axe a document outline so heading-order/region heuristics have
// context (matches the other axe specs in the repo).
const wrap = (inner: string) => `<body><h1>Form</h1>${inner}</body>`;

describe('awc-select · axe', () => {
  it('closed, no selection has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-select label="Colour">${OPTIONS}</awc-select>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('closed with a selected value has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-select label="Colour" value="green">${OPTIONS}</awc-select>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('open with options exposed has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-select label="Colour" open>${OPTIONS}</awc-select>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('disabled has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-select label="Colour" disabled value="red">${OPTIONS}</awc-select>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('required + error + supporting text has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-select
        label="Colour"
        required
        error
        error-text="Please choose a colour"
        supporting-text="Pick one"
      >${OPTIONS}</awc-select>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('clearable with a value (clear button) has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-select label="Colour" clearable value="blue">${OPTIONS}</awc-select>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('options with leading icons + supporting text have no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-select label="Account" open>
        <awc-select-option value="a" supporting-text="ID 1">
          <span slot="leading-icon" aria-hidden="true">person</span>
          Alice
        </awc-select-option>
        <awc-select-option value="b" supporting-text="ID 2">
          <span slot="leading-icon" aria-hidden="true">star</span>
          Bob
        </awc-select-option>
      </awc-select>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('a disabled option has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-select label="Colour" open>
        <awc-select-option value="red">Red</awc-select-option>
        <awc-select-option value="green" disabled>Green</awc-select-option>
      </awc-select>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('inside an RTL container has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-select label="اللون" open>${OPTIONS}</awc-select>`,
    });
    expect(
      await runAxe(page, { wrap: (inner) => `<body dir="rtl"><h1>نموذج</h1>${inner}</body>` }),
    ).toHaveNoViolations();
  });
});

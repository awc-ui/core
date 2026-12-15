/**
 * Axe (WCAG 2.1 AA + best-practice) sweep for `awc-date-picker`.
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdDatePicker } from './awc-date-picker';
import { MdTextField } from '../awc-text-field/awc-text-field';
import { MdIconButton } from '../awc-icon-button/awc-icon-button';
import { MdRipple } from '../awc-ripple/awc-ripple';
import { MdMenu } from '../awc-menu/awc-menu';
import { MdMenuItem } from '../awc-menu-item/awc-menu-item';
import { MdButton } from '../awc-button/awc-button';
import { MdTooltip } from '../awc-tooltip/awc-tooltip';
import { runAxe, toHaveNoViolations } from '../awc-accordion/test-utils/axe-spec';

expect.extend(toHaveNoViolations);

const COMPONENTS = [
  MdDatePicker,
  MdTextField,
  MdIconButton,
  MdButton,
  MdRipple,
  MdMenu,
  MdMenuItem,
  MdTooltip,
];

describe('awc-date-picker · axe', () => {
  function wrap(inner: string): string {
    return `<body><h1>Schedule</h1>${inner}</body>`;
  }

  it('closed modal-input field has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: '<awc-date-picker label="Date"></awc-date-picker>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('modal open with calendar has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: '<awc-date-picker value="2025-06-15" open></awc-date-picker>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('docked open has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: '<awc-date-picker variant="docked" value="2025-06-15" open></awc-date-picker>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('disabled field has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: '<awc-date-picker disabled value="2025-06-15"></awc-date-picker>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('typed-entry mode has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: '<awc-date-picker value="2025-06-15" open></awc-date-picker>',
    });
    const toggle = page.root?.shadowRoot?.querySelector(
      '[part="mode-toggle"]',
    ) as HTMLButtonElement;
    toggle.click();
    await page.waitForChanges();
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('dir="rtl" docked open has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: '<awc-date-picker variant="docked" value="2025-06-15" open></awc-date-picker>',
    });
    expect(
      await runAxe(page, {
        wrap: (inner) => `<body dir="rtl"><h1>Schedule</h1>${inner}</body>`,
      }),
    ).toHaveNoViolations();
  });
});

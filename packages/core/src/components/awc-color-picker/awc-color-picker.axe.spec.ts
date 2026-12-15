/**
 * Axe (WCAG 2.1 AA + best-practice) sweep for `awc-color-picker`.
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdColorPicker } from './awc-color-picker';
import { MdButton } from '../awc-button/awc-button';
import { MdRipple } from '../awc-ripple/awc-ripple';
import { runAxe, toHaveNoViolations } from '../awc-accordion/test-utils/axe-spec';

expect.extend(toHaveNoViolations);

/**
 * The axe bridge hydrates declarative shadow DOM into real shadow roots, so
 * `label` (for/id association) and `aria-prohibited-attr` (role vs aria-label)
 * are evaluated correctly and MUST stay enabled — they guard the channel-input
 * labels and the preview swatch's naming role. No per-component overrides needed.
 */
const PICKER_AXE_RULES = {};

describe('awc-color-picker · axe', () => {
  function wrap(inner: string): string {
    return `<body><h1>Colour</h1>${inner}</body>`;
  }

  it('inline default has no violations', async () => {
    const page = await newSpecPage({
      components: [MdColorPicker],
      html: '<awc-color-picker value="#6750A4"></awc-color-picker>',
    });
    expect(await runAxe(page, { wrap, rules: PICKER_AXE_RULES })).toHaveNoViolations();
  });

  it('inline with alpha and presets has no violations', async () => {
    const page = await newSpecPage({
      components: [MdColorPicker],
      html: '<awc-color-picker alpha presets="#000000,#FFFFFF,#FF5722"></awc-color-picker>',
    });
    expect(await runAxe(page, { wrap, rules: PICKER_AXE_RULES })).toHaveNoViolations();
  });

  it('inline hsl format has no violations', async () => {
    const page = await newSpecPage({
      components: [MdColorPicker],
      html: '<awc-color-picker format="hsl" value="hsl(259, 35%, 48%)"></awc-color-picker>',
    });
    expect(await runAxe(page, { wrap, rules: PICKER_AXE_RULES })).toHaveNoViolations();
  });

  it('popover open has no violations', async () => {
    const page = await newSpecPage({
      components: [MdColorPicker, MdButton, MdRipple],
      html: '<awc-color-picker variant="popover" open value="#6750A4"></awc-color-picker>',
    });
    expect(await runAxe(page, { wrap, rules: PICKER_AXE_RULES })).toHaveNoViolations();
  });

  it('disabled inline has no violations', async () => {
    const page = await newSpecPage({
      components: [MdColorPicker],
      html: '<awc-color-picker disabled alpha value="#6750A4"></awc-color-picker>',
    });
    expect(await runAxe(page, { wrap, rules: PICKER_AXE_RULES })).toHaveNoViolations();
  });

  it('dir="rtl" wrapper has no violations', async () => {
    const page = await newSpecPage({
      components: [MdColorPicker],
      html: '<awc-color-picker alpha value="#6750A4"></awc-color-picker>',
    });
    expect(
      await runAxe(page, {
        wrap: (inner) => `<body dir="rtl"><h1>Colour</h1>${inner}</body>`,
        rules: PICKER_AXE_RULES,
      }),
    ).toHaveNoViolations();
  });
});

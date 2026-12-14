/**
 * Axe (WCAG 2.1 AA + best-practice) sweep for `awc-accordion`.
 *
 * These tests render the parent component in many real-world
 * configurations, serialize the Declarative Shadow DOM into a JSDOM,
 * and run axe-core inside that realm. axe sees the full accessible
 * tree (all child items, their shadow content, ARIA wiring) and flags
 * any violation across ~80 rules.
 *
 * Layout-only rules are disabled in the bridge — they belong in e2e.
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdAccordion } from './awc-accordion';
import { MdAccordionItem } from '../awc-accordion-item/awc-accordion-item';
import { runAxe, toHaveNoViolations } from './test-utils/axe-spec';

expect.extend(toHaveNoViolations);

describe('awc-accordion · axe', () => {
  function wrap(inner: string): string {
    return `<body><h1>Test</h1><h2>Settings</h2>${inner}</body>`;
  }

  const threeItems = `
    <awc-accordion>
      <awc-accordion-item headline="Account">Account body</awc-accordion-item>
      <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
      <awc-accordion-item headline="Notifications">Notifications body</awc-accordion-item>
    </awc-accordion>
  `;

  it('default (filled, three items, none expanded) has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: threeItems,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('outlined variant has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `
        <awc-accordion variant="outlined">
          <awc-accordion-item headline="Account">Account body</awc-accordion-item>
          <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
        </awc-accordion>
      `,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('one item expanded by default has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `
        <awc-accordion default-expanded="0">
          <awc-accordion-item headline="Account">Account body</awc-accordion-item>
          <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
        </awc-accordion>
      `,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('multiple items expanded has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `
        <awc-accordion default-expanded="0,2">
          <awc-accordion-item headline="Account">Account body</awc-accordion-item>
          <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
          <awc-accordion-item headline="Notifications">Notifications body</awc-accordion-item>
        </awc-accordion>
      `,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('exclusive mode (radio-like) has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `
        <awc-accordion exclusive default-expanded="1">
          <awc-accordion-item headline="Account">Account body</awc-accordion-item>
          <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
          <awc-accordion-item headline="Notifications">Notifications body</awc-accordion-item>
        </awc-accordion>
      `,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('keep-one-expanded (APG locked-open variant) has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `
        <awc-accordion keep-one-expanded default-expanded="0">
          <awc-accordion-item headline="Account">Account body</awc-accordion-item>
          <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
        </awc-accordion>
      `,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('reorderable mode has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `
        <awc-accordion reorderable>
          <awc-accordion-item headline="Account">Account body</awc-accordion-item>
          <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
        </awc-accordion>
      `,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('floating mode (free-drag chassis) has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `
        <awc-accordion floating initial-x="24" initial-y="24">
          <awc-accordion-item headline="Account">Account body</awc-accordion-item>
          <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
        </awc-accordion>
      `,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('many items (region auto-downgrade to group) has no violations', async () => {
    const items = Array.from({ length: 8 }, (_, i) => `<awc-accordion-item headline="Item ${i + 1}">Body ${i + 1}</awc-accordion-item>`).join('');
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `<awc-accordion>${items}</awc-accordion>`,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('region="always" with many items has no violations', async () => {
    const items = Array.from({ length: 8 }, (_, i) => `<awc-accordion-item headline="Item ${i + 1}" expanded>Body ${i + 1}</awc-accordion-item>`).join('');
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `<awc-accordion region="always">${items}</awc-accordion>`,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it('mixed enabled/disabled items has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `
        <awc-accordion>
          <awc-accordion-item headline="Account">Account body</awc-accordion-item>
          <awc-accordion-item headline="Privacy" disabled>Privacy body</awc-accordion-item>
          <awc-accordion-item headline="Notifications" expanded>Notifications body</awc-accordion-item>
        </awc-accordion>
      `,
    });
    const results = await runAxe(page, { wrap });
    expect(results).toHaveNoViolations();
  });

  it.each([1, 2, 3, 4, 5, 6] as const)(
    'heading-level=%i propagates without violations',
    async (level) => {
      const page = await newSpecPage({
        components: [MdAccordion, MdAccordionItem],
        html: `
          <awc-accordion heading-level="${level}">
            <awc-accordion-item headline="Account">Account body</awc-accordion-item>
            <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
          </awc-accordion>
        `,
      });
      const scaffold = Array.from(
        { length: Math.max(0, level - 1) },
        (_, i) => `<h${i + 1}>Lvl ${i + 1}</h${i + 1}>`,
      ).join('');
      const results = await runAxe(page, {
        wrap: (inner) => `<body>${scaffold}${inner}</body>`,
      });
      expect(results).toHaveNoViolations();
    },
  );

  it.each(['expressive', 'standard', 'fade', 'collapse', 'none'] as const)(
    'transition="%s" has no violations',
    async (transition) => {
      const page = await newSpecPage({
        components: [MdAccordion, MdAccordionItem],
        html: `
          <awc-accordion transition="${transition}" default-expanded="0">
            <awc-accordion-item headline="Account">Account body</awc-accordion-item>
            <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
          </awc-accordion>
        `,
      });
      const results = await runAxe(page, { wrap });
      expect(results).toHaveNoViolations();
    },
  );

  it('dir="rtl" wrapper has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: threeItems,
    });
    const results = await runAxe(page, {
      wrap: (inner) => `<body dir="rtl"><h1>Test</h1><h2>Settings</h2>${inner}</body>`,
    });
    expect(results).toHaveNoViolations();
  });

  it('floating + RTL has no violations', async () => {
    const page = await newSpecPage({
      components: [MdAccordion, MdAccordionItem],
      html: `
        <awc-accordion floating>
          <awc-accordion-item headline="Account">Account body</awc-accordion-item>
          <awc-accordion-item headline="Privacy">Privacy body</awc-accordion-item>
        </awc-accordion>
      `,
    });
    const results = await runAxe(page, {
      wrap: (inner) => `<body dir="rtl"><h1>Test</h1><h2>Settings</h2>${inner}</body>`,
    });
    expect(results).toHaveNoViolations();
  });
});

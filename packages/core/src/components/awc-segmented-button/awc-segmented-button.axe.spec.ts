/**
 * Axe (WCAG 2.1 AA + best-practice) sweep for `awc-segmented-button` /
 * `awc-segmented-button-set`.
 *
 * Both components are registered so their shadow DOM — including `role`,
 * `aria-checked`, and `aria-disabled` — is serialised into the DSD string
 * that axe sees, avoiding false `aria-prohibited-attr` failures.
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdSegmentedButton } from './awc-segmented-button';
import { MdSegmentedButtonSet } from '../awc-segmented-button-set/awc-segmented-button-set';
import { runAxe, toHaveNoViolations } from '../awc-accordion/test-utils/axe-spec';

expect.extend(toHaveNoViolations);

const COMPONENTS = [MdSegmentedButton, MdSegmentedButtonSet];

describe('awc-segmented-button · axe', () => {
  function wrap(inner: string): string {
    return `<body><h1>Demo</h1>${inner}</body>`;
  }

  it('single-select with labels has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set aria-label="View period">
          <awc-segmented-button value="day" label="Day" selected></awc-segmented-button>
          <awc-segmented-button value="week" label="Week"></awc-segmented-button>
          <awc-segmented-button value="month" label="Month"></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('multi-select with labels has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set multiselect aria-label="Text formatting">
          <awc-segmented-button value="bold" label="Bold" selected></awc-segmented-button>
          <awc-segmented-button value="italic" label="Italic"></awc-segmented-button>
          <awc-segmented-button value="underline" label="Underline" selected></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('single-select with icons and labels has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set aria-label="Transport mode">
          <awc-segmented-button value="car" icon="directions_car" label="Car" selected></awc-segmented-button>
          <awc-segmented-button value="bus" icon="directions_bus" label="Bus"></awc-segmented-button>
          <awc-segmented-button value="train" icon="train" label="Train"></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('icon-only segments with aria-label have no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set aria-label="View mode">
          <awc-segmented-button value="list" icon="view_list" aria-label="List view" selected></awc-segmented-button>
          <awc-segmented-button value="grid" icon="grid_view" aria-label="Grid view"></awc-segmented-button>
          <awc-segmented-button value="map" icon="map" aria-label="Map view"></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('segment with disabled has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set aria-label="Sort order">
          <awc-segmented-button value="asc" label="Ascending" selected></awc-segmented-button>
          <awc-segmented-button value="desc" label="Descending"></awc-segmented-button>
          <awc-segmented-button value="custom" label="Custom" disabled></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('segment with soft-disabled has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set aria-label="Export format">
          <awc-segmented-button value="pdf" label="PDF" selected></awc-segmented-button>
          <awc-segmented-button value="csv" label="CSV"></awc-segmented-button>
          <awc-segmented-button value="xlsx" label="XLSX" soft-disabled></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('two-segment toggle has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set aria-label="Layout">
          <awc-segmented-button value="list" icon="view_list" label="List" selected></awc-segmented-button>
          <awc-segmented-button value="grid" icon="grid_view" label="Grid"></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('five-segment set has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set aria-label="Rating">
          <awc-segmented-button value="1" label="1★" selected></awc-segmented-button>
          <awc-segmented-button value="2" label="2★"></awc-segmented-button>
          <awc-segmented-button value="3" label="3★"></awc-segmented-button>
          <awc-segmented-button value="4" label="4★"></awc-segmented-button>
          <awc-segmented-button value="5" label="5★"></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('density variation has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set aria-label="View period" density="-2">
          <awc-segmented-button value="day" label="Day" selected></awc-segmented-button>
          <awc-segmented-button value="week" label="Week"></awc-segmented-button>
          <awc-segmented-button value="month" label="Month"></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('no-checkmark variant has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `
        <awc-segmented-button-set aria-label="Transport mode">
          <awc-segmented-button value="car" icon="directions_car" label="Car" selected no-checkmark></awc-segmented-button>
          <awc-segmented-button value="bus" icon="directions_bus" label="Bus" no-checkmark></awc-segmented-button>
          <awc-segmented-button value="train" icon="train" label="Train" no-checkmark></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });
});

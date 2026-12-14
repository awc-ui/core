/**
 * Axe (WCAG 2.1 A/AA) sweep for awc-skeleton. The component's whole job is a
 * loading affordance, so its busy-state semantics + decorative opt-out matter.
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdSkeleton } from './awc-skeleton';
import { runAxe, toHaveNoViolations } from '../awc-accordion/test-utils/axe-spec';

expect.extend(toHaveNoViolations);

const wrap = (inner: string) => `<body><h1>Loading</h1><main>${inner}</main></body>`;

describe('awc-skeleton · axe', () => {
  it('text skeleton (announced busy region) has no violations', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton lines="3" aria-label="Loading article"></awc-skeleton>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('shape variants have no violations', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `
        <awc-skeleton variant="rectangular"></awc-skeleton>
        <awc-skeleton variant="rounded"></awc-skeleton>
        <awc-skeleton variant="circular"></awc-skeleton>
      `,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('decorative skeleton (announce=false, aria-hidden) has no violations', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton announce="false" variant="rounded"></awc-skeleton>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('full-width / full-height variants have no violations', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton variant="rounded" full-width full-height></awc-skeleton>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });
});

/**
 * Axe (WCAG 2.1 A/AA) sweep + ARIA-contract checks for awc-snackbar. As a live
 * region with an optional action + close, its role / politeness / labels are
 * what assistive tech relies on.
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdSnackbar } from './awc-snackbar';
import { MdIconButton } from '../awc-icon-button/awc-icon-button';
import { MdRipple } from '../awc-ripple/awc-ripple';
import { runAxe, toHaveNoViolations } from '../awc-accordion/test-utils/axe-spec';

expect.extend(toHaveNoViolations);

const COMPONENTS = [MdSnackbar, MdIconButton, MdRipple];
const wrap = (inner: string) => `<body><h1>Page</h1><main>${inner}</main></body>`;

describe('awc-snackbar · axe', () => {
  it('message only has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-snackbar open message="Saved"></awc-snackbar>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('with action + closeable has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-snackbar open message="Item archived" action="Undo" closeable></awc-snackbar>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('assertive (error) + top-end position has no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-snackbar open message="Upload failed" politeness="assertive" position="top-end" closeable></awc-snackbar>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });
});

describe('awc-snackbar · ARIA contract', () => {
  it('polite (default) is a status live region', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-snackbar open message="Saved"></awc-snackbar>`,
    });
    const host = page.root!.shadowRoot!.querySelector('.md-snackbar__announcement')!;
    expect(host.getAttribute('role')).toBe('status');
    expect(host.getAttribute('aria-live')).toBe('polite');
    expect(host.getAttribute('aria-atomic')).toBe('true');
  });

  it('assertive switches to an alert live region', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-snackbar open message="Failed" politeness="assertive"></awc-snackbar>`,
    });
    const host = page.root!.shadowRoot!.querySelector('.md-snackbar__announcement')!;
    expect(host.getAttribute('role')).toBe('alert');
    expect(host.getAttribute('aria-live')).toBe('assertive');
  });

  it('close button has an accessible label', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-snackbar open message="x" closeable></awc-snackbar>`,
    });
    const close = page.root!.shadowRoot!.querySelector('awc-icon-button');
    expect(close?.getAttribute('aria-label')).toBe('Dismiss');
  });
});

/**
 * Axe (WCAG 2.1 A/AA) sweep + ARIA-contract checks for awc-stepper / awc-step.
 * The structure spans a shadow boundary — a `navigation` landmark wrapping an
 * `<ol>` of slotted `listitem`s each exposing a `button`-roled header — so these
 * sweeps guard that relationship across orientations, states and features.
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdStepper } from './awc-stepper';
import { MdStep } from '../awc-step/awc-step';
import { MdRipple } from '../awc-ripple/awc-ripple';
import { MdButton } from '../awc-button/awc-button';
import { runAxe, toHaveNoViolations } from '../awc-accordion/test-utils/axe-spec';

expect.extend(toHaveNoViolations);

const COMPONENTS = [MdStepper, MdStep, MdRipple, MdButton];
const wrap = (inner: string) => `<body><h1>Page</h1><main>${inner}</main></body>`;

const STEPS = `
  <awc-step label="Account" completed></awc-step>
  <awc-step label="Shipping" active></awc-step>
  <awc-step label="Payment"></awc-step>
`;

describe('awc-stepper · axe', () => {
  it('horizontal numbered (default) — no violations', async () => {
    const page = await newSpecPage({ components: COMPONENTS, html: `<awc-stepper active="1">${STEPS}</awc-stepper>` });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('vertical with content panels + actions — no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-stepper orientation="vertical" active="1">
               <awc-step label="Account" completed><p>Body one</p></awc-step>
               <awc-step label="Shipping" active><p>Body two</p></awc-step>
               <awc-step label="Payment"><p>Body three</p></awc-step>
             </awc-stepper>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('dot indicator — no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-stepper indicator="dot" active="1">${STEPS}</awc-stepper>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('linear with optional + editable + error steps — no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-stepper mode="linear" active="2">
               <awc-step label="Account" completed editable></awc-step>
               <awc-step label="Shipping" optional completed></awc-step>
               <awc-step label="Payment" active error error-text="Card declined"></awc-step>
             </awc-stepper>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('localized words — no violations', async () => {
    const page = await newSpecPage({
      components: COMPONENTS,
      html: `<awc-stepper active="1" step-word="Schritt" of-word="von" optional-word="Optional">
               <awc-step label="Konto" completed></awc-step>
               <awc-step label="Versand" active optional></awc-step>
               <awc-step label="Zahlung"></awc-step>
             </awc-stepper>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });
});

describe('awc-stepper · ARIA contract', () => {
  async function build(html: string) {
    const page = await newSpecPage({ components: COMPONENTS, html });
    return page.root!;
  }

  it('navigation landmark wrapping an ordered list', async () => {
    const root = await build(`<awc-stepper label="Checkout">${STEPS}</awc-stepper>`);
    expect(root.getAttribute('role')).toBe('navigation');
    expect(root.getAttribute('aria-label')).toBe('Checkout');
    expect(root.shadowRoot!.querySelector('ol')).not.toBeNull();
  });

  it('each step is a listitem with a button-roled header named "Step N of M…"', async () => {
    const root = await build(`<awc-stepper active="1">${STEPS}</awc-stepper>`);
    (Array.from(root.querySelectorAll('awc-step')) as HTMLElement[]).forEach((s) => {
      expect(s.getAttribute('role')).toBe('listitem');
      const inner = s.shadowRoot!.querySelector('.md-step__inner')!;
      expect(inner.getAttribute('role')).toBe('button');
      expect(inner.getAttribute('aria-label')).toMatch(/^Step \d of \d/);
    });
  });

  it('only the active step carries aria-current="step"', async () => {
    const root = await build(`<awc-stepper active="1">${STEPS}</awc-stepper>`);
    expect((Array.from(root.querySelectorAll('awc-step')) as HTMLElement[]).map((s) => s.getAttribute('aria-current')))
      .toEqual([null, 'step', null]);
  });

  it('decorative indicators are hidden from AT', async () => {
    const root = await build(`<awc-stepper active="1">${STEPS}</awc-stepper>`);
    const bubble = root.querySelector('awc-step')!.shadowRoot!.querySelector('.md-step__bubble');
    expect(bubble!.getAttribute('aria-hidden')).toBe('true');
  });

  it('error step announces the error text in its name', async () => {
    const root = await build(
      `<awc-stepper active="0"><awc-step label="Pay" error error-text="Card declined"></awc-step></awc-stepper>`,
    );
    const inner = root.querySelector('awc-step')!.shadowRoot!.querySelector('.md-step__inner')!;
    expect(inner.getAttribute('aria-label')).toContain('error: Card declined');
  });
});

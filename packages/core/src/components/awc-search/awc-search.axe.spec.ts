/**
 * Axe (WCAG 2.1 AA + best-practice) sweep for `awc-search`.
 *
 * Renders the component in common configurations, hydrates Declarative
 * Shadow DOM into JSDOM, and runs axe-core inside that realm.
 */
import { newSpecPage } from '@stencil/core/testing';
import { MdSearch } from './awc-search';
import { MdIconButton } from '../awc-icon-button/awc-icon-button';
import { runAxe, toHaveNoViolations } from '../awc-accordion/test-utils/axe-spec';

expect.extend(toHaveNoViolations);

describe('awc-search · axe', () => {
  function wrap(inner: string): string {
    return `<body><h1>Search</h1>${inner}</body>`;
  }

  it('default (closed, contained full-screen) has no violations', async () => {
    const page = await newSpecPage({
      components: [MdSearch, MdIconButton],
      html: '<awc-search placeholder="Search"></awc-search>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('contained docked closed has no violations', async () => {
    const page = await newSpecPage({
      components: [MdSearch, MdIconButton],
      html: '<awc-search variant="contained" layout="docked"></awc-search>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('divided docked closed has no violations', async () => {
    const page = await newSpecPage({
      components: [MdSearch, MdIconButton],
      html: '<awc-search variant="divided" layout="docked"></awc-search>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('full-screen open with value has no violations', async () => {
    const page = await newSpecPage({
      components: [MdSearch, MdIconButton],
      html: '<awc-search open layout="full-screen" value="cats"></awc-search>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('docked open with slotted results has no violations', async () => {
    const page = await newSpecPage({
      components: [MdSearch, MdIconButton],
      html: `<awc-search open layout="docked" value="a">
        <ul slot="results"><li>One</li><li>Two</li></ul>
      </awc-search>`,
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('disabled with value has no violations', async () => {
    const page = await newSpecPage({
      components: [MdSearch, MdIconButton],
      html: '<awc-search disabled value="x"></awc-search>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });

  it('open + loading has no violations', async () => {
    const page = await newSpecPage({
      components: [MdSearch, MdIconButton],
      html: '<awc-search open loading value="q"></awc-search>',
    });
    expect(await runAxe(page, { wrap })).toHaveNoViolations();
  });
});

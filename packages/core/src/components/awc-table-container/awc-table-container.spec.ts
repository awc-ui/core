import { newSpecPage } from '@stencil/core/testing';
import { MdTableContainer } from './awc-table-container';

const create = (html: string) =>
  newSpecPage({ components: [MdTableContainer], html });

describe('awc-table-container', () => {
  it('renders with defaults', async () => {
    const page = await create('<awc-table-container></awc-table-container>');
    expect(page.root).toBeTruthy();
    expect(page.root).toHaveClass('md-table-container');
    expect(page.root).toHaveClass('md-table-container--elevated');
    expect(page.root).toHaveClass('md-table-container--shape-large');
  });

  it('reflects variant', async () => {
    const page = await create('<awc-table-container variant="outlined"></awc-table-container>');
    expect(page.root).toHaveClass('md-table-container--outlined');
  });

  it('reflects shape', async () => {
    const page = await create('<awc-table-container shape="medium"></awc-table-container>');
    expect(page.root).toHaveClass('md-table-container--shape-medium');
  });

  it('adds scrollable class when max-height is set', async () => {
    const page = await create('<awc-table-container max-height="300px"></awc-table-container>');
    expect(page.root).toHaveClass('md-table-container--scrollable');
  });

  it('mirrors the frozen-header class from the slotted table attribute', async () => {
    // Frozen is EXPLICIT (awc-table[frozen-header]); this mirror must stay in
    // lockstep with the table's own prop — a mismatch nests two scrollbars.
    const page = await create(
      '<awc-table-container max-height="300px"><awc-table frozen-header></awc-table></awc-table-container>',
    );
    expect(page.root).toHaveClass('md-table-container--frozen-header');
  });

  it('does not freeze without the frozen-header attribute (max-height only sizes)', async () => {
    const noProp = await create(
      '<awc-table-container max-height="300px"><awc-table></awc-table></awc-table-container>',
    );
    expect(noProp.root).not.toHaveClass('md-table-container--frozen-header');
    const noTable = await create('<awc-table-container max-height="300px"></awc-table-container>');
    expect(noTable.root).not.toHaveClass('md-table-container--frozen-header');
  });

  it('exposes top / scroll / bottom parts', async () => {
    const page = await create('<awc-table-container></awc-table-container>');
    const shadow = page.root?.shadowRoot;
    expect(shadow?.querySelector('[part="top"]')).toBeTruthy();
    expect(shadow?.querySelector('[part="scroll"]')).toBeTruthy();
    expect(shadow?.querySelector('[part="bottom"]')).toBeTruthy();
  });

  it('renders the default slot inside scroll', async () => {
    const page = await create('<awc-table-container></awc-table-container>');
    const slot = page.root?.shadowRoot?.querySelector('.md-table-container__scroll slot');
    expect(slot).toBeTruthy();
  });
});

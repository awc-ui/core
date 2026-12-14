import { newSpecPage } from '@stencil/core/testing';
import { MdTableCell } from './awc-table-cell';

const create = (html: string) =>
  newSpecPage({ components: [MdTableCell], html });

describe('awc-table-cell', () => {
  describe('rendering & ARIA', () => {
    it('renders with role=cell by default', async () => {
      const page = await create('<awc-table-cell>data</awc-table-cell>');
      expect(page.root?.getAttribute('role')).toBe('cell');
    });

    it('renders with role=columnheader when head + scope=col', async () => {
      const page = await create('<awc-table-cell head scope="col">Name</awc-table-cell>');
      expect(page.root?.getAttribute('role')).toBe('columnheader');
      expect(page.root?.getAttribute('scope')).toBe('col');
    });

    it('renders with role=rowheader when head + scope=row', async () => {
      const page = await create('<awc-table-cell head scope="row">Total</awc-table-cell>');
      expect(page.root?.getAttribute('role')).toBe('rowheader');
    });

    it('reflects align', async () => {
      const page = await create('<awc-table-cell align="end">data</awc-table-cell>');
      expect(page.root).toHaveClass('md-table-cell--align-end');
    });

    it('reflects numeric attribute', async () => {
      const page = await create('<awc-table-cell numeric>42</awc-table-cell>');
      expect(page.root?.hasAttribute('numeric')).toBe(true);
    });

    it('reflects padding=checkbox', async () => {
      const page = await create('<awc-table-cell padding="checkbox"></awc-table-cell>');
      expect(page.root).toHaveClass('md-table-cell--padding-checkbox');
    });

    it('reflects sticky=start', async () => {
      const page = await create('<awc-table-cell sticky="start">a</awc-table-cell>');
      expect(page.root?.getAttribute('sticky')).toBe('start');
    });

    it('renders content slot', async () => {
      const page = await create('<awc-table-cell><span>Hello</span></awc-table-cell>');
      const slot = page.root?.shadowRoot?.querySelector('slot');
      expect(slot).toBeTruthy();
    });

    it('exposes content part', async () => {
      const page = await create('<awc-table-cell></awc-table-cell>');
      expect(page.root?.shadowRoot?.querySelector('[part="content"]')).toBeTruthy();
    });
  });

  describe('grid spans', () => {
    it('applies colspan via gridColumn style', async () => {
      const page = await create('<awc-table-cell colspan="3"></awc-table-cell>');
      expect(((page.root as HTMLElement).style as any).gridColumn).toContain('span 3');
    });

    it('applies rowspan via gridRow style', async () => {
      const page = await create('<awc-table-cell rowspan="2"></awc-table-cell>');
      expect(((page.root as HTMLElement).style as any).gridRow).toContain('span 2');
    });
  });

  it('pin-icon renders a ligature glyph instead of the built-in SVG', async () => {
    const page = await create('<awc-table-cell head sticky="start" pin-icon="anchor">A</awc-table-cell>');
    const pin = page.root!.shadowRoot!.querySelector('.md-table-cell__pin')!;
    expect(pin.querySelector('.md-table-cell__pin-glyph')?.textContent).toBe('anchor');
    expect(pin.querySelector('svg')).toBeNull();
  });

});

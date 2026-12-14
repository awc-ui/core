import { newSpecPage } from '@stencil/core/testing';
import { MdTableHead } from './awc-table-head';

describe('awc-table-head', () => {
  it('renders with role=rowgroup', async () => {
    const page = await newSpecPage({
      components: [MdTableHead],
      html: '<awc-table-head></awc-table-head>',
    });
    expect(page.root?.getAttribute('role')).toBe('rowgroup');
    expect(page.root?.getAttribute('data-md-rowgroup')).toBe('head');
  });
});

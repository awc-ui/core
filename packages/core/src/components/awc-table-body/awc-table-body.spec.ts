import { newSpecPage } from '@stencil/core/testing';
import { MdTableBody } from './awc-table-body';

describe('awc-table-body', () => {
  it('renders with role=rowgroup', async () => {
    const page = await newSpecPage({
      components: [MdTableBody],
      html: '<awc-table-body></awc-table-body>',
    });
    expect(page.root?.getAttribute('role')).toBe('rowgroup');
    expect(page.root?.getAttribute('data-md-rowgroup')).toBe('body');
  });
});

import { newSpecPage } from '@stencil/core/testing';
import { MdTableFoot } from './awc-table-foot';

describe('awc-table-foot', () => {
  it('renders with role=rowgroup', async () => {
    const page = await newSpecPage({
      components: [MdTableFoot],
      html: '<awc-table-foot></awc-table-foot>',
    });
    expect(page.root?.getAttribute('role')).toBe('rowgroup');
    expect(page.root?.getAttribute('data-md-rowgroup')).toBe('foot');
  });
});

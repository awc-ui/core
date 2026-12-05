import { Build, h } from '@stencil/core';
import { newSpecPage } from '@stencil/core/testing';
import { MdTextField } from '../components/md-text-field/md-text-field';
import { MdAutocomplete } from '../components/md-autocomplete/md-autocomplete';
import { MdNumberField } from '../components/md-number-field/md-number-field';
import { MdDatePicker } from '../components/md-date-picker/md-date-picker';
import { MdTimePicker } from '../components/md-time-picker/md-time-picker';

// A child upgrades from its serialized attributes before its parent can
// restore properties. Its initial error/helper row must already be complete.
describe.each([
  ['md-autocomplete', MdAutocomplete], ['md-number-field', MdNumberField],
  ['md-date-picker', MdDatePicker], ['md-time-picker', MdTimePicker],
])('%s nested field SSR validation', (tag, component) => {
  it.each([true, false])('keeps the initial error/helper row (error=%s)', async (error) => {
    const server = Build.isServer;
    try {
      Build.isServer = true;
      const page = await newSpecPage({ components: [component, MdTextField], hydrateServerSide: true,
        template: () => h(tag as string, {
          label: 'Field', error, errorText: 'Keep this error', supportingText: 'Keep this helper',
          reserveSupportingSpace: true,
        }),
      });
      const field = (page.root!.shadowRoot ?? page.root!).querySelector('md-text-field')!;
      expect(field).toBeTruthy();
      expect(field.hasAttribute('error')).toBe(error);
      expect(field.getAttribute('error-text')).toBe('Keep this error');
      expect(field.getAttribute('supporting-text')).toBe(error && (tag === 'md-date-picker' || tag === 'md-time-picker') ? '' : 'Keep this helper');
      expect(field.hasAttribute('reserve-supporting-space')).toBe(true);
    } finally { Build.isServer = server; }
  });
});

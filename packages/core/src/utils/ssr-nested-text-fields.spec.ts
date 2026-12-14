import { Build, h } from '@stencil/core';
import { newSpecPage } from '@stencil/core/testing';
import { MdTextField } from '../components/awc-text-field/awc-text-field';
import { MdAutocomplete } from '../components/awc-autocomplete/awc-autocomplete';
import { MdNumberField } from '../components/awc-number-field/awc-number-field';
import { MdDatePicker } from '../components/awc-date-picker/awc-date-picker';
import { MdTimePicker } from '../components/awc-time-picker/awc-time-picker';

// A child upgrades from its serialized attributes before its parent can
// restore properties. Its initial error/helper row must already be complete.
describe.each([
  ['awc-autocomplete', MdAutocomplete], ['awc-number-field', MdNumberField],
  ['awc-date-picker', MdDatePicker], ['awc-time-picker', MdTimePicker],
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
      const field = (page.root!.shadowRoot ?? page.root!).querySelector('awc-text-field')!;
      expect(field).toBeTruthy();
      expect(field.hasAttribute('error')).toBe(error);
      expect(field.getAttribute('error-text')).toBe('Keep this error');
      expect(field.getAttribute('supporting-text')).toBe(error && (tag === 'awc-date-picker' || tag === 'awc-time-picker') ? '' : 'Keep this helper');
      expect(field.hasAttribute('reserve-supporting-space')).toBe(true);
    } finally { Build.isServer = server; }
  });
});

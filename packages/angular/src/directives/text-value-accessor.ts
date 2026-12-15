import { Directive, ElementRef } from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';

import { ValueAccessor } from './ssr-value-accessor';

@Directive({
  /* tslint:disable-next-line:directive-selector */
  selector: 'awc-text-field, awc-autocomplete, awc-otp-field',
  host: {
    '(mdInput)': 'handleChangeEvent($event.target.value)'
  },
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: TextValueAccessor,
      multi: true
    }
  ],standalone: true
})
export class TextValueAccessor extends ValueAccessor {
  constructor(el: ElementRef) {
    super(el);
  }
}

import { Directive, ElementRef } from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';

import { ValueAccessor } from './ssr-value-accessor';

@Directive({
  /* tslint:disable-next-line:directive-selector */
  selector: 'awc-checkbox',
  host: {
    '(mdChange)': 'handleChangeEvent($event.target.checked)'
  },
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: BooleanValueAccessor,
      multi: true
    }
  ],standalone: true
})
export class BooleanValueAccessor extends ValueAccessor {
  constructor(el: ElementRef) {
    super(el);
  }
  writeValue(value: any) {
    this.writeHostProperty('checked', this.lastValue = value == null ? false : value);
  }
}

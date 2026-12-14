import { Directive, ElementRef } from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';

import { ValueAccessor } from './ssr-value-accessor';

/**
 * ControlValueAccessor for `awc-switch`.
 *
 * Hand-written rather than generated because awc-switch stores its state in
 * `selected`, not `checked`. The Stencil Angular output target merges every
 * config that shares a `type`, so listing awc-switch alongside awc-checkbox under
 * `boolean` produced ONE directive whose writeValue hardcoded `.checked` while
 * its host binding read `.selected` — silently breaking both controls in
 * opposite directions.
 *
 * This file is NOT generated, so the build will not overwrite it.
 */
@Directive({
  /* tslint:disable-next-line:directive-selector */
  selector: 'awc-switch',
  host: {
    '(mdChange)': 'handleChangeEvent($event.target.selected)',
  },
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: SwitchValueAccessor,
      multi: true,
    },
  ],
  // Match the generated accessors: the output target stamps standalone: true
  // on them, and AwcUiModule now lists all accessors under `imports`.
  standalone: true,
})
export class SwitchValueAccessor extends ValueAccessor {
  constructor(el: ElementRef) {
    super(el);
  }

  override writeValue(value: any) {
    this.writeHostProperty('selected', this.lastValue = value == null ? false : value);
  }
}

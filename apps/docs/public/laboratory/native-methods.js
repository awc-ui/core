import { nativeSelectMethod } from './select-appearance.js';
import { nativeToolbarMethod } from './toolbar-appearance.js';
import { nativeRailMethod } from './rail-appearance.js';
import { PICKER_ITEM_METHODS, PICKER_VALIDITY_METHODS } from './picker-appearance.js';
import { nativeStepperMethod } from './stepper-appearance.js';
import { nativeSrMethod } from './sr-appearance.js';
import { nativeTableMethod } from './table-appearance.js';
import { nativeAutocompleteMethod } from './autocomplete-appearance.js';
import { nativeChartMethod } from './chart-appearance.js';
/** Explicit wire contracts; capabilities still come from native adapter metadata. */
export const nativeLifecycleMethod = (tag, method) => tag === 'awc-menu' && ['show', 'close', 'whenClosed'].includes(method)
  || ['awc-fab-menu', 'awc-dialog', 'awc-side-sheet'].includes(tag) && ['show', 'close', 'whenClosed'].includes(method)
  || tag === 'awc-bottom-sheet' && ['show', 'close'].includes(method)
  || ['awc-snackbar', 'awc-tooltip'].includes(tag) && ['show', 'hide'].includes(method);
/** Synchronous item methods: the retained native item is toggled or focused in place. */
export const nativeItemMethod = (tag, method) => tag === 'awc-transfer-list' && ['moveSelectedRight', 'moveSelectedLeft'].includes(method)
  || tag === 'awc-menu' && method === 'reposition' || tag === 'awc-sub-menu-item' && method === 'collapse'
  || tag === 'awc-accordion-item' && ['toggle', 'focusHeader'].includes(method)
  || tag === 'awc-list' && ['activateNext', 'activatePrevious', 'selectItem', 'getSelectedIndices'].includes(method)
  || tag === 'awc-list-item' && ['setFocus', 'focusItem', 'toggle', 'expand', 'collapse'].includes(method)
  || tag === 'awc-ripple' && ['trigger', 'whenSettled'].includes(method)
  || Boolean(PICKER_ITEM_METHODS[tag]?.includes(method))
  || tag === 'awc-breadcrumbs' && ['expand', 'collapse'].includes(method)
  || tag === 'awc-tabs' && method === 'selectTab'
  || tag === 'awc-navigation-bar' && ['select', 'focusTab'].includes(method)
  || tag === 'awc-navigation-tab' && method === 'focusEl';
/** Synchronous selection-control methods (validation and focus) through the native controller. */
export const nativeSelectionMethod = (tag, method) => tag === 'awc-search' && ['show', 'close', 'toggle', 'focusInput'].includes(method)
  || Boolean(PICKER_VALIDITY_METHODS[tag]?.includes(method)) || tag === 'awc-otp-field' && ['setFocus', 'clear', 'getValidity', 'setCustomValidity', 'checkValidity', 'reportValidity'].includes(method)
  || tag === 'awc-number-field' && ['setFocus', 'select', 'stepUp', 'stepDown', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity'].includes(method)
  || tag === 'awc-text-field' && ['setFocus', 'select', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity'].includes(method)
  || tag === 'awc-switch' && ['setFocus', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity'].includes(method)
  || tag === 'awc-checkbox' && ['getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity'].includes(method)
  || tag === 'awc-radio' && ['syncValidityFromGroup', 'getValidity', 'checkValidity', 'reportValidity', 'setCustomValidity', 'setFocus', 'setBlur', 'select'].includes(method);
export const nativeMethodSupported = (tag, method, policy) => tag === 'awc-fab' && method === 'setMenuIcon'
  || Boolean(nativeStepperMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeSrMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeTableMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeAutocompleteMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeSelectMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeChartMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeToolbarMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeRailMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeSelectionMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeItemMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method))
  || Boolean(nativeLifecycleMethod(tag, method) && policy?.methods?.includes(method) && !policy?.unsupportedMethods?.includes(method));

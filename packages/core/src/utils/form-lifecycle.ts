type FormLifecycleSource = 'formReset' | 'stateRestore';

/** Host-local notice for a browser form lifecycle update. This is not an edit. */
export function notifyFormLifecycle(host: HTMLElement, source: FormLifecycleSource, value: string | boolean | number | null): void {
  host.dispatchEvent(new CustomEvent('awc-form-lifecycle', { detail: { source, value } }));
}

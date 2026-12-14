// The native comparison sends one custom-element value callback through the
// same Interactive Server transport. It has no wrapper reconciliation queue.
let lifetime;
const coreRoot = document.querySelector('meta[name="bench-core-root"]')?.content
  ?? ('_content/Awc.Blazor/v/' + JSON.parse(document.querySelector('meta[name="awc-compat"]').content).library + '/core/');
async function define(kind) {
  const tag = kind === 'text' ? 'awc-text-field' : 'awc-select';
  const module = await import(new URL(coreRoot + 'components/' + tag + '.js', document.baseURI));
  module.defineCustomElement();
  if (kind === 'select') {
    const option = await import(new URL(coreRoot + 'components/awc-select-option.js', document.baseURI));
    option.defineCustomElement();
  }
}
const preloadedKind = document.querySelector('[data-bench-native]')?.closest('[data-bench-kind]')?.getAttribute('data-bench-kind');
const preloaded = preloadedKind ? define(preloadedKind) : undefined;

export async function attach(kind, endpoint) {
  release();
  lifetime = new AbortController();
  const signal = lifetime.signal;
  await (preloadedKind === kind ? preloaded : define(kind));
  if (signal.aborted) return;
  const name = kind === 'text' ? 'mdInput' : 'mdChange';
  for (const host of document.querySelectorAll('[data-bench-native]')) {
    host.addEventListener(name, event => {
      if (event.target !== host) return;
      void endpoint.invokeMethodAsync('CommitNative', Number(host.getAttribute('data-bench-native')), host.value)
        .catch(() => {});
    }, { signal });
  }
}
export function release() {
  lifetime?.abort();
}

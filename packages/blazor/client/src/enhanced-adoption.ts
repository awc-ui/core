import { restoreInteractionMarkers } from '@awc-ui/core/interaction-motion';
import type { OwnershipWindow } from './ownership';

const adoptedKinds = ['awc-text-field', 'awc-checkbox', 'awc-select', 'awc-button'];
const shellSelector = adoptedKinds.map(tag => `awc-shell[data-awc-mode="shell"][data-awc-kind="${tag}"]`).join(',');
const motionReady = 'data-awc-motion-ready';

function openTemplate(host: HTMLElement, scope: OwnershipWindow): HTMLTemplateElement | undefined {
  const templates = Array.from(host.children).filter(
    (child): child is HTMLTemplateElement =>
      child instanceof scope.HTMLTemplateElement && child.hasAttribute('shadowrootmode'),
  );
  return templates.length === 1 && templates[0].getAttribute('shadowrootmode') === 'open' ? templates[0] : undefined;
}

function materialize(host: HTMLElement, scope: OwnershipWindow): void {
  const template = openTemplate(host, scope);
  if (!template) return;
  if (host.shadowRoot) {
    // A retained or already upgraded Core host owns its live shadow tree.
    // Drop only stale declarative markup from the matching Core SSR style.
    const style = template.content.querySelector('style[sty-id]');
    if (style?.getAttribute('sty-id') === 'sc-' + host.localName) template.remove();
    return;
  }

  for (const candidate of template.content.querySelectorAll('template[shadowrootmode="open"]')) {
    const nestedHost = candidate.parentElement;
    if (nestedHost instanceof scope.HTMLElement) materialize(nestedHost, scope);
  }

  let shadow: ShadowRoot;
  try {
    shadow = host.attachShadow({ mode: 'open', delegatesFocus: template.hasAttribute('shadowrootdelegatesfocus') });
  } catch (error) {
    // A closed root and elements that cannot host a shadow tree stay intact.
    if (error instanceof scope.DOMException && error.name === 'NotSupportedError') return;
    throw error;
  }
  shadow.append(template.content);
  template.remove();
}

/** Re-adopt ordinary same-document patches through the existing Shell registration. */
export function observeEnhancedAdoption(
  scope: OwnershipWindow,
  compatible: () => boolean,
  resolve: (shell: Element) => HTMLElement | undefined,
  onError: (error: unknown) => void,
): void {
  const document = scope.document;

  function repair(shells: Iterable<Element>) {
    // Leave parser-driven document startup and incompatible updates to their existing paths.
    if (document.readyState === 'loading' || !compatible()) return;
    for (const shell of shells) {
      if (!shell.isConnected) continue;
      try {
        const host = resolve(shell);
        if (!host) continue;
        materialize(host, scope);
        if (host.parentElement === shell && host.shadowRoot &&
            (!host.classList.contains('hydrated') || !host.hasAttribute(motionReady))) {
          restoreInteractionMarkers(host);
        }
      } catch (error) {
        onError(error);
      }
    }
  }

  const observer = new scope.MutationObserver(records => {
    const shells = new Set<Element>();
    for (const record of records) {
      const target = record.target;
      if (target instanceof scope.Element) {
        if (target.matches(shellSelector)) shells.add(target);
        else if (adoptedKinds.includes(target.localName) && target.parentElement?.matches(shellSelector)) {
          if (record.type === 'childList' ||
              (record.attributeName === 'class' && !target.classList.contains('hydrated')) ||
              (record.attributeName === motionReady && !target.hasAttribute(motionReady))) {
            shells.add(target.parentElement);
          }
        }
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof scope.Element)) continue;
        if (node.matches(shellSelector)) shells.add(node);
        for (const shell of node.querySelectorAll(shellSelector)) shells.add(shell);
      }
    }
    if (shells.size) repair(shells);
  });
  observer.observe(document, { subtree: true, childList: true, attributes: true,
    attributeFilter: ['class', motionReady, 'data-awc-ready'] });
  if (document.readyState !== 'loading') repair(document.querySelectorAll(shellSelector));
}

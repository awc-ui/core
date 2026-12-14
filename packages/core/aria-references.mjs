const relations = [
  ['labelledBy', 'aria-labelledby', 'ariaLabelledByElements'],
  ['describedBy', 'aria-describedby', 'ariaDescribedByElements'],
  ['errorMessage', 'aria-errormessage', 'ariaErrorMessageElements'],
];
const bindings = new WeakMap();
const watch = { attributes: true, attributeFilter: ['id', ...relations.map(([, attribute]) => attribute)],
  childList: true, characterData: true, subtree: true };

function surfaceFor(host) {
  if (!host?.isConnected || !host.matches(':defined') || !host.shadowRoot) return;
  const shadow = host.shadowRoot;
  switch (host.localName) {
    case 'awc-text-field':
      return { target: shadow.querySelector(':is(input,textarea)[part~="input"]'), roots: [shadow] };
    case 'awc-select': {
      const field = shadow.querySelector('awc-text-field[part~="field"]')?.shadowRoot;
      return { target: field?.querySelector(':is(input,textarea)[part~="input"]'), roots: field ? [shadow, field] : [shadow] };
    }
    case 'awc-checkbox':
      return { target: host, roots: [shadow] };
    case 'awc-button':
      return { target: shadow.querySelector('a[part~="anchor"]') ?? host, roots: [shadow] };
    case 'awc-split-button':
      return { target: shadow.querySelector('button[part~="leading"]'), roots: [shadow] };
  }
}

function inScope(target, reference) {
  if (reference?.nodeType !== 1 || !reference.isConnected) return false;
  const referenceRoot = reference.getRootNode();
  for (let root = target.getRootNode(); root; root = root.host?.getRootNode()) {
    if (root === referenceRoot) return true;
  }
  return false;
}

function equal(left, right) {
  return left?.length === right.length && right.every((element, index) => left[index] === element);
}

function originalOf(target, attribute, property) {
  const value = target.getAttribute(attribute);
  return { value, references: value === '' ? target[property] ?? [] : [] };
}

function resolveOriginal(target, original) {
  if (!original.value) return original.references;
  const root = target.getRootNode();
  return original.value.split(/[\t\n\f\r ]+/).filter(Boolean)
    .map(id => root.getElementById(id)).filter(Boolean);
}

function restore(target, attribute, property, original) {
  if (!original || target.getAttribute(attribute) !== '') return;
  if (original.value === '') target[property] = original.references;
  else if (original.value !== null) target.setAttribute(attribute, original.value);
  else target[property] = null;
}

function restoreTarget(binding) {
  if (!binding.target) return;
  for (const [key, attribute, property] of relations) {
    restore(binding.target, attribute, property, binding.originals.get(key));
  }
  binding.originals.clear();
}

function removeCheckboxSupport(binding) {
  binding.support?.remove();
  binding.supportSlot?.remove();
}

function checkboxSupport(binding, target) {
  const { host } = binding;
  const text = host.localName === 'awc-checkbox' && binding.references.describedBy.some(reference => inScope(target, reference))
    ? host.shadowRoot.querySelector('[part~="supporting-text"]')?.textContent : '';
  if (!text?.trim()) {
    removeCheckboxSupport(binding);
    return;
  }

  // Checkbox's default help lives in its shadow. A host reflection cannot
  // reference that descendant tree. Keep the help reachable in the host's
  // tree while the explicit description overrides ElementInternals' default.
  // Project it so engines also see the referenced node in the composed tree.
  if (!binding.support) {
    binding.support = host.ownerDocument.createElement('span');
    binding.support.hidden = true;
    binding.support.slot = 'awc-aria-support';
    binding.supportSlot = host.ownerDocument.createElement('slot');
    binding.supportSlot.name = binding.support.slot;
    binding.supportSlot.hidden = true;
  }
  if (binding.support.textContent !== text) binding.support.textContent = text;
  if (binding.supportSlot.parentNode !== host.shadowRoot) host.shadowRoot.append(binding.supportSlot);
  if (binding.support.parentElement !== host) host.append(binding.support);
  return binding.support;
}

function refresh(binding) {
  const { host, observer } = binding;
  const surface = surfaceFor(host);
  if (!surface) return;
  observer.disconnect();
  const { target } = surface;
  if (target !== binding.target) {
    restoreTarget(binding);
    binding.target = target;
  }

  if (target) {
    const support = checkboxSupport(binding, target);
    for (const [key, attribute, property] of relations) {
      const requested = binding.references[key].filter(reference => inScope(target, reference));
      let original = binding.originals.get(key);
      if (!requested.length || !(property in target)) {
        restore(target, attribute, property, original);
        binding.originals.delete(key);
        continue;
      }

      // A render or author can write an ordinary ID reference while we own
      // the reflection. Use that new value as the baseline for the next write.
      if (!original || target.getAttribute(attribute) !== '') {
        original = originalOf(target, attribute, property);
        binding.originals.set(key, original);
      }
      const native = resolveOriginal(target, original);
      const help = key === 'describedBy' && support ? [support] : [];
      const combined = [...new Set([...help, ...native, ...requested])];
      if (!equal(target[property], combined)) target[property] = combined;
    }
  }

  observer.observe(host, watch);
  for (const root of surface.roots) observer.observe(root, watch);
}

/** Reflect a complete set of ARIA element references on a connected Core control. */
export function setAriaReferences(host, snapshot = {}) {
  const current = bindings.get(host);
  const { target } = surfaceFor(host) ?? {};
  const references = {};
  for (const [key, , property] of relations) {
    const supplied = snapshot?.[key] ?? [];
    if (!Array.isArray(supplied)) return false;
    if (supplied.length && (!target || !(property in target) ||
        !supplied.every(reference => inScope(target, reference)))) return false;
    references[key] = [...supplied];
  }

  if (relations.every(([key]) => !references[key].length)) {
    if (current) {
      current.observer.disconnect();
      restoreTarget(current);
      removeCheckboxSupport(current);
      bindings.delete(host);
    }
    return !!(target || current);
  }

  let binding = current;
  if (!binding) {
    const Observer = host.ownerDocument.defaultView?.MutationObserver;
    if (!Observer) return false;
    binding = { host, references, observer: new Observer(() => refresh(binding)), originals: new Map() };
    bindings.set(host, binding);
  }
  binding.references = references;
  refresh(binding);
  return true;
}

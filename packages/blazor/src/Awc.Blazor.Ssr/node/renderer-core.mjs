const tags = { text: 'awc-text-field', checkbox: 'awc-checkbox', select: 'awc-select' };
const attributes = {
  id: 'id', value: 'value', label: 'label', placeholder: 'placeholder',
  className: 'class', disabled: 'disabled', required: 'required',
  checked: 'checked', indeterminate: 'indeterminate', options: 'options',
  supportingText: 'supporting-text', name: 'name', variant: 'variant',
  ariaLabelledby: 'aria-labelledby',
};
const booleans = new Set(['disabled', 'required', 'checked', 'indeterminate']);
// Serialized as attributes only; never assigned as host properties.
const attributeOnly = new Set(['className', 'id', 'ariaLabelledby']);
const idPattern = /^[a-zA-Z][a-zA-Z0-9_-]{0,127}$/;
const escape = (value) => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

export function validateRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request) ||
      !Object.hasOwn(tags, request.kind)) throw new TypeError('Unsupported control kind');
  const props = request.props ?? {};
  if (!props || typeof props !== 'object' || Array.isArray(props)) throw new TypeError('Invalid props');
  for (const [name, value] of Object.entries(props)) {
    if (!Object.hasOwn(attributes, name)) throw new TypeError(`Unsupported property: ${name}`);
    if (booleans.has(name)) {
      if (typeof value !== 'boolean') throw new TypeError(`${name} must be boolean`);
    } else if (name === 'options') {
      if (request.kind !== 'select' || !Array.isArray(value) || value.length > 100 || value.some(option =>
        !option || typeof option !== 'object' || Array.isArray(option) ||
        Object.keys(option).some(key => !['label', 'value', 'disabled'].includes(key)) ||
        typeof option.label !== 'string' || option.label.length > 512 ||
        typeof option.value !== 'string' || option.value.length > 512 ||
        (option.disabled !== undefined && typeof option.disabled !== 'boolean')))
        throw new TypeError('Invalid select options');
    } else if (typeof value !== 'string' || value.length > 8192) {
      throw new TypeError(`${name} must be a bounded string`);
    }
  }
  if (props.id !== undefined && !idPattern.test(props.id))
    throw new TypeError('Invalid control id');
  if (props.ariaLabelledby !== undefined && !idPattern.test(props.ariaLabelledby))
    throw new TypeError('Invalid label reference');
  return { kind: request.kind, props };
}

export async function renderValidatedControl(renderToString, { kind, props }) {
  const tag = tags[kind];
  const serialized = Object.entries(props).map(([name, value]) => {
    if (booleans.has(name)) return value ? ` ${attributes[name]}` : '';
    return ` ${attributes[name]}="${escape(name === 'options' ? JSON.stringify(value) : value)}"`;
  }).join('');
  const properties = Object.fromEntries(Object.entries(props).filter(([name]) => !attributeOnly.has(name)));
  return renderHost(renderToString, tag, serialized, properties);
}

// The production text-field projection matches the typed C# transport record.
// The lab's older request format remains isolated in validateRequest above.
const textFieldAttributes = {
  label: 'label', value: 'value', placeholder: 'placeholder', disabled: 'disabled',
  required: 'required', supportingText: 'supporting-text', variant: 'variant',
};
const textFieldIconSlots = { leadingIcon: 'leading-icon', trailingIcon: 'trailing-icon' };

export function validateTextFieldRequest(request) {
  if (request?.kind !== 'text' || Object.keys(request).length !== 2 ||
      !Object.hasOwn(request, 'props') || !request.props || typeof request.props !== 'object' ||
      Array.isArray(request.props) || !['filled', 'outlined'].includes(request.props.variant)) return null;

  for (const [name, value] of Object.entries(request.props)) {
    if (Object.hasOwn(textFieldIconSlots, name)) {
      if (typeof value !== 'string' || value.length > 512) return null;
      continue;
    }
    if (!Object.hasOwn(textFieldAttributes, name)) return null;
    if (name === 'required' || name === 'disabled') {
      if (typeof value !== 'boolean') return null;
    } else if (typeof value !== 'string' || value.length > 8192) {
      return null;
    }
  }
  return request.props;
}

export function renderTextField(renderToString, encodeSsrAttributes, escapeSsrAttribute, props) {
  const tag = tags.text;
  const { leadingIcon, trailingIcon, ...attributes } = props;
  const encoded = encodeSsrAttributes(tag, attributes, textFieldAttributes);
  const children = Object.entries({ leadingIcon, trailingIcon }).map(([name, icon]) => {
    if (icon === undefined) return '';
    const slot = textFieldIconSlots[name];
    return `<span slot="${slot}" data-awc-slot="${slot}" aria-hidden="true" class="material-symbols-outlined">${escapeSsrAttribute(icon)}</span>`;
  }).join('');
  return renderHost(renderToString, tag, encoded.attributes, encoded.properties, children);
}

export function validateCheckboxRequest(request) {
  if (request?.kind !== 'checkbox' || Object.keys(request).length !== 2 ||
      !Object.hasOwn(request, 'props') || !request.props || typeof request.props !== 'object' ||
      Array.isArray(request.props)) return null;
  const { checked, indeterminate, label, submissionValue } = request.props;
  if (Object.keys(request.props).length !== 4 || typeof checked !== 'boolean' || typeof indeterminate !== 'boolean' ||
      typeof label !== 'string' || label.length > 8192 ||
      typeof submissionValue !== 'string' || submissionValue.length > 8192) return null;
  return request.props;
}

export async function renderCheckbox(renderToString, encodeSsrAttributes, escapeSsrAttribute, props, labelId) {
  const { checked, indeterminate, label, submissionValue } = props;
  const tag = tags.checkbox;
  // Core treats checked as the boolean state and value as the form submission string.
  const encoded = encodeSsrAttributes(tag, { checked, indeterminate, value: submissionValue }, {
    checked: 'checked', indeterminate: 'indeterminate', value: 'value',
  });
  const state = indeterminate ? 'mixed' : checked ? 'checked' : 'unchecked';
  const stateName = { mixed: 'Mixed', checked: 'Checked', unchecked: 'Unchecked' }[state];
  // The label names the temporary group. The client associates the label
  // with the actual checkbox only after capture is ready.
  const name = label ? ` role="group" aria-labelledby="${labelId}"` : '';
  const readout = `<span slot="awc-browser-placeholder" data-awc-browser-placeholder="${tag}" aria-busy="true"${name}>` +
    `<span data-awc-placeholder-mark="${state}" role="img" aria-label="${stateName}"></span></span>`;
  const sibling = label ? `<label id="${labelId}" data-awc-checkbox-label="">${escapeSsrAttribute(label)}</label>` : '';
  const { html } = await renderHost(renderToString, tag, encoded.attributes + ' data-awc-browser-pending=""',
    encoded.properties, readout);
  if (!html.includes('name="awc-browser-placeholder"')) {
    throw new Error('Core checkbox did not render the pending readout slot');
  }
  return { html: html + sibling };
}

const selectAttributes = {
  value: 'value', label: 'label', placeholder: 'placeholder', variant: 'variant', density: 'density',
  fullWidth: 'full-width', disabled: 'disabled', required: 'required', error: 'error',
  errorText: 'error-text', supportingText: 'supporting-text', reserveSupportingSpace: 'reserve-supporting-space',
};
const selectStringFields = ['value', 'label', 'placeholder', 'errorText', 'supportingText'];
const selectFlagFields = ['fullWidth', 'disabled', 'required', 'error', 'reserveSupportingSpace'];
const optionAttributes = {
  key: 'data-awc-child-key', value: 'value', label: 'label', icon: 'icon',
  iconColor: 'icon-color', supportingText: 'supporting-text',
};
const optionFields = Object.entries(optionAttributes);
const optionMarker = '<!--awc-ssr-select-options-->';

function hasMembers(value, count) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === count;
}

export function validateSelectRequest(request) {
  if (!hasMembers(request, 2) || request.kind !== 'select' || !hasMembers(request.props, 13)) return null;
  const props = request.props;
  if (!['filled', 'outlined'].includes(props.variant) || !Number.isInteger(props.density) ||
      props.density < -4 || props.density > 0 || !Array.isArray(props.children) || props.children.length > 100 ||
      !selectFlagFields.every(field => typeof props[field] === 'boolean')) return null;

  // Match the managed projection's raw text budget as well as the framed byte limit.
  let remaining = 8 * 1024;
  function fitsText(value, length) {
    if (typeof value !== 'string' || value.length > length || !value.isWellFormed() || value.includes('\0')) return false;
    remaining -= Buffer.byteLength(value);
    return remaining >= 0;
  }
  if (!selectStringFields.every(field => fitsText(props[field], 8192))) return null;

  const keys = new Set();
  for (const option of props.children) {
    if (!hasMembers(option, 7) || typeof option.disabled !== 'boolean' || !option.key ||
        !optionFields.every(([field]) => fitsText(option[field], 512)) || keys.has(option.key)) return null;
    keys.add(option.key);
  }
  return props;
}

export async function renderSelect(renderToString, encodeSsrAttributes, escapeSsrAttribute, props) {
  const { children, ...hostProps } = props;
  const encoded = encodeSsrAttributes(tags.select, hostProps, selectAttributes);
  // HTML tokenization normalizes literal CR. Emit references and retain these
  // exact option bytes so hydration cannot change the client's identity keys.
  const htmlValue = text => escapeSsrAttribute(text).replaceAll('\r', '&#13;');
  const optionMarkup = children.map(option => {
    const attributes = optionFields
      .filter(([field]) => option[field] !== '')
      .map(([field, attribute]) => ` ${attribute}="${htmlValue(option[field])}"`).join('');
    return `<awc-select-option${attributes}${option.disabled ? ' disabled=""' : ''}></awc-select-option>`;
  }).join('');

  const selected = hostProps.value && children.find(option => option.value === hostProps.value)?.label.trim();
  const display = selected || hostProps.placeholder;
  const support = hostProps.error && hostProps.errorText ? hostProps.errorText : hostProps.supportingText;
  const density = hostProps.density ? ` data-awc-placeholder-density="${hostProps.density}"` : '';
  const floating = display ? ' data-awc-placeholder-floating=""' : '';
  const supportMarkup = support || hostProps.reserveSupportingSpace
    ? `<span data-awc-placeholder-support=""><span>${htmlValue(support)}</span></span>` : '';
  const readout = '<span slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-select" aria-busy="true"' +
    ` data-awc-placeholder-variant="${hostProps.variant}"${density}${floating}>` +
    `<span data-awc-placeholder-label="">${htmlValue(hostProps.label)}</span>` +
    `<span data-awc-placeholder-value="">${htmlValue(display)}</span>${supportMarkup}</span>`;

  const { html } = await renderHost(renderToString, tags.select, encoded.attributes + ' data-awc-browser-pending=""',
    encoded.properties, readout + optionMarkup, {
      // Pending hides the closed menu. Hydrating each generated row's shadow
      // root would multiply the response size with no first-paint benefit.
      excludeComponents: ['awc-select-option', 'awc-menu-item'],
      afterHydrate(document) {
        const host = document.querySelector(tags.select);
        for (const option of Array.from(host.children)) {
          if (option.localName === 'awc-select-option') option.remove();
        }
        host.append(document.createComment('awc-ssr-select-options'));
      },
    });

  if (!html.includes('name="awc-browser-placeholder"') || !html.includes(optionMarker)) {
    throw new Error('Core select did not render the pending readout slot or option boundary');
  }
  return { html: html.replace(optionMarker, () => optionMarkup) };
}

export function validateButtonRequest(request) {
  if (!hasMembers(request, 2) || request.kind !== 'button' || !hasMembers(request.props, 6)) return null;
  const { text, variant, size, density, fullWidth, disabled } = request.props;
  if (typeof text !== 'string' || text.length > 8192 ||
      !['elevated', 'filled', 'outlined', 'text', 'tonal'].includes(variant) ||
      !['xs', 'sm', 'md', 'lg', 'xl'].includes(size) || !Number.isInteger(density) || density < -4 || density > 0 ||
      typeof fullWidth !== 'boolean' || typeof disabled !== 'boolean') return null;
  return request.props;
}

export async function renderButton(renderToString, encodeSsrAttributes, escapeSsrAttribute, props) {
  const { text, ...hostProps } = props;
  const tag = 'awc-button';
  const encoded = encodeSsrAttributes(tag, hostProps, {
    variant: 'variant', size: 'size', density: 'density', fullWidth: 'full-width', disabled: 'disabled',
  });
  const readout = '<span slot="awc-browser-placeholder" data-awc-browser-placeholder="awc-button" aria-busy="true">' +
    `<span>${escapeSsrAttribute(text)}</span></span>`;
  const result = await renderHost(renderToString, tag, encoded.attributes + ' data-awc-browser-pending=""',
    encoded.properties, readout);
  if (!result.html.includes('name="awc-browser-placeholder"')) {
    throw new Error('Core button did not render the pending readout slot');
  }
  return result;
}

async function renderHost(renderToString, tag, serialized, properties, children = '', hydration = {}) {
  const result = await renderToString(`<${tag}${serialized}>${children}</${tag}>`, {
    fullDocument: false,
    serializeShadowRoot: 'declarative-shadow-dom',
    clientHydrateAnnotations: true,
    removeHtmlComments: false,
    removeUnusedStyles: false,
    ...hydration,
    beforeHydrate(document) {
      const host = document.querySelector(tag);
      for (const [name, value] of Object.entries(properties)) host[name] = value;
    },
  });
  if (result.diagnostics.some(item => item.level === 'error') || !result.html ||
      !result.html.includes('shadowrootmode="open"')) {
    throw new Error('Core server rendering failed');
  }
  return { html: result.html };
}

const entities = {
  '&': '&amp;',
  '"': '&quot;',
  "'": '&#39;',
  '<': '&lt;',
  '>': '&gt;',
};

const jsonArrayAttributes = {
  'awc-autocomplete': 'options',
  'awc-multi-select': 'options',
  'awc-organization-chart': 'nodes',
  'awc-select': 'options',
  'awc-transfer-list': 'items',
};

// These nonvisual descriptors must survive parent SSR serialization as attributes.
const chartDescriptorJsonAttributes = {
  'awc-chart-series': {
    data: 'data', range: 'range', pointSymbols: 'point-symbols',
    pointColors: 'point-colors', pointWidths: 'point-widths',
  },
  'awc-pie-slice': { childSlices: 'child-slices' },
};

// Enveloping strings too avoids confusing literal HTML labels with typed labels.
function sparklineLabelAttribute(value) {
  if (value === null) return { $awcPointLabel: 'null', value: null };
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return { $awcPointLabel: 'date', value: value.toISOString() };
  }
  if (typeof value === 'number' && Number.isFinite(value)) return { $awcPointLabel: 'number', value };
  return { $awcPointLabel: 'string', value: String(value) };
}

export function escapeSsrAttribute(value) {
  return String(value).replace(/[&"'<>]/g, character => entities[character]);
}

function arrayAttributeFor(tagName, attribute, values) {
  if (jsonArrayAttributes[tagName] === attribute) return attribute;
  if (attribute === 'value' && (tagName === 'awc-autocomplete' || tagName === 'awc-multi-select') &&
      values.every(value => typeof value === 'string')) {
    return 'data-awc-initial-values';
  }
}

/** Prepare host attributes and the corresponding property writes for Stencil SSR. */
export function encodeSsrAttributes(tagName, props, declaredAttributes, { fallbackAttributes, serializeStyle } = {}) {
  let attributes = '';
  const properties = {};

  for (const [name, value] of Object.entries(props)) {
    if (name === 'ref' || name === 'key' || /^on/i.test(name)) continue;
    const declared = Object.prototype.hasOwnProperty.call(declaredAttributes, name);
    // Stencil needs the original value even when there is no HTML attribute.
    if (declared) properties[name] = value;
    if (tagName === 'awc-sparkline-point' && name === 'label' && value !== undefined) {
      attributes += ` label="${escapeSsrAttribute(JSON.stringify(sparklineLabelAttribute(value)))}"`;
      continue;
    }
    if (tagName === 'awc-sparkline-point' && name === 'value' && value === null) {
      attributes += ' value="null"';
      continue;
    }
    const descriptorAttribute = chartDescriptorJsonAttributes[tagName]?.[name];
    if (descriptorAttribute && (typeof value === 'object' && value !== null || tagName === 'awc-pie-slice' && value === null)) {
      properties[name] = value;
      attributes += ` ${descriptorAttribute}="${escapeSsrAttribute(JSON.stringify(value))}"`;
      continue;
    }
    if (value == null) continue;

    const attribute = declaredAttributes[name] || fallbackAttributes?.[name] || name;
    if (!/^[^\s"'<>/=]+$/.test(attribute)) continue;
    const arrayAttribute = Array.isArray(value) ? arrayAttributeFor(tagName, attribute, value) : undefined;

    if (arrayAttribute) {
      properties[name] = value;
      attributes += ` ${arrayAttribute}="${escapeSsrAttribute(JSON.stringify(value))}"`;
    } else if (name === 'style' && typeof value === 'object' && serializeStyle) {
      attributes += ` ${attribute}="${escapeSsrAttribute(serializeStyle(value))}"`;
    } else if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      // Native disabled is a presence attribute on form-associated custom elements.
      if (value === false && (attribute === 'disabled' || (!declared && !/^(aria-|data-)/.test(attribute)))) continue;
      attributes += ` ${attribute}="${escapeSsrAttribute(value)}"`;
    } else if (!declared) {
      properties[name] = value;
    }
  }

  return { attributes, properties };
}

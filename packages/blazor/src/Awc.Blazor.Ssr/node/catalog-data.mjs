// Typed data projections mirror charts-common.ts and the form/organization
// adapters. Only reviewed arrays reach Core; arbitrary object properties do not.
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fields = (value, names) => object(value) && Object.keys(value).every(key => names.includes(key));
const check = value => { if (!value) throw new TypeError('Invalid catalog data'); };
const point = value => value === null || typeof value === 'number' && Number.isFinite(value);
const chartKinds = { 'awc-sparkline': 'sparkline', 'awc-area-chart': 'category', 'awc-bar-chart': 'category', 'awc-line-chart': 'line', 'awc-pie-chart': 'pie' };

export function projectDataProperty(tag, name, wire) {
  if (tag === 'awc-meter' && name === 'formatOptions') {
    if (wire === null) return { value: undefined };
    check(typeof wire === 'string');
    const value = JSON.parse(wire);
    check(object(value));
    const strings = ['localeMatcher', 'numberingSystem', 'style', 'currency', 'currencyDisplay', 'currencySign', 'unit', 'unitDisplay', 'roundingPriority', 'roundingMode', 'trailingZeroDisplay', 'notation', 'compactDisplay', 'signDisplay'];
    const integers = ['minimumIntegerDigits', 'minimumFractionDigits', 'maximumFractionDigits', 'minimumSignificantDigits', 'maximumSignificantDigits', 'roundingIncrement'];
    for (const [key, item] of Object.entries(value)) check(strings.includes(key) && typeof item === 'string' || integers.includes(key) && Number.isSafeInteger(item) || key === 'useGrouping' && (typeof item === 'boolean' || ['auto', 'always', 'min2'].includes(item)));
    return { value };
  }
  const shape = chartKinds[tag];
  if (shape && name === (shape === 'category' || shape === 'line' ? 'series' : 'data')) {
    check(typeof wire === 'string');
    const data = JSON.parse(wire);
    check(Array.isArray(data) && data.length <= 16_384);
    let points = 0;
    for (const item of data) {
      if (shape === 'sparkline') { check(point(item)); continue; }
      check(fields(item, ['id', 'label', 'color', shape === 'pie' ? 'value' : 'data']));
      check(['id', 'label', 'color'].every(key => item[key] === undefined || typeof item[key] === 'string'));
      if (shape === 'pie') check(typeof item.label === 'string' && typeof item.value === 'number' && Number.isFinite(item.value) && item.value >= 0);
      else {
        check(data.length <= 128 && Array.isArray(item.data));
        points += item.data.length;
        check(points <= 16_384);
        for (const value of item.data) check(shape === 'category' ? point(value) : fields(value, ['x', 'y']) && typeof value.x === 'number' && Number.isFinite(value.x) && point(value.y));
      }
    }
    return { value: data };
  }
  if (tag === 'awc-transfer-list' && name === 'items') {
    check(typeof wire === 'string');
    const data = JSON.parse(wire);
    check(Array.isArray(data) && data.length <= 1024);
    const keys = new Set();
    for (const item of data) {
      check(fields(item, ['value', 'label', 'description', 'disabled']) && typeof item.value === 'string' && item.value.length > 0 && !keys.has(item.value) && typeof item.label === 'string');
      check(item.description == null || typeof item.description === 'string');
      check(item.disabled === undefined || typeof item.disabled === 'boolean');
      keys.add(item.value);
    }
    return { value: data };
  }
}

export function organizationNodes(input) {
  const keys = new Set();
  const tokens = new Set();
  function read(nodes, depth) {
    check(Array.isArray(nodes) && depth <= 10);
    return nodes.map(node => {
      check(fields(node, ['id', 'token', 'name', 'title', 'avatarInitials', 'expanded', 'selectable', 'children']));
      check(keys.size < 256 && typeof node.id === 'string' && node.id.trim() && !keys.has(node.id) && typeof node.name === 'string' && node.name.trim());
      if (node.token !== undefined) {
        check(Number.isInteger(node.token) && node.token >= 1 && node.token <= 0xffffffff && !tokens.has(node.token));
        tokens.add(node.token);
      }
      keys.add(node.id);
      check(['title', 'avatarInitials'].every(key => node[key] === undefined || typeof node[key] === 'string'));
      check(['expanded', 'selectable'].every(key => node[key] === undefined || typeof node[key] === 'boolean'));
      const { token, children, ...result } = node;
      if (children !== undefined) result.children = read(children, depth + 1);
      return result;
    });
  }
  return read(input, 1);
}

// Private SSR admission limits, not live component limits. Reject instead of
// clamping: the authored snapshot must still be authoritative after attachment.
// JSON bounds alone cannot cover scalar-driven loops or repeated icon/label text.
export function assertCatalogRenderWork(tree) {
  const budget = { units: 0, bytes: 0 };
  const count = (value, ceiling) => {
    check(Number.isSafeInteger(value) && value >= 0 && value <= ceiling);
    return value;
  };
  const escapedBytes = value => Buffer.byteLength(value.replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]));
  function visit(node, depth) {
    check(depth <= 32);
    const props = node.props;
    budget.units++;
    // Account for property carriers plus reflected attributes, and light DOM.
    // This is a conservative work budget; the worker's reply cap still applies.
    budget.bytes += 2 * escapedBytes(JSON.stringify(props)) + escapedBytes(JSON.stringify(node.attributes)) +
      escapedBytes(node.text) + escapedBytes(node.style ?? '');
    if (node.tag === 'awc-rating') {
      const items = count(props.max ?? 5, 64);
      const precision = props.precision ?? 1;
      check(precision === 1 || precision === 0.5);
      const labels = props.showValueLabel ? items / precision + 1 : 0;
      budget.units += 5 * items + labels;
      // Core renders four glyph copies per item, including hidden ripple/state
      // glyphs. Escaped bytes matter even when the incoming icon is tiny.
      const icon = escapedBytes(props.icon ?? 'star');
      const empty = props.outlineEmpty === false ? escapedBytes(props.emptyIcon ?? 'star') : icon;
      budget.bytes += items * (3 * icon + empty) + labels * 32;
    } else if (node.tag === 'awc-otp-field') {
      const cells = Math.max(1, count(props.length ?? 6, 64));
      budget.units += 4 * cells; // inputs and the maximum separator structure
      budget.bytes += cells * (escapedBytes(props.cellLabelTemplate ?? 'Digit {index} of {length}') +
        escapedBytes(props.inputMode ?? 'numeric') + 16);
    } else if (node.tag === 'awc-skeleton') {
      const lines = Math.max(1, count(props.lines ?? 1, 128));
      if ((props.variant ?? 'text') === 'text') budget.units += lines;
    } else if (node.tag === 'awc-slider' && props.stops && (props.step ?? 1) > 0) {
      const ticks = Math.floor(((props.max ?? 100) - (props.min ?? 0)) / (props.step ?? 1)) + 1;
      check(Number.isFinite(ticks) && ticks <= 256);
      budget.units += Math.max(0, ticks);
    }
    check(budget.units <= 4096 && budget.bytes <= 256 * 1024);
    for (const child of node.children) visit(child, depth + 1);
    for (const sibling of node.siblings ?? []) visit(sibling, depth);
  }
  visit(tree, 1);
}

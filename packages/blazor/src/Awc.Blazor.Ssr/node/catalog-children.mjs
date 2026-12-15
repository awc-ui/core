import { randomUUID } from 'node:crypto';
import { organizationNodes } from './catalog-data.mjs';
import { projectTable } from './catalog-table.mjs';

// These are light-DOM declarations, using the same tags/keys/carriers as the
// client family writers. All shadow DOM is produced by Core's hydrate bundle.
export function projectChildren(tree, entries, helpers) {
  const { element, carrier, object, check, metadata, navigation } = helpers;
  const keyed = key => ({ 'data-awc-child-key': key });
  const text = value => { check(typeof value === 'string'); return value; };
  const bool = value => { check(typeof value === 'boolean'); return value; };
  const optionalText = value => { check(value === null || typeof value === 'string'); return value; };
  const instance = (value, name) => {
    if (value === undefined) return {};
    check(typeof value === 'string' && /^[0-9a-f]{32}$/.test(value));
    return { [name]: value };
  };
  function readEntries(values) {
    check(Array.isArray(values) && values.length <= 1024);
    const used = new Set();
    return values.map(entry => {
      object(entry, ['key', 'data']);
      check(typeof entry.key === 'string' && entry.key.length > 0 && !used.has(entry.key));
      if (['awc-menu', 'awc-fab-menu', 'awc-tabs', 'awc-navigation-bar'].includes(tree.tag)) check(entry.key.trim());
      used.add(entry.key);
      check(entry.data && typeof entry.data === 'object' && !Array.isArray(entry.data));
      return entry;
    });
  }
  entries = readEntries(entries);
  function values(data, names) { return Object.fromEntries(names.map(name => { check(Object.hasOwn(data, name)); return [name, data[name]]; })); }
  function member(tag, entry, names, extras = [], attributes = {}, children = []) {
    object(entry.data, [...names, ...extras]);
    return element(tag, values(entry.data, names), { ...keyed(entry.key), ...attributes }, children);
  }
  const push = children => tree.children.push(...children);
  if (['awc-button-group', 'awc-toolbar'].includes(tree.tag)) {
    push(entries.map(entry => {
      const data = object(entry.data, ['label', 'icon', 'iconOnly', 'disabled', 'initiallySelected', 'slot']);
      check(text(data.label).trim() && (data.icon === null || typeof data.icon === 'string'));
      bool(data.iconOnly); bool(data.disabled); bool(data.initiallySelected);
      if (data.iconOnly) check(data.icon && data.icon.trim());
      if (tree.tag === 'awc-toolbar') check(['', 'leading', 'trailing'].includes(data.slot) && !data.initiallySelected);
      else check(data.slot === undefined);
      return element(data.iconOnly ? 'awc-icon-button' : 'awc-button',
        { icon: data.icon ?? '', disabled: data.disabled, selected: data.initiallySelected },
        { ...keyed(entry.key), value: entry.key, 'aria-label': data.label, ...(data.slot === undefined ? {} : { slot: data.slot }) },
        [], data.iconOnly ? '' : data.label);
    }));
  } else if (['awc-dialog', 'awc-side-sheet', 'awc-bottom-sheet'].includes(tree.tag) && entries.length) {
    check(entries.length === 1 && entries[0].key === 'overlay-state');
    const data = object(entries[0].data, ['open', 'revision', 'blockUserClose', 'text', 'actionLabel']);
    check(data.revision === undefined || Number.isSafeInteger(data.revision) && data.revision >= 0);
    bool(data.blockUserClose);
    tree.props.open = bool(data.open);
    push([carrier('p', { 'data-awc-overlay-text': '' }, text(data.text)),
      carrier('button', { 'data-awc-overlay-action': '', type: 'button', ...(text(data.actionLabel) ? {} : { hidden: '' }) }, data.actionLabel)]);
  } else if (tree.tag === 'awc-accordion') {
    push(entries.map(entry => {
      const { headlineText, contentText } = entry.data;
      optionalText(headlineText); optionalText(contentText);
      const children = [];
      if (headlineText !== null) children.push(carrier('span', { slot: 'headline', 'data-awc-accordion-headline': '' }, headlineText));
      if (contentText !== null) children.push(carrier('div', { 'data-awc-accordion-panel': '' }, contentText));
      const node = member('awc-accordion-item', entry, ['headline', 'supportingText', 'icon', 'disabled', 'contentMaxHeight', 'density'], ['headlineText', 'contentText'], {}, children);
      node.props.value = entry.key;
      return node;
    }));
  } else if (tree.tag === 'awc-segmented-button-set') {
    push(entries.map(entry => {
      const aria = optionalText(entry.data.ariaLabel);
      const node = member('awc-segmented-button', entry, ['label', 'icon', 'disabled', 'softDisabled', 'noCheckmark', 'ripple', 'density'], ['ariaLabel'], aria ? { 'aria-label': aria } : {});
      node.props.value = entry.key;
      return node;
    }));
  } else if (tree.tag === 'awc-stepper') {
    push(entries.map(entry => {
      const content = optionalText(entry.data.contentText);
      const accessible = optionalText(entry.data.accessibleName);
      return member('awc-step', entry, ['label', 'description', 'completed', 'error', 'errorText', 'disabled', 'optional', 'editable', 'icon', 'completedIcon', 'errorIcon', 'hideActions', 'density'], ['contentText', 'accessibleName'], { value: entry.key, ...(accessible ? { 'accessible-name': accessible } : {}) }, content?.trim() ? [carrier('div', { 'data-awc-stepper-panel': '' }, content)] : []);
    }));
  } else if (tree.tag === 'awc-breadcrumbs') {
    push(entries.map(entry => {
      const node = member('awc-breadcrumb-item', entry, ['href', 'target', 'rel', 'icon', 'disabled', 'density'], ['label', 'disableEnhancedNavigation'], bool(entry.data.disableEnhancedNavigation) ? { 'data-enhance-nav': 'false' } : {});
      node.text = text(entry.data.label);
      return node;
    }));
  } else if (tree.tag === 'awc-list') {
    push(entries.map(entry => {
      const names = ['type', 'headline', 'overline', 'supporting-text', 'trailing-supporting-text', 'leading-icon', 'trailing-icon', 'href', 'target', 'disabled', 'soft-disabled', 'lines', 'density'];
      object(entry.data, [...names, 'version']);
      if (entry.data.version !== undefined) text(entry.data.version);
      const props = {};
      for (const [attribute, value] of Object.entries(values(entry.data, names))) {
        const name = Object.keys(metadata['awc-list-item'].properties).find(name => metadata['awc-list-item'].properties[name].attribute === attribute);
        check(name); props[name] = value;
      }
      return element('awc-list-item', props, keyed(entry.key));
    }));
  } else if (tree.tag === 'awc-navigation-bar') {
    push(entries.map(entry => {
      const data = entry.data;
      optionalText(data.id); optionalText(data.labelBehavior);
      const attrs = { ...instance(data.instance, 'data-awc-navigation-instance'), ...(data.id ? { id: data.id } : {}) };
      if (bool(data.disableEnhancedNavigation)) Object.assign(attrs, { 'data-awc-navigation-native': '', 'data-enhance-nav': 'false' });
      const node = member('awc-navigation-tab', entry, ['label', 'icon', 'activeIcon', 'badgeValue', 'href', 'target', 'badge', 'disabled', 'softDisabled', 'badgeMax', 'density'], ['instance', 'id', 'labelBehavior', 'disableEnhancedNavigation'], attrs);
      if (data.labelBehavior) node.props.labelBehavior = data.labelBehavior;
      return node;
    }));
    // Routing context comes from the wrapper's closed snapshot field, never
    // consumer attributes. Without it a linked bar must use the fallback.
    if (entries.some(entry => entry.data.href.trim())) {
      check(navigation);
      const selected = initialNavigationRoute(tree.children, tree.props.activeIndex ?? 0, navigation);
      if (selected !== null) tree.props.activeIndex = selected;
    }
  } else if (tree.tag === 'awc-navigation-rail') {
    tree.props.activeIndex = entries.findIndex(entry => bool(entry.data.active) && !entry.data.disabled);
    push(entries.map(entry => {
      bool(entry.data.disableEnhancedNavigation); bool(entry.data.active);
      return member('awc-navigation-rail-tab', entry, ['label', 'icon', 'href', 'target', 'badgeValue', 'badge', 'disabled', 'density'], ['disableEnhancedNavigation', 'active'], { value: entry.key });
    }));
  } else if (tree.tag === 'awc-tabs') {
    const sizing = entries[0]?.data.panelSizing;
    check(sizing === undefined || ['stable', 'active'].includes(sizing));
    const suffix = randomUUID();
    const panels = sizing ? element('awc-tab-panels', { sizing }, { 'data-awc-tab-panels': '' }) : carrier('div', { 'data-awc-tab-panels': '' }, '');
    entries.forEach((entry, index) => {
      const data = entry.data;
      check(data.panelSizing === sizing && text(data.label).trim());
      const id = `awc-tab-ssr-${suffix}-${encodeURIComponent(entry.key)}`;
      const panelId = `awc-tab-panel-ssr-${suffix}-${encodeURIComponent(entry.key)}`;
      push([member('awc-tab', entry, ['label', 'icon', 'disabled', 'inlineIcon', 'density'], ['panelText', 'panelSizing'], { id, controls: panelId })]);
      const active = tree.props.activeTabIndex === index;
      const attributes = { ...keyed(entry.key), id: panelId, role: 'tabpanel', 'aria-labelledby': id, tabindex: sizing && !active ? '-1' : '0' };
      if (!sizing && !active) Object.assign(attributes, { hidden: '', inert: '' });
      const panel = sizing ? element('awc-tab-panel', { active }, attributes, [], text(data.panelText)) : carrier('div', attributes, text(data.panelText));
      panels.children.push(panel);
    });
    tree.siblings = [panels];
  } else if (['awc-select', 'awc-multi-select', 'awc-autocomplete'].includes(tree.tag)) {
    const options = entries.map(entry => {
      object(entry.data, ['value', 'label', 'icon', 'iconColor', 'supportingText', 'disabled']);
      return element('awc-select-option', entry.data, keyed(entry.key));
    });
    if (tree.tag === 'awc-autocomplete') {
      tree.props.options = options.map(node => ({ ...node.props, value: node.props.value ?? '', label: node.props.label?.trim() || node.props.value || '', disabled: node.props.disabled ?? false }));
      tree.attributes.multiple = 'false';
      tree.attributes.virtualize = 'never';
      tree.attributes['input-value'] = tree.props.value ? tree.props.options.find(option => option.value === tree.props.value)?.label ?? tree.props.value : '';
    } else {
      if (tree.tag === 'awc-multi-select') {
        // Match the live adapter without changing the authoritative snapshot.
        const available = new Set(options.map(node => node.props.value));
        tree.props.value = tree.props.value.filter(key => available.has(key));
      }
      push(options);
    }
  } else if (tree.tag === 'awc-menu') {
    const used = new Set();
    const names = ['headline', 'supporting-text', 'trailing-text', 'badge', 'density', 'disabled', 'divider', 'gap', 'selected', 'indeterminate', 'keep-open', 'type', 'check-position', 'label', 'open-delay', 'close-delay', 'data-awc-menu-cancel-click'];
    function menu(values, parent) {
      return readEntries(values).map(entry => {
        const data = object(entry.data, ['tag', 'instance', 'attributes', 'children']);
        check(['awc-menu-item', 'awc-menu-item-group', 'awc-sub-menu-item'].includes(data.tag) && !(parent === 'awc-menu-item-group' && data.tag === parent) && !used.has(entry.key));
        used.add(entry.key);
        const attributes = object(data.attributes, names);
        Object.values(attributes).forEach(text);
        const node = element(data.tag, {}, { ...keyed(entry.key), ...instance(data.instance, 'data-awc-menu-instance'), ...attributes });
        check(Array.isArray(data.children));
        if (data.tag === 'awc-menu-item') check(data.children.length === 0);
        else if (data.tag === 'awc-sub-menu-item') node.children.push(element('awc-menu', {}, { slot: 'submenu' }, menu(data.children, data.tag)));
        else node.children.push(...menu(data.children, data.tag));
        return node;
      });
    }
    tree.attributes['data-awc-menu-managed'] = '';
    push(menu(entries));
  } else if (tree.tag === 'awc-fab-menu') {
    tree.attributes['data-awc-fab-menu-managed'] = '';
    push(entries.map(entry => member('awc-fab-menu-item', entry, ['label', 'icon', 'density', 'disabled', 'softDisabled'], ['instance'], instance(entry.data.instance, 'data-awc-fab-menu-instance'))));
  } else if (tree.tag === 'awc-organization-chart') {
    check(entries.length === 1 && entries[0].key === 'nodes');
    object(entries[0].data, ['nodes']);
    tree.props.nodes = organizationNodes(entries[0].data.nodes);
  } else if (['awc-table', 'awc-table-container'].includes(tree.tag)) {
    projectTable(tree, entries, { ...helpers, readEntries });
  } else check(entries.length === 0);
}

// Keep selection equivalent to client/navigation-bar-library.navigationRouteIndex.
// This consumes the same validated tab properties before Core hydrates them.
function initialNavigationRoute(tabs, activeIndex, { page, base }) {
  const disabled = tab => tab.props.disabled || tab.props.softDisabled;
  let prior = Math.max(0, Math.min(Math.trunc(activeIndex), tabs.length - 1));
  if (activeIndex === -1) prior = -1;
  else if (disabled(tabs[prior])) {
    const next = tabs.findIndex((tab, index) => index > prior && !disabled(tab));
    prior = next >= 0 ? next : tabs.findLastIndex((tab, index) => index < prior && !disabled(tab));
  }
  const exactPath = path => path.replace(/\/+$/, '') || '/';
  let linked = false, score = -1, selected = -1;
  for (const [index, tab] of tabs.entries()) {
    const raw = tab.props.href.trim();
    if (!raw) continue;
    let url;
    try { url = new URL(raw, base); } catch { continue; }
    if (!['http:', 'https:', 'mailto:', 'tel:', 'sms:', 'ftp:'].includes(url.protocol)) continue;
    linked = true;
    if (disabled(tab) || url.username || url.password || url.origin !== page.origin ||
        exactPath(url.pathname) !== exactPath(page.pathname) ||
        url.search && url.search !== page.search || url.hash && url.hash !== page.hash) continue;
    const specificity = Number(Boolean(url.search)) + Number(Boolean(url.hash));
    if (specificity > score || specificity === score && index === prior) {
      selected = index;
      score = specificity;
    }
  }
  return linked ? selected : null;
}

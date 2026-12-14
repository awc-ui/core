import { chartPages } from './chart-navigation.js';

// The standalone development server serves only the lab. Deploy previews and
// production serve the matching Storybook alongside /laboratory/.
export const STORYBOOK_BASE_URL = /^\/laboratory(?:\/|$)/.test(globalThis.location?.pathname)
  ? new URL('/storybook/', globalThis.location.href).href
  : 'https://awc-ui.dev/storybook/';

// Docs can promote interaction tests as the first story. Open each component's
// Playground by default. Parts use their owner's composition showing that part.
export const STORYBOOK_STORY_BY_TAG = Object.freeze({
  'awc-accordion': 'containment-accordion--playground',
  'awc-accordion-item': 'containment-accordion--playground',
  'awc-app-bar': 'navigation-app-bar--playground',
  'awc-area-chart': 'charts-area-chart--playground',
  'awc-autocomplete': 'text-inputs-autocomplete--playground',
  // Match the Lab's initials demo. Avatar Playground tests deliberately load broken images.
  'awc-avatar': 'data-display-avatar--initials',
  'awc-badge': 'communication-badge--playground',
  'awc-bar-chart': 'charts-bar-chart--playground',
  'awc-bottom-sheet': 'containment-bottom-sheet--playground',
  'awc-breadcrumb-item': 'navigation-breadcrumbs--playground',
  'awc-breadcrumbs': 'navigation-breadcrumbs--playground',
  'awc-button': 'actions-button--playground',
  'awc-button-group': 'actions-button-group--playground',
  'awc-card': 'containment-card--playground',
  'awc-chart-series': 'charts-line-chart--playground',
  'awc-checkbox': 'selection-checkbox--playground',
  'awc-chip': 'selection-chip--playground',
  'awc-color-picker': 'selection-color-picker--playground',
  'awc-date-picker': 'selection-date-picker--playground',
  'awc-dialog': 'containment-dialog--playground',
  'awc-divider': 'containment-divider--playground',
  'awc-fab': 'actions-fab--playground',
  'awc-fab-menu': 'actions-fab-menu--playground',
  'awc-fab-menu-item': 'actions-fab-menu--playground',
  'awc-icon-button': 'actions-icon-button--playground',
  'awc-line-chart': 'charts-line-chart--playground',
  'awc-list': 'containment-list--playground',
  'awc-list-item': 'containment-list--playground',
  'awc-loading-indicator': 'communication-loading-indicator--playground',
  'awc-menu': 'navigation-menu--playground',
  'awc-menu-item': 'navigation-menu--playground',
  'awc-menu-item-group': 'navigation-menu--grouped-with-gap',
  'awc-meter': 'communication-meter--playground',
  'awc-multi-select': 'selection-multi-select--playground',
  'awc-navigation-bar': 'navigation-navigation-bar--playground',
  'awc-navigation-rail': 'navigation-navigation-rail--playground',
  'awc-navigation-rail-tab': 'navigation-navigation-rail--playground',
  'awc-navigation-tab': 'navigation-navigation-bar--playground',
  'awc-number-field': 'text-inputs-number-field--playground',
  'awc-organization-chart': 'data-display-organization-chart--playground',
  'awc-otp-field': 'text-inputs-otp-field--playground',
  'awc-pie-chart': 'charts-pie-chart--playground',
  'awc-pie-slice': 'charts-pie-chart--playground',
  'awc-progress-indicator': 'communication-progress-indicator--playground',
  'awc-radio': 'selection-radio--playground',
  'awc-rating': 'selection-rating--playground',
  'awc-ripple': 'actions-button--ripple',
  'awc-search': 'text-inputs-search--playground',
  'awc-segmented-button': 'actions-segmented-button--playground',
  'awc-segmented-button-set': 'actions-segmented-button--playground',
  'awc-select': 'selection-select--playground',
  'awc-select-option': 'selection-select--playground',
  'awc-side-sheet': 'containment-side-sheet--playground',
  'awc-skeleton': 'communication-skeleton--playground',
  'awc-slider': 'selection-slider--playground',
  'awc-snackbar': 'communication-snackbar--playground',
  'awc-sparkline': 'charts-sparkline--playground',
  'awc-sparkline-point': 'charts-sparkline--playground',
  'awc-split-button': 'actions-split-button--playground',
  'awc-status-dot': 'communication-status-dot--playground',
  'awc-step': 'navigation-stepper--playground',
  'awc-stepper': 'navigation-stepper--playground',
  'awc-sub-menu-item': 'navigation-menu--submenus',
  'awc-switch': 'selection-switch--playground',
  'awc-tab': 'navigation-tabs--playground',
  'awc-tab-panel': 'navigation-tabs--stable-panels',
  'awc-tab-panels': 'navigation-tabs--stable-panels',
  'awc-table': 'data-display-table--playground',
  'awc-table-body': 'data-display-table--playground',
  'awc-table-cell': 'data-display-table--playground',
  'awc-table-container': 'data-display-table--playground',
  'awc-table-expand-toggle': 'data-display-table--expandable-rows',
  'awc-table-foot': 'data-display-table--footer-totals',
  'awc-table-head': 'data-display-table--playground',
  'awc-table-pagination': 'data-display-table--pagination',
  'awc-table-row': 'data-display-table--playground',
  'awc-table-sort-label': 'data-display-table--sortable',
  'awc-table-toolbar': 'data-display-table--selectable',
  'awc-tabs': 'navigation-tabs--playground',
  'awc-text-field': 'text-inputs-text-field--playground',
  'awc-time-picker': 'selection-time-picker--playground',
  'awc-toolbar': 'navigation-toolbar--playground',
  'awc-tooltip': 'communication-tooltip--playground',
  'awc-transfer-list': 'selection-transfer-list--playground',
});

export function storybookStoryUrl(pageId, baseUrl = STORYBOOK_BASE_URL) {
  const page = chartPages.get(pageId);
  const tag = page?.tag || pageId;
  if (!Object.hasOwn(STORYBOOK_STORY_BY_TAG, tag)) return '';
  const storyId = page?.storyId || STORYBOOK_STORY_BY_TAG[tag];
  const base = new URL(baseUrl);
  if (!['http:', 'https:'].includes(base.protocol)) return '';
  base.search = '';
  base.hash = '';
  base.pathname = `${base.pathname.replace(/\/?$/, '/')}`;
  base.searchParams.set('path', `/story/${storyId}`);
  return base.href;
}

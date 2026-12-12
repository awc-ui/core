import { chartPages } from './chart-navigation.js';

// The standalone development server serves only the lab. Deploy previews and
// production serve the matching Storybook alongside /laboratory/.
export const STORYBOOK_BASE_URL = /^\/laboratory(?:\/|$)/.test(globalThis.location?.pathname)
  ? new URL('/storybook/', globalThis.location.href).href
  : 'https://awc-ui.dev/storybook/';

// Docs can promote interaction tests as the first story. Open each component's
// Playground by default. Parts use their owner's composition showing that part.
export const STORYBOOK_STORY_BY_TAG = Object.freeze({
  'md-accordion': 'containment-accordion--playground',
  'md-accordion-item': 'containment-accordion--playground',
  'md-app-bar': 'navigation-app-bar--playground',
  'md-area-chart': 'charts-area-chart--playground',
  'md-autocomplete': 'text-inputs-autocomplete--playground',
  // Match the Lab's initials demo. Avatar Playground tests deliberately load broken images.
  'md-avatar': 'data-display-avatar--initials',
  'md-badge': 'communication-badge--playground',
  'md-bar-chart': 'charts-bar-chart--playground',
  'md-bottom-sheet': 'containment-bottom-sheet--playground',
  'md-breadcrumb-item': 'navigation-breadcrumbs--playground',
  'md-breadcrumbs': 'navigation-breadcrumbs--playground',
  'md-button': 'actions-button--playground',
  'md-button-group': 'actions-button-group--playground',
  'md-card': 'containment-card--playground',
  'md-chart-series': 'charts-line-chart--playground',
  'md-checkbox': 'selection-checkbox--playground',
  'md-chip': 'selection-chip--playground',
  'md-color-picker': 'selection-color-picker--playground',
  'md-date-picker': 'selection-date-picker--playground',
  'md-dialog': 'containment-dialog--playground',
  'md-divider': 'containment-divider--playground',
  'md-fab': 'actions-fab--playground',
  'md-fab-menu': 'actions-fab-menu--playground',
  'md-fab-menu-item': 'actions-fab-menu--playground',
  'md-icon-button': 'actions-icon-button--playground',
  'md-line-chart': 'charts-line-chart--playground',
  'md-list': 'containment-list--playground',
  'md-list-item': 'containment-list--playground',
  'md-loading-indicator': 'communication-loading-indicator--playground',
  'md-menu': 'navigation-menu--playground',
  'md-menu-item': 'navigation-menu--playground',
  'md-menu-item-group': 'navigation-menu--grouped-with-gap',
  'md-meter': 'communication-meter--playground',
  'md-multi-select': 'selection-multi-select--playground',
  'md-navigation-bar': 'navigation-navigation-bar--playground',
  'md-navigation-rail': 'navigation-navigation-rail--playground',
  'md-navigation-rail-tab': 'navigation-navigation-rail--playground',
  'md-navigation-tab': 'navigation-navigation-bar--playground',
  'md-number-field': 'text-inputs-number-field--playground',
  'md-organization-chart': 'data-display-organization-chart--playground',
  'md-otp-field': 'text-inputs-otp-field--playground',
  'md-pie-chart': 'charts-pie-chart--playground',
  'md-pie-slice': 'charts-pie-chart--playground',
  'md-progress-indicator': 'communication-progress-indicator--playground',
  'md-radio': 'selection-radio--playground',
  'md-rating': 'selection-rating--playground',
  'md-ripple': 'actions-button--ripple',
  'md-search': 'text-inputs-search--playground',
  'md-segmented-button': 'actions-segmented-button--playground',
  'md-segmented-button-set': 'actions-segmented-button--playground',
  'md-select': 'selection-select--playground',
  'md-select-option': 'selection-select--playground',
  'md-side-sheet': 'containment-side-sheet--playground',
  'md-skeleton': 'communication-skeleton--playground',
  'md-slider': 'selection-slider--playground',
  'md-snackbar': 'communication-snackbar--playground',
  'md-sparkline': 'charts-sparkline--playground',
  'md-sparkline-point': 'charts-sparkline--playground',
  'md-split-button': 'actions-split-button--playground',
  'md-status-dot': 'communication-status-dot--playground',
  'md-step': 'navigation-stepper--playground',
  'md-stepper': 'navigation-stepper--playground',
  'md-sub-menu-item': 'navigation-menu--submenus',
  'md-switch': 'selection-switch--playground',
  'md-tab': 'navigation-tabs--playground',
  'md-tab-panel': 'navigation-tabs--stable-panels',
  'md-tab-panels': 'navigation-tabs--stable-panels',
  'md-table': 'data-display-table--playground',
  'md-table-body': 'data-display-table--playground',
  'md-table-cell': 'data-display-table--playground',
  'md-table-container': 'data-display-table--playground',
  'md-table-expand-toggle': 'data-display-table--expandable-rows',
  'md-table-foot': 'data-display-table--footer-totals',
  'md-table-head': 'data-display-table--playground',
  'md-table-pagination': 'data-display-table--pagination',
  'md-table-row': 'data-display-table--playground',
  'md-table-sort-label': 'data-display-table--sortable',
  'md-table-toolbar': 'data-display-table--selectable',
  'md-tabs': 'navigation-tabs--playground',
  'md-text-field': 'text-inputs-text-field--playground',
  'md-time-picker': 'selection-time-picker--playground',
  'md-toolbar': 'navigation-toolbar--playground',
  'md-tooltip': 'communication-tooltip--playground',
  'md-transfer-list': 'selection-transfer-list--playground',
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

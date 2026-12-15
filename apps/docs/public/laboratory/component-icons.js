/** Component-specific Material Symbols from the bundled outlined font. */
export const COMPONENT_ICONS = Object.freeze({
  // Actions
  'awc-button': 'smart_button',
  'awc-button-group': 'view_week',
  'awc-fab': 'add_circle',
  'awc-fab-menu': 'bubble_chart',
  'awc-icon-button': 'ads_click',
  'awc-segmented-button': 'view_column',
  'awc-split-button': 'arrow_drop_down_circle',
  // Charts
  'awc-area-chart': 'area_chart',
  'awc-bar-chart': 'bar_chart',
  'awc-line-chart': 'show_chart',
  'awc-pie-chart': 'pie_chart',
  'awc-sparkline': 'ssid_chart',
  // Communication
  'awc-badge': 'filter_1',
  'awc-loading-indicator': 'progress_activity',
  'awc-meter': 'speed',
  'awc-progress-indicator': 'linear_scale',
  'awc-skeleton': 'view_stream',
  'awc-snackbar': 'announcement',
  'awc-status-dot': 'circle',
  'awc-tooltip': 'info',
  // Containment
  'awc-accordion': 'unfold_more',
  'awc-bottom-sheet': 'vertical_align_bottom',
  'awc-card': 'credit_card',
  'awc-dialog': 'open_in_new',
  'awc-divider': 'horizontal_rule',
  'awc-list': 'list',
  'awc-ripple': 'waves',
  'awc-side-sheet': 'vertical_split',
  // Data display
  'awc-avatar': 'account_circle',
  'awc-organization-chart': 'account_tree',
  'awc-table': 'table_chart',
  // Navigation
  'awc-app-bar': 'web_asset',
  'awc-breadcrumbs': 'chevron_right',
  'awc-menu': 'menu',
  'awc-navigation-bar': 'bottom_navigation',
  'awc-navigation-rail': 'view_sidebar',
  'awc-stepper': 'format_list_numbered',
  'awc-tabs': 'tab',
  'awc-toolbar': 'build',
  // Selection
  'awc-checkbox': 'check_box',
  'awc-chip': 'sell',
  'awc-color-picker': 'palette',
  'awc-date-picker': 'calendar_month',
  'awc-multi-select': 'checklist',
  'awc-radio': 'radio_button_checked',
  'awc-rating': 'star',
  'awc-select': 'arrow_drop_down',
  'awc-slider': 'tune',
  'awc-switch': 'toggle_on',
  'awc-time-picker': 'schedule',
  'awc-transfer-list': 'sync_alt',
  // Text inputs
  'awc-autocomplete': 'manage_search',
  'awc-number-field': 'pin',
  'awc-otp-field': 'password',
  'awc-search': 'search',
  'awc-text-field': 'text_fields',
});

export function componentIcon(tag) {
  return Object.hasOwn(COMPONENT_ICONS, tag) ? COMPONENT_ICONS[tag] : 'widgets';
}

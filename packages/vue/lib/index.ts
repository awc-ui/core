import type { App } from 'vue';
import { defineCustomElements } from '@awc-ui/core/loader';

/**
 * AwcUiVue compatibility plugin for lazy-loader registration.
 * Imported component wrappers register themselves and do not require this plugin.
 * Precompiled SFCs with raw awc-* tags must also configure isCustomElement in
 * the build-time Vue compiler; this runtime setting cannot affect Vite/Nuxt builds.
 *
 * Install in your Vue 3 app:
 *
 * @example
 * // main.ts
 * import { createApp } from 'vue'
 * import App from './App.vue'
 * import { AwcUiVue } from '@awc-ui/vue'
 *
 * const app = createApp(App)
 * app.use(AwcUiVue)
 * app.mount('#app')
 */
export const AwcUiVue = {
  install(app: App) {
    // `install` runs on the server too (e.g. Nuxt `app.use`), where `window` is
    // undefined — guard so it doesn't throw ReferenceError. Registration is a
    // client-only step; for SSR markup use `@awc-ui/core/hydrate`. NB: under Nuxt
    // also set `isCustomElement` in the build's vue compiler options
    // (`vue.compilerOptions.isCustomElement`) so the server compiler accepts `awc-*`.
    if (typeof window !== 'undefined') {
      defineCustomElements(window);
    }

    app.config.compilerOptions = app.config.compilerOptions || {};
    app.config.compilerOptions.isCustomElement = (tag: string) =>
      tag.startsWith('awc-');
  },
};

export * from './components.js';

// Compatibility exports for applications built with 2.0.
export {
  AwcAccordion as MdAccordion,
  AwcAccordionItem as MdAccordionItem,
  AwcAppBar as MdAppBar,
  AwcAreaChart as MdAreaChart,
  AwcAutocomplete as MdAutocomplete,
  AwcAvatar as MdAvatar,
  AwcBadge as MdBadge,
  AwcBarChart as MdBarChart,
  AwcBottomSheet as MdBottomSheet,
  AwcBreadcrumbItem as MdBreadcrumbItem,
  AwcBreadcrumbs as MdBreadcrumbs,
  AwcButton as MdButton,
  AwcButtonGroup as MdButtonGroup,
  AwcCard as MdCard,
  AwcChartSeries as MdChartSeries,
  AwcCheckbox as MdCheckbox,
  AwcChip as MdChip,
  AwcColorPicker as MdColorPicker,
  AwcDatePicker as MdDatePicker,
  AwcDialog as MdDialog,
  AwcDivider as MdDivider,
  AwcFab as MdFab,
  AwcFabMenu as MdFabMenu,
  AwcFabMenuItem as MdFabMenuItem,
  AwcIconButton as MdIconButton,
  AwcLineChart as MdLineChart,
  AwcList as MdList,
  AwcListItem as MdListItem,
  AwcLoadingIndicator as MdLoadingIndicator,
  AwcMenu as MdMenu,
  AwcMenuItem as MdMenuItem,
  AwcMenuItemGroup as MdMenuItemGroup,
  AwcMeter as MdMeter,
  AwcMultiSelect as MdMultiSelect,
  AwcNavigationBar as MdNavigationBar,
  AwcNavigationRail as MdNavigationRail,
  AwcNavigationRailTab as MdNavigationRailTab,
  AwcNavigationTab as MdNavigationTab,
  AwcNumberField as MdNumberField,
  AwcOrganizationChart as MdOrganizationChart,
  AwcOtpField as MdOtpField,
  AwcPieChart as MdPieChart,
  AwcPieSlice as MdPieSlice,
  AwcProgressIndicator as MdProgressIndicator,
  AwcRadio as MdRadio,
  AwcRating as MdRating,
  AwcRipple as MdRipple,
  AwcSearch as MdSearch,
  AwcSegmentedButton as MdSegmentedButton,
  AwcSegmentedButtonSet as MdSegmentedButtonSet,
  AwcSelect as MdSelect,
  AwcSelectOption as MdSelectOption,
  AwcSideSheet as MdSideSheet,
  AwcSkeleton as MdSkeleton,
  AwcSlider as MdSlider,
  AwcSnackbar as MdSnackbar,
  AwcSparkline as MdSparkline,
  AwcSparklinePoint as MdSparklinePoint,
  AwcSplitButton as MdSplitButton,
  AwcStatusDot as MdStatusDot,
  AwcStep as MdStep,
  AwcStepper as MdStepper,
  AwcSubMenuItem as MdSubMenuItem,
  AwcSwitch as MdSwitch,
  AwcTab as MdTab,
  AwcTabPanel as MdTabPanel,
  AwcTabPanels as MdTabPanels,
  AwcTable as MdTable,
  AwcTableBody as MdTableBody,
  AwcTableCell as MdTableCell,
  AwcTableContainer as MdTableContainer,
  AwcTableExpandToggle as MdTableExpandToggle,
  AwcTableFoot as MdTableFoot,
  AwcTableHead as MdTableHead,
  AwcTablePagination as MdTablePagination,
  AwcTableRow as MdTableRow,
  AwcTableSortLabel as MdTableSortLabel,
  AwcTableToolbar as MdTableToolbar,
  AwcTabs as MdTabs,
  AwcTextField as MdTextField,
  AwcTimePicker as MdTimePicker,
  AwcToolbar as MdToolbar,
  AwcTooltip as MdTooltip,
  AwcTransferList as MdTransferList,
} from './components.js';

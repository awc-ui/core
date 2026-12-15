/**
 * Typings for the raw custom elements.
 *
 * This app renders `awc-*` tags directly rather than importing a wrapper
 * package. The wrappers are lovely, but every one of them imports
 * `@awc-ui/core`, which drags Stencil's lazy loader into the Vite bundle — and
 * a bundled loader looks for its entry chunks under `assets/`, where the build
 * never wrote them. That is why the components arrive from a classic
 * `<script>` in `index.html` that injects a module one;
 * `scripts/sync-runtime.mjs` has the full post-mortem.
 *
 * TWO THINGS ARE DECLARED HERE, and only two.
 *
 * `svelteHTML.IntrinsicElements` lists the tags — the same list the React
 * build's `src/types/custom-elements.d.ts` carries, plus the two the planning
 * screen adds through its `planning-elements.d.ts` (`awc-color-picker`,
 * `awc-loading-indicator`). Props are typed loosely on purpose: the authority
 * for every prop name is the component's own readme under
 * `packages/core/src/components`, not a mirror here that would silently rot
 * against it. Object-valued props (`series`, `nodes`, `data`, `items`,
 * `options`) have no attribute form at all and are assigned through the
 * `objectProps` action — see `src/lib/elements.ts`.
 *
 * `HTMLAttributes` gains the library's `md*` events. Svelte's `on:` directive
 * is a real `addEventListener` and works on any element for any event name, but
 * its TYPES only know the standard DOM events — so `on:mdClick` on a plain
 * `<div>` (delegation targets, because the events bubble) is a type error
 * without this. They are declared on HTMLAttributes rather than per-tag
 * precisely because they bubble: the whole point of listening on a container is
 * that the emitter is a descendant.
 */

declare global {
  namespace svelteHTML {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    type CE = Record<string, any>;

    interface IntrinsicElements {
      /* surfaces + indicators */
      'awc-card': CE;
      'awc-chip': CE;
      'awc-button': CE;
      'awc-icon-button': CE;
      'awc-badge': CE;
      'awc-divider': CE;
      'awc-status-dot': CE;
      'awc-meter': CE;
      'awc-avatar': CE;
      'awc-progress-indicator': CE;
      'awc-tooltip': CE;
      'awc-skeleton': CE;
      /** Status & feedback — the brand-consistent indeterminate wait. */
      'awc-loading-indicator': CE;

      /* actions */
      'awc-fab': CE;
      'awc-fab-menu': CE;
      'awc-fab-menu-item': CE;
      'awc-button-group': CE;
      'awc-segmented-button-set': CE;
      'awc-segmented-button': CE;
      'awc-split-button': CE;

      /* charts */
      'awc-sparkline': CE;
      'awc-bar-chart': CE;
      'awc-line-chart': CE;
      'awc-area-chart': CE;
      'awc-pie-chart': CE;

      /* navigation */
      'awc-app-bar': CE;
      'awc-toolbar': CE;
      'awc-navigation-rail': CE;
      'awc-navigation-rail-tab': CE;
      'awc-navigation-bar': CE;
      'awc-navigation-tab': CE;
      'awc-tabs': CE;
      'awc-tab': CE;
      'awc-tab-panels': CE;
      'awc-tab-panel': CE;
      'awc-breadcrumbs': CE;
      'awc-breadcrumb-item': CE;
      'awc-menu': CE;
      'awc-menu-item': CE;
      'awc-menu-item-group': CE;
      /* A row that opens a nested menu; the nested `awc-menu` goes in its
         `submenu` slot. Used by the holdings screen's overflow menu. */
      'awc-sub-menu-item': CE;
      'awc-stepper': CE;
      'awc-step': CE;

      /* containment */
      'awc-dialog': CE;
      'awc-side-sheet': CE;
      'awc-bottom-sheet': CE;
      'awc-snackbar': CE;
      'awc-accordion': CE;
      'awc-accordion-item': CE;
      'awc-list': CE;
      'awc-list-item': CE;

      /* tables */
      'awc-table-container': CE;
      'awc-table': CE;
      'awc-table-head': CE;
      'awc-table-body': CE;
      'awc-table-foot': CE;
      'awc-table-row': CE;
      'awc-table-cell': CE;
      'awc-table-sort-label': CE;
      'awc-table-toolbar': CE;
      'awc-table-pagination': CE;
      'awc-table-expand-toggle': CE;
      'awc-organization-chart': CE;

      /* inputs */
      'awc-text-field': CE;
      'awc-number-field': CE;
      'awc-select': CE;
      'awc-select-option': CE;
      'awc-multi-select': CE;
      'awc-autocomplete': CE;
      'awc-checkbox': CE;
      'awc-radio': CE;
      'awc-switch': CE;
      'awc-slider': CE;
      'awc-search': CE;
      'awc-rating': CE;
      'awc-otp-field': CE;
      'awc-transfer-list': CE;
      'awc-date-picker': CE;
      'awc-time-picker': CE;
      /** Selection — an arbitrary colour. Used by the planning screen. */
      'awc-color-picker': CE;

      /* the showcase kit's own control bar */
      'awc-showcase-dock': CE;
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface HTMLAttributes<T> {
      /* Navigation + selection. The detail shapes worth typing are typed;
         everything else is the loose CustomEvent the readme documents. */
      'on:mdClick'?: (
        event: CustomEvent<{ href?: string; originalEvent?: MouseEvent | KeyboardEvent }>,
      ) => void;
      'on:mdSelect'?: (
        event: CustomEvent<{ href?: string; originalEvent?: MouseEvent | KeyboardEvent }>,
      ) => void;
      'on:mdChange'?: (event: CustomEvent<unknown>) => void;
      'on:mdInput'?: (event: CustomEvent<unknown>) => void;

      /* tables */
      'on:mdSortChange'?: (
        event: CustomEvent<{ column: string; order: 'asc' | 'desc' | 'none' }>,
      ) => void;
      'on:mdPageChange'?: (event: CustomEvent<{ page: number }>) => void;
      'on:mdRowsPerPageChange'?: (event: CustomEvent<{ rowsPerPage: number }>) => void;
      'on:mdRowClick'?: (event: CustomEvent<{ value?: string }>) => void;

      /* charts + org chart */
      'on:mdBarClick'?: (event: CustomEvent<{ dataIndex: number }>) => void;
      'on:mdSelectionChange'?: (event: CustomEvent<unknown>) => void;

      /* search + fields */
      'on:mdSearch'?: (event: CustomEvent<unknown>) => void;
      'on:mdClear'?: (event: CustomEvent<unknown>) => void;
      'on:mdSubmit'?: (event: CustomEvent<unknown>) => void;

      /* open/close surfaces */
      'on:mdOpen'?: (event: CustomEvent<unknown>) => void;
      'on:mdClose'?: (event: CustomEvent<unknown>) => void;
      'on:mdCancel'?: (event: CustomEvent<unknown>) => void;
      'on:mdAction'?: (event: CustomEvent<unknown>) => void;
      'on:mdRemove'?: (event: CustomEvent<unknown>) => void;

      /* app bar, split button, stepper, tabs, rating */
      'on:mdLeadingClick'?: (event: CustomEvent<unknown>) => void;
      'on:mdTrailingClick'?: (event: CustomEvent<unknown>) => void;
      'on:mdStepChange'?: (event: CustomEvent<unknown>) => void;
      'on:mdBeforeChange'?: (event: CustomEvent<unknown>) => void;
      'on:mdComplete'?: (event: CustomEvent<unknown>) => void;
      'on:mdTabChange'?: (event: CustomEvent<unknown>) => void;
    }
  }
}

export {};

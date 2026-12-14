/**
 * JSX typings for the raw custom elements.
 *
 * This app renders `awc-*` tags directly rather than importing `@awc-ui/react`.
 * The wrappers are lovely, but every one of them imports `@awc-ui/core`, which
 * drags Stencil's lazy loader into the bundle — and a bundled loader resolves
 * its entry chunks relative to its own location, so it would look for them
 * under `/showcase/wealth/react/assets/`, where Vite never wrote them. That is
 * why the components arrive from a static `<script type="module">` instead;
 * `scripts/sync-runtime.mjs` has the full post-mortem.
 *
 * The tags are listed one by one rather than behind a `` `awc-${string}` ``
 * pattern index signature: TypeScript resolves an intrinsic element by exact
 * property lookup and ignores pattern signatures here, so the pattern compiles
 * but every tag still errors. A bare `[tag: string]: any` would work and would
 * also switch off typo checking for every real HTML element in the app, which
 * is too high a price.
 *
 * Props are typed loosely on purpose. The authority for every prop name is the
 * component's own readme under `packages/core/src/components`, not a mirror
 * that would silently rot against it. Object-valued props (`series`, `data`,
 * `nodes`) have no attribute form at all and are assigned through refs — see
 * `components/elements.tsx`.
 *
 * IF YOU NEED A TAG THAT IS NOT HERE: add it, and read
 * `packages/core/src/components/<tag>/readme.md` first. A tag missing from this
 * list is a TypeScript error; a tag missing from §6 of `main-llm.md` does not
 * exist at all.
 */

import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type CE = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & Record<string, unknown>;

declare global {
  namespace JSX {
    interface IntrinsicElements {
      /* surfaces + indicators */
      'awc-card': CE;
      'awc-chip': CE;
      'md-icon': CE;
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
      'awc-color-picker': CE;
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

      /* the showcase kit's own control bar */
      'awc-showcase-dock': CE;
    }
  }
}

export {};

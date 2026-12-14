/**
 * JSX typings for the raw custom elements.
 *
 * This app renders `awc-*` tags directly rather than importing `@awc-ui/react`.
 * The wrappers are lovely, but every one of them imports `@awc-ui/core`, which
 * drags Stencil's lazy loader into the Next bundle — and a bundled loader looks
 * for its entry chunks under `/_next/static/…`, where the export never wrote
 * them. That was measured on the docs site first (see `scripts/sync-runtime.mjs`)
 * and is why the components arrive from a static `<script type="module">`.
 *
 * The tags are listed one by one rather than behind a `` `awc-${string}` ``
 * pattern index signature: TypeScript resolves an intrinsic element by exact
 * property lookup and ignores pattern signatures here, so the pattern compiles
 * but every tag still errors. A bare `[tag: string]: any` would work and would
 * also switch off typo checking for every real HTML element in the app, which is
 * too high a price.
 *
 * Props are typed loosely on purpose. The authority for every prop name is
 * the component's own readme under `packages/core/src/components`, not a mirror
 * that would silently rot against it. Object-valued props (`series`, `nodes`,
 * `data`) have no attribute form at all and are assigned through refs — see
 * `components/elements.tsx`.
 */

import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type CE = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & Record<string, unknown>;

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      /* surfaces + indicators */
      'awc-card': CE;
      'awc-chip': CE;
      'awc-button': CE;
      'awc-badge': CE;
      'awc-divider': CE;
      'awc-status-dot': CE;
      'awc-meter': CE;

      /* charts */
      'awc-sparkline': CE;
      'awc-bar-chart': CE;
      'awc-line-chart': CE;
      'awc-area-chart': CE;
      'awc-organization-chart': CE;

      /* navigation */
      'awc-tabs': CE;
      'awc-tab': CE;
      'awc-tab-panels': CE;
      'awc-tab-panel': CE;
      'awc-breadcrumbs': CE;
      'awc-breadcrumb-item': CE;

      /* tables */
      'awc-table-container': CE;
      'awc-table': CE;
      'awc-table-head': CE;
      'awc-table-body': CE;
      'awc-table-foot': CE;
      'awc-table-row': CE;
      'awc-table-cell': CE;
      'awc-table-sort-label': CE;
      'awc-table-pagination': CE;

      /* inputs */
      'awc-segmented-button-set': CE;
      'awc-segmented-button': CE;
      'awc-select': CE;
      'awc-select-option': CE;

      /* the showcase kit's own control bar */
      'awc-showcase-dock': CE;
    }
  }
}

export {};

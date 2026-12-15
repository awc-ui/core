/**
 * Typings for the raw custom elements.
 *
 * This app renders `awc-*` tags directly rather than importing a wrapper
 * package. The wrappers are lovely, but every one of them imports
 * `@awc-ui/core`, which drags Stencil's lazy loader into the Vite bundle — and
 * a bundled loader looks for its entry chunks under `assets/`, where the build
 * never wrote them. That was measured on the docs site first (see
 * `scripts/sync-runtime.mjs`) and is why the components arrive from a classic
 * `<script>` in `index.html` that injects a module one.
 *
 * TWO THINGS ARE DECLARED HERE, and only two.
 *
 * `svelteHTML.IntrinsicElements` lists the tags. Props are typed loosely on
 * purpose: the authority for every prop name is the component's own readme
 * under `packages/core/src/components`, not a mirror here that would silently
 * rot against it. Object-valued props (`series`, `nodes`, `data`) have no
 * attribute form at all and are assigned through the `objectProps` action — see
 * `src/lib/elements.ts`.
 *
 * `HTMLAttributes` gains the library's `md*` events. Svelte's `on:` directive
 * is a real `addEventListener` and works on any element for any event name, but
 * its TYPES only know the standard DOM events — so `on:mdClick` on a plain
 * `<nav>` (which is where the section nav listens, because the event bubbles
 * from the buttons inside it) is a type error without this. They are declared
 * on HTMLAttributes rather than per-tag precisely because they bubble: the
 * whole point of listening on the container is that the emitter is a
 * descendant.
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

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface HTMLAttributes<T> {
      'on:mdClick'?: (event: CustomEvent<{ href?: string; originalEvent?: MouseEvent | KeyboardEvent }>) => void;
      'on:mdSelect'?: (event: CustomEvent<{ href?: string; originalEvent?: MouseEvent | KeyboardEvent }>) => void;
      'on:mdSortChange'?: (event: CustomEvent<{ column: string; order: 'asc' | 'desc' | 'none' }>) => void;
      'on:mdPageChange'?: (event: CustomEvent<{ page: number }>) => void;
      'on:mdRowsPerPageChange'?: (event: CustomEvent<{ rowsPerPage: number }>) => void;
      'on:mdBarClick'?: (event: CustomEvent<{ dataIndex: number }>) => void;
      'on:mdChange'?: (event: CustomEvent<unknown>) => void;
    }
  }
}

export {};

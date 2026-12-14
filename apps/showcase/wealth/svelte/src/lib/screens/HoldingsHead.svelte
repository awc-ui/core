<!--
  The header row, shared by both holdings tables.

  The sort labels carry no `active` / `order`: `awc-table` already declares
  `sort-by` / `sort-order` and pushes both down into every label on sync, so
  anything written here could only ever disagree with it.
-->
<script lang="ts">
  import type { Column } from './holdings';

  export let columns: Column<string>[];
</script>

<awc-table-head>
  <awc-table-row rowgroup="head">
    {#each columns as column (column.label)}
      <awc-table-cell head scope="col" numeric={column.numeric || undefined}>
        {#if column.key}
          <awc-table-sort-label
            column={column.key}
            default-order={column.numeric ? 'desc' : 'asc'}
            icon-position={column.numeric ? 'start' : 'end'}
          >
            {column.label}
          </awc-table-sort-label>
        {:else}
          {column.label}
        {/if}
      </awc-table-cell>
    {/each}
  </awc-table-row>
</awc-table-head>

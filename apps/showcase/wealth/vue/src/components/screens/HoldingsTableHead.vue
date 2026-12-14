<!--
  The header row, shared by both holdings tables.

  The sort labels carry no `active` / `order`: `awc-table` already declares
  `sort-by` / `sort-order` and pushes both down into every label on sync, so
  anything written here could only ever disagree with it.
-->
<script setup lang="ts">
import type { Column } from './holdings';

defineProps<{ columns: Column<string>[] }>();
</script>

<template>
  <awc-table-head>
    <awc-table-row rowgroup="head">
      <awc-table-cell
        v-for="column in columns"
        :key="column.label"
        head
        scope="col"
        :numeric="column.numeric || undefined"
      >
        <awc-table-sort-label
          v-if="column.key"
          :column="column.key"
          :default-order="column.numeric ? 'desc' : 'asc'"
          :icon-position="column.numeric ? 'start' : 'end'"
        >
          {{ column.label }}
        </awc-table-sort-label>
        <template v-else>{{ column.label }}</template>
      </awc-table-cell>
    </awc-table-row>
  </awc-table-head>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { OrgNode } from '~/lib/types';

const props = defineProps<{ nodes: OrgNode[] }>();

const objectProps = computed(() => ({ nodes: props.nodes }));
</script>

<template>
  <awc-organization-chart v-awc="{ props: objectProps }"></awc-organization-chart>
</template>

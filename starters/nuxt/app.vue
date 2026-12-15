<template>
  <div>
    <awc-app-bar headline="Acme Analytics" subtitle="Overview">
      <awc-switch ref="themeSwitch" slot="trailing" aria-label="Dark mode"></awc-switch>
    </awc-app-bar>

    <main style="padding:24px;font-family:system-ui,sans-serif;display:grid;gap:20px;max-width:840px;margin:0 auto">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px">
        <awc-card variant="elevated">
          <div style="padding:16px;display:grid;gap:4px">
            <span style="font:var(--md-sys-typescale-label-large);color:var(--md-sys-color-on-surface-variant)">Revenue</span>
            <span style="font:var(--md-sys-typescale-headline-medium)">$48.2k</span>
            <span style="font:var(--md-sys-typescale-body-small);color:var(--md-sys-color-primary)">+12% vs last month</span>
          </div>
        </awc-card>
        <awc-card variant="filled">
          <div style="padding:16px;display:grid;gap:4px">
            <span style="font:var(--md-sys-typescale-label-large);color:var(--md-sys-color-on-surface-variant)">Active users</span>
            <span style="font:var(--md-sys-typescale-headline-medium)">1,284</span>
            <span style="font:var(--md-sys-typescale-body-small);color:var(--md-sys-color-primary)">+4.6% vs last month</span>
          </div>
        </awc-card>
      </div>

      <awc-card variant="outlined">
        <div style="padding:16px">
          <awc-line-chart
            ref="chart"
            label="Sessions"
            subtitle="Last 8 weeks"
            curve="monotone"
            area
            legend="none"
            style="block-size:260px"
          ></awc-line-chart>
        </div>
      </awc-card>

      <awc-table-container>
        <awc-table column-template="2fr 1fr 1fr" label="Recent invoices" striped>
          <awc-table-head>
            <awc-table-row rowgroup="head">
              <awc-table-cell head scope="col">Client</awc-table-cell>
              <awc-table-cell head scope="col" numeric>Amount</awc-table-cell>
              <awc-table-cell head scope="col">Status</awc-table-cell>
            </awc-table-row>
          </awc-table-head>
          <awc-table-body>
            <awc-table-row value="inv-1">
              <awc-table-cell>Acme Corp</awc-table-cell>
              <awc-table-cell numeric>$1,200</awc-table-cell>
              <awc-table-cell>Paid</awc-table-cell>
            </awc-table-row>
            <awc-table-row value="inv-2">
              <awc-table-cell>Globex</awc-table-cell>
              <awc-table-cell numeric>$860</awc-table-cell>
              <awc-table-cell>Pending</awc-table-cell>
            </awc-table-row>
            <awc-table-row value="inv-3">
              <awc-table-cell>Initech</awc-table-cell>
              <awc-table-cell numeric>$2,400</awc-table-cell>
              <awc-table-cell>Paid</awc-table-cell>
            </awc-table-row>
          </awc-table-body>
        </awc-table>
      </awc-table-container>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';

useHead({
  title: 'AWC UI Starter — Nuxt',
  bodyAttrs: {
    style: 'margin:0;background:var(--md-sys-color-background);color:var(--md-sys-color-on-background)',
  },
});

const chart = ref<any>(null);
const themeSwitch = ref<HTMLElement | null>(null);

onMounted(() => {
  // Objects/arrays have no attribute form — set the chart data as JS properties.
  if (chart.value) {
    chart.value.xAxis = { data: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'], scale: 'category' };
    chart.value.series = [{ label: 'Sessions', data: [320, 410, 380, 520, 490, 610, 580, 700] }];
    chart.value.yAxis = { min: 0 };
  }

  // Dark mode: data-theme="dark" on <html> swaps the token palette.
  themeSwitch.value?.addEventListener('mdChange', (e) => {
    const selected = (e as CustomEvent<{ selected: boolean }>).detail.selected;
    document.documentElement.setAttribute('data-theme', selected ? 'dark' : 'light');
  });
});
</script>

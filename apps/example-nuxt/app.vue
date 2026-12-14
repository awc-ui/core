<script setup lang="ts">
const checked = ref(true);

function updateChecked(event: Event) {
  checked.value = (event as CustomEvent<{ checked: boolean }>).detail.checked;
}
</script>

<template>
  <main style="padding:40px;font-family:system-ui,sans-serif;display:grid;gap:20px;max-width:640px">
    <h1 style="margin:0">AWC UI — Nuxt SSR (DSD)</h1>
    <p style="margin:0;color:#555">Rendered on the server with Declarative Shadow DOM, hydrated on the client.</p>
    <awc-card variant="elevated">
      <div style="padding:20px;display:grid;gap:16px">
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
          <awc-button variant="filled">Filled</awc-button>
          <awc-button variant="outlined">Outlined</awc-button>
          <awc-badge value="3"></awc-badge>
        </div>
        <awc-checkbox :checked="checked" @mdChange="updateChecked">Server-checked</awc-checkbox>
        <p v-if="!checked" style="margin:0">Selection cleared.</p>
      </div>
    </awc-card>
  </main>
</template>

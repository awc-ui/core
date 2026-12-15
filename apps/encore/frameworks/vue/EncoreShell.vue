<!-- Generated from src/shell.js by scripts/generate-framework-shells.mjs. Edit the shell source. -->
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { mountEncore } from '../../src/app.js';
const root = ref(null);
let dispose;
onMounted(() => { dispose = mountEncore(root.value, { framework: 'vue' }); });
onBeforeUnmount(() => dispose?.());
</script>
<template><div ref="root" class="encore-framework-host"><a class="skip-link" href="#main">Skip to content</a>
    <header class="site-header"><awc-app-bar variant="small">
      <a slot="leading" class="brand" href="#/discover" aria-label="Encore home"><span class="brand-symbol" aria-hidden="true">e</span>encore<span class="brand-dot">.</span></a>
      <nav slot="headline" class="desktop-nav" aria-label="Main navigation"><awc-button href="#/discover" data-nav="discover" variant="text">Discover</awc-button><awc-button href="#/saved" data-nav="saved" variant="text">Saved shows</awc-button><awc-button href="#/tickets" data-nav="tickets" variant="text" icon="confirmation_number">My tickets</awc-button></nav>
      <div slot="trailing" class="header-actions"><awc-select id="framework" label="Framework" value="vue" variant="outlined"><awc-select-option value="html">HTML</awc-select-option><awc-select-option value="react">React</awc-select-option><awc-select-option value="vue">Vue</awc-select-option><awc-select-option value="angular">Angular</awc-select-option><awc-select-option value="svelte">Svelte</awc-select-option></awc-select>
      <awc-tooltip text="Appearance"><awc-icon-button data-action="appearance" icon="tune" aria-label="Appearance"></awc-icon-button></awc-tooltip></div>
    </awc-app-bar></header>
    <awc-progress-indicator id="action-progress" class="action-progress" variant="linear" indeterminate label="Working" hidden></awc-progress-indicator>
    <main id="main" tabindex="-1"></main>
    <footer class="site-footer"><a class="brand" href="#/discover">encore.</a><p>Demo shows and checkout. No payment is taken.</p><a href="https://awc-ui.dev/" target="_blank" rel="noreferrer">Made with AWC UI ↗</a></footer>
    <awc-navigation-bar class="mobile-nav" label-behavior="always" aria-label="Main navigation"><awc-navigation-tab label="Discover" icon="explore" href="#/discover"></awc-navigation-tab><awc-navigation-tab label="Saved" icon="favorite" href="#/saved"></awc-navigation-tab><awc-navigation-tab label="My tickets" icon="confirmation_number" href="#/tickets"></awc-navigation-tab></awc-navigation-bar>
    <awc-side-sheet id="appearance" variant="modal" headline="Make it yours" side="end" closeable aria-label="Appearance settings">
      <div class="settings-content"><p class="muted">The same AWC components, your kind of atmosphere.</p>
      <awc-select label="Theme" data-pref="theme" value="light" full-width><awc-select-option value="light">Light</awc-select-option><awc-select-option value="dark">Dark</awc-select-option><awc-select-option value="system">System</awc-select-option></awc-select>
      <awc-select label="Accent colour" data-pref="accent" value="violet" full-width><awc-select-option value="violet">Electric violet</awc-select-option><awc-select-option value="rose">Backstage rose</awc-select-option><awc-select-option value="teal">Midnight teal</awc-select-option></awc-select>
      <awc-list label="Layout" interaction-mode="multi-action"><awc-list-item headline="Compact spacing" supporting-text="A little more room for the shows."><awc-switch slot="trailing" data-pref="compact" aria-label="Compact spacing"></awc-switch></awc-list-item><awc-list-item headline="Right-to-left layout" supporting-text="Explore the library’s RTL support."><awc-switch slot="trailing" data-pref="direction" aria-label="Right-to-left layout"></awc-switch></awc-list-item></awc-list>
      <awc-divider></awc-divider><p class="muted">Built with AWC UI web components in five real framework builds.</p><awc-button href="https://awc-ui.dev/showcase/encore/" target="_blank" variant="outlined" trailing-icon="open_in_new">Explore the components</awc-button></div>
    </awc-side-sheet>
    <awc-dialog id="cancel-dialog" headline="Cancel this demo booking?" icon="confirmation_number" scrim-dismissible="false"><p>Your tickets will move to Cancelled and become available to book again.</p><p class="muted">This is a demo. No payment or refund is processed.</p><awc-button slot="actions" data-action="keep-booking" variant="text">Keep tickets</awc-button><awc-button slot="actions" data-action="confirm-cancel" variant="filled">Cancel booking</awc-button></awc-dialog>
    <awc-snackbar id="notice" closeable position="bottom" auto-hide-duration="5500"></awc-snackbar></div></template>

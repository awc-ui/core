<!-- Generated from src/shell.js by scripts/generate-framework-shells.mjs. Edit the shell source. -->
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { mountFrame } from '../../src/app.js';
const root = ref(null);
let dispose;
onMounted(() => { dispose = mountFrame(root.value, { framework: 'vue' }); });
onBeforeUnmount(() => dispose?.());
</script>
<template><div ref="root" class="frame-framework-host">
    <awc-app-bar id="topbar" variant="search" class="topbar">
      <div slot="leading" class="brand-cluster">
        <awc-tooltip text="Toggle navigation" position="bottom"><awc-icon-button icon="menu" aria-label="Toggle navigation" data-action="navigation" id="nav-toggle"></awc-icon-button></awc-tooltip>
        <a class="brand" href="#/home" data-route="home" aria-label="Frame home"><span class="brand-mark"><span class="symbol" aria-hidden="true">play_arrow</span></span><span>frame<span class="brand-dot">.</span></span></a>
        <awc-select id="framework-selector" class="framework-selector" label="Framework" aria-label="Framework" density="-2" value="vue" variant="outlined">
          <awc-select-option value="html">HTML</awc-select-option><awc-select-option value="react">React</awc-select-option><awc-select-option value="vue">Vue</awc-select-option><awc-select-option value="angular">Angular</awc-select-option><awc-select-option value="svelte">Svelte</awc-select-option>
        </awc-select>
      </div>
      <awc-search slot="search" id="search" layout="docked" trigger="bar" full-width placeholder="Search videos, creators, and more" input-aria-label="Search videos" debounce="120" max-block-size="65vh">
        <div slot="results" id="search-results"></div>
      </awc-search>
      <div slot="trailing" class="top-actions">
        <awc-button variant="tonal" icon="add" data-action="upload" id="create-button">Create</awc-button>
        <awc-tooltip text="Appearance and components" position="bottom"><awc-icon-button icon="tune" aria-label="Appearance and components" data-action="appearance" id="appearance-trigger"></awc-icon-button></awc-tooltip>
        <awc-tooltip text="Your profile" position="bottom"><awc-icon-button icon="person" aria-label="Your profile" data-action="profile" id="profile-trigger" class="profile-button"></awc-icon-button></awc-tooltip>
      </div>
    </awc-app-bar>
    <awc-progress-indicator id="action-progress" class="action-progress" variant="linear" indeterminate label="Working" hidden></awc-progress-indicator>
    <div class="app-layout">
      <aside id="sidebar" class="sidebar">
        <awc-navigation-rail id="rail" variant="expanded" active-index="0" label="Main navigation">
          <awc-navigation-rail-tab icon="home" label="Home" value="home" href="#/home"></awc-navigation-rail-tab><awc-navigation-rail-tab icon="explore" label="Explore" value="explore" href="#/explore"></awc-navigation-rail-tab><awc-navigation-rail-tab icon="subscriptions" label="Subscriptions" value="subscriptions" href="#/subscriptions"></awc-navigation-rail-tab><awc-navigation-rail-tab icon="video_library" label="Your library" value="library" href="#/library"></awc-navigation-rail-tab><awc-navigation-rail-tab icon="history" label="History" value="history" href="#/history"></awc-navigation-rail-tab><awc-navigation-rail-tab icon="schedule" label="Watch later" value="saved" href="#/saved"></awc-navigation-rail-tab><awc-navigation-rail-tab icon="thumb_up" label="Liked videos" value="liked" href="#/liked"></awc-navigation-rail-tab>
          <div slot="footer" class="sidebar-footer">
            <awc-divider></awc-divider>
            <div class="sidebar-section-heading">Subscriptions <span id="subscription-count"></span></div>
            <div id="sidebar-channels"></div>
            <awc-divider></awc-divider>
            <awc-card class="library-callout" variant="filled">
              <span class="callout-icon"><span class="symbol" aria-hidden="true">widgets</span></span>
              <strong>Small components.<br>Big possibilities.</strong>
              <p>Built with AWC UI.</p>
              <awc-button variant="text" trailing-icon="arrow_outward" data-action="appearance">Explore the details</awc-button>
            </awc-card>
            <p class="sidebar-legal">A little more worth watching.<br><span>Frame · An AWC UI showcase</span></p>
          </div>
        </awc-navigation-rail>
      </aside>
      <main id="main" tabindex="-1"></main>
    </div>
    <awc-navigation-bar id="mobile-nav" aria-label="Mobile navigation" manual-activation>
      <awc-navigation-tab icon="home" label="Home"></awc-navigation-tab><awc-navigation-tab icon="explore" label="Explore"></awc-navigation-tab><awc-navigation-tab icon="subscriptions" label="Subscriptions"></awc-navigation-tab><awc-navigation-tab icon="video_library" label="Library"></awc-navigation-tab>
    </awc-navigation-bar>
    <awc-snackbar id="toast" position="bottom" closeable auto-hide-duration="6000"></awc-snackbar>
    <awc-menu id="video-menu" placement="bottom-end" variant="standard" quick>
      <awc-menu-item id="menu-save" headline="Save to Watch later" data-action="menu-save"><span slot="leading-icon" class="symbol">schedule</span></awc-menu-item>
      <awc-menu-item headline="Visit channel" data-action="menu-channel"><span slot="leading-icon" class="symbol">account_circle</span></awc-menu-item>
      <awc-menu-item headline="Share video" data-action="menu-share"><span slot="leading-icon" class="symbol">share</span></awc-menu-item>
    </awc-menu>
    <awc-menu id="sort-menu" anchor="sort-button" placement="bottom-end" variant="standard" quick>
      <awc-menu-item headline="Recommended" type="radio" selected data-action="sort-recommended"></awc-menu-item>
      <awc-menu-item headline="Most viewed" type="radio" data-action="sort-popular"></awc-menu-item>
    </awc-menu>
    <awc-side-sheet id="appearance" variant="modal" headline="Make it yours" aria-label="Appearance and component showcase">
      <div class="settings-intro">One library. Your point of view.<p>See AWC UI’s design tokens transform the entire experience.</p></div>
      <section class="setting-section"><h3>Appearance</h3><awc-segmented-button-set class="choice-row" id="theme-choices" aria-label="Theme">
        <awc-segmented-button value="light" icon="light_mode" label="Light" data-theme-choice="light" ></awc-segmented-button><awc-segmented-button value="dark" icon="dark_mode" label="Dark" data-theme-choice="dark" selected></awc-segmented-button><awc-segmented-button value="system" icon="desktop_windows" label="System" data-theme-choice="system" ></awc-segmented-button>
      </awc-segmented-button-set></section>
      <section class="setting-section"><h3>Accent color</h3><awc-segmented-button-set class="choice-row" id="accent-choices" aria-label="Accent color">
        <awc-segmented-button value="red" label="Red" data-accent-choice="red" selected></awc-segmented-button><awc-segmented-button value="violet" label="Violet" data-accent-choice="violet" ></awc-segmented-button><awc-segmented-button value="blue" label="Blue" data-accent-choice="blue" ></awc-segmented-button>
      </awc-segmented-button-set></section>
      <awc-divider></awc-divider>
      <awc-list class="settings-list" label="Playback and layout preferences" interaction-mode="multi-action">
        <awc-list-item headline="Compact layout" supporting-text="A little more in every view." lines="2"><awc-switch slot="trailing" data-pref="compact" aria-label="Compact layout"></awc-switch></awc-list-item>
        <awc-list-item headline="Expressive motion" supporting-text="Ripple feedback and shape changes." lines="2"><awc-switch slot="trailing" data-pref="motion" aria-label="Expressive motion"></awc-switch></awc-list-item>
        <awc-list-item headline="Autoplay next video" supporting-text="Keep the good things going." lines="2"><awc-switch slot="trailing" data-pref="autoplay" aria-label="Autoplay next video"></awc-switch></awc-list-item>
      </awc-list>
      <awc-divider></awc-divider>
      <section class="component-story"><span class="eyebrow">Under the surface</span><h3>Native web components.<br>Working together.</h3><p>This app uses AWC UI for its navigation, search, cards, inputs, menus, dialogs, and feedback.</p><div id="component-census"></div><a href="https://awc-ui.dev" target="_blank" rel="noreferrer">Read the AWC UI documentation ↗</a></section>
    </awc-side-sheet>
    <awc-dialog id="share-dialog" headline="Share a good find" icon="share">
      <p>Send this video to someone who would love it.</p>
      <awc-text-field id="share-url" label="Video link" name="videoLink" readonly variant="outlined"></awc-text-field>
      <p class="muted">Local videos are only available in this browser. A local preview link works on this computer; deploy Frame to share its demo videos with others.</p>
      <awc-button slot="actions" variant="text" data-action="close-share">Close</awc-button><awc-button slot="actions" data-action="copy-link" icon="content_copy"><awc-progress-indicator slot="loader" variant="circular" indeterminate size="24" label="Copying link"></awc-progress-indicator>Copy link</awc-button>
    </awc-dialog>
    <awc-dialog id="upload-dialog" headline="Add your perspective" icon="video_call">
      <p>Add a video to your personal Frame library. The file stays in this browser; it isn’t uploaded to a server.</p>
      <div id="import-progress" class="import-progress" hidden><awc-progress-indicator variant="linear" indeterminate label="Saving video to this browser"></awc-progress-indicator><p>Saving your video in this browser… You can close this dialog while it finishes.</p></div>
      <form id="upload-form">
        <awc-card variant="outlined" class="file-drop" id="file-drop"><span class="symbol" aria-hidden="true">cloud_upload</span><strong id="file-label">Choose a video to get started</strong><span>MP4, WebM, or MOV · up to 100 MB</span><awc-button variant="tonal" data-action="choose-file">Select file</awc-button><input id="file-input" type="file" accept="video/mp4,video/webm,video/quicktime" hidden></awc-card>
        <awc-text-field id="upload-title" label="Video title" name="title" required max-length="120" variant="outlined"></awc-text-field>
        <awc-text-field id="upload-description" label="Description" name="description" multiline="auto-grow" max-length="1000" variant="outlined"></awc-text-field>
        <p id="upload-error" class="form-error" role="alert"></p>
      </form>
      <awc-button slot="actions" variant="text" data-action="close-upload">Cancel</awc-button><awc-button slot="actions" id="upload-submit" data-action="submit-upload"><awc-progress-indicator slot="loader" variant="circular" indeterminate size="24" label="Saving video"></awc-progress-indicator>Add to library</awc-button>
    </awc-dialog>
    <awc-dialog id="profile-dialog" headline="Your space on Frame">
      <div class="profile-summary"><awc-avatar initials="YO" size="large"></awc-avatar><div><strong>Curious by nature</strong><p>Your personal demo profile</p></div></div>
      <p>Likes, saved videos, subscriptions, comments, and your own videos are stored in this browser.</p><p class="muted">The discovery feed uses fictional creators and editorial titles. Sample playback footage is credited on every watch page.</p>
      <awc-button slot="actions" variant="text" data-action="close-profile">Close</awc-button><awc-button slot="actions" data-action="profile-library">Your library</awc-button>
    </awc-dialog>
    <awc-dialog id="clear-dialog" headline="Clear your watch history?" icon="history">
      <p>This removes your watch history from this browser. Your liked and saved videos will stay in your library.</p>
      <awc-button slot="actions" variant="text" data-action="cancel-clear">Cancel</awc-button><awc-button slot="actions" data-action="confirm-clear">Clear history</awc-button>
    </awc-dialog></div></template>

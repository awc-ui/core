<template>
  <div class="app" :data-theme="dark ? 'dark' : undefined">
    <div class="content">
      <h1>AWC UI Vue Integration</h1>
      <p class="subtitle">All 34 Material Design 3 components</p>

      <section class="catalog-theme-sample">
        <awc-button variant="tonal" @click="toggleTheme">
          {{ dark ? '☀️ Light Mode' : '🌙 Dark Mode' }}
        </awc-button>
      </section>

      <section>
        <h2>Buttons</h2>
        <div class="catalog-button-samples">
          <awc-button variant="filled">Filled</awc-button>
          <awc-button variant="outlined">Outlined</awc-button>
          <awc-button variant="text">Text</awc-button>
          <awc-button variant="elevated">Elevated</awc-button>
          <awc-button variant="tonal">Tonal</awc-button>
          <awc-button variant="filled" icon="add">With Icon</awc-button>
          <awc-button variant="filled" :disabled="true">Disabled</awc-button>
          <awc-button variant="filled" loading>Loading</awc-button>
        </div>
      </section>

      <section>
        <h2>Icon Buttons</h2>
        <div class="catalog-icon-samples">
          <awc-icon-button variant="standard" icon="favorite"></awc-icon-button>
          <awc-icon-button variant="filled" icon="favorite"></awc-icon-button>
          <awc-icon-button variant="outlined" icon="favorite"></awc-icon-button>
          <awc-icon-button variant="tonal" icon="favorite"></awc-icon-button>
        </div>
      </section>

      <section>
        <h2>FABs</h2>
        <div class="catalog-fab-samples">
          <div class="catalog-fab-sample"><awc-fab variant="primary" icon="add"></awc-fab></div>
          <div class="catalog-fab-sample catalog-fab-sample--medium"><awc-fab variant="primary" size="medium" icon="add"></awc-fab></div>
          <div class="catalog-fab-sample"><awc-fab variant="secondary" icon="favorite"></awc-fab></div>
          <div class="catalog-fab-sample catalog-fab-sample--extended"><awc-fab variant="primary" icon="add" label="Create"></awc-fab></div>
        </div>
      </section>

      <section>
        <h2>Text Fields</h2>
        <div class="catalog-field-samples">
          <div class="catalog-field-sample"><awc-text-field variant="filled" label="Filled"></awc-text-field></div>
          <div class="catalog-field-sample"><awc-text-field variant="outlined" label="Outlined"></awc-text-field></div>
        </div>
      </section>

      <section>
        <h2>Select</h2>
        <div class="catalog-field-samples">
          <div class="catalog-field-sample catalog-field-sample--select">
            <awc-select label="Color" variant="filled">
              <awc-select-option value="red">Red</awc-select-option>
              <awc-select-option value="green">Green</awc-select-option>
              <awc-select-option value="blue">Blue</awc-select-option>
            </awc-select>
          </div>
          <div class="catalog-field-sample catalog-field-sample--select">
            <awc-select label="Size" variant="outlined">
              <awc-select-option value="s">Small</awc-select-option>
              <awc-select-option value="m">Medium</awc-select-option>
              <awc-select-option value="l">Large</awc-select-option>
            </awc-select>
          </div>
        </div>
      </section>

      <section>
        <h2>Checkboxes, Radio & Switch</h2>
        <div class="row">
          <div class="catalog-choice-sample">
            <awc-checkbox :checked="checked" @md-change="checked = $event.detail.checked"></awc-checkbox>
          </div>
          <div class="catalog-choice-sample">
            <awc-radio name="r" value="a"></awc-radio>
          </div>
          <div class="catalog-choice-sample">
            <awc-radio name="r" value="b"></awc-radio>
          </div>
          <div class="catalog-choice-sample catalog-choice-sample--switch">
            <awc-switch :selected="switched" @md-change="switched = $event.detail"></awc-switch>
          </div>
        </div>
      </section>

      <section>
        <h2>Chips</h2>
        <div class="row">
          <awc-chip variant="assist" label="Assist"></awc-chip>
          <awc-chip variant="filter" label="Filter"></awc-chip>
          <awc-chip variant="input" label="Input" :removable="true"></awc-chip>
          <awc-chip variant="filter" label="Selected" :selected="true"></awc-chip>
        </div>
      </section>

      <section>
        <h2>Progress Indicators</h2>
        <div class="row">
          <awc-progress-indicator variant="circular" :value="70"></awc-progress-indicator>
          <awc-progress-indicator variant="circular" :indeterminate="true"></awc-progress-indicator>
          <div style="width:200px"><awc-progress-indicator variant="linear" :value="50"></awc-progress-indicator></div>
        </div>
      </section>

      <section>
        <h2>Slider</h2>
        <div class="row" style="width:420px">
          <awc-slider :min="0" :max="100" :value="40"></awc-slider>
          <awc-slider :range="true" :value-start="20" :value-end="70"></awc-slider>
        </div>
      </section>

      <section>
        <h2>Dialog & Snackbar</h2>
        <div class="row">
          <awc-button variant="outlined" @click="dialogOpen = !dialogOpen">
            {{ dialogOpen ? 'Close Dialog' : 'Open Dialog' }}
          </awc-button>
          <awc-dialog :open="dialogOpen" headline="Demo Dialog">
            <p>This is a static dialog preview.</p>
            <div slot="actions">
              <awc-button variant="text" @click="dialogOpen = false">Cancel</awc-button>
              <awc-button variant="filled" @click="dialogOpen = false">Confirm</awc-button>
            </div>
          </awc-dialog>
          <awc-button variant="outlined" @click="snackbarOpen = !snackbarOpen">
            {{ snackbarOpen ? 'Hide Snackbar' : 'Show Snackbar' }}
          </awc-button>
          <awc-snackbar :open="snackbarOpen" message="File saved successfully" action="Undo"></awc-snackbar>
        </div>
      </section>

      <section>
        <h2>Cards</h2>
        <div class="row" style="align-items:flex-start">
          <awc-card v-for="v in ['elevated','filled','outlined']" :key="v" :variant="v" style="width:180px">
            <div slot="header" style="padding:16px 16px 0;font-weight:500;text-transform:capitalize">{{ v }}</div>
            <p style="padding:16px;margin:0;font-size:14px;color:var(--md-sys-color-on-surface-variant)">Vue card content</p>
          </awc-card>
        </div>
      </section>

      <section>
        <h2>Navigation Bar</h2>
        <div style="width:400px">
          <awc-navigation-bar>
            <awc-navigation-tab label="Home" icon="home" :active="true"></awc-navigation-tab>
            <awc-navigation-tab label="Search" icon="search"></awc-navigation-tab>
            <awc-navigation-tab label="Profile" icon="person"></awc-navigation-tab>
          </awc-navigation-bar>
        </div>
      </section>

      <section>
        <h2>Tabs</h2>
        <div style="width:460px">
          <awc-tabs active-tab-index="1">
            <awc-tab label="Overview" icon="dashboard"></awc-tab>
            <awc-tab label="Details" icon="info" :active="true"></awc-tab>
            <awc-tab label="Settings" icon="settings"></awc-tab>
          </awc-tabs>
        </div>
      </section>

      <section>
        <h2>App Bar — Top</h2>
        <div style="border:1px solid var(--md-sys-color-outline-variant)">
          <awc-app-bar title-alignment="center" headline="Inbox">
            <awc-icon-button slot="leading" icon="menu"></awc-icon-button>
            <awc-icon-button slot="trailing" icon="search"></awc-icon-button>
          </awc-app-bar>
        </div>
      </section>

      <section>
        <h2>Date Picker</h2>
        <div style="width:260px">
          <awc-date-picker label="Meeting Date" value="2026-03-12"></awc-date-picker>
        </div>
      </section>

      <section>
        <h2>List, Menu & Sub Menu Item</h2>
        <div class="row" style="align-items:flex-start">
          <div style="width:320px">
            <awc-list>
              <awc-list-item headline="Profile" supporting-text="Manage account" leading-icon="person"></awc-list-item>
              <awc-divider></awc-divider>
              <awc-list-item headline="Notifications" supporting-text="Push and email settings" trailing-icon="chevron_right"></awc-list-item>
            </awc-list>
          </div>
          <div>
            <awc-button id="menu-anchor" variant="outlined" @click="menuOpen = !menuOpen">
              {{ menuOpen ? 'Close Menu' : 'Open Menu' }}
            </awc-button>
            <awc-menu anchor="menu-anchor" :open="menuOpen" placement="bottom-start">
              <awc-menu-item headline="Edit" leading-icon="edit"></awc-menu-item>
              <awc-sub-menu-item headline="More options" leading-icon="more_horiz">
                <awc-menu slot="submenu">
                  <awc-menu-item headline="Archive"></awc-menu-item>
                  <awc-menu-item headline="Delete"></awc-menu-item>
                </awc-menu>
              </awc-sub-menu-item>
            </awc-menu>
          </div>
        </div>
      </section>

      <section>
        <h2>Badge & Tooltip</h2>
        <div class="row">
          <div style="position:relative;display:inline-block">
            <awc-icon-button icon="mail"></awc-icon-button>
            <awc-badge value="14" :max="99"></awc-badge>
          </div>
          <awc-tooltip content="This is a rich tooltip" headline="Tooltip title" variant="rich">
            <awc-button variant="tonal">Hover target</awc-button>
          </awc-tooltip>
        </div>
      </section>

      <section>
        <h2>Navigation Rail</h2>
        <div class="row" style="align-items:flex-start;min-height:260px">
          <awc-navigation-rail alignment="top" :has-fab="true">
            <awc-fab slot="fab" icon="add" size="small"></awc-fab>
            <awc-navigation-rail-tab label="Home" icon="home" :active="true"></awc-navigation-rail-tab>
            <awc-navigation-rail-tab label="Search" icon="search"></awc-navigation-rail-tab>
            <awc-navigation-rail-tab label="Profile" icon="person" :badge="true" badge-value="2"></awc-navigation-rail-tab>
          </awc-navigation-rail>
        </div>
      </section>

      <section>
        <h2>Bottom App Bar & Bottom Sheet</h2>
        <div style="display:grid;gap:16px">
          <div>
            <awc-button variant="outlined" @click="bottomSheetOpen = !bottomSheetOpen">
              {{ bottomSheetOpen ? 'Close Bottom Sheet' : 'Open Bottom Sheet' }}
            </awc-button>
          </div>
          <awc-navigation-bar>
            <awc-navigation-tab label="Home" icon="home" active></awc-navigation-tab>
            <awc-navigation-tab label="Search" icon="search"></awc-navigation-tab>
            <awc-navigation-tab label="Favorites" icon="favorite"></awc-navigation-tab>
          </awc-navigation-bar>
          <awc-bottom-sheet :open="bottomSheetOpen" variant="standard" headline="Quick actions" @md-close="bottomSheetOpen = false">
            <awc-list>
              <awc-list-item headline="Share" leading-icon="share"></awc-list-item>
              <awc-list-item headline="Save" leading-icon="bookmark"></awc-list-item>
            </awc-list>
          </awc-bottom-sheet>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

const dark = ref(false);
const checked = ref(false);
const switched = ref(false);
const dialogOpen = ref(false);
const menuOpen = ref(false);
const bottomSheetOpen = ref(false);
const snackbarOpen = ref(false);

function toggleTheme() {
  dark.value = !dark.value;
  document.documentElement.setAttribute('data-theme', dark.value ? 'dark' : '');
  document.documentElement.style.backgroundColor = dark.value ? 'var(--md-sys-color-background)' : '';
}

</script>

<style>
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; background-color: var(--md-sys-color-background, #FFFBFE); }

.app { background-color: var(--md-sys-color-background); color: var(--md-sys-color-on-background); min-height: 100vh; }
.content { padding: 24px; font-family: Roboto, sans-serif; max-width: 900px; }

h1 { font-size: 32px; font-weight: 400; margin-bottom: 8px; }
.subtitle { color: var(--md-sys-color-on-surface-variant); margin-bottom: 32px; }
h2 { font-size: 22px; font-weight: 400; margin-bottom: 16px; }
section { margin-bottom: 32px; }
.row { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
</style>

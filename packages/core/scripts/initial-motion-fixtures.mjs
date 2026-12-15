const image = 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2740%27%20height=%2740%27%3E%3Crect%20width=%2740%27%20height=%2740%27%20fill=%27navy%27/%3E%3C/svg%3E';

export const interactionFixture = `
  <section>
    <awc-button id="button-default">Default</awc-button>
    <awc-button id="button-filled" variant="filled">Filled</awc-button>
    <awc-button id="button-selected" toggle selected>Selected</awc-button>
    <awc-checkbox id="check" aria-label="Agree"></awc-checkbox>
    <awc-checkbox id="check-on" checked aria-label="Checked"></awc-checkbox>
    <awc-checkbox id="check-mixed" indeterminate aria-label="Mixed"></awc-checkbox>
    <awc-button-group variant="standard" aria-label="Sort options">
      <awc-button id="group-first">Name</awc-button><awc-button>Date</awc-button>
    </awc-button-group>
  </section>
  <section>
    <awc-list selection-mode="single-select" aria-label="Photos">
      <awc-list-item id="list-selected" selected leading-image="${image}">Selected photo</awc-list-item>
      <awc-list-item>Another photo</awc-list-item>
    </awc-list>
    <awc-table-toolbar id="toolbar-selected" num-selected="3"></awc-table-toolbar>
    <awc-skeleton id="skeleton-none" animation="none" width="100px" height="30px"></awc-skeleton>
  </section>
`;

export const publicMotionFixture = `
  <section>
    <button id="snapshot-trigger" type="button">Apply snapshot</button>
    <awc-text-field id="snapshot-field" class="consumer-field" label="Name"></awc-text-field>
    <awc-button-group id="snapshot-owner" variant="connected" aria-label="Sort options">
      <awc-button id="snapshot-child" variant="filled">Name</awc-button>
      <awc-button variant="filled">Date</awc-button>
    </awc-button-group>
  </section>
`;

export const ambientFixture = `
  <section>
    <awc-loading-indicator id="loading" label="Loading items"></awc-loading-indicator>
    <awc-progress-indicator id="progress-indeterminate" variant="circular" indeterminate></awc-progress-indicator>
    <awc-skeleton id="skeleton-pulse" animation="pulse" width="100px" height="18px"></awc-skeleton>
    <awc-skeleton id="skeleton-wave" animation="wave" width="100px" height="18px"></awc-skeleton>
    <awc-status-dot id="live" state="online" inline live label="Live"></awc-status-dot>
  </section>
`;

export const externalSearchFixture = `
  <button id="overlay-anchor" type="button">Search contacts</button>
  <awc-search id="external-search" layout="full-screen" trigger-for="#overlay-anchor" value="Ada">
    <p slot="results">Ada Lovelace</p>
  </awc-search>
`;

export const openPickerFixtures = [
  {
    label: 'color popover',
    html: '<awc-color-picker id="picker" variant="popover" open value="#426617"><button type="button" slot="trigger">Accent color</button></awc-color-picker>',
    panel: '[part="popover"]',
    close: 'close',
    entrance: 'md-color-picker-pop-in',
  },
  ...['modal', 'modal-input', 'docked'].map((variant) => ({
    label: `date ${variant}`,
    html: `<awc-date-picker id="picker" variant="${variant}" label="Due date" open value="2026-06-20"></awc-date-picker>`,
    panel: '[part="panel"]',
    initialMode: '[part="calendar"]',
    close: 'close',
    entrance: variant === 'docked' ? 'md-date-picker-selection-bloom-in' : 'md-date-picker-scale',
    ...(variant === 'modal' && { modeToggle: '[part="mode-toggle"]', nextMode: '[part="entry-input"]' }),
  })),
  ...['dial', 'input'].map((variant) => ({
    label: `time ${variant}`,
    html: `<awc-time-picker id="picker" variant="${variant}" label="Due time" open value="09:30"></awc-time-picker>`,
    panel: '[part="dialog"]',
    initialMode: variant === 'dial' ? '[part="dial"]' : '[part="input-hour"]',
    close: 'hide',
    entrance: 'md-time-picker-dialog-in',
    modeToggle: '[part="toggle-mode"]',
    nextMode: variant === 'dial' ? '[part="input-hour"]' : '[part="dial"]',
    modeAnimation: 'md-time-picker-mode-in',
  })),
];

export const catalogFixture = `
  ${interactionFixture}
  ${ambientFixture}
  <section>
    <awc-app-bar headline="Workspace"><awc-icon-button slot="leading" icon="menu" aria-label="Menu"></awc-icon-button></awc-app-bar>
    <awc-toolbar variant="floating"><awc-icon-button icon="edit" aria-label="Edit"></awc-icon-button></awc-toolbar>
  </section>
  <section>
    <awc-avatar initials="AL" label="Ada Lovelace"></awc-avatar>
    <awc-badge value="3"></awc-badge>
    <awc-card variant="filled"><h2>Project</h2><p>Project details</p></awc-card>
    <awc-chip variant="filter" selected>Assigned to me</awc-chip>
    <awc-divider></awc-divider>
    <awc-icon-button variant="filled" toggle selected icon="star" aria-label="Favourite"></awc-icon-button>
    <awc-meter value="72" label="CPU"></awc-meter>
    <awc-progress-indicator value="72" label="Download"></awc-progress-indicator>
    <awc-rating value="3" rating-label="Rating"></awc-rating>
    <awc-slider value="70" step="10" aria-label="Volume"></awc-slider>
    <awc-split-button label="Save" icon="save"><awc-menu-item slot="menu" headline="Save copy"></awc-menu-item></awc-split-button>
    <button type="button" style="position:relative">Ripple target<awc-ripple></awc-ripple></button>
  </section>
  <section>
    <awc-accordion default-expanded="0">
      <awc-accordion-item id="details" headline="Details" expanded><p>Project details</p></awc-accordion-item>
      <awc-accordion-item id="history" headline="History"><p>Recent changes</p></awc-accordion-item>
    </awc-accordion>
    <awc-breadcrumbs max-items="3">
      <awc-breadcrumb-item href="#root">Home</awc-breadcrumb-item>
      <awc-breadcrumb-item href="#team">Team</awc-breadcrumb-item>
      <awc-breadcrumb-item href="#work">Work</awc-breadcrumb-item>
      <awc-breadcrumb-item current>Project</awc-breadcrumb-item>
    </awc-breadcrumbs>
    <awc-stepper active="1" orientation="vertical">
      <awc-step label="Pick a project" completed><p>Choose a project.</p></awc-step>
      <awc-step label="Review" error error-text="Missing document"><p>Review details.</p></awc-step>
    </awc-stepper>
    <awc-navigation-bar active-index="1">
      <awc-navigation-tab label="Home" icon="home"></awc-navigation-tab>
      <awc-navigation-tab label="Files" icon="folder"></awc-navigation-tab>
    </awc-navigation-bar>
    <awc-navigation-rail active-index="1">
      <awc-navigation-rail-tab label="Home" icon="home" value="home"></awc-navigation-rail-tab>
      <awc-navigation-rail-tab label="Files" icon="folder" value="files"></awc-navigation-rail-tab>
    </awc-navigation-rail>
    <awc-segmented-button-set aria-label="File view">
      <awc-segmented-button value="list" selected>List</awc-segmented-button>
      <awc-segmented-button value="grid">Grid</awc-segmented-button>
    </awc-segmented-button-set>
    <awc-tabs id="workspace-tabs" active-tab-index="1" aria-label="Project views">
      <awc-tab label="Overview"></awc-tab><awc-tab label="Activity"></awc-tab>
    </awc-tabs>
    <awc-tab-panels for="workspace-tabs" sizing="active">
      <awc-tab-panel>Overview details</awc-tab-panel><awc-tab-panel>Activity details</awc-tab-panel>
    </awc-tab-panels>
  </section>
  <section>
    <awc-text-field label="Name" value="Ada" error error-text="Name is reserved"></awc-text-field>
    <awc-number-field label="Quantity" value="6" min="1" max="10"></awc-number-field>
    <awc-otp-field label="Code" value="123456"></awc-otp-field>
    <awc-radio name="period" value="week" checked aria-label="Week"></awc-radio>
    <awc-radio name="period" value="month" aria-label="Month"></awc-radio>
    <awc-switch selected aria-label="Notifications"></awc-switch>
    <awc-select value="de" label="Country">
      <awc-select-option value="fr">France</awc-select-option><awc-select-option value="de">Germany</awc-select-option>
    </awc-select>
    <awc-multi-select label="Countries">
      <awc-select-option value="fr">France</awc-select-option><awc-select-option value="de">Germany</awc-select-option>
    </awc-multi-select>
    <awc-autocomplete label="Search contacts" value="Ada"></awc-autocomplete>
    <awc-color-picker aria-label="Accent colour" value="#426617"></awc-color-picker>
    <awc-date-picker label="Due date" value="2026-06-20"></awc-date-picker>
    <awc-time-picker label="Due time" value="09:30"></awc-time-picker>
    <awc-transfer-list source-title="Available" target-title="Selected" items='[{"value":"one","label":"First choice"}]'></awc-transfer-list>
  </section>
  <section>
    <button id="menu-anchor" type="button">Options</button>
    <awc-menu anchor="menu-anchor" variant="standard" layout="grouped">
      <awc-menu-item-group label="Sort by">
        <awc-menu-item type="radio" headline="Name" selected></awc-menu-item>
        <awc-menu-item type="radio" headline="Date"></awc-menu-item>
      </awc-menu-item-group>
      <awc-sub-menu-item headline="More actions">
        <awc-menu slot="submenu"><awc-menu-item headline="Archive"></awc-menu-item></awc-menu>
      </awc-sub-menu-item>
    </awc-menu>
    <awc-fab id="create-fab" icon="add" aria-label="Create"></awc-fab>
    <awc-fab-menu anchor="create-fab" menu-label="Create">
      <awc-fab-menu-item icon="description" label="Document"></awc-fab-menu-item>
    </awc-fab-menu>
    <awc-bottom-sheet headline="Files"><p>New files</p></awc-bottom-sheet>
    <awc-dialog headline="Save project"><p>Save changes?</p><button slot="actions" type="button">Save</button></awc-dialog>
    ${externalSearchFixture}
    <awc-side-sheet headline="Filters"><p>Labels</p></awc-side-sheet>
    <awc-snackbar message="Changes saved"></awc-snackbar>
    <awc-tooltip text="Help with the project"><awc-icon-button icon="help" aria-label="Help"></awc-icon-button></awc-tooltip>
  </section>
  <section>
    <awc-table-container style="width: min(680px, 100%)">
      <awc-table label="Invoices" column-template="80px 2fr 1fr">
        <awc-table-head>
          <awc-table-row>
            <awc-table-cell head scope="col">Details</awc-table-cell>
            <awc-table-cell head scope="col"><awc-table-sort-label active order="desc">Project</awc-table-sort-label></awc-table-cell>
            <awc-table-cell head scope="col">Total</awc-table-cell>
          </awc-table-row>
        </awc-table-head>
        <awc-table-body>
          <awc-table-row expandable expanded selected value="invoice">
            <awc-table-cell><awc-table-expand-toggle></awc-table-expand-toggle></awc-table-cell>
            <awc-table-cell>Project</awc-table-cell>
            <awc-table-cell>$38</awc-table-cell>
            <p slot="expanded">Invoice details</p>
          </awc-table-row>
        </awc-table-body>
        <awc-table-foot><awc-table-row><awc-table-cell>Total</awc-table-cell><awc-table-cell></awc-table-cell><awc-table-cell>$38</awc-table-cell></awc-table-row></awc-table-foot>
      </awc-table>
    </awc-table-container>
    <awc-table-pagination count="30" page="1"></awc-table-pagination>
  </section>
  <section>
    <awc-area-chart style="width:300px;height:180px" label="Area chart"></awc-area-chart>
    <awc-bar-chart style="width:300px;height:180px" label="Bar chart"></awc-bar-chart>
    <awc-line-chart style="width:300px;height:180px" label="Line chart"></awc-line-chart>
    <awc-pie-chart style="width:300px;height:180px" label="Pie chart"></awc-pie-chart>
    <awc-sparkline style="width:180px" height="80px"></awc-sparkline>
    <!-- Data-only elements mount independently without changing the existing chart fixtures. -->
    <awc-chart-series label="Weekly totals" data="[2,4,3]"></awc-chart-series>
    <awc-pie-slice label="Completed" value="3"></awc-pie-slice>
    <awc-sparkline-point label="Missing value" value="null"></awc-sparkline-point>
    <awc-organization-chart nodes='[{"id":"lead","name":"Ada Lovelace","children":[{"id":"eng","name":"Grace Hopper"}]}]'></awc-organization-chart>
  </section>
`;

export function fixtureTags(html) {
  return [...new Set(Array.from(html.matchAll(/<(awc-[a-z0-9-]+)\b/g), ([, tag]) => tag))].sort();
}

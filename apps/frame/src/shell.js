import { destinations } from './data.js';
import { escapeHtml as e } from './model.js';
import { frameworks } from './frameworks.js';
const icon = name => `<span class="symbol" aria-hidden="true">${name}</span>`;
const iconButton = (glyph, label, action, attrs = '') => `<awc-tooltip text="${e(label)}" position="bottom"><awc-icon-button icon="${glyph}" aria-label="${e(label)}" data-action="${action}" ${attrs}></awc-icon-button></awc-tooltip>`;
const avatar = (channel, size = 'medium') => `<awc-avatar initials="${e(channel.initials)}" size="${size}"></awc-avatar>`;

// Shared shell source, compiled to each framework's native template at build time.
export function shellMarkup(state) {
  return `
    <awc-app-bar id="topbar" variant="search" class="topbar">
      <div slot="leading" class="brand-cluster">
        ${iconButton('menu', 'Toggle navigation', 'navigation', 'id="nav-toggle"')}
        <a class="brand" href="#/home" data-route="home" aria-label="Frame home"><span class="brand-mark">${icon('play_arrow')}</span><span>frame<span class="brand-dot">.</span></span></a>
        <awc-select id="framework-selector" class="framework-selector" label="Framework" aria-label="Framework" density="-2" value="html" variant="outlined">
          ${frameworks.map(f => `<awc-select-option value="${f.id}">${f.label}</awc-select-option>`).join('')}
        </awc-select>
      </div>
      <awc-search slot="search" id="search" layout="docked" trigger="bar" full-width placeholder="Search videos, creators, and more" input-aria-label="Search videos" debounce="120" max-block-size="65vh">
        <div slot="results" id="search-results"></div>
      </awc-search>
      <div slot="trailing" class="top-actions">
        <awc-button variant="tonal" icon="add" data-action="upload" id="create-button">Create</awc-button>
        ${iconButton('tune', 'Appearance and components', 'appearance', 'id="appearance-trigger"')}
        ${iconButton('person', 'Your profile', 'profile', 'id="profile-trigger" class="profile-button"')}
      </div>
    </awc-app-bar>
    <awc-progress-indicator id="action-progress" class="action-progress" variant="linear" indeterminate label="Working" hidden></awc-progress-indicator>
    <div class="app-layout">
      <aside id="sidebar" class="sidebar">
        <awc-navigation-rail id="rail" variant="expanded" active-index="0" label="Main navigation">
          ${destinations.map(([value, glyph, label]) => `<awc-navigation-rail-tab icon="${glyph}" label="${label}" value="${value}" href="#/${value}"></awc-navigation-rail-tab>`).join('')}
          <div slot="footer" class="sidebar-footer">
            <awc-divider></awc-divider>
            <div class="sidebar-section-heading">Subscriptions <span id="subscription-count"></span></div>
            <div id="sidebar-channels"></div>
            <awc-divider></awc-divider>
            <awc-card class="library-callout" variant="filled">
              <span class="callout-icon">${icon('widgets')}</span>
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
      ${destinations.slice(0, 4).map(([value, glyph, label]) => `<awc-navigation-tab icon="${glyph}" label="${value === 'library' ? 'Library' : label}"></awc-navigation-tab>`).join('')}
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
        ${[['light', 'light_mode', 'Light'], ['dark', 'dark_mode', 'Dark'], ['system', 'desktop_windows', 'System']].map(([value, glyph, label]) => `<awc-segmented-button value="${value}" icon="${glyph}" label="${label}" data-theme-choice="${value}" ${value === state.preferences.theme ? 'selected' : ''}></awc-segmented-button>`).join('')}
      </awc-segmented-button-set></section>
      <section class="setting-section"><h3>Accent color</h3><awc-segmented-button-set class="choice-row" id="accent-choices" aria-label="Accent color">
        ${[['red', 'Red'], ['violet', 'Violet'], ['blue', 'Blue']].map(([value, label]) => `<awc-segmented-button value="${value}" label="${label}" data-accent-choice="${value}" ${value === state.preferences.accent ? 'selected' : ''}></awc-segmented-button>`).join('')}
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
        <awc-card variant="outlined" class="file-drop" id="file-drop">${icon('cloud_upload')}<strong id="file-label">Choose a video to get started</strong><span>MP4, WebM, or MOV · up to 100 MB</span><awc-button variant="tonal" data-action="choose-file">Select file</awc-button><input id="file-input" type="file" accept="video/mp4,video/webm,video/quicktime" hidden></awc-card>
        <awc-text-field id="upload-title" label="Video title" name="title" required max-length="120" variant="outlined"></awc-text-field>
        <awc-text-field id="upload-description" label="Description" name="description" multiline="auto-grow" max-length="1000" variant="outlined"></awc-text-field>
        <p id="upload-error" class="form-error" role="alert"></p>
      </form>
      <awc-button slot="actions" variant="text" data-action="close-upload">Cancel</awc-button><awc-button slot="actions" id="upload-submit" data-action="submit-upload"><awc-progress-indicator slot="loader" variant="circular" indeterminate size="24" label="Saving video"></awc-progress-indicator>Add to library</awc-button>
    </awc-dialog>
    <awc-dialog id="profile-dialog" headline="Your space on Frame">
      <div class="profile-summary">${avatar({ initials: 'YO' }, 'large')}<div><strong>Curious by nature</strong><p>Your personal demo profile</p></div></div>
      <p>Likes, saved videos, subscriptions, comments, and your own videos are stored in this browser.</p><p class="muted">The discovery feed uses fictional creators and editorial titles. Sample playback footage is credited on every watch page.</p>
      <awc-button slot="actions" variant="text" data-action="close-profile">Close</awc-button><awc-button slot="actions" data-action="profile-library">Your library</awc-button>
    </awc-dialog>
    <awc-dialog id="clear-dialog" headline="Clear your watch history?" icon="history">
      <p>This removes your watch history from this browser. Your liked and saved videos will stay in your library.</p>
      <awc-button slot="actions" variant="text" data-action="cancel-clear">Cancel</awc-button><awc-button slot="actions" data-action="confirm-clear">Clear history</awc-button>
    </awc-dialog>`;
}

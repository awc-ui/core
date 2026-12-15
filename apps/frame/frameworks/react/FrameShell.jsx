// Generated from src/shell.js by scripts/generate-framework-shells.mjs. Edit the shell source.
import { useLayoutEffect, useRef } from 'react';
import { mountFrame } from '../../src/app.js';
export function FrameShell() {
  const root = useRef(null);
  useLayoutEffect(() => mountFrame(root.current, { framework: 'react' }), []);
  return <div ref={root} className="frame-framework-host">{"\n    "}
<awc-app-bar id={"topbar"} variant={"search"} class={"topbar"}>
{"\n      "}
<div slot={"leading"} className={"brand-cluster"}>
{"\n        "}
<awc-tooltip text={"Toggle navigation"} position={"bottom"}>
<awc-icon-button icon={"menu"} aria-label={"Toggle navigation"} data-action={"navigation"} id={"nav-toggle"} />
</awc-tooltip>
{"\n        "}
<a className={"brand"} href={"#/home"} data-route={"home"} aria-label={"Frame home"}>
<span className={"brand-mark"}>
<span className={"symbol"} aria-hidden={"true"}>
{"play_arrow"}
</span>
</span>
<span>
{"frame"}
<span className={"brand-dot"}>
{"."}
</span>
</span>
</a>
{"\n        "}
<awc-select id={"framework-selector"} class={"framework-selector"} label={"Framework"} aria-label={"Framework"} density={"-2"} value={"react"} variant={"outlined"}>
{"\n          "}
<awc-select-option value={"html"}>
{"HTML"}
</awc-select-option>
<awc-select-option value={"react"}>
{"React"}
</awc-select-option>
<awc-select-option value={"vue"}>
{"Vue"}
</awc-select-option>
<awc-select-option value={"angular"}>
{"Angular"}
</awc-select-option>
<awc-select-option value={"svelte"}>
{"Svelte"}
</awc-select-option>
{"\n        "}
</awc-select>
{"\n      "}
</div>
{"\n      "}
<awc-search slot={"search"} id={"search"} layout={"docked"} trigger={"bar"} full-width={""} placeholder={"Search videos, creators, and more"} input-aria-label={"Search videos"} debounce={"120"} max-block-size={"65vh"}>
{"\n        "}
<div slot={"results"} id={"search-results"} />
{"\n      "}
</awc-search>
{"\n      "}
<div slot={"trailing"} className={"top-actions"}>
{"\n        "}
<awc-button variant={"tonal"} icon={"add"} data-action={"upload"} id={"create-button"}>
{"Create"}
</awc-button>
{"\n        "}
<awc-tooltip text={"Appearance and components"} position={"bottom"}>
<awc-icon-button icon={"tune"} aria-label={"Appearance and components"} data-action={"appearance"} id={"appearance-trigger"} />
</awc-tooltip>
{"\n        "}
<awc-tooltip text={"Your profile"} position={"bottom"}>
<awc-icon-button icon={"person"} aria-label={"Your profile"} data-action={"profile"} id={"profile-trigger"} class={"profile-button"} />
</awc-tooltip>
{"\n      "}
</div>
{"\n    "}
</awc-app-bar>
{"\n    "}
<awc-progress-indicator id={"action-progress"} class={"action-progress"} variant={"linear"} indeterminate={""} label={"Working"} hidden={""} />
{"\n    "}
<div className={"app-layout"}>
{"\n      "}
<aside id={"sidebar"} className={"sidebar"}>
{"\n        "}
<awc-navigation-rail id={"rail"} variant={"expanded"} active-index={"0"} label={"Main navigation"}>
{"\n          "}
<awc-navigation-rail-tab icon={"home"} label={"Home"} value={"home"} href={"#/home"} />
<awc-navigation-rail-tab icon={"explore"} label={"Explore"} value={"explore"} href={"#/explore"} />
<awc-navigation-rail-tab icon={"subscriptions"} label={"Subscriptions"} value={"subscriptions"} href={"#/subscriptions"} />
<awc-navigation-rail-tab icon={"video_library"} label={"Your library"} value={"library"} href={"#/library"} />
<awc-navigation-rail-tab icon={"history"} label={"History"} value={"history"} href={"#/history"} />
<awc-navigation-rail-tab icon={"schedule"} label={"Watch later"} value={"saved"} href={"#/saved"} />
<awc-navigation-rail-tab icon={"thumb_up"} label={"Liked videos"} value={"liked"} href={"#/liked"} />
{"\n          "}
<div slot={"footer"} className={"sidebar-footer"}>
{"\n            "}
<awc-divider />
{"\n            "}
<div className={"sidebar-section-heading"}>
{"Subscriptions "}
<span id={"subscription-count"} />
</div>
{"\n            "}
<div id={"sidebar-channels"} />
{"\n            "}
<awc-divider />
{"\n            "}
<awc-card class={"library-callout"} variant={"filled"}>
{"\n              "}
<span className={"callout-icon"}>
<span className={"symbol"} aria-hidden={"true"}>
{"widgets"}
</span>
</span>
{"\n              "}
<strong>
{"Small components."}
<br />
{"Big possibilities."}
</strong>
{"\n              "}
<p>
{"Built with AWC UI."}
</p>
{"\n              "}
<awc-button variant={"text"} trailing-icon={"arrow_outward"} data-action={"appearance"}>
{"Explore the details"}
</awc-button>
{"\n            "}
</awc-card>
{"\n            "}
<p className={"sidebar-legal"}>
{"A little more worth watching."}
<br />
<span>
{"Frame · An AWC UI showcase"}
</span>
</p>
{"\n          "}
</div>
{"\n        "}
</awc-navigation-rail>
{"\n      "}
</aside>
{"\n      "}
<main id={"main"} tabIndex={"-1"} />
{"\n    "}
</div>
{"\n    "}
<awc-navigation-bar id={"mobile-nav"} aria-label={"Mobile navigation"} manual-activation={""}>
{"\n      "}
<awc-navigation-tab icon={"home"} label={"Home"} />
<awc-navigation-tab icon={"explore"} label={"Explore"} />
<awc-navigation-tab icon={"subscriptions"} label={"Subscriptions"} />
<awc-navigation-tab icon={"video_library"} label={"Library"} />
{"\n    "}
</awc-navigation-bar>
{"\n    "}
<awc-snackbar id={"toast"} position={"bottom"} closeable={""} auto-hide-duration={"6000"} />
{"\n    "}
<awc-menu id={"video-menu"} placement={"bottom-end"} variant={"standard"} quick={""}>
{"\n      "}
<awc-menu-item id={"menu-save"} headline={"Save to Watch later"} data-action={"menu-save"}>
<span slot={"leading-icon"} className={"symbol"}>
{"schedule"}
</span>
</awc-menu-item>
{"\n      "}
<awc-menu-item headline={"Visit channel"} data-action={"menu-channel"}>
<span slot={"leading-icon"} className={"symbol"}>
{"account_circle"}
</span>
</awc-menu-item>
{"\n      "}
<awc-menu-item headline={"Share video"} data-action={"menu-share"}>
<span slot={"leading-icon"} className={"symbol"}>
{"share"}
</span>
</awc-menu-item>
{"\n    "}
</awc-menu>
{"\n    "}
<awc-menu id={"sort-menu"} anchor={"sort-button"} placement={"bottom-end"} variant={"standard"} quick={""}>
{"\n      "}
<awc-menu-item headline={"Recommended"} type={"radio"} selected={""} data-action={"sort-recommended"} />
{"\n      "}
<awc-menu-item headline={"Most viewed"} type={"radio"} data-action={"sort-popular"} />
{"\n    "}
</awc-menu>
{"\n    "}
<awc-side-sheet id={"appearance"} variant={"modal"} headline={"Make it yours"} aria-label={"Appearance and component showcase"}>
{"\n      "}
<div className={"settings-intro"}>
{"One library. Your point of view."}
<p>
{"See AWC UI’s design tokens transform the entire experience."}
</p>
</div>
{"\n      "}
<section className={"setting-section"}>
<h3>
{"Appearance"}
</h3>
<awc-segmented-button-set class={"choice-row"} id={"theme-choices"} aria-label={"Theme"}>
{"\n        "}
<awc-segmented-button value={"light"} icon={"light_mode"} label={"Light"} data-theme-choice={"light"} />
<awc-segmented-button value={"dark"} icon={"dark_mode"} label={"Dark"} data-theme-choice={"dark"} selected={""} />
<awc-segmented-button value={"system"} icon={"desktop_windows"} label={"System"} data-theme-choice={"system"} />
{"\n      "}
</awc-segmented-button-set>
</section>
{"\n      "}
<section className={"setting-section"}>
<h3>
{"Accent color"}
</h3>
<awc-segmented-button-set class={"choice-row"} id={"accent-choices"} aria-label={"Accent color"}>
{"\n        "}
<awc-segmented-button value={"red"} label={"Red"} data-accent-choice={"red"} selected={""} />
<awc-segmented-button value={"violet"} label={"Violet"} data-accent-choice={"violet"} />
<awc-segmented-button value={"blue"} label={"Blue"} data-accent-choice={"blue"} />
{"\n      "}
</awc-segmented-button-set>
</section>
{"\n      "}
<awc-divider />
{"\n      "}
<awc-list class={"settings-list"} label={"Playback and layout preferences"} interaction-mode={"multi-action"}>
{"\n        "}
<awc-list-item headline={"Compact layout"} supporting-text={"A little more in every view."} lines={"2"}>
<awc-switch slot={"trailing"} data-pref={"compact"} aria-label={"Compact layout"} />
</awc-list-item>
{"\n        "}
<awc-list-item headline={"Expressive motion"} supporting-text={"Ripple feedback and shape changes."} lines={"2"}>
<awc-switch slot={"trailing"} data-pref={"motion"} aria-label={"Expressive motion"} />
</awc-list-item>
{"\n        "}
<awc-list-item headline={"Autoplay next video"} supporting-text={"Keep the good things going."} lines={"2"}>
<awc-switch slot={"trailing"} data-pref={"autoplay"} aria-label={"Autoplay next video"} />
</awc-list-item>
{"\n      "}
</awc-list>
{"\n      "}
<awc-divider />
{"\n      "}
<section className={"component-story"}>
<span className={"eyebrow"}>
{"Under the surface"}
</span>
<h3>
{"Native web components."}
<br />
{"Working together."}
</h3>
<p>
{"This app uses AWC UI for its navigation, search, cards, inputs, menus, dialogs, and feedback."}
</p>
<div id={"component-census"} />
<a href={"https://awc-ui.dev"} target={"_blank"} rel={"noreferrer"}>
{"Read the AWC UI documentation ↗"}
</a>
</section>
{"\n    "}
</awc-side-sheet>
{"\n    "}
<awc-dialog id={"share-dialog"} headline={"Share a good find"} icon={"share"}>
{"\n      "}
<p>
{"Send this video to someone who would love it."}
</p>
{"\n      "}
<awc-text-field id={"share-url"} label={"Video link"} name={"videoLink"} readonly={""} variant={"outlined"} />
{"\n      "}
<p className={"muted"}>
{"Local videos are only available in this browser. A local preview link works on this computer; deploy Frame to share its demo videos with others."}
</p>
{"\n      "}
<awc-button slot={"actions"} variant={"text"} data-action={"close-share"}>
{"Close"}
</awc-button>
<awc-button slot={"actions"} data-action={"copy-link"} icon={"content_copy"}>
<awc-progress-indicator slot={"loader"} variant={"circular"} indeterminate={""} size={"24"} label={"Copying link"} />
{"Copy link"}
</awc-button>
{"\n    "}
</awc-dialog>
{"\n    "}
<awc-dialog id={"upload-dialog"} headline={"Add your perspective"} icon={"video_call"}>
{"\n      "}
<p>
{"Add a video to your personal Frame library. The file stays in this browser; it isn’t uploaded to a server."}
</p>
{"\n      "}
<div id={"import-progress"} className={"import-progress"} hidden={true}>
<awc-progress-indicator variant={"linear"} indeterminate={""} label={"Saving video to this browser"} />
<p>
{"Saving your video in this browser… You can close this dialog while it finishes."}
</p>
</div>
{"\n      "}
<form id={"upload-form"}>
{"\n        "}
<awc-card variant={"outlined"} class={"file-drop"} id={"file-drop"}>
<span className={"symbol"} aria-hidden={"true"}>
{"cloud_upload"}
</span>
<strong id={"file-label"}>
{"Choose a video to get started"}
</strong>
<span>
{"MP4, WebM, or MOV · up to 100 MB"}
</span>
<awc-button variant={"tonal"} data-action={"choose-file"}>
{"Select file"}
</awc-button>
<input id={"file-input"} type={"file"} accept={"video/mp4,video/webm,video/quicktime"} hidden={true} />
</awc-card>
{"\n        "}
<awc-text-field id={"upload-title"} label={"Video title"} name={"title"} required={""} max-length={"120"} variant={"outlined"} />
{"\n        "}
<awc-text-field id={"upload-description"} label={"Description"} name={"description"} multiline={"auto-grow"} max-length={"1000"} variant={"outlined"} />
{"\n        "}
<p id={"upload-error"} className={"form-error"} role={"alert"} />
{"\n      "}
</form>
{"\n      "}
<awc-button slot={"actions"} variant={"text"} data-action={"close-upload"}>
{"Cancel"}
</awc-button>
<awc-button slot={"actions"} id={"upload-submit"} data-action={"submit-upload"}>
<awc-progress-indicator slot={"loader"} variant={"circular"} indeterminate={""} size={"24"} label={"Saving video"} />
{"Add to library"}
</awc-button>
{"\n    "}
</awc-dialog>
{"\n    "}
<awc-dialog id={"profile-dialog"} headline={"Your space on Frame"}>
{"\n      "}
<div className={"profile-summary"}>
<awc-avatar initials={"YO"} size={"large"} />
<div>
<strong>
{"Curious by nature"}
</strong>
<p>
{"Your personal demo profile"}
</p>
</div>
</div>
{"\n      "}
<p>
{"Likes, saved videos, subscriptions, comments, and your own videos are stored in this browser."}
</p>
<p className={"muted"}>
{"The discovery feed uses fictional creators and editorial titles. Sample playback footage is credited on every watch page."}
</p>
{"\n      "}
<awc-button slot={"actions"} variant={"text"} data-action={"close-profile"}>
{"Close"}
</awc-button>
<awc-button slot={"actions"} data-action={"profile-library"}>
{"Your library"}
</awc-button>
{"\n    "}
</awc-dialog>
{"\n    "}
<awc-dialog id={"clear-dialog"} headline={"Clear your watch history?"} icon={"history"}>
{"\n      "}
<p>
{"This removes your watch history from this browser. Your liked and saved videos will stay in your library."}
</p>
{"\n      "}
<awc-button slot={"actions"} variant={"text"} data-action={"cancel-clear"}>
{"Cancel"}
</awc-button>
<awc-button slot={"actions"} data-action={"confirm-clear"}>
{"Clear history"}
</awc-button>
{"\n    "}
</awc-dialog></div>;
}

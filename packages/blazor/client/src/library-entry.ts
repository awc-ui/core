import { createOverlayPreviewLibrary } from "./overlay-preview-library";
import { metadata } from "./generated/metadata";
import { createMultiSelectLibrary } from "./multi-select-library";
import { createToolbarLibrary } from "./toolbar-library";
import { createProductModule } from "./product-library";

const tag = "awc-multi-select";
const dialog = "awc-dialog";
const sideSheet = "awc-side-sheet";
const bottomSheet = "awc-bottom-sheet";
const toolbar = "awc-toolbar";
export const { connect, receive, disconnect, releaseRestoreWindow, createRadioGroup } = createProductModule(new Map([
  [dialog, {
    dependencies: ["awc-ripple", "awc-button"],
    create: options => createOverlayPreviewLibrary(options, { tag: dialog, ...metadata[dialog] }),
  }],
  [sideSheet, {
    dependencies: ["awc-ripple", "awc-icon-button"],
    create: options => createOverlayPreviewLibrary(options, { tag: sideSheet, ...metadata[sideSheet] }),
  }],
  [bottomSheet, {
    dependencies: ["awc-ripple", "awc-icon-button"],
    create: options => createOverlayPreviewLibrary(options, { tag: bottomSheet, ...metadata[bottomSheet] }),
  }],
  [tag, {
    dependencies: ["awc-select-option", "awc-text-field"],
    create: options => createMultiSelectLibrary(options, { tag, ...metadata[tag] }),
  }],
  [toolbar, {
    dependencies: ["awc-ripple", "awc-button", "awc-icon-button"],
    create: options => createToolbarLibrary(options, { tag: toolbar, ...metadata[toolbar] }),
  }],
]));

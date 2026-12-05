import { createOverlayPreviewLibrary } from "./overlay-preview-library";
import { metadata } from "./generated/metadata";
import { createMultiSelectLibrary } from "./multi-select-library";
import { createToolbarLibrary } from "./toolbar-library";
import { createProductModule } from "./product-library";

const tag = "md-multi-select";
const dialog = "md-dialog";
const sideSheet = "md-side-sheet";
const bottomSheet = "md-bottom-sheet";
const toolbar = "md-toolbar";
export const { connect, receive, disconnect, releaseRestoreWindow, createRadioGroup } = createProductModule(new Map([
  [dialog, {
    dependencies: ["md-ripple", "md-button"],
    create: options => createOverlayPreviewLibrary(options, { tag: dialog, ...metadata[dialog] }),
  }],
  [sideSheet, {
    dependencies: ["md-ripple", "md-icon-button"],
    create: options => createOverlayPreviewLibrary(options, { tag: sideSheet, ...metadata[sideSheet] }),
  }],
  [bottomSheet, {
    dependencies: ["md-ripple", "md-icon-button"],
    create: options => createOverlayPreviewLibrary(options, { tag: bottomSheet, ...metadata[bottomSheet] }),
  }],
  [tag, {
    dependencies: ["md-select-option", "md-text-field"],
    create: options => createMultiSelectLibrary(options, { tag, ...metadata[tag] }),
  }],
  [toolbar, {
    dependencies: ["md-ripple", "md-button", "md-icon-button"],
    create: options => createToolbarLibrary(options, { tag: toolbar, ...metadata[toolbar] }),
  }],
]));

// Addons v2 preview entry point: `readthedocs-addons-v2.js`.
//
// Only loaded by the production bundle for readers who opted in (see
// `addons-v2-loader.js`). The v2 bar hosts the classic flyout, search modal,
// notification toast and file tree diff bar inside itself, so those addons are
// left out and the bar takes their place.
import { startAddonsApplication, DEFAULT_ADDONS } from "./application";
import { defaultStyleSheet } from "./defaults";
import { FlyoutV2Addon, flyoutV2DefaultStyleSheet } from "./flyout-panel";
import { FlyoutAddon } from "./flyout";
import { NotificationAddon } from "./notification";
import { SearchAddon } from "./search";
import { FileTreeDiffAddon } from "./filetreediff";

const REPLACED_BY_V2 = [
  FlyoutAddon,
  NotificationAddon,
  SearchAddon,
  FileTreeDiffAddon,
];

startAddonsApplication(
  [
    FlyoutV2Addon,
    ...DEFAULT_ADDONS.filter((addon) => !REPLACED_BY_V2.includes(addon)),
  ],
  [defaultStyleSheet, flyoutV2DefaultStyleSheet],
);

import styleSheetDefaults from "./defaults.css";
import styleSheetFlyout from "./flyout.css";
import styleSheetFiletreediff from "./filetreediff.css";
import styleSheetNotification from "./notification.css";
import styleSheetSearch from "./search.css";

import { CSSResult } from "lit";

/**
 * Collect the `@layer defaults` rules of the given stylesheets into one
 * native stylesheet the document can adopt, so their `:root` variables apply.
 */
export function collectDefaults(styleSheets) {
  // We use a native construct here as Lit's CSSResult is largely read only.
  const collected = new CSSStyleSheet();
  for (let styleSheet of styleSheets) {
    if (styleSheet instanceof CSSResult) {
      styleSheet = styleSheet.styleSheet;
    }
    for (const rule of styleSheet.cssRules) {
      if (rule instanceof CSSLayerBlockRule && rule.name == "defaults") {
        collected.insertRule(rule.cssText);
      }
    }
  }
  return collected;
}

export const defaultStyleSheet = collectDefaults([
  styleSheetDefaults,
  styleSheetFlyout,
  styleSheetFiletreediff,
  styleSheetNotification,
  styleSheetSearch,
]);

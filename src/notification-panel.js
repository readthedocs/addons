import { nothing } from "lit";

import styleSheet from "./notification-panel.css";
import { NotificationAddon, NotificationElement } from "./notification";

/**
 * Notification shown under the flyout v2 bell.
 *
 * Reuses the toast's logic (which warning applies) and only swaps the
 * styling. Showing and hiding is the bar's job, so the toast's own
 * auto-dismiss timer is switched off. The toast's remembered dismissal
 * means "read" here: its X folds the notification back under the bell, and
 * only the bell's unread dot goes away.
 */
export class NotificationPanelElement extends NotificationElement {
  static elementName = "readthedocs-notification-panel";

  static styles = styleSheet;

  constructor() {
    super();
    this._lastHasNotification = null;
  }

  // The toast tags itself with layout classes; this element is laid out by
  // the bar instead.
  firstUpdated() {}

  // The bar times the dropdown, not the element.
  triggerAutoDismissTimer() {}

  willUpdate(changedProperties) {
    if (changedProperties.has("config") && this.config) {
      this.applyConfig(this.config);
    }
  }

  // The X folds the notification back under the bell instead of removing
  // it for good: it is marked as seen and the bell stays to bring it back.
  closeNotification(e) {
    e.preventDefault();
    e.stopPropagation();
    this.markRead();
    this.dispatchEvent(
      new CustomEvent("readthedocs-notification-panel-close", {
        bubbles: true,
        composed: true,
      }),
    );
    return false;
  }

  /** Whether there is a notification for this page. */
  hasNotification() {
    return this.config !== null && this.getNotificationType() !== null;
  }

  /** Whether the reader has not seen this notification yet. */
  isUnread() {
    return this.hasNotification() && !this.dismissedTimestamp;
  }

  /** Remember that the reader has seen it, as the toast's dismissal. */
  markRead() {
    if (!this.isUnread()) {
      return;
    }
    this.dismissedTimestamp = Date.now();
    NotificationAddon.setLocalStorage({
      [this.localStorageKey]: { dismissedTimestamp: this.dismissedTimestamp },
    });
  }

  render() {
    if (this.config === null) {
      return nothing;
    }
    return this.renderNotification();
  }

  updated() {
    const state = `${this.hasNotification()} ${this.isUnread()}`;
    if (state !== this._lastHasNotification) {
      this._lastHasNotification = state;
      this.dispatchEvent(
        new CustomEvent("readthedocs-notification-panel-change", {
          detail: {
            hasNotification: this.hasNotification(),
            unread: this.isUnread(),
          },
          bubbles: true,
        }),
      );
    }
  }
}

customElements.define(
  NotificationPanelElement.elementName,
  NotificationPanelElement,
);

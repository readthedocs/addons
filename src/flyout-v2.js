import READTHEDOCS_LOGO from "./images/logo-light.svg";
import { library, icon } from "@fortawesome/fontawesome-svg-core";
import {
  faArrowUpRightFromSquare,
  faBars,
  faBell,
  faCodeBranch,
  faFileLines,
  faGear,
  faHammer,
  faHouse,
  faMagnifyingGlass,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { html, nothing, LitElement } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { default as objectPath } from "object-path";

import styleSheet from "./flyout-v2.css";
import {
  AddonBase,
  addUtmParameters,
  docTool,
  FLYOUT_V2_QUERY_PARAM,
  getLinkWithFilename,
  isFlyoutV2Enabled,
} from "./utils";
import {
  EVENT_READTHEDOCS_FLYOUT_HIDE,
  EVENT_READTHEDOCS_FLYOUT_PANEL_SET,
  EVENT_READTHEDOCS_FLYOUT_SHOW,
  EVENT_READTHEDOCS_SEARCH_SHOW,
} from "./events";

import "./search-panel.js";
import "./filetreediff-panel.js";
import "./notification-panel.js";

// The main view: search plus the build's details (language, version,
// downloads, project links).
export const PANEL_MENU = "menu";
export const PANEL_FILEDIFF = "filetreediff";
export const PANEL_SETTINGS = "settings";

const POSITIONS = [
  "top-center",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];
const DEFAULT_POSITION = "top-center";

const THEMES = ["dark", "light", "system"];
const DEFAULT_THEME = "dark";

// With auto-hide on: idle time before the bar minimises itself.
const AUTO_HIDE_DELAY = 4000;
// How long a notification stays open under the bell before folding away.
const NOTIFICATION_SHOW_DELAY = 8000;
// The notification opens by itself once per browser session.
const NOTIFICATION_SEEN_KEY = "readthedocs-flyout-v2-notification-seen";

const DOWNLOAD_NAMES = { pdf: "PDF", epub: "EPUB", htmlzip: "HTML" };

// Dashboard URLs come back on the legacy domain; point at the app.
function toAppUrl(url) {
  return url
    .replace("readthedocs.org", "app.readthedocs.org")
    .replace("readthedocs.com", "app.readthedocs.com")
    .replace("app.app.", "app.");
}

/**
 * Flyout v2: a single bar that hosts the active addon's UI inline.
 *
 * The main view puts search next to the build's details: language,
 * version, downloads and project links. The hamburger switches to the
 * other addons, each a compact, bar-sized version of itself. Left alone,
 * the bar folds into a small tab that brings it back.
 */
export class FlyoutV2Element extends LitElement {
  static elementName = "readthedocs-flyout-v2";

  static properties = {
    config: { state: true },
    position: { type: String },
    theme: { type: String },
    activePanel: { state: true },
    hamburgerOpen: { state: true },
    hasNotification: { state: true },
    notificationsOpen: { state: true },
    collapsed: { state: true },
    autoHide: { state: true },
    autoHideDelay: { type: Number, attribute: "auto-hide-delay" },
  };

  static styles = styleSheet;

  constructor() {
    super();

    this.config = null;
    this.position = DEFAULT_POSITION;
    this.theme = DEFAULT_THEME;
    this.activePanel = PANEL_MENU;
    this.hamburgerOpen = false;
    this.hasNotification = false;
    this.notificationsOpen = false;
    this.collapsed = false;
    this.autoHide = true;
    this.autoHideDelay = AUTO_HIDE_DELAY;
    this._hideTimer = null;
    this._prefersLight = window.matchMedia("(prefers-color-scheme: light)");

    library.add(faArrowUpRightFromSquare);
    library.add(faBars);
    library.add(faBell);
    library.add(faCodeBranch);
    library.add(faFileLines);
    library.add(faGear);
    library.add(faHammer);
    library.add(faHouse);
    library.add(faMagnifyingGlass);
    library.add(faXmark);

    this.iconBars = icon(faBars, { classes: ["icon"] });
    this.iconBell = icon(faBell, { classes: ["icon"] });
    this.iconCodeBranch = icon(faCodeBranch, { classes: ["icon"] });
    this.iconExternalLink = icon(faArrowUpRightFromSquare, {
      classes: ["icon"],
    });
    this.iconFileLines = icon(faFileLines, { classes: ["icon"] });
    this.iconGear = icon(faGear, { classes: ["icon"] });
    this.iconHammer = icon(faHammer, { classes: ["icon"] });
    this.iconHouse = icon(faHouse, { classes: ["icon"] });
    this.iconSearch = icon(faMagnifyingGlass, { classes: ["icon"] });
    this.iconXmark = icon(faXmark, { classes: ["icon"] });

    this._onMenuClick = (e) => this._switchPanel(PANEL_MENU, e);
    this._onFileDiffClick = (e) => this._switchPanel(PANEL_FILEDIFF, e);
    this._onSettingsClick = (e) => this._switchPanel(PANEL_SETTINGS, e);
  }

  loadConfig(config) {
    if (!FlyoutV2Addon.isEnabled(config)) {
      return;
    }
    this.config = config;

    this._searchEnabled = objectPath.get(
      this.config,
      "addons.search.enabled",
      false,
    );
    this._fileTreeDiffEnabled =
      objectPath.get(this.config, "versions.current.type") === "external" &&
      objectPath.get(this.config, "addons.filetreediff.enabled", false);
    // A selector with a single entry is noise.
    this._hasVersions =
      this.config.versions.active.length > 1 &&
      this.config.projects.current.versioning_scheme !==
        "single_version_without_translations";
    this._hasLanguages = this.config.projects.translations.length > 0;
    this._hasDownloads =
      Object.keys(this.config.versions.current.downloads).length > 0;
    this._notificationsEnabled = objectPath.get(
      this.config,
      "addons.notifications.enabled",
      false,
    );
    this._defaultVersion = objectPath.get(
      this.config,
      "projects.current.default_version",
      null,
    );

    const stored = FlyoutV2Addon.getLocalStorage();
    const dashboardPosition = objectPath.get(
      this.config,
      "addons.flyout.position",
      null,
    );
    this.position = POSITIONS.includes(stored.position)
      ? stored.position
      : dashboardPosition || DEFAULT_POSITION;
    this.theme = THEMES.includes(stored.theme) ? stored.theme : DEFAULT_THEME;
    this.autoHide = stored.autoHide !== false;

    this.activePanel = this._initialPanel(stored.activePanel);

    this._cancelCollapse();
    this._scheduleCollapse();
  }

  // The addon the reader last used, if it exists on this page. On a pull
  // request build with nothing remembered, the changed files are why the
  // reader is here.
  _initialPanel(remembered) {
    if (remembered && this._isPanelAvailable(remembered)) {
      return remembered;
    }
    return this._fileTreeDiffEnabled ? PANEL_FILEDIFF : PANEL_MENU;
  }

  _isPanelAvailable(panel) {
    switch (panel) {
      case PANEL_MENU:
      case PANEL_SETTINGS:
        return true;
      case PANEL_FILEDIFF:
        return this._fileTreeDiffEnabled;
      default:
        return false;
    }
  }

  _switchPanel(panel, e) {
    if (e) {
      e.stopPropagation();
    }
    if (!this._isPanelAvailable(panel)) {
      panel = PANEL_MENU;
    }
    this.activePanel = panel;
    // Settings is a detour, not somewhere to land on the next page.
    if (panel !== PANEL_SETTINGS) {
      FlyoutV2Addon.setLocalStorage({ activePanel: panel });
    }
    // One dropdown at a time.
    this.hamburgerOpen = false;
    this._closeNotifications();
    // Switching is activity: bring the bar back and start the idle clock
    // over.
    this._cancelCollapse();
    this._scheduleCollapse();
    // A click with no pointer behind it came from the keyboard: carry the
    // focus into the addon that was picked instead of dropping it.
    if (e && e.detail === 0) {
      this._focusBarContent();
    }
  }

  async _focusBarContent() {
    await this.updateComplete;
    const content = this.renderRoot.querySelector(".bar-content");
    await content.firstElementChild?.updateComplete;
    const focusable = "input, select, button, a[href]";
    const target =
      content.querySelector(focusable) ||
      content.firstElementChild?.shadowRoot?.querySelector(focusable);
    target?.focus();
  }

  // ---- Minimising ----
  // Left alone the bar folds into a small tab showing the version; hovering,
  // focusing or clicking the tab unfolds it. Settings can turn the
  // automatic folding off.

  _isBusy() {
    // Keep the bar while it is hovered, is being typed in or tabbed
    // through, or something is open.
    return (
      this.hamburgerOpen ||
      this.notificationsOpen ||
      this.matches(":hover") ||
      this._hasKeyboardFocus()
    );
  }

  // A text field or a control reached with the keyboard. A button that was
  // clicked with the mouse keeps focus too, but the reader has moved on, so
  // it must not hold the bar open.
  _hasKeyboardFocus() {
    let active = this.shadowRoot?.activeElement;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    return Boolean(active?.matches(":focus-visible"));
  }

  _scheduleCollapse = () => {
    clearTimeout(this._hideTimer);
    if (!this.autoHide || this.collapsed) {
      return;
    }
    this._hideTimer = setTimeout(() => {
      if (this._isBusy()) {
        this._scheduleCollapse();
        return;
      }
      this._minimise();
    }, this.autoHideDelay);
  };

  _cancelCollapse = () => {
    clearTimeout(this._hideTimer);
    this._hideTimer = null;
    this.collapsed = false;
  };

  _minimise = () => {
    clearTimeout(this._hideTimer);
    this.hamburgerOpen = false;
    this._closeNotifications();
    this.collapsed = true;
  };

  _onPillClick = (e) => {
    e.stopPropagation();
    this._cancelCollapse();
    this._scheduleCollapse();
  };

  _onHamburgerToggle = (e) => {
    e.stopPropagation();
    this.hamburgerOpen = !this.hamburgerOpen;
    if (this.hamburgerOpen) {
      this._closeNotifications();
    }
  };

  // ---- Notifications ----
  // The notification lives in a dropdown under the bell. It opens by itself
  // once per browser session and folds away after a few seconds; after that
  // the bell's dot carries it until the reader dismisses it for good.

  _onNotificationChange = (e) => {
    this.hasNotification = e.detail.hasNotification;
    if (!this.hasNotification) {
      this._closeNotifications();
    } else if (!this._notificationAnnounced) {
      this._notificationAnnounced = true;
      if (this._markNotificationSeen()) {
        this.notificationsOpen = true;
        this._scheduleNotificationsClose();
      }
    }
  };

  // Returns whether this is the first time this session.
  _markNotificationSeen() {
    try {
      const seen = window.sessionStorage.getItem(NOTIFICATION_SEEN_KEY);
      window.sessionStorage.setItem(NOTIFICATION_SEEN_KEY, "true");
      return !seen;
    } catch (error) {
      return true;
    }
  }

  _scheduleNotificationsClose() {
    clearTimeout(this._notificationTimer);
    this._notificationTimer = setTimeout(() => {
      // Like the toast, stay while the reader is on it.
      if (this.renderRoot.querySelector(".bell-wrap")?.matches(":hover")) {
        this._scheduleNotificationsClose();
        return;
      }
      this._closeNotifications();
    }, NOTIFICATION_SHOW_DELAY);
  }

  _closeNotifications() {
    clearTimeout(this._notificationTimer);
    this._notificationTimer = null;
    this.notificationsOpen = false;
  }

  _onBellClick = (e) => {
    e.stopPropagation();
    if (this.notificationsOpen) {
      this._closeNotifications();
    } else {
      // Opened on purpose: stays until closed.
      clearTimeout(this._notificationTimer);
      this.hamburgerOpen = false;
      this.notificationsOpen = true;
    }
  };

  // Clicks inside the shadow root are retargeted to the host, so any
  // click that reaches the window came from outside the bar.
  _onWindowClick = () => {
    this.hamburgerOpen = false;
    this._closeNotifications();
  };

  // Escape closes what is open. With nothing open it clears the search box.
  // It never moves the reader to another addon.
  _onKeydown = (e) => {
    if (e.key !== "Escape") {
      return;
    }
    if (this.hamburgerOpen || this.notificationsOpen) {
      this.hamburgerOpen = false;
      this._closeNotifications();
      return;
    }
    this._searchPanel()?.clear();
  };

  _navigate(url) {
    window.location.href = url;
  }

  _onSelectNavigate = (e) => {
    if (e.target.value) {
      this._navigate(e.target.value);
    }
  };

  // Downloads open in place, so put the select back on its placeholder.
  _onDownloadSelect = (e) => {
    this._onSelectNavigate(e);
    e.target.value = "";
  };

  _onPositionChange = (e) => {
    this.position = e.target.value;
    FlyoutV2Addon.setLocalStorage({ position: this.position });
  };

  _onThemeChange = (e) => {
    this.theme = e.target.value;
    FlyoutV2Addon.setLocalStorage({ theme: this.theme });
  };

  // "system" follows the reader's colour scheme preference.
  _effectiveTheme() {
    if (this.theme !== "system") {
      return this.theme;
    }
    return this._prefersLight.matches ? "light" : "dark";
  }

  _onColorSchemeChange = () => this.requestUpdate();

  _onAutoHideChange = (e) => {
    this.autoHide = e.target.checked;
    FlyoutV2Addon.setLocalStorage({ autoHide: this.autoHide });
    this._cancelCollapse();
    this._scheduleCollapse();
  };

  _searchPanel() {
    return this.renderRoot.querySelector("readthedocs-search-panel");
  }

  _container() {
    return this.renderRoot.querySelector(".container");
  }

  // ---- Hamburger ----

  _renderHamburgerItem(panel, label, iconNode, onClick) {
    return html`
      <button
        class=${classMap({ active: this.activePanel === panel })}
        @click=${onClick}
      >
        ${iconNode}
        <span>${label}</span>
      </button>
    `;
  }

  renderHamburger() {
    return html`
      <div class=${classMap({ hamburger: true, open: this.hamburgerOpen })}>
        <button
          class="hamburger-trigger"
          @click=${this._onHamburgerToggle}
          title="Documentation tools"
          aria-label="Documentation tools"
          aria-expanded=${this.hamburgerOpen}
        >
          ${this.iconBars.node[0]}
        </button>
        <div class="hamburger-dropdown">
          ${this._renderHamburgerItem(
            PANEL_MENU,
            this._menuLabel(),
            this.iconSearch.node[0],
            this._onMenuClick,
          )}
          ${
            this._fileTreeDiffEnabled
              ? this._renderHamburgerItem(
                  PANEL_FILEDIFF,
                  "Changed files",
                  this.iconFileLines.node[0],
                  this._onFileDiffClick,
                )
              : nothing
          }
          ${this._renderHamburgerItem(
            PANEL_SETTINGS,
            "Settings",
            this.iconGear.node[0],
            this._onSettingsClick,
          )}
        </div>
      </div>
    `;
  }

  _menuLabel() {
    return this._searchEnabled ? "Search & build details" : "Build details";
  }

  // Outside the main view, a way back to search without the list.
  renderSearchShortcut() {
    if (!this._searchEnabled || this.activePanel === PANEL_MENU) {
      return nothing;
    }
    return html`
      <button
        class="bar-button"
        @click=${this._onSearchShow}
        title="Search (press /)"
        aria-label="Search"
      >
        ${this.iconSearch.node[0].cloneNode(true)}
      </button>
    `;
  }

  // What a folded bar shrinks to: a tab with the logo and the version,
  // marked with the same branch icon as the classic flyout.
  renderPill() {
    return html`
      <button
        class="pill"
        @click=${this._onPillClick}
        title="Show documentation tools"
        aria-label="Show documentation tools"
      >
        <img src="${READTHEDOCS_LOGO}" alt="" />
        ${
          this._hasVersions
            ? html`<span class="pill-version"
                >${this.iconCodeBranch.node[0]}${
                  this.config.versions.current.slug
                }</span
              >`
            : html`<span>Docs</span>`
        }
        ${this.hasNotification ? html`<i class="pill-dot"></i>` : nothing}
      </button>
    `;
  }

  // ---- Bar content per addon ----

  // Cards that drop out of the bar (search results, notifications) open
  // away from the screen edge the bar is anchored to.
  _growDirection() {
    return this.position.startsWith("bottom") ? "up" : "down";
  }

  // Not called "align": that is a legacy HTML attribute browsers still map
  // to text-align.
  _growAnchor() {
    return this.position.endsWith("right") ? "right" : "left";
  }

  renderBarContent() {
    switch (this.activePanel) {
      case PANEL_FILEDIFF:
        return html`<readthedocs-filetreediff-panel
          .config=${this.config}
        ></readthedocs-filetreediff-panel>`;
      case PANEL_SETTINGS:
        return this.renderSettings();
      case PANEL_MENU:
      default:
        return this.renderMenu();
    }
  }

  renderMenu() {
    const { current, translations } = this.config.projects;
    const filename = this.config.readthedocs.resolver.filename;

    return html`
      ${
        this._searchEnabled
          ? html`<readthedocs-search-panel
              .config=${this.config}
              direction=${this._growDirection()}
              anchor=${this._growAnchor()}
            ></readthedocs-search-panel>`
          : nothing
      }
      ${
        this._hasLanguages
          ? html`<select
              class="bar-select"
              @change=${this._onSelectNavigate}
              aria-label="Language"
              title="Switch language"
            >
              <option disabled>Language</option>
              ${translations
                .concat(current)
                .sort((a, b) => a.language.code.localeCompare(b.language.code))
                .map(
                  (t) =>
                    html`<option
                      value="${getLinkWithFilename(
                        t.urls.documentation,
                        filename,
                      )}"
                      ?selected=${t.slug === current.slug}
                    >
                      ${t.language.code}
                    </option>`,
                )}
            </select>`
          : nothing
      }
      ${
        this._hasVersions
          ? html`<select
              class="bar-select"
              @change=${this._onSelectNavigate}
              aria-label="Version"
              title="Switch version (★ marks the default)"
            >
              <option disabled>Version</option>
              ${this.config.versions.active.map(
                (v) =>
                  html`<option
                    value="${getLinkWithFilename(v.urls.documentation, filename)}"
                    ?selected=${v.slug === this.config.versions.current.slug}
                  >
                    ${v.slug === this._defaultVersion ? `★ ${v.slug}` : v.slug}
                  </option>`,
              )}
            </select>`
          : nothing
      }
      ${this.renderProjectDetails()}
    `;
  }

  // Downloads and the project's pages on Read the Docs, as part of the
  // main view.
  renderProjectDetails() {
    const { slug, urls } = this.config.projects.current;
    const vcs = this.config.addons.flyout.vcs;

    return html`
      ${
        this._hasDownloads
          ? html`<select
              class="bar-select"
              @change=${this._onDownloadSelect}
              aria-label="Download"
              title="Download"
            >
              <option value="" selected disabled>Download</option>
              ${Object.entries(this.config.versions.current.downloads).map(
                ([name, url]) =>
                  html`<option value="${url}">
                    ${DOWNLOAD_NAMES[name] || name}
                  </option>`,
              )}
            </select>`
          : nothing
      }
      <span class="bar-links">
        <a
          href="${addUtmParameters(toAppUrl(urls.home), "flyout", slug)}"
          title="Project home"
          aria-label="Project home"
        >
          ${this.iconHouse.node[0]}
        </a>
        <a
          href="${addUtmParameters(toAppUrl(urls.builds), "flyout", slug)}"
          title="Builds"
          aria-label="Builds"
        >
          ${this.iconHammer.node[0]}
        </a>
        ${
          vcs?.view_url
            ? html`<a
                href="${vcs.view_url}"
                target="_blank"
                title="View source on ${vcs.name}"
                aria-label="View source on ${vcs.name}"
              >
                ${this.iconExternalLink.node[0]}
              </a>`
            : nothing
        }
      </span>
    `;
  }

  // After the bell in every view.
  renderBranding() {
    return html`
      <a
        class="bar-branding"
        href="${addUtmParameters(
          "https://about.readthedocs.com/",
          "flyout",
          this.config.projects.current.slug,
        )}"
        title="Hosted by Read the Docs"
      >
        <img src="${READTHEDOCS_LOGO}" alt="Read the Docs" />
      </a>
    `;
  }

  renderSettings() {
    // Reloading with the param set to false clears the remembered opt-in.
    const classicUrl = new URL(window.location.href);
    classicUrl.searchParams.set(FLYOUT_V2_QUERY_PARAM, "false");

    return html`
      <select
        class="bar-select"
        @change=${this._onPositionChange}
        aria-label="Bar position"
        title="Bar position"
      >
        <option disabled>Position</option>
        ${POSITIONS.map(
          (p) =>
            html`<option value="${p}" ?selected=${p === this.position}>
              ${p.replace("-", " ")}
            </option>`,
        )}
      </select>
      <select
        class="bar-select"
        @change=${this._onThemeChange}
        aria-label="Bar theme"
        title="Bar theme"
      >
        <option disabled>Theme</option>
        ${THEMES.map(
          (t) =>
            html`<option value="${t}" ?selected=${t === this.theme}>
              ${t} theme
            </option>`,
        )}
      </select>
      <label
        class="bar-field"
        title="Minimise the bar by itself when it is left alone"
      >
        <input
          type="checkbox"
          .checked=${this.autoHide}
          @change=${this._onAutoHideChange}
        />
        Auto-hide
      </label>
      <a
        class="bar-link"
        href="${classicUrl.href}"
        title="Switch back to the classic flyout"
        aria-label="Switch back to the classic flyout"
      >
        ${this.iconXmark.node[0]}
      </a>
    `;
  }

  renderNotifications() {
    if (!this._notificationsEnabled) {
      return nothing;
    }
    // The panel is always mounted so it can report whether there is
    // anything to show; the bell only appears when there is.
    return html`
      <div
        class=${classMap({ "bell-wrap": true, open: this.notificationsOpen })}
        ?hidden=${!this.hasNotification}
      >
        <button
          class="bell"
          @click=${this._onBellClick}
          title="Notifications"
          aria-label="Notifications"
          aria-expanded=${this.notificationsOpen}
        >
          ${this.iconBell.node[0]}
        </button>
        <div class="bell-dropdown" role="status">
          <readthedocs-notification-panel
            .config=${this.config}
            @readthedocs-notification-panel-change=${this._onNotificationChange}
          ></readthedocs-notification-panel>
        </div>
      </div>
    `;
  }

  // ---- Width changes ----
  // The bar is sized by its content. Switching addons animates from the
  // old width to the new one instead of jumping.

  willUpdate(changedProperties) {
    if (
      (changedProperties.has("activePanel") ||
        changedProperties.has("collapsed")) &&
      this.hasUpdated
    ) {
      const rect = this._container()?.getBoundingClientRect();
      this._widthBefore = rect?.width;
      this._leftBefore = rect?.left;
    }
  }

  async updated(changedProperties) {
    if (
      !(
        changedProperties.has("activePanel") ||
        changedProperties.has("collapsed")
      ) ||
      !this._widthBefore
    ) {
      return;
    }
    const before = this._widthBefore;
    this._widthBefore = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const container = this._container();
    const content = container.querySelector(".bar-content");
    // An addon that is its own element renders after this one. Measuring
    // before it has would animate towards an empty bar and then snap.
    await content.firstElementChild?.updateComplete;
    const afterRect = container.getBoundingClientRect();
    const after = afterRect.width;
    // The folded tab is centred at top-center while the bar is anchored
    // left of the middle, so folding also moves the left edge.
    const leftBefore = this._leftBefore;
    const moves = Math.abs(leftBefore - afterRect.left) > 0.5;

    const timing = { duration: 200, easing: "ease" };
    const fading = this.collapsed ? container.querySelector(".pill") : content;
    fading.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    if (before === after && !moves) {
      return;
    }
    const from = { width: `${before}px` };
    const to = { width: `${after}px` };
    if (moves && this.position === "top-center") {
      // Animate the left edge in pixels, with the centring translate off,
      // so the tab slides between the middle and the anchor.
      Object.assign(from, { left: `${leftBefore}px`, translate: "none" });
      Object.assign(to, { left: `${afterRect.left}px`, translate: "none" });
    }
    container.classList.add("resizing");
    const animation = container.animate([from, to], timing);
    animation.onfinish = animation.oncancel = () =>
      container.classList.remove("resizing");
  }

  render() {
    if (this.config === null) {
      return nothing;
    }

    const classes = {
      container: true,
      collapsed: this.collapsed,
      [this.position]: true,
      [`theme-${this._effectiveTheme()}`]: true,
    };

    return html`
      <div
        class=${classMap(classes)}
        @keydown=${this._onKeydown}
        @mouseenter=${this._cancelCollapse}
        @mouseleave=${this._scheduleCollapse}
        @focusin=${this._cancelCollapse}
        @focusout=${this._scheduleCollapse}
      >
        ${this.renderPill()} ${this.renderHamburger()}
        ${this.renderSearchShortcut()}
        <div class="bar-content panel-${this.activePanel}">
          ${this.renderBarContent()}
        </div>
        ${this.renderNotifications()} ${this.renderBranding()}
      </div>
    `;
  }

  _onFlyoutShow = () => {
    this._switchPanel(PANEL_MENU);
  };

  _onFlyoutHide = () => {
    this._minimise();
  };

  // The search box lives in the main view.
  _onSearchShow = () => {
    if (!this._searchEnabled) {
      return;
    }
    this._switchPanel(PANEL_MENU);
    this.updateComplete.then(() => this._searchPanel()?.focusInput());
  };

  _onPanelSet = (e) => {
    if (e.detail?.panel) {
      this._switchPanel(e.detail.panel);
    }
  };

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener(
      EVENT_READTHEDOCS_FLYOUT_SHOW,
      this._onFlyoutShow,
    );
    document.addEventListener(
      EVENT_READTHEDOCS_FLYOUT_HIDE,
      this._onFlyoutHide,
    );
    document.addEventListener(
      EVENT_READTHEDOCS_SEARCH_SHOW,
      this._onSearchShow,
    );
    document.addEventListener(
      EVENT_READTHEDOCS_FLYOUT_PANEL_SET,
      this._onPanelSet,
    );
    window.addEventListener("click", this._onWindowClick);
    this._prefersLight.addEventListener("change", this._onColorSchemeChange);
  }

  disconnectedCallback() {
    clearTimeout(this._notificationTimer);
    clearTimeout(this._hideTimer);
    document.removeEventListener(
      EVENT_READTHEDOCS_FLYOUT_SHOW,
      this._onFlyoutShow,
    );
    document.removeEventListener(
      EVENT_READTHEDOCS_FLYOUT_HIDE,
      this._onFlyoutHide,
    );
    document.removeEventListener(
      EVENT_READTHEDOCS_SEARCH_SHOW,
      this._onSearchShow,
    );
    document.removeEventListener(
      EVENT_READTHEDOCS_FLYOUT_PANEL_SET,
      this._onPanelSet,
    );
    window.removeEventListener("click", this._onWindowClick);
    this._prefersLight.removeEventListener("change", this._onColorSchemeChange);
    super.disconnectedCallback();
  }
}

/**
 * Flyout v2 addon.
 *
 * Runs alongside the original flyout for testing. Enable it with
 * `?readthedocs-flyout-v2=true`; the original flyout, search modal,
 * notification toast and standalone file tree diff bar step aside when it
 * is active.
 */
export class FlyoutV2Addon extends AddonBase {
  static jsonValidationURI =
    "http://v1.schemas.readthedocs.org/addons.flyout.json";
  static addonEnabledPath = "addons.flyout.enabled";
  static addonName = "FlyoutV2";
  static addonLocalStorageKey = "readthedocs-flyout-v2-storage-key";
  static elementClass = FlyoutV2Element;

  static isEnabled(config, httpStatus) {
    return isFlyoutV2Enabled() && super.isEnabled(config, httpStatus);
  }

  static requiresUrlParam() {
    // Same reason as the original flyout: version/language links need the
    // resolved filename to keep the reader on the same page.
    return docTool.isSinglePageApplication();
  }
}

customElements.define(FlyoutV2Element.elementName, FlyoutV2Element);

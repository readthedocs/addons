import READTHEDOCS_LOGO from "./images/logo-light.svg";
import { library, icon } from "@fortawesome/fontawesome-svg-core";
import {
  faArrowUpRightFromSquare,
  faBars,
  faArrowsRotate,
  faBell,
  faQuestion,
  faFileLines,
  faGear,
  faHammer,
  faCircleHalfStroke,
  faCodeBranch,
  faDownload,
  faHouse,
  faLanguage,
  faMagnifyingGlass,
  faMoon,
  faSun,
  faUpDownLeftRight,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { html, nothing, LitElement } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { default as objectPath } from "object-path";

import styleSheet from "./flyout-v2.css";
import { collectDefaults } from "./defaults";
import {
  AddonBase,
  addUtmParameters,
  docTool,
  getLinkWithFilename,
} from "./utils";
import { ADDONS_V2_PARAM } from "./addons-v2-loader";
import { BuildWatcher } from "./build-watcher";
import {
  EVENT_READTHEDOCS_FLYOUT_HIDE,
  EVENT_READTHEDOCS_FLYOUT_PANEL_SET,
  EVENT_READTHEDOCS_FLYOUT_SHOW,
  EVENT_READTHEDOCS_SEARCH_SHOW,
} from "./events";

import "./search-v2.js";
import "./filetreediff-v2.js";
import { VISUAL_DIFF_HELP_URL } from "./filetreediff.js";
import "./listbox.js";
import "./notification-v2.js";

// The bar's `:root` variables (sizes, offsets, colours), for the document to
// adopt next to the classic addons' defaults.
export const flyoutV2DefaultStyleSheet = collectDefaults([styleSheet]);

// The main view: search plus the build's details (language, version,
// downloads, project links).
export const PANEL_MENU = "menu";
export const ADDONS_HELP_URL =
  "https://docs.readthedocs.com/platform/stable/addons.html";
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

// With auto-hide on: idle time before the bar slides away.
const AUTO_HIDE_DELAY = 4000;
// How long a mouse rests on the hidden bar's handle before it comes back, so
// heading for the browser's tabs past the top edge does not pull it down.
// Keep in step with the hover transition-delay in flyout-v2.css.
const REVEAL_DELAY = 150;
// How long a notification stays open under the bell before folding away.
const NOTIFICATION_SHOW_DELAY = 8000;

const DOWNLOAD_NAMES = { pdf: "PDF", epub: "EPUB", htmlzip: "HTML" };

// Dashboard URLs come back on the legacy domain; point at the app.
function toAppUrl(url) {
  return url
    .replace("readthedocs.org", "app.readthedocs.org")
    .replace("readthedocs.com", "app.readthedocs.com")
    .replace("app.app.", "app.");
}

/**
 * The position a theme author set on the classic flyout's element, which is
 * documented: `<readthedocs-flyout position="bottom-left">`. The classic
 * flyout is not registered here, so read the attribute from the page.
 */
function getThemePosition() {
  const position = document
    .querySelector("readthedocs-flyout[position]")
    ?.getAttribute("position");
  return POSITIONS.includes(position) ? position : null;
}

/**
 * Flyout v2: a single bar that hosts the active addon's UI inline.
 *
 * The main view puts search next to the build's details: language,
 * version, downloads and project links. The hamburger switches to the
 * other addons, each a compact, bar-sized version of itself. Left alone,
 * the bar slides out of view, leaving a thin handle that brings it back.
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
    notificationUnread: { state: true },
    newBuild: { state: true },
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
    this._openListboxes = new Set();
    this.hasNotification = false;
    this.notificationUnread = false;
    // The build that replaced the one this page came from, once there is one.
    this.newBuild = null;
    this._buildWatcher = new BuildWatcher({ onNewBuild: this._onNewBuild });
    this.notificationsOpen = false;
    this.collapsed = false;
    this.autoHide = true;
    this.autoHideDelay = AUTO_HIDE_DELAY;
    this._hideTimer = null;
    this._revealTimer = null;
    this._pointerType = null;
    this._prefersLight = window.matchMedia("(prefers-color-scheme: light)");

    library.add(faArrowUpRightFromSquare);
    library.add(faBars);
    library.add(faBell, faArrowsRotate, faQuestion);
    library.add(faCodeBranch, faLanguage);
    library.add(faSun, faMoon, faCircleHalfStroke, faUpDownLeftRight);
    library.add(faDownload);
    library.add(faFileLines);
    library.add(faGear);
    library.add(faHammer);
    library.add(faHouse);
    library.add(faMagnifyingGlass);
    library.add(faXmark);

    this.iconBars = icon(faBars, { classes: ["icon"] });
    this.iconBell = icon(faBell, { classes: ["icon"] });
    this.iconHelp = icon(faQuestion, { classes: ["icon"] });
    this.iconDownload = icon(faDownload, { classes: ["icon"] });
    // Kept as nodes: Font Awesome's `node` builds a new element on each read.
    this.iconBranch = icon(faCodeBranch, { classes: ["icon"] }).node[0];
    this.iconLanguage = icon(faLanguage, { classes: ["icon"] }).node[0];
    this.iconPosition = icon(faUpDownLeftRight, { classes: ["icon"] }).node[0];
    this.themeIcons = {
      dark: icon(faMoon, { classes: ["icon"] }).node[0],
      light: icon(faSun, { classes: ["icon"] }).node[0],
      system: icon(faCircleHalfStroke, { classes: ["icon"] }).node[0],
    };
    this.iconRefresh = icon(faArrowsRotate, { classes: ["icon"] });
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
    this._isPullRequestBuild =
      objectPath.get(this.config, "versions.current.type") === "external";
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
      : dashboardPosition || getThemePosition() || DEFAULT_POSITION;
    this.theme = THEMES.includes(stored.theme) ? stored.theme : DEFAULT_THEME;
    this.autoHide = stored.autoHide !== false;

    this.activePanel = this._initialPanel(stored.activePanel);

    this.newBuild = null;
    this._startBuildWatcher();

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
    this._closeListboxes();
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
    const focusable = "input, button, a[href], readthedocs-listbox";
    const target =
      content.querySelector(focusable) ||
      content.firstElementChild?.shadowRoot?.querySelector(focusable);
    target?.focus();
  }

  // ---- Auto-hide ----
  // Left alone the bar slides out of view, leaving a thin handle at the
  // screen edge; hovering, tapping or tabbing into it brings the bar back.
  // Settings can turn auto-hide off.

  _isBusy() {
    // Keep the bar while it is hovered, is being typed in or tabbed
    // through, or something is open.
    return (
      this.hamburgerOpen ||
      this.notificationsOpen ||
      this._hasOpenListbox() ||
      this.matches(":hover") ||
      this._hasKeyboardFocus()
    );
  }

  // A list removed from the page while open (its view was switched away)
  // never says it closed: forget it, or the bar would never hide again.
  _hasOpenListbox() {
    for (const listbox of this._openListboxes) {
      if (!listbox.isConnected || !listbox.open) {
        this._openListboxes.delete(listbox);
      }
    }
    return this._openListboxes.size > 0;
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
    clearTimeout(this._revealTimer);
    this._hideTimer = null;
    this.collapsed = false;
  };

  // Touch and pen bring the hidden bar back at once; a mouse has to rest on
  // the handle for a moment first.
  _onPointerEnter = (e) => {
    this._pointerType = e.pointerType;
  };

  _onMouseEnter = () => {
    if (this.collapsed && this._pointerType === "mouse") {
      clearTimeout(this._revealTimer);
      this._revealTimer = setTimeout(this._cancelCollapse, REVEAL_DELAY);
      return;
    }
    this._cancelCollapse();
  };

  _onMouseLeave = () => {
    clearTimeout(this._revealTimer);
    this._scheduleCollapse();
  };

  // A tap on the handle.
  _onContainerClick = () => {
    if (this.collapsed) {
      this._cancelCollapse();
    }
  };

  _minimise = () => {
    clearTimeout(this._hideTimer);
    this.hamburgerOpen = false;
    this._closeNotifications();
    this.collapsed = true;
  };

  _closeListboxes() {
    [...this._openListboxes].forEach((listbox) => listbox.hide());
    this._openListboxes.clear();
  }

  _onHamburgerToggle = (e) => {
    e.stopPropagation();
    this.hamburgerOpen = !this.hamburgerOpen;
    if (this.hamburgerOpen) {
      this._closeNotifications();
    }
  };

  // ---- Notifications ----
  // The notification lives in a dropdown under the bell. Until the reader
  // closes it with its X, it opens by itself on every page and folds away
  // after a few seconds, and the bell keeps its green dot. The bell, a click
  // outside or Escape only fold it away. The X marks it seen: the dot goes
  // away and it no longer opens by itself. The bell stays as long as the
  // page has a notification, so it can always be brought back. A click on
  // the notification itself leaves it open, so its text can be selected.

  _onNotificationChange = (e) => {
    this.hasNotification = e.detail.hasNotification;
    this.notificationUnread = e.detail.unread;
    if (!this.hasNotification) {
      this._closeNotifications();
    } else if (!this._notificationAnnounced && this.notificationUnread) {
      this._notificationAnnounced = true;
      this.notificationsOpen = true;
      this._scheduleNotificationsClose();
    }
  };

  // ---- New builds ----
  // The docs can be rebuilt while a page is open: a pull request gets another
  // commit, a version is rebuilt. The bar asks the API now and then and offers
  // a refresh when the page is out of date.

  _startBuildWatcher() {
    if (this.config && this.isConnected && !this.newBuild) {
      this._buildWatcher.start(this.config);
    }
  }

  // Worth interrupting for once: bring the bar back and open the bell. It
  // stays until the reader refreshes or clicks away, then the dot carries it.
  _onNewBuild = (build) => {
    this.newBuild = build;
    clearTimeout(this._notificationTimer);
    this._closeListboxes();
    this.hamburgerOpen = false;
    this.notificationsOpen = true;
    this._cancelCollapse();
  };

  _reload() {
    window.location.reload();
  }

  _onRefreshClick = () => this._reload();

  renderNewBuild() {
    if (!this.newBuild) {
      return nothing;
    }
    const buildUrl = objectPath.get(this.newBuild, "urls.build");
    return html`
      <div class="build-notice">
        ${this.iconRefresh.node[0]}
        <div class="title">A newer build of these docs is available</div>
        <div class="content">
          This page was built before
          ${
            buildUrl
              ? html`<a href="${buildUrl}">the latest build</a>`
              : "the latest build"
          }.
          <button class="refresh" @click=${this._onRefreshClick}>
            Refresh this page
          </button>
        </div>
      </div>
    `;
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

  // The notification's X is the only way to mark it seen (the panel does
  // that itself): the unread dot goes away and the bell stays.
  _onNotificationClose = () => {
    this._closeNotifications();
  };

  // A list opened from the bar: one dropdown at a time, and the bar stays
  // while it is open.
  _onListboxToggle = (e) => {
    const listbox = e.composedPath()[0];
    if (e.detail.open) {
      this._openListboxes.add(listbox);
      this.hamburgerOpen = false;
      this._closeNotifications();
      this._cancelCollapse();
    } else {
      this._openListboxes.delete(listbox);
      this._scheduleCollapse();
    }
  };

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
  // click that reaches the window came from outside the bar. A click on the
  // notification itself (selecting its text, say) leaves it open.
  _onWindowClick = (e) => {
    const bellWrap = this.renderRoot.querySelector(".bell-wrap");
    if (bellWrap && e?.composedPath().includes(bellWrap)) {
      return;
    }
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

  // Downloads open in place, so put the list back on its placeholder.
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
    return this.renderRoot.querySelector("readthedocs-search-v2");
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
        return html`<readthedocs-filetreediff-v2
          .config=${this.config}
        ></readthedocs-filetreediff-v2>`;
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
          ? html`<readthedocs-search-v2
              .config=${this.config}
              direction=${this._growDirection()}
              anchor=${this._growAnchor()}
            ></readthedocs-search-v2>`
          : nothing
      }
      ${
        this._hasLanguages
          ? html`<readthedocs-listbox
              label="Language"
              .leadingIcon=${this.iconLanguage}
              .options=${translations
                .concat(current)
                .sort((a, b) => a.language.code.localeCompare(b.language.code))
                .map((t) => ({
                  value: getLinkWithFilename(t.urls.documentation, filename),
                  label: t.language.code,
                }))}
              .value=${getLinkWithFilename(current.urls.documentation, filename)}
              @change=${this._onSelectNavigate}
            ></readthedocs-listbox>`
          : nothing
      }
      ${
        this._isPullRequestBuild
          ? this.renderPullRequestBuild()
          : this._hasVersions
            ? html`<readthedocs-listbox
                label="Version"
                .leadingIcon=${this.iconBranch}
                .options=${this.config.versions.active.map((v) => ({
                  value: getLinkWithFilename(v.urls.documentation, filename),
                  label:
                    v.slug === this._defaultVersion ? `${v.slug} ★` : v.slug,
                }))}
                .value=${getLinkWithFilename(
                  (
                    this.config.versions.active.find(
                      (v) => v.slug === this.config.versions.current.slug,
                    ) || this.config.versions.current
                  ).urls.documentation,
                  filename,
                )}
                @change=${this._onSelectNavigate}
              ></readthedocs-listbox>`
            : nothing
      }
      ${this.renderProjectDetails()}
    `;
  }

  // A pull request build is not one of the project's versions: a version
  // list would show nothing selected (or a version of the same name) and
  // invite switching away. Name the pull request instead, as plain text
  // that links to it (#574).
  renderPullRequestBuild() {
    const { slug, urls } = this.config.versions.current;
    return html`<a
      class="pr-build"
      href=${urls?.vcs || nothing}
      title="Pull request build"
      >${this.iconBranch}#${slug}</a
    >`;
  }

  // Downloads and the project's pages on Read the Docs, as part of the
  // main view.
  renderProjectDetails() {
    const { slug, urls } = this.config.projects.current;
    const vcs = this.config.addons.flyout.vcs;

    return html`
      ${
        this._hasDownloads
          ? html`<readthedocs-listbox
              label="Download"
              .icon=${this.iconDownload.node[0]}
              .options=${Object.entries(
                this.config.versions.current.downloads,
              ).map(([name, url]) => ({
                value: url,
                label: DOWNLOAD_NAMES[name] || name,
              }))}
              .value=${""}
              @change=${this._onDownloadSelect}
            ></readthedocs-listbox>`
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

  // Always in the bar, before the bell. Points at the help for what the bar
  // shows: the visual diff in Changed files, Addons in general elsewhere.
  renderHelp() {
    const visualDiff = this.activePanel === PANEL_FILEDIFF;
    return html`
      <a
        class="bar-button bar-help"
        href=${visualDiff ? VISUAL_DIFF_HELP_URL : ADDONS_HELP_URL}
        title=${visualDiff ? "Help: visual diff" : "Help: Read the Docs Addons"}
        aria-label="Help"
        target="_blank"
        rel="noopener"
      >
        ${this.iconHelp.node[0]}
      </a>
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
        target="_blank"
        rel="noopener"
      >
        <img src="${READTHEDOCS_LOGO}" alt="Read the Docs" />
      </a>
    `;
  }

  renderSettings() {
    // Reloading with the param set to false clears the remembered opt-in.
    const classicUrl = new URL(window.location.href);
    classicUrl.searchParams.set(ADDONS_V2_PARAM, "false");

    return html`
      <readthedocs-listbox
        label="Position"
        .icon=${this.iconPosition}
        .options=${POSITIONS.map((p) => ({
          value: p,
          label: p.replace("-", " "),
        }))}
        .value=${this.position}
        @change=${this._onPositionChange}
      ></readthedocs-listbox>
      <readthedocs-listbox
        label="Theme"
        .icon=${this.themeIcons[this.theme]}
        .options=${THEMES.map((t) => ({ value: t, label: `${t} theme` }))}
        .value=${this.theme}
        @change=${this._onThemeChange}
      ></readthedocs-listbox>
      <label class="bar-field" title="Slide the bar away when it is left alone">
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
    if (!this._notificationsEnabled && !this.newBuild) {
      return nothing;
    }
    // The panel is always mounted so it can report whether there is
    // anything to show; the bell only appears when there is.
    return html`
      <div
        class=${classMap({
          "bell-wrap": true,
          open: this.notificationsOpen,
          unread: this.notificationUnread || Boolean(this.newBuild),
        })}
        ?hidden=${!this.hasNotification && !this.newBuild}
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
          ${this.renderNewBuild()}
          ${
            this._notificationsEnabled
              ? html`<readthedocs-notification-v2
                  .config=${this.config}
                  @readthedocs-notification-v2-change=${
                    this._onNotificationChange
                  }
                  @readthedocs-notification-v2-close=${
                    this._onNotificationClose
                  }
                ></readthedocs-notification-v2>`
              : nothing
          }
        </div>
      </div>
    `;
  }

  // ---- Width changes ----
  // The bar is sized by its content. Switching addons animates from the
  // old width to the new one instead of jumping.

  willUpdate(changedProperties) {
    if (changedProperties.has("activePanel") && this.hasUpdated) {
      this._widthBefore = this._container()?.getBoundingClientRect().width;
    }
  }

  async updated(changedProperties) {
    if (!changedProperties.has("activePanel") || !this._widthBefore) {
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
    const after = container.getBoundingClientRect().width;

    const timing = { duration: 200, easing: "ease" };
    content.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    if (before === after) {
      return;
    }
    container.classList.add("resizing");
    const animation = container.animate(
      [{ width: `${before}px` }, { width: `${after}px` }],
      timing,
    );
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
        data-listbox-boundary
        @keydown=${this._onKeydown}
        @readthedocs-listbox-toggle=${this._onListboxToggle}
        @pointerenter=${this._onPointerEnter}
        @mouseenter=${this._onMouseEnter}
        @mouseleave=${this._onMouseLeave}
        @click=${this._onContainerClick}
        @focusin=${this._cancelCollapse}
        @focusout=${this._scheduleCollapse}
      >
        ${this.renderHamburger()} ${this.renderSearchShortcut()}
        <div class="bar-content panel-${this.activePanel}">
          ${this.renderBarContent()}
        </div>
        ${this.renderHelp()} ${this.renderNotifications()}
        ${this.renderBranding()}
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
    this._startBuildWatcher();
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
    this._buildWatcher.stop();
    clearTimeout(this._notificationTimer);
    clearTimeout(this._hideTimer);
    clearTimeout(this._revealTimer);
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

  static requiresUrlParam() {
    // Same reason as the original flyout: version/language links need the
    // resolved filename to keep the reader on the same page.
    return docTool.isSinglePageApplication();
  }
}

customElements.define(FlyoutV2Element.elementName, FlyoutV2Element);

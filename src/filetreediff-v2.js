import { html, nothing } from "lit";
import { default as objectPath } from "object-path";

import styleSheet from "./filetreediff-v2.css";
import { FileTreeDiffAddon, FileTreeDiffElement } from "./filetreediff.js";
import {
  DOCDIFF_URL_PARAM,
  DOCDIFF_CHUNK_URL_PARAM,
  DOCDIFF_BASE_URL_PARAM,
  getBaseUrlForVersion,
} from "./docdiff.js";
import {
  EVENT_READTHEDOCS_DOCDIFF_ADDED_REMOVED_SHOW,
  EVENT_READTHEDOCS_DOCDIFF_BASE_CHANGED,
} from "./events";
import { getQueryParam } from "./utils";
import "./listbox.js";

// On <html> while removals are hidden; docdiff.document.css hides them.
const HIDE_REMOVALS_CLASS = "readthedocs-diff-hide-removals";
const HIDE_REMOVALS_STORAGE_KEY = "flyout-v2-hide-removals";

// A reading preference: it follows the reader across pages, and holds in
// every view of the bar, not only while Changed files is open. Without a
// diff on the page the class matches nothing.
// This runs when the bundle loads: storage that is blocked or holds
// something that is not JSON must not stop the bar, so it reads as off.
function isHideRemovalsOn() {
  try {
    return Boolean(
      FileTreeDiffAddon.getLocalStorage()[HIDE_REMOVALS_STORAGE_KEY],
    );
  } catch {
    return false;
  }
}

export function applyHideRemovals(on = isHideRemovalsOn()) {
  document.documentElement.classList.toggle(HIDE_REMOVALS_CLASS, on);
}

/**
 * File tree diff UI hosted inside the flyout v2 bar.
 *
 * Reuses the standalone element's markup and behaviour (file selector,
 * show-diff toggle, chunk navigation) and only swaps the positioning. Adds a
 * selector for the version to diff against, and lists the files in the bar's
 * own dropdown, which can be filtered once the list is long.
 */
export class FileTreeDiffV2Element extends FileTreeDiffElement {
  static elementName = "readthedocs-filetreediff-v2";

  static properties = {
    baseVersion: { state: true },
    hideRemovals: { state: true },
  };

  static styles = styleSheet;

  constructor() {
    super();
    this.baseVersion = null;
    this.hideRemovals = false;
  }

  connectedCallback() {
    super.connectedCallback();

    // This element mounts only when the reader picks it from the hamburger,
    // which can be long after DocDiff announced its state. Read the current
    // state from the URL instead of waiting for the next event.
    this.docDiffEnabled = getQueryParam(DOCDIFF_URL_PARAM) === "true";
    this.hideRemovals = isHideRemovalsOn();
    this.chunks = this.getChunks();
    const chunkFromUrl = parseInt(getQueryParam(DOCDIFF_CHUNK_URL_PARAM));
    this.chunkIndex =
      Math.min(this.chunks.length, Math.max(0, chunkFromUrl)) || 1;
    this.baseVersion = getQueryParam(DOCDIFF_BASE_URL_PARAM);
  }

  // The bar has its own help link, always in the same place.
  renderHelpLink() {
    return nothing;
  }

  // ---- Chunk arrows ----

  // Buttons rather than the standalone bar's spans, so the keyboard reaches
  // them.
  renderArrows() {
    if (!this.docDiffEnabled) {
      return nothing;
    }
    return html`
      <span class="chunks"
        >${this.chunks.length ? this.chunkIndex : 0} of
        ${this.chunks.length || 0}</span
      >
      <button
        class="arrow"
        type="button"
        aria-label="Previous change"
        title="Previous change"
        @click=${this.previousChunk}
      >
        ${this.iconArrowUp.node[0]}
      </button>
      <button
        class="arrow"
        type="button"
        aria-label="Next change"
        title="Next change"
        @click=${this.nextChunk}
      >
        ${this.iconArrowDown.node[0]}
      </button>
    `;
  }

  // ---- Hide removals ----

  // Only meaningful while the diff is on, so it only shows then.
  renderDocDiffOptions() {
    if (!this.docDiffEnabled) {
      return nothing;
    }
    return html`
      <label class="hide-removals" title="Show only what was added">
        <input
          type="checkbox"
          .checked=${this.hideRemovals}
          @change=${this._onHideRemovalsChange}
        />
        Hide removals
      </label>
    `;
  }

  // Hidden removals are not chunks: the arrows would stop on nothing.
  getChunkSelector() {
    return this.hideRemovals
      ? ".doc-diff-added"
      : ".doc-diff-added, .doc-diff-removed";
  }

  _onHideRemovalsChange = (e) => {
    this.hideRemovals = e.target.checked;
    try {
      FileTreeDiffAddon.setLocalStorage({
        [HIDE_REMOVALS_STORAGE_KEY]: this.hideRemovals,
      });
    } catch {
      // Blocked, full or corrupt storage: it applies to this page only.
    }
    applyHideRemovals(this.hideRemovals);
    this.chunks = this.getChunks();
    this.chunkIndex = Math.min(this.chunkIndex, this.chunks.length) || 1;
    if (this.chunks.length) {
      this.scrollToChunk(this.chunks[this.chunkIndex - 1]);
    }
  };

  // ---- Base version ----

  /** Versions the diff can be compared against: every active one but this. */
  _getBaseCandidates() {
    const current = objectPath.get(this.config, "versions.current.slug");
    return objectPath
      .get(this.config, "versions.active", [])
      .filter((v) => v.slug !== current);
  }

  /** The version the configured base page belongs to, if it can be told. */
  _getConfiguredBaseVersion() {
    const baseUrl = objectPath.get(this.config, "addons.doc_diff.base_url");
    if (!baseUrl) {
      return null;
    }
    const version = this._getBaseCandidates().find((v) =>
      baseUrl.startsWith(v.urls.documentation),
    );
    return version ? version.slug : null;
  }

  /**
   * The version the diff compares against when the reader picked none:
   * the configured base page's version, else the project's default one.
   */
  _getDefaultBaseVersion() {
    const configured = this._getConfiguredBaseVersion();
    if (configured) {
      return configured;
    }
    const defaultVersion = objectPath.get(
      this.config,
      "projects.current.default_version",
    );
    return this._getBaseCandidates().some((v) => v.slug === defaultVersion)
      ? defaultVersion
      : null;
  }

  renderDocDiffBase() {
    const candidates = this._getBaseCandidates();
    if (!candidates.length) {
      return nothing;
    }
    // Reads as "Show diff vs <version>". The ★ marks the version the diff
    // compares against unless the reader picks another, like the default
    // version in the Version list.
    const defaultBase = this._getDefaultBaseVersion();
    // Kept together so a narrow bar never wraps between "vs" and the version.
    return html`
      <span class="compare">
        <span class="base-label">vs</span>
        <readthedocs-listbox
          label="Compare with"
          placeholder="Base version"
          .options=${candidates.map((v) => ({
            value: v.slug,
            label: v.slug === defaultBase ? `${v.slug} ★` : v.slug,
          }))}
          .value=${this.baseVersion || this._getDefaultBaseVersion() || ""}
          @change=${this._onBaseChange}
        ></readthedocs-listbox>
      </span>
    `;
  }

  _onBaseChange = (e) => {
    const version = e.target.value;
    const baseUrl = getBaseUrlForVersion(this.config, version);
    if (!baseUrl) {
      return;
    }
    this.baseVersion = version;

    // Remembered in the URL so it carries over to the other changed files.
    const url = new URL(window.location.href);
    url.searchParams.set(DOCDIFF_BASE_URL_PARAM, version);
    window.history.replaceState({}, "", url);

    document.dispatchEvent(
      new CustomEvent(EVENT_READTHEDOCS_DOCDIFF_BASE_CHANGED, {
        detail: { baseUrl, version },
      }),
    );
    // Picking something to compare with means wanting to see the diff.
    if (!this.docDiffEnabled) {
      document.dispatchEvent(
        new CustomEvent(EVENT_READTHEDOCS_DOCDIFF_ADDED_REMOVED_SHOW),
      );
    }
  };

  // ---- Changed files ----

  /** The page being read, relative to the version's root (e.g. "index.html"). */
  _getCurrentFilename() {
    const root = objectPath.get(
      this.config,
      "versions.current.urls.documentation",
    );
    const current = this.getCurrentPageUrl();
    let path = current;
    if (root && current.startsWith(root)) {
      path = current.slice(root.length);
    } else {
      path = new URL(current).pathname;
    }
    path = path.replace(/^\/+/, "");
    return path === "" || path.endsWith("/") ? `${path}index.html` : path;
  }

  // The same files as the standalone bar's selector, in the bar's own list
  // (which brings a filter box once the list is long).
  renderFileSelect() {
    const diffData = objectPath.get(this.config, "addons.filetreediff.diff");
    const currentUrl = this.getCurrentPageUrl();
    const toOptions = (files, group, mark) =>
      files.map((f) => ({
        value: f.urls.current,
        label: `${mark} ${f.filename}`,
        group,
      }));
    return html`
      <readthedocs-listbox
        name="files"
        label="Changed files"
        placeholder=${this._getCurrentFilename()}
        .options=${[
          ...toOptions(diffData.added, "Added", "+"),
          ...toOptions(diffData.modified, "Changed", "±"),
        ]}
        .value=${currentUrl}
        @change=${this.handleFileChange}
      ></readthedocs-listbox>
    `;
  }
}

applyHideRemovals();

customElements.define(FileTreeDiffV2Element.elementName, FileTreeDiffV2Element);

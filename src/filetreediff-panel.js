import { library, icon } from "@fortawesome/fontawesome-svg-core";
import { faQuestion } from "@fortawesome/free-solid-svg-icons";
import { html, nothing } from "lit";
import { default as objectPath } from "object-path";

import styleSheet from "./filetreediff-panel.css";
import { FileTreeDiffElement } from "./filetreediff.js";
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

// Above this many changed files the list gets a text filter.
const FILTER_THRESHOLD = 10;

/**
 * File tree diff UI hosted inside the flyout v2 bar.
 *
 * Reuses the standalone element's markup and behaviour (file selector,
 * show-diff toggle, chunk navigation) and only swaps the positioning. Adds a
 * selector for the version to diff against, and a filter box for long lists
 * of files.
 */
export class FileTreeDiffPanelElement extends FileTreeDiffElement {
  static elementName = "readthedocs-filetreediff-panel";

  static properties = {
    fileFilter: { state: true },
    baseVersion: { state: true },
  };

  static styles = styleSheet;

  constructor() {
    super();
    this.fileFilter = "";
    this.baseVersion = null;

    // The link to the visual diff documentation. A plain glyph like the
    // bar's other icons, instead of the standalone bar's filled disc.
    library.add(faQuestion);
    this.iconCircleInfo = icon(faQuestion, { classes: ["icon"] });
  }

  connectedCallback() {
    super.connectedCallback();

    // This element mounts only when the reader picks it from the hamburger,
    // which can be long after DocDiff announced its state. Read the current
    // state from the URL instead of waiting for the next event.
    this.docDiffEnabled = getQueryParam(DOCDIFF_URL_PARAM) === "true";
    this.chunks = this.getChunks();
    const chunkFromUrl = parseInt(getQueryParam(DOCDIFF_CHUNK_URL_PARAM));
    this.chunkIndex =
      Math.min(this.chunks.length, Math.max(0, chunkFromUrl)) || 1;
    this.baseVersion = getQueryParam(DOCDIFF_BASE_URL_PARAM);
  }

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

  renderDocDiffBase() {
    const candidates = this._getBaseCandidates();
    if (!candidates.length) {
      return nothing;
    }
    const selected = this.baseVersion || this._getConfiguredBaseVersion();
    // Reads as "Show diff vs <version>".
    return html`
      <span class="base-label">vs</span>
      <select
        class="base-version"
        @change=${this._onBaseChange}
        aria-label="Compare with"
        title="Version this page is compared with"
      >
        <option disabled ?selected=${!selected}>Base version</option>
        ${candidates.map(
          (v) => html`
            <option value="${v.slug}" ?selected=${v.slug === selected}>
              ${v.slug}
            </option>
          `,
        )}
      </select>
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

  // ---- File filter ----

  getDiffFiles() {
    const files = super.getDiffFiles();
    const query = this.fileFilter.trim().toLowerCase();
    if (!query) {
      return files;
    }
    const matches = (f) => f.filename.toLowerCase().includes(query);
    return {
      added: files.added.filter(matches),
      modified: files.modified.filter(matches),
    };
  }

  renderFileFilter() {
    const all = super.getDiffFiles();
    if (all.added.length + all.modified.length <= FILTER_THRESHOLD) {
      return nothing;
    }
    return html`<input
      class="file-filter"
      type="search"
      placeholder="Filter files"
      aria-label="Filter changed files"
      autocomplete="off"
      .value=${this.fileFilter}
      @input=${this._onFilterInput}
    />`;
  }

  _onFilterInput = (e) => {
    this.fileFilter = e.target.value;
  };
}

customElements.define(
  FileTreeDiffPanelElement.elementName,
  FileTreeDiffPanelElement,
);

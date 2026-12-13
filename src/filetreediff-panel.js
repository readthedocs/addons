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
import "./listbox.js";

/**
 * File tree diff UI hosted inside the flyout v2 bar.
 *
 * Reuses the standalone element's markup and behaviour (file selector,
 * show-diff toggle, chunk navigation) and only swaps the positioning. Adds a
 * selector for the version to diff against, and lists the files in the bar's
 * own dropdown, which can be filtered once the list is long.
 */
export class FileTreeDiffPanelElement extends FileTreeDiffElement {
  static elementName = "readthedocs-filetreediff-panel";

  static properties = {
    baseVersion: { state: true },
  };

  static styles = styleSheet;

  constructor() {
    super();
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

  // ---- Chunk navigation ----

  // The standalone bar's arrows are bare spans that only take a click. Here
  // they are buttons a keyboard can reach and press, each with a name, and
  // the counter is announced when they move it.
  renderArrows() {
    if (!this.docDiffEnabled) {
      return nothing;
    }
    return html`
      <span class="chunks" aria-live="polite" aria-atomic="true"
        >${this.chunks.length ? this.chunkIndex : 0} of
        ${this.chunks.length || 0}</span
      >
      <span
        role="button"
        tabindex="0"
        aria-label="Previous change"
        title="Previous change"
        @click=${this.previousChunk}
        @keydown=${this._onArrowKeydown}
        >${this.iconArrowUp.node[0]}</span
      >
      <span
        role="button"
        tabindex="0"
        aria-label="Next change"
        title="Next change"
        @click=${this.nextChunk}
        @keydown=${this._onArrowKeydown}
        >${this.iconArrowDown.node[0]}</span
      >
    `;
  }

  /** Enter and Space press an arrow, as they would a native button. */
  _onArrowKeydown = (e) => {
    if (e.key !== "Enter" && e.key !== " ") {
      return;
    }
    // Space would otherwise scroll the page.
    e.preventDefault();
    e.currentTarget.click();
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

  renderDocDiffBase() {
    const candidates = this._getBaseCandidates();
    if (!candidates.length) {
      return nothing;
    }
    // Reads as "Show diff vs <version>".
    return html`
      <span class="base-label">vs</span>
      <readthedocs-listbox
        class="base-version"
        label="Compare with"
        placeholder="Base version"
        .options=${candidates.map((v) => ({ value: v.slug, label: v.slug }))}
        .value=${this.baseVersion || this._getConfiguredBaseVersion() || ""}
        @change=${this._onBaseChange}
      ></readthedocs-listbox>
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
        class="files"
        label="Changed files"
        placeholder="Files changed"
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

customElements.define(
  FileTreeDiffPanelElement.elementName,
  FileTreeDiffPanelElement,
);

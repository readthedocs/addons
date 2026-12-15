import { default as fetch } from "unfetch";
import styleSheet from "./docdiff.css";
import docdiffGeneralStyleSheet from "./docdiff.document.css";

// Note that it took as a while to make it work on production and also on tests.
// We have to import it as:
//   import * as  visualDomDiff from "visual-dom-diff";
//
// We have to use it as:
//   visualDomDiff.visualDomDiff();
//
// See https://github.com/readthedocs/addons/pull/234
import * as visualDomDiff from "visual-dom-diff";

import {
  EVENT_READTHEDOCS_DOCDIFF_ADDED_REMOVED_SHOW,
  EVENT_READTHEDOCS_DOCDIFF_HIDE,
  EVENT_READTHEDOCS_ROOT_DOM_CHANGED,
} from "./events";
import { CSSResult, nothing, LitElement } from "lit";
import { default as objectPath } from "object-path";
import {
  AddonBase,
  getQueryParam,
  docTool,
  IS_LOCALHOST_DEVELOPMENT,
  IS_TESTING,
} from "./utils";
import { EMBED_API_ENDPOINT } from "./constants";

export const DOCDIFF_URL_PARAM = "readthedocs-diff";
export const DOCDIFF_CHUNK_URL_PARAM = "readthedocs-diff-chunk";

/**
 * visual-dom-diff options
 *
 * See https://github.com/Teamwork/visual-dom-diff#options
 */
const VISUAL_DIFF_OPTIONS = {
  addedClass: "doc-diff-added",
  modifiedClass: "doc-diff-modified",
  removedClass: "doc-diff-removed",
  skipModified: true,
};

export class DocDiffElement extends LitElement {
  static elementName = "readthedocs-docdiff";

  static properties = {
    config: {
      state: true,
    },
    enabled: {
      type: Boolean,
    },
    baseUrl: {
      type: String,
      attribute: "base-url",
    },
    injectStyles: {
      type: Boolean,
      attribute: "inject-styles",
      // NOTE: the way that regular `type: Boolean` works is taking a look at
      // the presence of the attribute, which defaults to `false` and it's not
      // what we want. I think it's clearer to always use the same API
      // "key=value" to keep consistency.
      converter: {
        fromAttribute: (value, type) => {
          if (value === "true") {
            return true;
          }
          return false;
        },
        toAttribute: (value, type) => {
          if (value === true) {
            return "true";
          }
          return "false";
        },
      },
    },
  };

  static styles = styleSheet;

  constructor() {
    super();

    this.config = null;
    this.baseUrl = null;
    this.rootSelector = null;
    this.injectStyles = true;

    this.originalBody = null;
    this.cachedRemoteResponse = null;

    // Incremented on each `compare()` and `disableDocDiff()`, so an answer
    // from the embed API that is no longer the latest one is ignored.
    this.requestId = 0;
  }

  loadConfig(config) {
    if (!DocDiffAddon.isEnabled(config)) {
      return;
    }
    this.config = config;
    this.rootSelector =
      objectPath.get(this.config, "addons.options.root_selector") ||
      docTool.getRootSelector();

    // NOTE: maybe there is a better way to inject this styles?
    // Conditionally inject our base styles
    if (this.injectStyles) {
      let styleSheet = docdiffGeneralStyleSheet;
      if (styleSheet instanceof CSSResult) {
        styleSheet = styleSheet.styleSheet;
      }
      document.adoptedStyleSheets.push(styleSheet);
    }

    // Enable DocDiff if the URL parameter is present
    if (getQueryParam(DOCDIFF_URL_PARAM) === "true") {
      const event = new CustomEvent(
        EVENT_READTHEDOCS_DOCDIFF_ADDED_REMOVED_SHOW,
      );
      document.dispatchEvent(event);
    }
  }

  render() {
    return nothing;
  }

  getEmbedURL(url) {
    const params = {
      url: url,
    };

    if (this.rootSelector !== null) {
      params["maincontent"] = this.rootSelector;
    }

    if (IS_LOCALHOST_DEVELOPMENT) {
      return "/_/readthedocs-docdiff-embed.json";
    }

    // NOTE: we don't send ``doctool`` and ``docversion`` on purpose here
    // because we don't want the backed to pre-process the response. We need the
    // HTML as-is without any pre-processing.
    return EMBED_API_ENDPOINT + "?" + new URLSearchParams(params).toString();
  }

  compare() {
    // First check the root selector is in the current body
    if (document.querySelector(this.rootSelector) === null) {
      console.error("Element not found in current document.");
      return;
    }

    const requestId = ++this.requestId;
    const isLatest = () => requestId === this.requestId && this.enabled;

    let promiseData;
    if (this.cachedRemoteResponse !== null) {
      promiseData = Promise.resolve(this.cachedRemoteResponse);
    } else {
      const baseURL = this.config.addons.doc_diff.base_url;
      const url = this.getEmbedURL(baseURL);
      promiseData = fetch(url).then((response) => {
        if (!response.ok) {
          throw new Error("Error downloading requested base URL.");
        }
        return response.json();
      });
    }

    promiseData
      .then((data) => {
        // Ignore answers for a request that was superseded, or that arrive
        // after the diff was turned off.
        if (!isLatest()) {
          return;
        }
        this.cachedRemoteResponse = data;
        this.performDiff(this.cachedRemoteResponse.content);
      })
      .finally(() => {
        if (!isLatest()) {
          return;
        }
        const event = new CustomEvent(EVENT_READTHEDOCS_ROOT_DOM_CHANGED);
        document.dispatchEvent(event);
      })
      .catch((error) => {
        console.error(error);
      });
  }

  // After finding the root element, and diffing it, replace it in the DOM
  // with the resulting visual diff elements instead.
  performDiff(remoteContent) {
    const parser = new DOMParser();
    const htmlDocument = parser.parseFromString(remoteContent, "text/html");

    // We first try to get the `rootSelector` from the `remoteContent`.
    // However, depending on how the selector is constructed, it may not exist
    // even if the response is valid.
    //
    // This happens when we send `?maincontent=` to the API backend with a
    // complex selector (eg. "main > div > div.md-content") since in the
    // response the first elements (e.g. "main > div") won't exist because the
    // content is already parsed to return only the `?maincontent=` selector.
    //
    // In those cases, we always pick the `firstElementChild` of the body.
    const oldBody =
      htmlDocument.documentElement.querySelector(this.rootSelector) ||
      htmlDocument.documentElement.querySelector("body").firstElementChild;

    const newBody = document.querySelector(this.rootSelector);

    if (oldBody === null) {
      throw new Error("Element not found in base document.");
    }

    // Depending on the context, visualDomDiff function is found under a different path.
    // When running tests we use a different path for it.
    let visualDomDiffFunction = visualDomDiff.visualDomDiff;
    if (!visualDomDiffFunction && IS_TESTING) {
      visualDomDiffFunction = visualDomDiff.default.visualDomDiff;
    }
    const diffNode = visualDomDiffFunction(
      oldBody,
      newBody,
      VISUAL_DIFF_OPTIONS,
    );
    newBody.replaceWith(diffNode.firstElementChild);
  }

  enableDocDiff() {
    // TODO: Unsure when this would happen?
    // Perhaps when DocDiffAddon.isEnabled returns false?
    if (this.config === null) {
      return null;
    }

    if (this.enabled) {
      console.debug("Ignoring enableDocDiff: it was already enabled");
      return null;
    }

    // Update URL to include the diff parameter
    const url = new URL(window.location.href);
    url.searchParams.set(DOCDIFF_URL_PARAM, "true");
    window.history.replaceState({}, "", url);

    this.enabled = true;
    this.originalBody = document.querySelector(this.rootSelector);
    return this.compare();
  }

  disableDocDiff() {
    if (!this.enabled) {
      console.debug("Ignoring disableDocDiff: it was already disabled");
      return null;
    }

    // Remove diff parameter from URL
    const url = new URL(window.location.href);
    url.searchParams.delete(DOCDIFF_URL_PARAM);
    url.searchParams.delete(DOCDIFF_CHUNK_URL_PARAM);
    window.history.replaceState({}, "", url);

    this.enabled = false;
    this.requestId++;
    document.querySelector(this.rootSelector).replaceWith(this.originalBody);

    const event = new CustomEvent(EVENT_READTHEDOCS_ROOT_DOM_CHANGED);
    document.dispatchEvent(event);
  }

  _handleShowDocDiff = (e) => {
    e.preventDefault();
    this.enableDocDiff();
  };

  _handleHideDocDiff = (e) => {
    e.preventDefault();
    this.disableDocDiff();
  };

  connectedCallback() {
    super.connectedCallback();

    document.addEventListener(
      EVENT_READTHEDOCS_DOCDIFF_ADDED_REMOVED_SHOW,
      this._handleShowDocDiff,
    );
    document.addEventListener(
      EVENT_READTHEDOCS_DOCDIFF_HIDE,
      this._handleHideDocDiff,
    );
  }

  disconnectedCallback() {
    document.removeEventListener(
      EVENT_READTHEDOCS_DOCDIFF_ADDED_REMOVED_SHOW,
      this._handleShowDocDiff,
    );
    document.removeEventListener(
      EVENT_READTHEDOCS_DOCDIFF_HIDE,
      this._handleHideDocDiff,
    );
    super.disconnectedCallback();
  }
}

export class DocDiffAddon extends AddonBase {
  static jsonValidationURI =
    "http://v1.schemas.readthedocs.org/addons.docdiff.json";
  static addonEnabledPath = "addons.doc_diff.enabled";
  static addonName = "DocDiff";
  static elementClass = DocDiffElement;

  static requiresUrlParam() {
    return (
      window.location.host.endsWith(".readthedocs.build") ||
      // Allow the addon to be enabled on root domains in dev,
      // so we don't have to setup external versions for testing.
      window.location.host.endsWith(".devthedocs.org") ||
      window.location.host.endsWith(".devthedocs.com")
    );
  }
}

customElements.define(DocDiffElement.elementName, DocDiffElement);

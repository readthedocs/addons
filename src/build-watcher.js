import { default as objectPath } from "object-path";

import { _getApiUrl } from "./readthedocs-config";
import { ADDONS_API_VERSION, getMetadataValue } from "./utils";

// How often to ask for the latest build: often while one is running for this
// version, seldom otherwise.
export const POLL_DELAY_ACTIVE = 15 * 1000;
export const POLL_DELAY_IDLE = 5 * 60 * 1000;

// Where the Addons API reports the most recent build of this version,
// finished or not. `builds.current` is the build that produced the page.
// NOTE: the API does not send this field yet. Until it does, no build is
// ever seen as running and the watcher polls at the idle rate.
export const LATEST_BUILD_PATH = "builds.latest";

const RUNNING_STATES = [
  "triggered",
  "cloning",
  "installing",
  "building",
  "uploading",
];

/** Whether a build of this version is running right now. */
export function hasActiveBuild(config) {
  const state = objectPath.get(config, `${LATEST_BUILD_PATH}.state.code`);
  return RUNNING_STATES.includes(state);
}

/** The build that produced the docs the API describes. */
export function getCurrentBuildId(config) {
  return objectPath.get(config, "builds.current.id", null);
}

// The API response is cached by the browser for a while. Skip that cache and
// ask the CDN, which serves its own copy until a new build replaces it.
function fetchConfig(url) {
  return fetch(url, { cache: "no-store" }).then((response) => {
    if (!response.ok) {
      throw new Error("Error hitting addons API endpoint");
    }
    return response.json();
  });
}

/**
 * Watches the Addons API for a build newer than the one that produced the
 * page being read.
 *
 * Polls often while a build is running and seldom when none is. A hidden tab
 * does not poll; it checks once when the reader comes back to it. Stops for
 * good once a newer build is found.
 */
export class BuildWatcher {
  constructor({
    onNewBuild,
    fetchConfig: fetcher = fetchConfig,
    activeDelay = POLL_DELAY_ACTIVE,
    idleDelay = POLL_DELAY_IDLE,
  }) {
    this.onNewBuild = onNewBuild;
    this.fetchConfig = fetcher;
    this.activeDelay = activeDelay;
    this.idleDelay = idleDelay;

    this.buildId = null;
    this.active = false;
    this._timer = null;
    this._due = false;
    this._running = false;
  }

  /** Start watching from the build described by `config`. */
  start(config) {
    this.stop();
    this.buildId = getCurrentBuildId(config);
    if (this.buildId === null) {
      return;
    }
    this.active = hasActiveBuild(config);
    this._running = true;
    document.addEventListener("visibilitychange", this._onVisibilityChange);
    this._schedule();
  }

  stop() {
    this._running = false;
    this._due = false;
    clearTimeout(this._timer);
    this._timer = null;
    document.removeEventListener("visibilitychange", this._onVisibilityChange);
  }

  get delay() {
    return this.active ? this.activeDelay : this.idleDelay;
  }

  _schedule() {
    clearTimeout(this._timer);
    this._timer = setTimeout(this._onTimer, this.delay);
  }

  _onTimer = () => {
    if (document.hidden) {
      // Nobody is looking: wait for the tab to come back.
      this._due = true;
      return;
    }
    this.check();
  };

  _onVisibilityChange = () => {
    if (!document.hidden && this._due) {
      this._due = false;
      this.check();
    }
  };

  _getUrl() {
    // The page's own meta tags identify the build when present. That URL is
    // the same for every page of the version, so the CDN can share it.
    const hasMetadata =
      getMetadataValue("readthedocs-project-slug") &&
      getMetadataValue("readthedocs-version-slug");
    return _getApiUrl(!hasMetadata, ADDONS_API_VERSION);
  }

  /** Ask once, now. Resolves when the answer has been handled. */
  async check() {
    let config;
    try {
      config = await this.fetchConfig(this._getUrl());
    } catch (error) {
      console.debug("Build watcher: request failed", error);
    }
    if (!this._running) {
      return;
    }
    if (config) {
      const buildId = getCurrentBuildId(config);
      if (buildId !== null && buildId !== this.buildId) {
        this.stop();
        this.onNewBuild(config.builds.current);
        return;
      }
      this.active = hasActiveBuild(config);
    } else {
      // Do not hammer an API that is failing.
      this.active = false;
    }
    this._schedule();
  }
}

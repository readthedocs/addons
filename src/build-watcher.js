import { default as objectPath } from "object-path";

import { IS_LOCALHOST_DEVELOPMENT } from "./utils";

// How often to ask for the latest builds: often while one is running for
// this version, seldom otherwise.
export const POLL_DELAY_ACTIVE = 15 * 1000;
export const POLL_DELAY_IDLE = 5 * 60 * 1000;

// Builds of one version, newest first, from API v3 served on the docs domain.
// NOTE: the docs domain does not proxy this endpoint yet (search's
// `/_/api/v3/search/` is the model). Until it does the request fails and the
// watcher idles.
export const BUILDS_API_ENDPOINT =
  "/_/api/v3/projects/{project}/versions/{version}/builds/";

// Only what the watcher reads: the full build carries its whole config.
const BUILD_FIELDS = "id,state,success,urls";
// A few, not one: the newest build may have failed or still be running while
// the one before it already replaced the page.
const BUILD_LIMIT = 3;

// Pull request previews are where someone waits on a build. Other versions
// can follow once the load of polling from every reader has been measured.
const WATCHED_VERSION_TYPES = ["external"];

const RUNNING_STATES = [
  "triggered",
  "cloning",
  "installing",
  "building",
  "uploading",
];

/** Whether builds of the version `config` describes are worth watching. */
export function isWatchable(config) {
  return (
    objectPath.get(config, "builds.current.id", null) !== null &&
    WATCHED_VERSION_TYPES.includes(
      objectPath.get(config, "versions.current.type"),
    )
  );
}

/** Whether any of these builds is running right now. */
export function hasActiveBuild(builds) {
  return builds.some((build) =>
    RUNNING_STATES.includes(objectPath.get(build, "state.code")),
  );
}

/** The newest successful build that came after build `id`, if any. */
export function findNewerBuild(builds, id) {
  return (
    builds.find(
      (build) =>
        build.id > id &&
        build.success === true &&
        objectPath.get(build, "state.code") === "finished",
    ) || null
  );
}

export function getBuildsApiUrl(config) {
  // Retrieve a static JSON file when working in development mode
  if (IS_LOCALHOST_DEVELOPMENT) {
    return "/_/readthedocs-builds.json";
  }
  const params = new URLSearchParams({
    limit: BUILD_LIMIT,
    fields: BUILD_FIELDS,
  });
  return (
    BUILDS_API_ENDPOINT.replace(
      "{project}",
      encodeURIComponent(config.projects.current.slug),
    ).replace("{version}", encodeURIComponent(config.versions.current.slug)) +
    "?" +
    params
  );
}

// Skip the browser's cache; the CDN in front of the API decides how fresh
// the answer is.
function fetchBuilds(url) {
  return fetch(url, { cache: "no-store" })
    .then((response) => {
      if (!response.ok) {
        throw new Error("Error hitting builds API endpoint");
      }
      return response.json();
    })
    .then((data) => data.results || []);
}

/**
 * Watches the builds API for a build newer than the one that produced the
 * page being read.
 *
 * Polls often while a build is running and seldom when none is. A hidden tab
 * does not poll; it checks once when the reader comes back to it. Stops for
 * good once a newer build is found.
 */
export class BuildWatcher {
  constructor({
    onNewBuild,
    fetchBuilds: fetcher = fetchBuilds,
    activeDelay = POLL_DELAY_ACTIVE,
    idleDelay = POLL_DELAY_IDLE,
  }) {
    this.onNewBuild = onNewBuild;
    this.fetchBuilds = fetcher;
    this.activeDelay = activeDelay;
    this.idleDelay = idleDelay;

    this.buildId = null;
    this.url = null;
    this.active = false;
    this._timer = null;
    this._due = false;
    this._running = false;
  }

  /** Start watching from the build described by `config`. */
  start(config) {
    this.stop();
    if (!isWatchable(config)) {
      return;
    }
    this.buildId = config.builds.current.id;
    this.url = getBuildsApiUrl(config);
    this.active = false;
    this._running = true;
    document.addEventListener("visibilitychange", this._onVisibilityChange);
    // Whether a build is running is not known yet: ask straight away.
    this._onTimer();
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

  /** Ask once, now. Resolves when the answer has been handled. */
  async check() {
    let builds = null;
    try {
      builds = await this.fetchBuilds(this.url);
    } catch (error) {
      console.debug("Build watcher: request failed", error);
    }
    if (!this._running) {
      return;
    }
    if (builds) {
      const newer = findNewerBuild(builds, this.buildId);
      if (newer) {
        this.stop();
        this.onNewBuild(newer);
        return;
      }
    }
    // Do not hammer an API that is failing.
    this.active = builds ? hasActiveBuild(builds) : false;
    this._schedule();
  }
}

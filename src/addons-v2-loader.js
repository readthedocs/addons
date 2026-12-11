/**
 * Opt-in to the addons v2 preview, and the hand-off to its bundle.
 *
 * The production bundle (`readthedocs-addons.js`) runs this before anything
 * else. Readers who opted in get `readthedocs-addons-v2.js`, loaded from the
 * same place, and the production bundle stops there; everyone else gets the
 * production addons untouched.
 *
 * Keep this module free of imports: it must run before any addon module is
 * evaluated, because each one registers its custom elements as it loads and
 * the v2 bundle registers the same names.
 *
 * - `?readthedocs-flyout-v2=true` opts in and remembers it in a cookie, so
 *   following links keeps v2 for the rest of the site.
 * - `?readthedocs-flyout-v2=false` opts out and clears the cookie.
 */

export const ADDONS_V2_PARAM = "readthedocs-flyout-v2";
export const ADDONS_V2_COOKIE = "readthedocs-flyout-v2";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const V1_FILENAME = "readthedocs-addons.js";
const V2_FILENAME = "readthedocs-addons-v2.js";

// Only set while a script is being evaluated, so read it straight away.
const currentScript =
  typeof document !== "undefined" ? document.currentScript : null;

function getParam(url) {
  const value = new URL(url).searchParams.get(ADDONS_V2_PARAM);
  return value === "true" || value === "false" ? value : null;
}

function hasCookie(cookies) {
  return cookies
    .split(";")
    .some((cookie) => cookie.trim() === `${ADDONS_V2_COOKIE}=true`);
}

/**
 * Whether this page should run the v2 preview. The query param wins over the
 * cookie.
 */
export function isAddonsV2OptedIn(
  url = window.location.href,
  cookies = readCookies(),
) {
  const param = getParam(url);
  if (param !== null) {
    return param === "true";
  }
  return hasCookie(cookies);
}

/**
 * Remember an explicit `?readthedocs-flyout-v2=true|false` in the cookie.
 */
export function persistAddonsV2OptIn(url = window.location.href) {
  const param = getParam(url);
  if (param === null) {
    return;
  }
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  const maxAge = param === "true" ? COOKIE_MAX_AGE : 0;
  try {
    document.cookie = `${ADDONS_V2_COOKIE}=${param}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
  } catch (error) {
    // Cookies can be blocked (sandboxed frames); the param still applies to
    // this page.
  }
}

function readCookies() {
  try {
    return document.cookie;
  } catch (error) {
    return "";
  }
}

/**
 * The URL of the v2 bundle: next to the production bundle that is running,
 * with the same query string (the build hash).
 */
export function getAddonsV2Url(script = currentScript) {
  const src =
    script?.src || document.querySelector(`script[src*="${V1_FILENAME}"]`)?.src;
  if (!src) {
    return null;
  }
  const url = new URL(src, window.location.href);
  if (!url.pathname.endsWith(V1_FILENAME)) {
    return null;
  }
  url.pathname = url.pathname.slice(0, -V1_FILENAME.length) + V2_FILENAME;
  return url.href;
}

/**
 * Load the v2 bundle instead of the production addons when the reader opted
 * in. Returns true when it did, and the caller must then do nothing else.
 * `onError` runs if the v2 bundle cannot be loaded (not deployed, blocked),
 * so the caller can start the production addons after all.
 */
export function handOffToAddonsV2(onError = () => {}) {
  persistAddonsV2OptIn();
  if (!isAddonsV2OptedIn()) {
    return false;
  }
  const src = getAddonsV2Url();
  if (!src) {
    console.warn("Read the Docs addons v2: bundle URL not found.");
    return false;
  }
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  script.addEventListener("error", () => {
    console.warn("Read the Docs addons v2: bundle failed to load.", src);
    onError();
  });
  document.head.appendChild(script);
  return true;
}

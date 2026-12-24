# Flyout v2: context for whoever works on this next

This is the working context behind PR #688 (issue #574, "New addons UI").
It records the decisions people made while steering the work, why the UI is the
way it is, how to run and check it, and what is still open. The PR
description says what the bar does; this file says why, and what not to undo
by accident.

Read "Decisions" before changing behaviour. Most of them replaced something
that had already been tried and rejected.

## What it is, in one paragraph

A single bar (`readthedocs-flyout-v2`) that hosts the other addons' UIs
inline. It ships as its own bundle, `readthedocs-addons-v2.js`, built next to
the production `readthedocs-addons.js`. The production bundle checks for
`?readthedocs-flyout-v2=true` or the `readthedocs-flyout-v2` cookie before it
does anything else; when either is set it loads the v2 bundle from the same
place and stops, otherwise it runs the classic addons exactly as before. The
v2 bundle leaves out the classic flyout, search modal, notification toast and
file tree diff bar, whose UIs the bar hosts (`src/init-v2.js`).

## Decisions

Decisions made by people, one subsection per person: Eric started the PR,
Manuel reviewed it and continued the work. Each line gives the reason or
the thing it replaced. They were all deliberate; a change that undoes one
waits for the person who made it.

### Eric

#### Scope and rollout

- **Full redesign, not an add-on to the classic flyout.** An early version
  only extended the existing flyout and was sent back.
- **Ship as "v2" next to v1 behind a GET parameter**, so it can be tested on
  real docs without a deploy switch.
- **There must be a way back to the classic flyout from the bar.** It lives
  only in Settings, as a × whose tooltip says what it does. A text link
  ("Classic flyout") was rejected as weird.
- **Follow the patterns already in the codebase** and keep the PR reviewable.
  Reuse existing elements by subclassing (see the `*-v2.js` files) rather
  than copying them.

#### The bar itself

- **The bar is the whole UI. No expanded pane.** Each addon renders a
  bar-sized version of itself. Several earlier iterations with panes,
  sidebars and an "expanded" mode were rejected.
- **A hamburger switches addons, with labelled entries.** Addon icons belong
  in that list, not spread along the bar.
- **Search and the build details live together in the main view**: search
  box, language, version, downloads, project links. A variant that moved
  downloads and links to a separate "Project" view to make room for search
  was shipped and then reversed; he expected search to be added, not swapped
  in.
- **Hide the version selector when there is only one version.**
- **The Read the Docs mark is not a button, toggle or big wordmark.** It is a
  small mark that links out, and it is the last thing in the bar. The
  notification bell sits before it, never outside it.
- **No "Addons docs" link.** It was added for parity with the classic footer
  and removed as a hack.
- **The documentation link must not look dated.** The classic bar's bright
  filled ⓘ was replaced with a quiet "?" in the style of the bar's other
  icons. (This was first misread as a complaint about the logo; the logo is
  fine.) Manuel later moved it into the bar for every view.
- **No explicit fold/minimise button.** It was tried at two positions and
  removed as weird. The bar hides by itself; Manuel chose how it looks
  hidden.

#### Dropdowns and settings

- **Dropdowns are a custom list box, not native selects** ("Use a custom
  list box"). Native lists ignored the bar's theme, could not be filtered
  and did not show up in recordings. `<readthedocs-listbox>` mirrors the
  part of the `<select>` API the bar uses (`options`, `value`, `change`).
- **Every dropdown names itself**: the list opens with its concept as a
  heading (Language, Version, Download, Position, Theme, Compare with), or
  as the filter's placeholder once it has more than ten options. No labels
  next to the buttons, no sidebar explaining settings.
- **The default version is marked with ★ in the version list** (e.g.
  "stable ★"). #574 asks for a "branch + star" icon; Manuel accepted the
  plain star until there is a better icon. Pinned versions are tracked in
  #747 (they need an Addons API field first).
- **Downloads are a dropdown like versions**, not a list or footer that
  widens the bar. The button goes back to "Download" after a pick.
- **Settings holds configuration only**: position, theme, auto-hide, and the
  × back to classic. Project links were moved out of it on request.
- **Themes are required.** Dark is not always wanted, so there is a dark /
  light / system choice.

#### Notifications

- **The notification lives inside the bell**, as a dropdown. A version that
  showed it permanently under the bar was rejected ("it's just always
  showing"), and a later version that looked like a second box stuck to the
  bar was called busted.
- **Tell the reader when the page is out of date.** The bar polls for a
  build newer than the one that produced the page and shows "Refresh this
  page" under the bell. It must poll often while a build is running and
  seldom when none is (Eric's words: "frequently when there's an active
  build and less frequently when there's no active build").
- **Use the existing build API, not a new Addons API field** ("Can we use
  the existing build API?" then "Let's do it"). The watcher calls API v3's
  builds-of-a-version endpoint through the docs domain. Eric accepted the
  recommendation to start with pull request previews only.

#### Motion and layout

- **Nothing may jump.** A fixed/remembered bar width was rejected as busted.
  The agreed pattern: the bar is content-sized and **grows in one direction
  only**, so the hamburger never moves; width changes animate.
- **Janky transitions are not acceptable**, and they must be checked frame by
  frame, not from still screenshots. See "How to check your work".
- **At the bottom of the screen everything opens upward.** This came from a
  bug report, with the instruction to look for other edge cases like it.
- **The list closes when you pick something.**

#### Changed files and the visual diff

- **A filter box appears when more than ten files changed.** It is the list
  box's own filter now, inside the open list.
- **The reader can change the version the visual diff compares against**, and
  the UI must make it obvious that it is a comparison. Hence the row reads
  "Show diff vs <version>".

#### How Eric wants the work done

- Always keep the PR description current. He also had screenshots
  hot-linked from `docs/screenshots/` on the branch; Manuel removed them
  from the PR (see below).
- Check the UI in a real browser and find problems yourself before he does.
- Use taste: pick what matters most rather than implementing everything, and
  keep interactions clean.
- Make it easy to demo, including on live docs.

### Manuel

#### Scope and rollout

- **Generated and agent files are collapsed in pull request diffs.**
  `.gitattributes` marks `dist/**`, the lock files and `.agents/context/**`
  as `linguist-generated`, so GitHub folds them by default and reviewers
  see the source changes first.
- **No screenshots committed to the PR.** The `docs/screenshots/` PNGs this
  PR had added were removed: they are not part of the addons. Do not add
  screenshots to the branch again.
- **Screenshots are a pull request artifact**, published with the
  `pr-screenshots` skill (readthedocs/common#352): before (`main`, the classic
  addons) and after (the bar), linked from one line under the summary. This
  replaced images hot-linked from other commits in the description. Publish
  it again under the name `screenshots` after each visual change.
- **Everything new for the bar is named `-v2`**: "the same thing, but the new
  version", which says more than `-panel`. Files (`src/flyout-v2.js`,
  `src/search-v2.js`, `src/filetreediff-v2.js`, `src/notification-v2.js`,
  their `.css`, `src/init-v2.js` and the tests), elements
  (`readthedocs-search-v2`, …), classes (`SearchV2Element`, …), events and
  CSS properties. A rename to `-panel` was tried first and reverted. "Panel"
  still means one of the bar's views (`activePanel`, `PANEL_*`,
  `readthedocs-flyout-panel-set`).
- **Production must not be affected by the preview**. The v2 code lives in a
  separate file that only opted-in readers download; the production bundle
  only gained the opt-in check (`src/addons-v2-loader.js`, about 1.7 KB
  gzipped with the panels' small hooks in shared files). The opt-in is a
  cookie rather than `localStorage` so a server could read it later. An HTTP
  request header cannot be read from the page's JavaScript; supporting one
  would need the server (or the Cloudflare Worker) to set the cookie or serve
  the v2 file.

- **Fixes that change the classic addons go in their own draft PR**, even
  when the bar needs them. This PR only adds hooks that leave classic
  behaviour as it is. That is why the hotkeys fix and the DocDiff race fix
  below are not here.

#### The bar itself

- **The Read the Docs mark is drawn at 1.4em and 85% opacity.** At the icons'
  1em it looked smudged: its detail does not survive below about 1.4em.
- **The Read the Docs mark opens in a new tab**, like the other links that
  leave the docs.
- **Auto-hide leaves a 3px line along the edge and a pull tab in its middle.**
  A folded tab showing the logo and version was tried and removed: the version
  is not useful while the reader is not using the bar. Do not bring the
  version tab back. The first implementation left an 8px slice of the bar with
  a grip (`53062a0`); five variants were compared side by side and this one
  was chosen:
  - The line shows where the bar lives and covers only 3px of the page. In
    the light theme it uses `--readthedocs-flyout-v2-handle-color`, since
    the bar's white disappears on a white page.
  - The tab is about 24px tall with the line, the WCAG 2.5.8 minimum
    target, so the hidden bar is reachable on touch screens.
  - An invisible 8px strip under the whole line catches the mouse anywhere
    along it (the screen edge stops the pointer, so it is easy to hit).
  - A mouse must rest 150ms before the bar comes back (`REVEAL_DELAY`, and
    the matching hover `transition-delay` in the CSS), so passing the top
    edge on the way to the browser's tabs does not pull it down. A tap or
    keyboard focus brings it back at once.
- **The help icon (?) is always in the bar, before the bell.** It used to live
  only inside Changed files. It points at the help for what the bar shows: the
  visual diff page in Changed files, the Addons page everywhere else. Also
  accepted "always the Addons page" if per-view links turn out to be a bad
  idea.
- **Every icon in the bar has the same hover.** Hamburger, search, help, bell
  and logo use the page links' target: a 2em square, centred in the row, with
  the light hover background. Icons are 0.9em and every icon is 0.25em from
  the next, so the boxes line up evenly.
- **Every control has that hover, not only the icons.** The checkbox labels
  (Auto-hide, Show diff, Hide removals, the search filters) and the
  notification's X get the same padding, rounded corners and light hover
  background as the list buttons and links.

#### Dropdowns and settings

- **Pull request builds show "#<number>" instead of the version list** ("if it
  confuses, it has to be fixed"; also the #574 drawing: "PR build, no
  dropdown, just text"). The PR is not in `versions.active`, so the list
  showed "Version" with nothing selected and invited switching away. The
  number links to the pull request. The local mock names its PR build "v1.0",
  which _is_ an active version, so it does not show the old problem; tests use
  a "777" build. The number has the branch icon in front, like the Version
  list.
- **Language and Version carry the classic flyout's icons** (language and
  code-branch) before the text, in the same green. Asked for after comparing
  the bar with the classic flyout, and approved from screenshots: they say
  what each list is without a label. `<readthedocs-listbox>` takes a
  `leadingIcon` for this; it is skipped when `icon` replaces the text.
- **The classic flyout's documented CSS variables customize the bar too.**
  Ignoring them was a bug. Fonts always apply; colors apply to the dark theme
  only, so a reader who picks light gets a readable bar (proposed by the agent,
  accepted by Manuel). `flyout-v2.css` clears
  the classic defaults first, or they would override the bar's own.
  `--readthedocs-flyout-header-font-size` and `--readthedocs-flyout-link-color`
  have no equivalent in the bar.
- **Theme and Position are icons in Settings**, like Download. Theme shows
  the chosen theme: moon (dark), sun (light), circle-half-stroke (system,
  kept over a sun-and-moon icon that Font Awesome Free does not have and a
  line-style icon set would not match). Position shows one fixed
  up-down-left-right icon, picked from six Font Awesome options; the bar's
  place on the screen and the list's check mark say which one is chosen, so
  the icon need not change. Custom SVGs were ruled out.
- **Download is a download icon with a chevron**, in the same green as
  Language and Version (picked over the word, and over a grey icon among the
  project links: those leave the page, this opens a list that belongs with
  version and language). The list's "Download" heading and the tooltip name
  it. `<readthedocs-listbox>` takes an `icon` for this.
- **Scrollbars follow the bar's theme** (the search results showed the page's
  light scrollbar on the dark card). `.container` sets `color-scheme` per
  theme, which every panel inherits, and the results card uses a thin muted
  `scrollbar-color` with no track.
- **Options that change what a panel shows live in that panel; bar preferences
  live in Settings**. Search has "Fuzzy search" in its filter row (always
  shown now, even without API filters): it rewrites plain words to `word~N`
  with Elasticsearch's AUTO distances and leaves quotes, prefix*, filters and
  tokens with digits or dots alone. Remembered in the search addon's
  localStorage. Search results start with "N pages with results", from the
  API's `count`. Changed files has "Hide removals" next to "Show diff vs",
  shown only while the diff is on (it means nothing otherwise). It puts
  `readthedocs-diff-hide-removals` on `<html>` (rule in
  `docdiff.document.css`), steps the arrows only through blocks with additions
  (`getChunkSelector()` hook), and is a remembered preference applied when the
  bundle loads, so it holds in every view, not only while Changed files is
  open. If a panel ever needs several options, give each view a small gear
  that opens its own options card, as in the #574 video.
- **The search box has a small green X on the right once something is
  typed**, which empties it and keeps the focus there. It replaces the "/"
  hint while there is text and the browser's own clear button, which is
  white in Chrome and missing in Firefox.
- **The loading icon in the search box spins, once per search.** It starts
  at the first key and runs until the latest request answers, not again on
  every key; typing again after an answer starts it again. Fixed only in the
  bar, not in the classic search (asked). Three things were wrong: Font
  Awesome's CSS does not reach the shadow DOM, so `fa-spin` never animated
  (`search-v2.css` has the animation); answers to older queries put the
  magnifier back (they are now ignored, which also stops old results from
  replacing new ones); and Font Awesome's `node` builds a new element on
  every read, so each render re-inserted the icon (`_iconNode()` keeps one
  element per icon).
- **Checkboxes share one look**: the search filters use the same size, colour
  and spacing as the bar's Auto-hide (`.bar-field`). Ticked boxes use the
  bar's green (`accent-color` on `.container`).

#### Notifications

- **The notification is a card detached from the bar, exactly as wide as the
  bar**, with the notification filling it.
- **Only the X marks a notification seen.** Until then it opens by itself on
  every page for 8 seconds and then folds away, and the bell keeps its green
  dot. The bell, a click outside or Escape only fold it away: they do not mark
  it seen (an earlier version did, and the dot vanished after a stray click on
  the page). The X marks it seen: the dot goes away and it no longer opens by
  itself. A click on the notification itself leaves it open, so its text can
  be selected. The bell stays while the page has a notification, so it can be
  brought back. The toast's stored dismissal is reused as "seen". This
  replaced "once per browser session".

#### Motion and layout

- **Content that does not fit wraps onto more rows.** Asked for a phone check:
  the bar is rarely used on mobile, but it must work and not look broken. It
  used to scroll sideways with a hidden scrollbar, which hid the changed files
  list, the PR link and the help icon on phones. Below 900px the bar hugs the
  edge and may use the whole width (phones in landscape included). "vs" and
  the base version are one unit so they never split.
- **Switching views animates the width on one row.** While the width animates,
  `.container.resizing` keeps the content on a single row at full width and
  uncovers it as the bar grows; letting it wrap to the width of the moment
  flashed a second row.
- **One fixed width for every view was tried again and reverted**: narrow
  views such as Settings were left with a lot of empty space.

#### Changed files and the visual diff

- **No placeholder words in this view.** The compare list always names a
  version: the one picked, else the configured base page's version, else the
  project's default version. The version used when nothing was picked gets the
  same ★ as the default in the Version list ("stable ★"), never a word like
  "base". The files list names the page being read ("index.html") when it is
  not one of the changed files, instead of "Files changed".

## Implementer's calls

These were judgment calls made to fill gaps. They are fair game to change.

- Auto-hide is on by default (the issue asks for it).
- The hamburger opens on click only. Hover-to-open caused a run of bugs and
  was dropped after a UX review.
- A pull request build opens on Changed files when nothing is remembered.
  Settings is never the remembered view.
- The build watcher (`src/build-watcher.js`) asks once on load, then every
  15 seconds while a build is running and every 5 minutes otherwise, never
  from a hidden tab, and stops once it has found a newer build. It asks for
  three builds with `?fields=id,state,success,urls` (533 bytes instead of
  6 KB), so a good build behind a newer failed one is still found. The
  new-build notice stays open until the reader clicks away.
- Escape closes what is open, then clears the search box. It never switches
  view.
- Outside the main view a search button jumps back to the search box.
- The diff chunk arrows in the bar are `<button>`s ("Previous change", "Next
  change") with a focus ring; the classic file tree diff keeps its `<span>`s.
- The main view's entry in the list is called "Search & build details".
  Eric proposed "Build details" for the earlier search-less view.

## Open questions waiting on Eric

- **Saving settings on the parent domain.** Possible for pull request
  previews, because `readthedocs.build` is not on the Public Suffix List, by
  mirroring settings into a cookie. Not possible for `readthedocs.io` or
  `readthedocs-hosted.com`, which Read the Docs put on that list on purpose.
  Waiting on a go-ahead and on scope (`org.readthedocs.build` or all of
  `readthedocs.build`).

## Known gaps

- **The build watcher is dormant until the backend proxies API v3 builds on
  docs domains** at `/_/api/v3/projects/<project>/versions/<version>/builds/`
  (as it does for search). Today that path is a 404, and the app domain
  sends no CORS header. A 10 to 15 second CDN cache on the proxy keeps the
  load to one origin request per version per window.
- The watcher only runs on pull request previews (`WATCHED_VERSION_TYPES`).
- In development it reads `public/_/readthedocs-builds.json`; raise the id
  there to see the notice.
- The list box shows its list with the Popover API (so the bar's sideways
  scrolling cannot clip it). Browsers without it get a button that opens
  nothing; there is no fallback.
- The list box has not been tried with a screen reader. It follows the ARIA
  listbox/combobox patterns and passes keyboard checks, nothing more.
- Pinned versions (in the issue) need a field in the Addons API first.
- A slow DocDiff answer to an earlier request can still be applied (a
  second diff on top of the first, or the old base cached). Manuel chose to
  fix it in a separate PR, since it affects the classic flyout too: #750
  (issue #748).
- After a mouse click in the bar, focus stays there and `/` and `d` do
  nothing: `src/hotkeys.js` treats any focus inside the bar as typing. The
  fix (look through `shadowRoot.activeElement`) also changes the classic
  bundle, so it is in #749. Once that merges, drop the
  `READTHEDOCS-FLYOUT-V2` check from `src/hotkeys.js` here.
- The list of changed files is computed server-side against the configured
  base; only the visual diff follows the reader's base pick.
- Theme-hardcoded `<readthedocs-notification>` elements get no config under
  v2, because the toast addon steps aside.
- All strings are English.
- A project that sets a light `--readthedocs-flyout-background-color` loses the
  Read the Docs mark: it is white and only flips in the light theme.
- The v2 file must be deployed next to `readthedocs-addons.js` wherever
  production serves it. Until it is, opted-in readers fall back to the
  classic addons (the hand-off's `onError`).

## Map of the code

| File                                                                                                                                                                                        | What to know                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/flyout-v2.js`, `.css`                                                                                                                                                                  | The bar. `PANEL_*` constants are the views. `_switchPanel` is the one place a view changes.          |
| `src/search-v2.js`, `.css`                                                                                                                                                                  | The always-visible search box. Its results card is positioned against the bar, not the panel.        |
| `src/filetreediff-v2.js`, `.css`                                                                                                                                                            | Subclass of `FileTreeDiffElement`; swaps in list boxes for the base version and the files via hooks. |
| `src/listbox.js`, `.css`                                                                                                                                                                    | The dropdown used everywhere in the bar. Tells the bar when it opens so the bar stays put.           |
| `src/build-watcher.js`                                                                                                                                                                      | Polls API v3 for a newer build. No UI; the bar renders the notice under the bell.                    |
| `src/notification-v2.js`, `.css`                                                                                                                                                            | Subclass of `NotificationElement`; the bar decides when it shows.                                    |
| `src/filetreediff.js`, `src/notification.js`, `src/docdiff.js`                                                                                                                              | Small hooks added for the panels. Classic behaviour is unchanged.                                    |
| `src/addons-v2-loader.js`, `src/init.js`, `src/init-v2.js`                                                                                                                                  | The opt-in check and hand-off, and the two bundles' entry points.                                    |
| `public/flyout-v2.html`                                                                                                                                                                     | Demo page for `npm run dev`.                                                                         |
| `tests/flyout-v2.test.html`, `tests/addons-v2-loader.test.html`, `tests/search-v2.test.html`, `tests/filetreediff-v2.test.html`, `tests/listbox.test.html`, `tests/build-watcher.test.html` | The v2 tests.                                                                                        |

## Traps that cost time

- **CSS variables only exist if the document adopts them.** The bar's
  `@layer defaults { :root { ... } }` block is `flyoutV2DefaultStyleSheet`,
  adopted by `init-v2.js` next to `defaultStyleSheet`. Tests must do the same
  or offsets resolve to nothing and layout assertions lie.
- **Nothing may run in the production bundle before the opt-in check.** Each
  addon module registers its custom elements when it is evaluated, and the
  v2 bundle registers the same names, so `init.js` `require()`s the
  application only after deciding not to hand off. Keep
  `addons-v2-loader.js` free of imports.
- **Panel colours are declared on `:host`, not `:root`**, so a theme class on
  the bar flows into them. Moving them back to `:root` breaks theming.
- **Do not name a custom attribute `align`.** Browsers still map it to
  `text-align`, even on custom elements. The bar uses `anchor`.
- **Never change layout from inside a `ResizeObserver` callback.** The
  resulting loop error makes webpack-dev-server cover the page with an
  overlay iframe that silently eats clicks, hover and hotkeys.
- **`requestAnimationFrame` never fires in a background tab**, which is where
  CI runs the browser. Use a timeout if something must happen in tests.
- **Child custom elements render after the parent's `updated()`.** Measure
  after awaiting their `updateComplete`, or animations start from an empty
  bar.
- **Test files run concurrently on one origin and share `localStorage` and
  cookies.** Only remove your own keys.
- **The same bar element is reused across tests in a file**, and Lit does not
  re-render for a mutated config object. Reset element state in
  `beforeEach` and pass a new object when a second render must differ.
- **Every `?readthedocs-diff*` parameter must be ignored by the history
  patch in `src/utils.js`.** Otherwise writing it fires
  `EVENT_READTHEDOCS_URL_CHANGED`, which refetches the config and resets the
  bar (closes the new-build notice, restarts the watcher). The names are
  hardcoded there because importing `docdiff.js` is circular.
- **Nothing that can throw may run at the v2 bundle's module load.** The
  script has loaded, so the loader's `onError` fallback never runs and the
  reader is left with no addons at all. Blocked or corrupt `localStorage` is
  the usual cause.
- **Tests that step through chunks leave `readthedocs-diff-chunk` in the URL**,
  and `connectedCallback` reads it. Remove it when a test is done.
- **A regex with the `g` flag keeps state between matches.** In a fake server
  route it matches the first request and misses the second.
- **`dist/` is committed.** Rebuild with `npx webpack --mode=production`
  after every source change, and expect it to conflict when merging `main`
  (take either side, then rebuild).
- **The bar's own icon nodes (`iconBranch`, `iconLanguage`, `iconPosition`,
  `themeIcons`) can be in one place at a time.** The Version list and the PR link share `iconBranch`
  because they never render together; anywhere else, use `.cloneNode(true)`.
- **The dev mock's `versions.active[]` entries need `aliases`.** Without them
  the classic stable/latest notification check throws on a non-PR build and
  webpack's overlay covers the page.
- **`main` requires Node 24 and sets `engine-strict`.** On an older Node use
  `npm ci --engine-strict=false`.

## How to check your work

```
npm run dev
open http://localhost:8000/flyout-v2.html?readthedocs-flyout-v2=true
npm test
npm run lint
```

The dev mock (`public/_/readthedocs-addons.json`) describes a pull request
build with twelve changed files, so every view is available.

Passing tests are not evidence that it looks right. Two failures reached
Eric because checks only looked at settled, cropped stills:

- Look at the UI at 2x device scale.
- For anything that moves, capture frames during the transition. A script
  that records the page and dumps a strip of frames around each switch
  catches snaps and flashes that a screenshot after a pause cannot.
- Walk every position (five), both themes, a narrow viewport, and the
  keyboard.

## Demoing on live docs

Once both files are deployed, `?readthedocs-flyout-v2=true` on any page is
enough. Before that, the branch's v2 bundle is served by jsDelivr. Paste this
into the DevTools console, replacing `<commit>` with the branch's latest
commit hash:

```js
document
  .querySelectorAll(
    "readthedocs-flyout,readthedocs-search,readthedocs-notification,readthedocs-filetreediff",
  )
  .forEach((e) => e.remove());
const define = customElements.define.bind(customElements);
customElements.define = (name, cls, opts) => {
  if (!customElements.get(name)) define(name, cls, opts);
};
const s = document.createElement("script");
s.src =
  "https://cdn.jsdelivr.net/gh/readthedocs/addons@<commit>/dist/readthedocs-addons-v2.js";
document.head.appendChild(s);
```

It lasts for one page load. Because the stock addons have already run, the
theme's `versions.js` logs one harmless error, and the visual diff uses the
stock code, so changing the diff base has no effect this way. For a clean
run, use DevTools local overrides (or a redirect extension) to replace
`/_/static/javascript/readthedocs-addons.js` with the jsDelivr URL of
`readthedocs-addons-v2.js`.

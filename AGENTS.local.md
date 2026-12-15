# addons

The JavaScript client injected into every documentation page: the flyout, search, notifications, visual diff and the rest.
There is no Python here, so the Python section above does not apply.

- Plain JavaScript (ES modules) and [Lit](https://lit.dev/) web components, one custom element per addon in `src/`.
- Built with webpack into `dist/`, which is committed.
- Tested in a real browser with `@web/test-runner` and `@open-wc/testing` (`tests/*.test.html` and `tests/*.test.js`).
- Node.js 24 or newer: `package.json` sets `engines` and `.npmrc` sets `engine-strict`.
- The data the client uses comes from the Addons API in `readthedocs.org` (`/_/addons/`).
  In development it comes from the mocks in `public/_/`.

## Development

```bash
npm ci                              # install dependencies
npm run dev                         # dev server at http://localhost:8000/
npm test                            # run the test suite once
npm run lint                        # prettier --check
npx webpack --mode=production       # rebuild dist/ after any source change
```

- Rebuild and commit `dist/` after every change in `src/`. When merging `main`,
  take either side of `dist/` and rebuild.
- Passing tests do not prove the UI looks right. Check visual changes in a browser
  with `npm run dev`, in both light and dark themes, and on a narrow viewport.

## Web components

- Don't use CSS classes on custom elements; they conflict with the host page's styles.
  Select on attributes instead, like `:host[position="inline"]`.
- Don't use `data-` prefixed attributes on custom elements, for example `<readthedocs-flyout position="inline">`.
- Don't name a custom attribute `align`: browsers map it to `text-align`.
- Declare an element's colours on `:host`, not `:root`, so themes reach them.

## Testing

- Write assertions with `expect(...)` from `@open-wc/testing`, one behaviour per test.
- Test files run concurrently on one origin and share `localStorage` and cookies: only remove your own keys.
- `requestAnimationFrame` does not fire in a background tab, which is where CI runs; use a timeout in tests.

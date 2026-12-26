# Cmd+R in a page tab reloads the page

**Complexity: 5/10** — ~75 added lines, 3 files, 9 requirements, 12 scenarios (p=5.72)

## Goal

Pressing `Cmd+R` while looking at an embedded web page reloads the whole Janissary window, because the browser handles the key. The user loses window state such as scroll positions, and with the page tab's own unload handling the tab can close. `Cmd+R` in a page tab should reload the page in that tab and nothing else. The scope is the page plugin, the bundled browser extension, their specs, and their docs.

## Requirements

1. With a page tab focused and focus in the app's own controls, `Cmd+R` reloads the embedded page. ("cmd+r in a browser tab should reload the page in the tab")
2. With focus inside the embedded page, `Cmd+R` reloads the embedded page.
3. With focus in a frame nested inside the embedded page, `Cmd+R` reloads the page tab's page, not only the nested frame.
4. In all three cases the Janissary window does not reload and the tab stays open. ("not the entire janissary application")
5. After a reload asked for from inside the page, focus returns to the page, so the keyboard keeps working there.
6. Holding the keys down inside the page reloads it once.
7. `Ctrl+R`, and `Cmd+R` with another modifier, keep what they do today.
8. A frame in a window that is not the Janissary app keeps the browser's own `Cmd+R`.
9. A reload request from a window outside the tab's own page is ignored.

## Design decisions

- "Browser tab" means the page tab that `open <url>` creates. The `browser` command drives a separate window that already handles its own keys.
- The shortcut does exactly what the header's Reload button does, so there is one reload behavior.
- In the app's own controls, the page plugin claims `meta+r` through the existing plugin chord mechanism. No global shortcut is added, so `Cmd+R` elsewhere is unchanged.
- Key presses inside an embedded page never reach the app (Assumption 1), so the bundled extension catches the key there and posts a request to the app window, as it already does for page content.
- The key handler is its own content script. It needs to start before the page finishes loading and to run in local pages, whose isolated frames the existing script does not enter. Widening the existing script instead would make local pages report `about:srcdoc` as their address.
- The app accepts a request only from its own frame or a frame inside it. The worst a page can do with it is reload itself, which it can already do.

## Preserved behavior

1. A browser-level close over an active page must still close only that tab. Pinned by `closes the tab when the browser tries to close the window over an active page` in `web/src/plugins/page/PageTab.test.tsx`.
2. Reload must load the address the page has moved to, not the one it opened on. Pinned by `clicking reload re-fetches the address the embedded page has navigated to` in `web/src/plugins/page/PageTab.test.tsx`.

## Assumptions

1. `web/src/plugins/page/PageTab.tsx` states "Keyboard events inside a cross-origin iframe never reach the host's window listener".
2. `src/index.ts:22` `const host = options.host ?? '127.0.0.1'` means the app window's address is always a loopback one.

## Existing functionality

1. `web/src/plugins/page/usePageFrame.ts` `const reload = useCallback` loads the current address into a fresh frame.
2. `web/src/plugins/PluginChords.tsx` `export function usePluginChordClaims` claims a chord while a plugin tab is the active one.
3. `chrome-extension/content-script.js` shows the message format between an embedded page and the app.

## Implementation steps

Add `chords: ['meta+r']` to `src/plugins/page/manifest.ts` and answer the claim in `web/src/plugins/page/PageTab.tsx` with the frame's reload. Run `$janissary/scripts/run.mjs check-diff`.

Add `chrome-extension/page-keys.js` and a second `content_scripts` entry in `chrome-extension/manifest.json` that runs it in every frame at document start, including frames with no address of their own. Add `web/src/plugins/page/usePageReloadRequest.ts`, which listens for the script's message, reloads, and returns focus to the frame. Run `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/embedded-web-page.md`, `product/specs/tab-plugins.md`, `help/keys.md`, and `documentation/user-documentation/tab-types/web-pages.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. `Cmd+R` acts as the page tab's Reload button. Nothing visible is added.
2. Without the bundled extension, such as after a fallback to the system browser, `Cmd+R` inside the page still reaches the browser and reloads the app. The docs say to use the Reload button there.

## Tests

`web/src/plugins/page/PageTab.test.tsx`:

- The claimed chord loads the page into a fresh frame, and an inactive tab claims nothing (requirement 1).
- A request from the frame, and from a frame nested in it, reloads and returns focus to the frame (requirements 2, 3, 5).
- A request from another window, and an unrelated message, do nothing (requirement 9).

`src/chrome-extension-page-keys.test.ts` runs the script against a stand-in window:

- `Cmd+R` is claimed and posts one request to the app window (requirements 2, 4).
- A held key is claimed without a second request (requirement 6).
- `Ctrl+R`, `Cmd+Shift+R`, and `Cmd+T` are left alone (requirement 7).
- A top-level window, and a frame under a site that is not the app, get no key handling (requirement 8).
- The manifest runs the script in every frame, including those with no address (requirement 2).

## Out of scope

- `Cmd+R` in any other kind of tab, and `Cmd+Shift+R`.
- Catching the key inside a page when the extension is not running.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then open a web page in a page tab, press `Cmd+R` once with focus in the header and once after clicking into the page. The page loads again both times, the app window does not, and the tab stays open. An app reload or a closed tab is a failure.

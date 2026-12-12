# Remove the browser-gone band from harness tabs

**Complexity: 5/10** — ~12 added lines, 7 production files, 6 requirements, 10 scenarios (p=5.29)

## Goal

Remove the `e2e browser exited (code 1)` section that appears in harness tabs just below the metadata bar, per `product/backlog/issues.md`. The browser-gone report already lands in the notifications tab, so the tab itself does not need to carry a second copy above its terminal.

## Requirements

1. A local `-b` harness tab whose browser is gone shows no browser-gone section below its metadata bar; the terminal body follows the metadata bar directly, apart from any exited or provision-error banner that already appears there.
2. A remote `-b` harness tab whose browser is gone, reported by a `browser-exited` frame, likewise shows no browser-gone section below its metadata bar.
3. The browser-gone report still lands in the notifications tab for both cases, naming the tab it belonged to and carrying the composed message, including the browser's own output tail and, when a log was written, the link to the full log file. A remote frame carrying no message still reports `e2e browser stopped on the remote host`.
4. The harness tab itself stays open and running when its browser is gone; only the browser is gone.
5. The metadata row's browser flag still turns green (`E2E browser in use`) while a browser runs behind the tab's endpoint, returns to the plain globe (`E2E browser`) on the same update that reports the browser gone, and turns green again when a later connect starts a fresh browser.
6. The tab's harness view no longer carries a `browserError` field, on the server record or on the wire to the client.

## Design decisions

1. **Remove the field, not only the rendering.** `browserError`'s only reader is the band itself: `browserFlag` in `src/tab/view.ts` derives the flag from `browserRunning`, not from `browserError`. Removing only the web rendering would leave a dead field written by two reporters and sent to every client on every broadcast. So the field is deleted from `HarnessView`, both writers stop assigning it, and the band's rendering and CSS go with it.
2. **Keep both reporters' remaining work.** `reportBrowserGone` (`src/harness/browser-gone.ts`) still writes the log file, still notifies, still clears `browserRunning` so the flag drops back to plain, and still emits the dirty state that broadcasts that change. `notifyBrowserGone` (`src/remote/manager-reports.ts`) still resolves the tab by session id, still notifies with the frame's message or the remote fallback text, still clears `browserRunning`, and still emits dirty. Only the `browserError` assignment and the comments justifying the second delivery are removed.
3. **No remote protocol change.** The `browser-exited` frame stays as it is, with no version bump: the local side still needs its message for the notification and fallback text, and clearing `browserRunning` from it is unchanged. `HarnessView` is the server-to-web wire type, defined once in `src/tab/types.ts` and re-exported from `src/protocol.ts`, and the server and web client ship together.
4. **The notification and log file are untouched.** The bounded tail, the exit-status wording, the Chromium end-line drop, the log file under `.janissary/browser-logs/`, and its link ride the existing paths exactly as before; this change removes one delivery, not the report.

## Preserved behavior

1. A local browser death writes its full account to a log file and links it from the notification line. Representative test: `writes the browser's full account to a log and links it from the notification` in `src/harness/manager-browser.test.ts` must keep passing.
2. A remote browser death notifies against the tab that owns the session id, not the channel's label, and a frame for an unknown session notifies nothing. Representative tests: `notifies against the tab owning that session id` and `drops a frame for an already-closed tab` in `src/remote/manager.test.ts` must keep passing.
3. A browser coming up marks the tab running and notifies nothing; a browser reported gone clears that mark. Representative tests: `marks the named harness tab's browser as running and refreshes the view` and `clears the running mark a started browser left` in `src/harness/browser-started.test.ts` must keep passing.
4. The tab stays running and open after its browser is gone. Representative test: `leaves the tab running and open` in `src/harness/manager-browser.test.ts` must keep passing.
5. The browser flag reads `browserInUse` while a browser runs, plain `browser` once that mark is cleared, and `browserInUse` again for a fresh browser after a death. Representative tests: `returns to the plain 'browser' flag when that browser is reported gone` and `reports 'browserInUse' for a fresh browser a later connect started after a death` in `src/tab/view.test.ts` must keep passing, with their `browserError` setups removed.

## Assumptions

1. `src/tab/types.ts:90` declares `browserError?: string` on `HarnessView`, and the only production readers are the band in `web/src/harness/HarnessTab.tsx:95` and the flag's former derivation, which `src/tab/view.ts:242` has already replaced with `tab.harness?.browserRunning`. The only writers are `src/harness/browser-gone.ts:24` and `src/remote/manager-reports.ts:25`.
2. `src/protocol.ts:18` re-exports the single `HarnessView` definition from `src/tab/types.ts`, so deleting the field there removes it from the client type at the same time; there is no mirrored copy in `web/src/` to update separately.
3. The `e2e-browser-gone` notification is an explicit, always-delivered event (`product/specs/notifications.md:201`), so dropping the second delivery does not make the report suppressible or losable.

## Existing functionality

1. The local report path, `reportBrowserGone` in `src/harness/browser-gone.ts:19`, already does the log write, the `notify(managers, 'e2e-browser-gone', ...)` call, the `browserRunning` clear, and the dirty emit; this change reuses all of it and deletes only the field assignment.
2. The remote report path, `notifyBrowserGone` in `src/remote/manager-reports.ts:20`, already resolves the tab by session id and carries the `e2e browser stopped on the remote host` fallback at line 23; this change reuses all of it and deletes only the field assignment.
3. The flag derivation, `browserFlag` in `src/tab/view.ts:240`, already returns `browserInUse` from `browserRunning` and plain `browser` otherwise, so the flag behavior needs no code change beyond its comment.
4. The neighbouring banners in `web/src/harness/HarnessTab.tsx:87` (`harness-exited` for an exited harness and a provision error) stay exactly as they are; only the `harness-browser-gone` div at line 95 goes.

## Implementation steps

1. **Server and web removal, with their tests.** Delete `browserError` from `HarnessView` in `src/tab/types.ts`, rewording the `sessionTerminated` comment that cites `browserError`'s reason so it states the PTY rationale directly. In `src/harness/browser-gone.ts` and `src/remote/manager-reports.ts`, delete the assignment and rewrite each header comment to describe the single notifications delivery plus the flag clear. In `web/src/harness/HarnessTab.tsx`, delete the `harness-browser-gone` div; in `web/src/theme.css`, delete the `.harness-browser-gone` selector and its `pre-wrap` rule, keeping the shared `.harness-exited, .files-waiting` rule. Fix the two comments that describe the band as a delivery surface: `browserFlag`'s in `src/tab/view.ts` and the bounded-tail comment in `src/browser/e2e-session.ts`. Update the tests named in the Tests section in the same step so the checkpoint stays green. Run `npm --silent run check:diff -- --quiet`.
2. **Specs.** In `product/specs/harness.md`, rewrite the delivered-twice paragraph in the browser section as a single notifications delivery, drop the band from the Chromium end-line paragraph, and reword the flag paragraph so the icon returns to plain on the gone report with the notification keeping the death on record. In `product/specs/tabs.md`, reword the browser-flag paragraph the same way. In `product/specs/remote-server.md`, drop `and a band on the tab above its terminal` from the browser-exited frame description. Run `npm --silent run check:diff -- --quiet`.
3. **User documentation.** In `documentation/user-documentation/advanced-agents/harness.md`, change the no-free-port sentence's `and on the tab itself` to the notifications tab only, and rewrite the paragraph beginning `If the browser dies` so the news arrives in the notifications tab only, with the flag returning to plain and turning green again on a fresh browser. In `documentation/user-documentation/advanced-agents/remote-agents.md`, change `the same notification and band on the tab` to the same notification. In `documentation/user-documentation/getting-started/tabs.md`, drop `and the band above the terminal` from the flag paragraph's last sentence. `help/` was checked: no help page describes the band, so nothing changes there. Run `npm --silent run check:diff -- --quiet`.

## UI design

1. **Harness tab (local and remote).** The `harness-browser-gone` band directly below the metadata bar is removed. The layout becomes metadata bar, then the exited or provision-error banner only when one applies (unchanged), then the terminal body. No placement, focus, keyboard, empty, loading, busy, or disabled state changes; nothing replaces the band.
2. **Notifications tab.** Unchanged surface, now the only delivery; its existing line, tail, and log link carry the report as they already do.

## Tests

1. `web/src/harness/HarnessTab.test.tsx`: replace the three band tests (`shows the browser-gone report above the terminal`, `keeps the report's own line breaks rather than reflowing them`, `shows the report alongside the terminal`) and the `shows nothing while the browser is fine` test with one case: a harness view still carrying a stray `browserError` (cast, since the field is gone from the type) renders no `.harness-browser-gone` element and still renders the terminal body. Covers requirements 1, 2, and 6.
2. `src/harness/manager-browser.test.ts`: replace `puts the report on the tab itself as well` with a case asserting a gone report leaves no `browserError` property on the tab's harness and appends nothing to the tab's log, and delete `says nothing on the tab until the browser is actually gone`, which asserted the deleted field. The notify, log-link, no-log, and stays-running cases are preserved behavior and keep passing. Covers requirements 1, 3, 4, and 6.
3. `src/harness/browser-started.test.ts`: in `clears the running mark a started browser left, beside the gone report`, drop the `browserError` expectation. Covers requirement 5.
4. `src/remote/manager.test.ts`: replace `puts the report on the tab itself, not only in the notifications feed` with a case asserting the harness view gains no `browserError` property; change `falls back to naming the remote when the frame carries no message` to assert the notification carries `e2e browser stopped on the remote host`; change `reports nothing on a tab the frame does not name` to assert no notification is sent. Covers requirements 2, 3, and 6.
5. `src/tab/view.test.ts`: remove the `browserError` setups from the three flag cases and reword their comments, keeping the assertions: plain `browser` after the running mark clears, `browserInUse` for a fresh browser. Covers requirement 5.

## Out of scope

1. The notification's wording, bounded tail, Chromium end-line drop, log file, scratch-directory retention, and restart limit.
2. The remote `browser-exited` and `browser-started` frames and the remote protocol version.
3. The `harness-exited` and provision-error banners, and any alternative in-tab delivery such as a transcript line.
4. `help/` updates: no help page describes the band or this behavior.

## Verification

Run `npm --silent run check:diff -- --quiet` after each implementation step. Then confirm by search that `browserError` and `harness-browser-gone` no longer appear in production code under `src/` or `web/src/` (the regression tests asserting their absence excepted), and read the edited paragraphs in `product/specs/harness.md`, `product/specs/tabs.md`, `product/specs/remote-server.md`, and the two user-documentation pages to confirm none of them still promises a band on the tab; a remaining promise is the visible failure. No live scratch-instance run: a browser death cannot be reproduced reliably inside the sandbox, and the component test renders the tab directly.

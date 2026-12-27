# Report a connection close outcome as data instead of parsing its message

**Complexity: 6/10** — 30 added lines, 5 files, 10 requirements, 14 scenarios (p=5.81)

## Goal

`ConnectionManager.reportClose` chooses the `connection-closed` or `connection-close-failed` notification by testing whether the close text starts with `Closed connection `. The close functions already know whether they closed anything, so they should return that fact as data and the manager should choose the event from it. Every message stays word for word and every notification keeps its event and text.

## Requirements

1. `src/connection/types.ts` defines `CloseOutcome = { closed: boolean; text: string }` beside `ConnectionKind`.
2. `closeConnection` in `src/connection/close.ts` returns a `CloseOutcome` and takes no `out` callback; each kind returns `closed: true` with its existing `Closed connection …` text on success and `closed: false` with its existing `No open connection …` text when nothing matched.
3. The internal `closeAcp` and `closeSsh` helpers return a `CloseOutcome`; the ACP monitor and core-session branches keep emitting the `dirty` state message before reporting, exactly as today.
4. `closeBrowserWindow` in `src/browser/tab-helpers.ts` returns the same `CloseOutcome`: `closed: true` after closing, `closed: false` with `No open connection browser:<id>.` when there is no such window.
5. The `close` and `closeWindow` arms of `BrowserManager.run` in `src/browser/tab.ts` return the outcome's `text`, so interactive, command and agent callers still receive the same plain string; the no-current-window `No browser window to close.` reply is unchanged.
6. `BrowserManager` gains `closeWindow(label, id)` returning the outcome; a thrown error becomes `{ closed: false, text: "Browser error: <first-line error text>" }` using the existing `Browser error: ` wording.
7. `ConnectionManager.closeTarget` calls `browser.closeWindow(label, id)` for the browser kind instead of building a `browser window close <id>` command string for `browser.run`, and takes the return value of `closeConnection` for every other kind.
8. `reportClose` takes the outcome and chooses `connection-closed` when `closed` is true and `connection-close-failed` otherwise; `CLOSED_PREFIX` is deleted.
9. A thrown error from a non-browser close still reaches `reportCloseFailure` and reports `Could not close connection <kind>:<id>: <first line>.` as `connection-close-failed`.
10. No message, notification event, or other user-visible behavior changes.

## Design decisions

- Define `CloseOutcome` in `src/connection/types.ts`, the module that already owns `ConnectionKind`, so the connection and browser modules share one contract type with no runtime import cycle (the browser side imports it type-only).
- Return the outcome from each branch at the point the old `out(...)` call stood, keeping surrounding side effects (shell kill, PTY kill, `dirty` emission, browser last-window teardown) in the same order.
- Wrap `closeBrowserWindow` in the new `BrowserManager.closeWindow` method with the same `errorText` rendering `run` already uses for its catch, so the browser kind reports through data while `run` keeps returning strings for its other callers.
- Route `closeTarget`'s browser branch through the typed method rather than a synthesized command string, deleting the only place that built a browser command to parse it back.

## Preserved behavior

1. A successful close of any kind sends a `connection-closed` notification with the exact `Closed connection …` text. Regression guarded: a wrong `closed` flag would send the failure event instead. Pinned by `reports successful synchronous close results` in `src/connection/manager.test.ts` and updated to assert the returned flag in `src/connection/close.test.ts`.
2. A close with nothing to close sends `connection-close-failed` with the exact `No open connection …` text. Regression guarded: a missing target reported as closed. Pinned by `reports a missing target through the existing notification` in `src/connection/manager.test.ts`.
3. Every catalog name still closes exactly its connection and reports `Closed connection <kind>:<id>.`. Regression guarded: a branch returning the wrong outcome or text. Pinned by the `every catalog entry round-trips through connections close` group in `src/connection/catalog.test.ts`.
4. `browser close` and `browser window close <id>` through `run` still return `Closed connection browser:<id>.` and `No open connection browser:<id>.`. Regression guarded: the command surface changing with the internal contract. Pinned by `close closes the current window` and `window close <id> closes a specific window` in `src/browser/tab.test.ts`.
5. Thrown close errors still report `Could not close connection <kind>:<id>: <first line>.`. Regression guarded: a thrown error swallowed by the new return path. Pinned by `converts thrown close errors to the first-line notification` in `src/connection/manager.test.ts`.

## Assumptions

1. The text-prefix test lives in `reportClose`: `src/connection/manager.ts:70` `text.startsWith(CLOSED_PREFIX)`.
2. The callback being removed is the `out` parameter of `closeConnection`: `src/connection/close.ts:63` `out: (text: string) => void`.
3. The browser close helper returns only text today: `src/browser/tab-helpers.ts:38` `closeBrowserWindow(browsers: Map<string, Entry>, label: string, id: string): Promise<string>`.
4. The browser error wording to reuse is written in `run`: `src/browser/tab.ts:132` `` `Browser error: ${errorText(error)}` ``.
5. `closeTarget` is the production caller of `closeConnection`: `src/connection/manager.ts:54` `closeConnection(kind, id, this.managers, label, report)`.

## Existing functionality

1. Outcome-by-branch close logic for sqlite, shell, acp, ssh and terminal: `closeConnection` in `src/connection/close.ts:58`, reusable as the return-value branches.
2. Browser window teardown shared by `run` and the new method: `closeBrowserWindow` in `src/browser/tab-helpers.ts:38`.
3. The notification reporting pair: `reportClose` and `reportCloseFailure` in `src/connection/manager.ts:65`.

## Implementation steps

1. Add `CloseOutcome` to `src/connection/types.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Rewrite `src/connection/close.ts` so `closeAcp`, `closeSsh` and `closeConnection` return `CloseOutcome` values with the current texts and keep the `dirty` emissions before the ACP returns; drop the `out` callback. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Make `closeBrowserWindow` in `src/browser/tab-helpers.ts` return `CloseOutcome`, importing the type from `../connection/types.js`. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `src/browser/tab.ts`, have the `close` and `closeWindow` arms of `run` return the outcome's `text`, and add `closeWindow(label, id)` that awaits `closeBrowserWindow` and converts a thrown error to `{ closed: false, text: "Browser error: …" }`. Build command: `$janissary/scripts/run.mjs check-diff`.
5. In `src/connection/manager.ts`, delete `CLOSED_PREFIX`, have `closeTarget` call `browser.closeWindow(label, id)` for the browser kind and use the returned outcome for the other kinds, and have `reportClose` choose the event from `closed`. Build command: `$janissary/scripts/run.mjs check-diff`.
6. Update the tests named in the Tests section. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/connection/close.test.ts`: replace each `out` spy with the returned outcome and assert both `closed` and the exact `text` for closed and missing cases of every kind, including the ACP monitor, named, still-connecting and fallback branches and the ssh-by-label, ssh-by-destination and remote-channel branches.
- `src/connection/manager.test.ts`: the browser stub gains `closeWindow` returning a `CloseOutcome`; the async browser test asserts `closeWindow` was called with the label and id, that no notification fires before it resolves, and that the resolved outcome reports `connection-closed` with the exact text. Add one case where the outcome has `closed: false` and assert `connection-close-failed` with its text, proving the event comes from the flag.
- `src/connection/catalog.test.ts`: the browser stub gains `closeWindow` returning the closed outcome; the round-trip group asserts the `closeWindow` call for the browser entry instead of a `browser.run` command string, with notifications unchanged.
- `src/browser/tab.test.ts`: add cases for the new `closeWindow` method — closing an open window returns `{ closed: true, text: "Closed connection browser:w1." }`, an unknown id returns `{ closed: false, text: "No open connection browser:bogus." }`, and a browser whose window close throws returns `closed: false` with the `Browser error: ` text.
- `src/controller.test.ts`: unchanged; it pins `closeTarget` call arguments above this layer.

## Out of scope

- Any change to close message wording, notification events, or the `connections close` grammar.
- The `closed` flag is internal only: no wire type, protocol field, spec text, or help page changes, because nothing user-visible changes.
- Other `BrowserManager.run` arms keep returning plain text to their existing callers.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) after each implementation step and after the tests. Expect exit 0.
2. Manual check: a search for `CLOSED_PREFIX` and for `browser window close` in `src/connection/manager.ts` finds nothing, and `closeConnection` has no callback parameter. The change is incomplete if any close branch still reports only through text or if `reportClose` still inspects the message.

# Prevent browser permission prompts when copying text
**Complexity: 3/10** — About 24 added lines in one production file, with 10 test scenarios (p=4.62)

## Goal

Keep copies from interrupting the user with a browser permission dialog, including copies initiated by a program in a terminal.

## Requirements

1. Honor “prevent browser permission popup when copying text” by copying the requested plain text through the browser's copy event when it accepts the command.
2. Honor “prevent browser permission popup” when that command fails by using an asynchronous write only with an existing grant. Treat prompt, denied, unavailable and failed permission checks as a refused write.
3. Honor “copying text” without moving focus or replacing a selection. A later unrelated copy must use its own text.
4. Preserve “Every copy made inside the application is recorded” by publishing each nonempty copy once in order, even if the browser refuses it.

## Design decisions

- Supply the requested text during the synchronous copy event, with a temporary capture listener. This lets a terminal or grid copy its own selection while another field holds focus.
- Check the existing write permission only if the copy command fails. A background request may lack a user gesture, as described in assumption 1.
- Keep a single writer for both public entry points so the same outcome reaches the SQL grid and the URL button.

## Preserved behavior

1. An empty copy leaves the clipboard and history alone. “resolves false and publishes nothing for an empty copy” guards against clearing either.
2. A refused SQL copy shows the text for manual copying. “says the text in the error band when the clipboard is withheld, rather than doing nothing” guards against silent loss.
3. A failed URL copy leaves its icon alone. “changes nothing when the copy fails” guards against a false success indicator.
4. A harness can send text to the clipboard. “puts a harness OSC 52 clipboard write on the system clipboard” guards against dropping terminal copies.
5. A menu copy leaves the selected text available to other actions. “writes the selected text to the clipboard when Copy is activated” guards against copying the wrong selection.

## Assumptions

1. `web/src/shared/terminal/app-terminal.ts:48` calls `copyText(text)` from terminal output, which may arrive outside a user interaction.
2. `web/src/plugins/sql/selection.tsx:89` uses `tryCopyText(text)` to distinguish a successful write from a refusal.

## Existing functionality

1. `web/src/shared/system-clipboard.ts:24` exposes `copyText` for ordinary copies and shares the writer with the promise-based form.
2. `web/src/shared/clipboard-captures.ts:25` publishes through `captureCopiedText` and isolates subscribers.
3. `web/src/context-menu/clipboard-commands.ts:36` already uses `document.execCommand` for insertion. Use the browser's copy command for the write.

## Implementation steps

1. Update the shared writer in `web/src/shared/system-clipboard.ts` and adapt its existing tests and callers' browser fixtures together. Handle the copy event without changing focus, remove the listener on every exit and check the grant before a fallback write. Publish history at the time of the copy. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the regression cases and extend the existing check for writes that bypass history. Run `$janissary/scripts/run.mjs check-diff`.
3. Describe the permission behavior in `product/specs/clipboard-history.md` and the terminal copy sections of `product/specs/shell-tab.md` and `product/specs/harness.md`. Clarify the corresponding clipboard, shell and harness pages under `documentation/user-documentation/`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Copy shortcuts and menu entries keep their current placement, focus and selection behavior. The browser permission dialog stays closed. Clipboard history remains available after a refused write, with the existing SQL error and URL button feedback.

## Tests

- In `web/src/shared/system-clipboard.test.ts`, cover the exact plain text and cancellation of the browser's default copy, focus and selection, listener cleanup, a refused command with a prompt or denial, a missing or rejected permission check, a granted fallback, a failed write, and history order while a write is pending.
- In `web/src/shared/clipboard-captures.test.ts`, check that direct copy commands cannot bypass the shared writer.
- Use a shared jsdom copy event fixture in `web/src/shared/clipboard.test.fixture.ts` for the editor, context menu, harness, file navigator and SQL tests. Check their existing text and refusal assertions.

## Out of scope

Clipboard reads, native paste, file moves and the clipboard history limit.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch browser session, select text in an editor, press `Cmd+C` or `Ctrl+C` and paste into a blank field. Expect the exact text, a single history entry and no permission request. A prompt, a changed selection, stale clipboard text or a missing history entry indicates failure.

# Keep the visible Claude request in its badge identity when the heading is clipped

**Complexity: 2/10** — ~4 added lines, 1 production file, 3 requirements (p=3.71)

## Goal

The Claude permission prompt identity starts at the request heading, such as `Bash command`, and falls back to the confirmation question when no heading is visible.
When a tall request pushes the heading above the top of the capture, the identity loses the visible command or path.
A different command beneath a clipped heading with the same question and choices then looks like the request it replaced.
A delegated caller whose badge was cleared stays quiet, with no escalation.
This fix keeps the visible request rows in the identity when the heading is out of view.

## Requirements

1. "cover a post-delivery replacement with a different visible command beneath a clipped heading and the same menu choices": after delivered input, a Claude gate whose heading is out of view and whose visible command differs from the previous gate badges on its first capture.
2. "Also cover an unchanged request whose heading goes out of view": the same visible request redrawn without its heading keeps a cleared badge clear.
3. "Keep transcript and task-list redraws out of the comparison": transcript and task-list rows that change around a gate do not make it a new request.

## Design decisions

- Without a recognized heading, the identity starts on the row after the live prompt boundary rather than at the question, but only when that boundary is the dialog's top rule or the capture's top edge (Assumption 1). Both mean every row between the boundary and the question belongs to the request.
- Any other boundary, such as a transcript `●` row or an older menu's `Esc to cancel`, keeps the question fallback, so transcript rows never join the identity.
- A recognized heading starts the identity on the row below it, leaving the heading row out, so the same request compares equal whether or not its heading is in view.

## Preserved behavior

1. A different visible request with the same choices badges after delivery, and redraws below the menu keep its timer. Pinned by `%s badges a different request after delivered input even when the choices match`.
2. A continuing gate keeps its badge state while a task list redraws below the menu. Pinned by `keeps a continuing gate badge and deadline tied to whether it was read (%s)`.

## Assumptions

1. `src/harness/claude-permission-gate.ts:47` — `/^[●✻]|^─+$|^Esc to cancel/u` marks the live prompt boundary, and `findLastIndex` returns `-1` when the capture holds none.
2. `src/harness/claude-permission-gate.ts:52` — `const start = header === -1 ? (question === -1 ? yesIndex : question) : header;` is the only place the identity's start is chosen.

## Existing functionality

1. `src/harness/claude-permission-gate.ts:41` — `claudePermissionPromptIdentity` already finds the boundary, question, and heading; only its start selection changes.
2. `src/harness/busy-status.test.ts:1090` — `replacementPrompts` and the delegation harness drive post-delivery replacement scenarios and are reused for the new cases.

## Implementation steps

One step. In `claudePermissionPromptIdentity`, when no heading is found and the boundary is a rule row or absent, start the identity on the row after the boundary; otherwise keep the existing question or Yes fallback. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/harness/busy-status.test.ts`, beside the replacement-prompt case, add a Claude case in which the capture starts mid-request with no heading, holding a command row, a description row, the question, and the same menu choices. After delivered input, redraw the first command unchanged and assert the tab stays quiet. Then capture a different command in the same clipped layout and assert it badges with an escalation. Add a second case in which the first gate shows its heading and a later capture after delivery clips the heading but keeps the same command, and assert the cleared badge stays clear. In a third case, show a transcript `●` row and its output row directly above the question, change both after delivery, and assert the tab stays quiet.

## Out of scope

The Codex and OpenCode identity entries in the pull request backlog, and approval decisions.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. The new and existing busy-status cases pass.

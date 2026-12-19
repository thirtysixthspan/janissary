# Correct the serve web pull request description's host-changes paragraph

**Complexity: 1/10** — no production lines or files, 7 requirements, description-only (p=3.04)

## Goal

The description of pull request #2659 says "There are three small host changes" and lists launch labels, the `readToken`/`skipSpaces` re-export and Detach. The branch also changes two more host rules that apply to every plugin, not only `serve`. First, `send` and `schedule` now refuse a plugin tab that owns a terminal unless its plugin declares a command queue (`deliverTo` in `src/commands/send.ts`, `canRunSchedules` in `src/schedule/targets.ts`). Second, the host's terminal-exit close path in `closeTab` (`src/controller/tab-adapter.ts`) now closes any plugin tab whose own payload names the exited terminal, where before it recognized only a shell tab's terminal. A reviewer judging the host surface from the description would miss both and could approve them unexamined. Correcting the one paragraph so it lists all five host changes makes the description and the diff agree.

## Requirements

1. The What section's host-changes paragraph says there are five small host changes, not three, from the backlog entry's proposal "change 'There are three small host changes' to four" plus the caller's instruction to "keep the host-changes paragraph consistent with" the terminal-exit close change.
2. The paragraph has an item saying `send` and `schedule` accept a plugin tab that owns a terminal only when its plugin declares a command queue (`supportsCommandQueue` in `src/command-queue/support.ts`, used by `deliverTo` in `src/commands/send.ts` and `canRunSchedules` in `src/schedule/targets.ts`), from the proposal "add an item saying `send` and `schedule` now accept a plugin tab that owns a terminal only when its plugin declares a command queue".
3. That item gives the user-visible results: `send serve <text>` answers `Tab "serve" does not accept input.`, `schedule … in serve` answers `Tab "serve" cannot run scheduled commands.`, the New schedule dialog leaves server tabs out, and shell tabs are unchanged, from the proposal's same sentence.
4. That item is anchored to the three tests the proposal names in `src/commands/send.test.ts`, `src/commands/schedule.test.ts` and `src/schedule/manager.test.ts`.
5. The paragraph has an item saying the host's terminal-exit close (`closeTab` in `src/controller/tab-adapter.ts`) now closes any plugin tab whose own payload names the exited terminal, read through `pluginTabPtyId` in `src/tab/plugin-terminals.ts`, where before it recognized only a shell tab's terminal, and that the still-running, already-closing and system-shell guards are unchanged, from the caller's note that "`closeTab` in src/controller/tab-adapter.ts now closes any plugin tab whose own payload terminal exited, via `pluginTabPtyId`".
6. That item is anchored to `tab adapter focus › closes a plugin tab other than a shell once the terminal its payload names has exited` in `src/controller/tab-adapter.test.ts` and `a web server tab whose server exits on its own › is reported on mount and then closed by the client's terminal-exit close` in `src/plugins/serve/close-on-exit.test.ts`.
7. Every other paragraph of the description, and the existing items (1) to (3), are unchanged.

## Design decisions

- Edit only the pull request body, after the branch is pushed; no code, test, spec or help file changes, because the code already behaves as the corrected paragraph will say (Assumptions 1–5) and the specs were updated by the repairs that made those changes.
- Number the new items (4) and (5) after the existing three so items (1) to (3) stay byte-for-byte as written (Requirement 7).
- Say "five" rather than the proposal's "four", because the proposal predates the terminal-exit close repair, which is also a generic host change (Assumption 5).
- State no commit SHAs or change-set counts, per Step 8 of `ai/tasks/feature/work-pull-request-issue.md`.

## Preserved behavior

None found

## Assumptions

1. `send` delivers to a terminal-owning plugin tab only when its plugin supports a command queue, and refuses otherwise: `src/commands/send.ts:28` `&& supportsCommandQueue(target, managers.plugins.declarations)` and `:32` `` `Tab "${target.label}" does not accept input.` ``.
2. `schedule` accepts a plugin tab only when it owns a terminal and supports a command queue: `src/schedule/targets.ts:10` `return ownsTerminal(tab, managers.pty) && supportsCommandQueue(tab, managers.plugins.declarations);`, refused at `src/commands/schedule.ts:22` `` `Tab "${label}" cannot run scheduled commands.` ``.
3. The New schedule dialog's targets are filtered by the same rule: `src/schedule/manager.ts:53` `.filter((t) => !t.systemShell && canRunSchedules(t, this.managers))`.
4. Command-queue support comes from the tab or the plugin's declared capabilities: `src/command-queue/support.ts:13` `export function supportsCommandQueue(`.
5. The terminal-exit close reads any plugin tab's payload terminal: `src/controller/tab-adapter.ts:47` `if (pluginTabPtyId(tab, managers.plugins) !== terminalExited || managers.pty.isRunningFor(terminalExited, [label])) return;`, replacing the shell-only `shellTabPtyId`, with the guards at `:46` `if (tab.runtime?.closing || tab.view !== 'plugin') return;` and `:48` `if (tab.systemShell) {`; `pluginTabPtyId` is at `src/tab/plugin-terminals.ts:31`.

## Existing functionality

1. `gh pr edit --body-file` with a body file under `./temp/`, as Step 8 of `ai/tasks/feature/work-pull-request-issue.md` prescribes.

## Implementation steps

1. After the branch is pushed, read the current body with `gh pr view <url> --json body`. In the paragraph that begins "There are three small host changes.", change "three" to "five" and append items (4) and (5) after item (3)'s last sentence, as Requirements 2–6 describe. Write the full body to `./temp/pr-body.md` and apply it with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only: no code changes and no new tests. Verify by reading the updated pull request body.

## Out of scope

- Any code, test, spec or help change.
- Every other paragraph of the description, including the How to verify steps and the proof bullets.
- The pull request title.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the pull request body with `gh pr view <url> --json body`, confirm the host-changes paragraph begins "There are five small host changes." and carries items (4) and (5) with their anchors, and confirm with a diff against the saved previous body that only that paragraph changed. The edit is incomplete if "three small host changes" still appears or any other paragraph differs.

# Align the shell tab spec and the recording-lookup comment with the command-queue rule for send and schedule

**Complexity: 1/10** — ~3 added comment lines in 1 production file, 5 wording requirements, no test scenarios (p=3.44)

## Goal

This pull request made `send` and `schedule` accept a terminal-owning plugin tab only when that tab also has a command queue, so a web server tab's read-only terminal can no longer be typed into. Two places still describe the old rule. `product/specs/shell-tab.md` says `send`, `queue`, and `schedule` accept any plugin tab that owns a live terminal. The comment above `liveRecordingOf` in `src/harness/runtime-access.ts` calls `ownsTerminal` the rule those commands share. A maintainer who trusts either could drop the command-queue check. This fix rewrites both so they match the code and the wording already in `product/specs/send.md`, `product/specs/scheduling.md`, and `product/specs/serve-web.md`. Behavior does not change.

## Requirements

1. The shell tab spec says `send` and `schedule` accept a plugin tab that owns a live terminal only when it also has a command queue ("accept a terminal-owning plugin tab only when it has a command queue").
2. The shell tab spec says `queue` accepts a plugin tab that has a command queue, as `src/commands/queue.ts` checks.
3. The shell tab spec says a terminal-owning plugin tab without a command queue, such as a web server tab (see [[serve-web]]), answers `send` with `Tab "<label>" does not accept input.` and `schedule` with `Tab "<label>" cannot run scheduled commands.`, and is not offered in the New schedule dialog.
4. The provisioning sentences about `awaitsTerminal` stay as they are.
5. The comment above `liveRecordingOf` no longer claims `ownsTerminal` alone decides whether `send` and `schedule` can type into a plugin tab. It says the lookup reaches the tab's own PTY the way `ownsTerminal` does, and that `send` and `schedule` combine that with the command-queue check in `src/command-queue/support.ts`.

## Design decisions

- Keep the spec paragraph's existing structure and its mention of `ownsTerminal` and `awaitsTerminal` in `src/tab/plugin-terminals.ts`, changing only the claims the new rule invalidated. This keeps the edit as small as the backlog entry asks.
- Describe `queue` by what it actually checks (a command queue), not by terminal ownership. `src/commands/queue.ts:30` calls only `supportsCommandQueue`, so the backlog entry's "send, queue and schedule combine" phrasing would not be accurate for `queue`.
- Reuse the refusal strings verbatim from `src/commands/send.ts`, `src/commands/schedule.ts`, and `product/specs/serve-web.md:49` so every spec quotes the same text.

## Preserved behavior

1. `send` keeps refusing a terminal-owning plugin tab with no command queue. Regression: a line typed into a web server's terminal. Test: `send delivery › refuses a plugin tab that owns a terminal but declares no command queue, such as a web server tab` in `src/commands/send.test.ts`.
2. `schedule … in <tab>` keeps refusing such a tab. Regression: a schedule attached to a web server tab. Test: `refuses a plugin tab that owns a terminal but declares no command queue, such as a web server tab` in `src/commands/schedule.test.ts`.
3. The New schedule dialog keeps leaving such a tab out. Regression: a server tab offered as a schedule target. Test: `leaves out a plugin tab that owns a terminal but declares no command queue, such as a web server tab` in `src/schedule/manager.test.ts`.
4. `send` keeps accepting a provisioning shell. Regression: `send` refused before zsh starts. Test: `queues a line for a plugin tab whose workspace clone is still provisioning` in `src/commands/send.test.ts`.

## Assumptions

1. `send` requires a command queue as well as a terminal: `src/commands/send.ts:27-28` `(ownsTerminal(target, managers.pty) || awaitsTerminal(target, managers.workspace)) && supportsCommandQueue(target, managers.plugins.declarations)`.
2. `schedule` targets require both: `src/schedule/targets.ts:10` `return ownsTerminal(tab, managers.pty) && supportsCommandQueue(tab, managers.plugins.declarations);`.
3. `queue` checks only the command queue: `src/commands/queue.ts:30` `if (!supportsCommandQueue(target, managers.plugins.declarations))`.
4. The outdated paragraph is `product/specs/shell-tab.md:348` "`send`, `queue`, and `schedule` all accept a plugin tab that owns a live terminal".
5. The outdated comment is `src/harness/runtime-access.ts:54-56` "the same `ownsTerminal` rule `send`, `queue`, and `schedule` already share".

## Existing functionality

1. The command-queue rule lives in `supportsCommandQueue` at `src/command-queue/support.ts:13`; the comment points readers there.
2. The refusal wording for a web server tab already appears at `product/specs/serve-web.md:49` "`send serve <text>` answers `Tab "serve" does not accept input.`", which the shell tab spec now matches.

## Implementation steps

1. Rewrite the paragraph at `product/specs/shell-tab.md:348-356` per Requirements 1–4. Build: `$janissary/scripts/run.mjs check-diff`.
2. Reword the comment above `liveRecordingOf` in `src/harness/runtime-access.ts` per Requirement 5, leaving the function untouched. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no behavior change: no new tests. The spec and comment are verified by reading them. The existing tests named under Preserved behavior must keep passing untouched.

## Out of scope

- Any change to `send`, `queue`, or `schedule` behavior.
- The pull request description's host-changes paragraph, which is the second backlog entry.
- `documentation/user-documentation/` and `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `product/specs/shell-tab.md` around the scheduling paragraph and confirm it no longer says any terminal-owning plugin tab is accepted by `send` or `schedule`, that it names the web server case with the two refusal strings and the New schedule dialog exclusion, and that the `awaitsTerminal` sentences are unchanged. Read the comment above `liveRecordingOf` and confirm it does not call `ownsTerminal` the whole rule. Any remaining "all accept a plugin tab that owns a live terminal" wording shows the edit is incomplete.

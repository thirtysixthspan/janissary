# Refuse `send` and `schedule` for the read-only web server tab

**Complexity: 2/10** — ~6 added lines in 2 files, 4 requirements, 3 scenarios (p=4.12)

## Goal

The web server tab opened by `serve web` is read-only: its terminal accepts no typing and it has no command bar. Today `send` and `schedule` decide whether a plugin tab takes input only by whether it owns a terminal, so `send serve <text>` reports a delivery for a line nothing ever drains, and a schedule aimed at a server tab types its command into python's PTY, where it is echoed into the body, the recording, and the transcript. Both commands should refuse a terminal-owning plugin tab that has no command queue, which delivers the plan's read-only tab while leaving shell tabs exactly as they are.

## Requirements

1. `send <serve-tab> <text>` answers `Tab "<label>" does not accept input.` and enqueues nothing, from the entry: "a terminal-owning plugin tab without a command queue answers `Tab "<label>" does not accept input.`".
2. `schedule <name> in <serve-tab> <form> <command>` answers `Tab "<label>" cannot run scheduled commands.` and stores no entry, from the entry: "`schedule … in serve` answers `Tab "<label>" cannot run scheduled commands.`".
3. The New schedule dialog's target list leaves out a terminal-owning plugin tab with no command queue, from the entry: "the New schedule dialog's target list … no longer offers server tabs".
4. `product/specs/send.md`, `product/specs/scheduling.md`, and `product/specs/serve-web.md` say a web server tab refuses `send` and `schedule` because it takes no input, from the entry's spec list.

## Design decisions

- A plugin tab takes typed input when it owns (or awaits) a terminal **and** supports a command queue, by reusing `supportsCommandQueue` from `src/command-queue/support.ts`, the same rule `queue` already applies (Assumption 3). The rule is shared by `send` and `schedule` rather than adding a serve-specific check, so no plugin id is named in host code.
- The queue check runs after the terminal check in `deliverTo`, so a plugin tab with no terminal keeps its current refusal path without reading plugin declarations.
- The harness and plain command-tab branches of both commands are unchanged; only the plugin branch gains the requirement.
- The fire-time delivery in `ScheduleManager` is unchanged: refusing at creation and in the dialog means no entry can reach a server tab (Assumption 4).

## Preserved behavior

1. `send` to a shell tab that owns a terminal still joins its command queue and reports `→ <label>: <text>`; a regression would refuse shell tabs. Pinned by `send delivery › queues a line for the command bar of a plugin tab that owns a terminal` in `src/commands/send.test.ts` (fixture updated to name a queue-declaring plugin).
2. `send` to a shell tab whose workspace clone is still provisioning still queues the line. Pinned by `send delivery › queues a line for a plugin tab whose workspace clone is still provisioning` in `src/commands/send.test.ts` (fixture updated likewise).
3. `send` to a plugin tab with no terminal is still refused. Pinned by `send delivery › keeps rejecting plugin tabs without an owned terminal`.
4. `schedule … in <shell-tab>` is still accepted. Pinned by `accepts a plugin tab that owns a terminal, such as a shell tab` in `src/commands/schedule.test.ts` (fixture updated to give the shell tab a queue).
5. The New schedule dialog still lists a shell tab that owns a terminal. Pinned by `lists a plugin tab that owns a terminal and leaves out one that does not` in `src/schedule/manager.test.ts` (fixture updated likewise).
6. Harness tabs still accept `send` and `schedule`. Pinned by `send delivery › writes the text plain when the target is any other harness`.

## Assumptions

1. `src/commands/send.ts:26` gates plugin delivery on `ownsTerminal(target, managers.pty) || awaitsTerminal(target, managers.workspace)`.
2. `src/schedule/targets.ts:9` returns `ownsTerminal(tab, managers.pty)` for non-command views, and `scheduleLaunchView` in `src/schedule/manager.ts:53` filters targets through `canRunSchedules`.
3. `src/commands/queue.ts:30` refuses with `supportsCommandQueue(target, managers.plugins.declarations)`; the shell manifest declares `'queueLine'` and `'nextQueuedLine'` (`src/plugins/shell/manifest.ts`), the serve manifest declares neither (`src/plugins/serve/manifest.ts:21`).
4. `src/commands/schedule.ts:21` is the only path that creates a tab schedule entry for a target, and the dialog submits through that command.

## Existing functionality

1. `supportsCommandQueue` in `src/command-queue/support.ts:14` — reused as the input requirement in both commands.
2. The refusal lines `Tab "<label>" does not accept input.` (`src/commands/send.ts:30`) and `Tab "<label>" cannot run scheduled commands.` (`src/commands/schedule.ts:22`) — reused unchanged.

## Implementation steps

1. In `deliverTo` (`src/commands/send.ts`), require `supportsCommandQueue(target, managers.plugins.declarations)` in addition to the terminal check before enqueueing; otherwise fall through to the existing refusal. Update the two queueing fixtures in `src/commands/send.test.ts` to carry a queue-declaring plugin, and add the serve-shaped refusal case. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `canRunSchedules` (`src/schedule/targets.ts`), return `ownsTerminal(...) && supportsCommandQueue(tab, managers.plugins.declarations)` for plugin views. Update the shell fixtures in `src/commands/schedule.test.ts` and `src/schedule/manager.test.ts`, and add the refusal and dialog-exclusion cases. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update the three specs. Example transcript after the change:

   ```
   > send serve hello
   Tab "serve" does not accept input.
   > schedule ping in serve every 5m echo hi
   Tab "serve" cannot run scheduled commands.
   ```

## Tests

- `src/commands/send.test.ts`: a terminal-owning plugin tab whose plugin declares no command queue is refused and nothing is enqueued (Requirement 1).
- `src/commands/schedule.test.ts`: a terminal-owning plugin tab with no command queue is refused and no entry is stored (Requirement 2).
- `src/schedule/manager.test.ts`: the dialog's targets leave out a terminal-owning plugin tab with no command queue (Requirement 3).

## Out of scope

- Fire-time guards in `ScheduleManager` delivery.
- Any change to `queue`, harness delivery, or the serve plugin itself.
- User and developer documentation under `documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually, in a scratch instance run `serve web .`, then `send serve hello` from the janus tab: expect `Tab "serve" does not accept input.` and nothing echoed in the server tab; `schedule ping in serve every 5m echo hi`: expect `Tab "serve" cannot run scheduled commands.`; open `schedule` with no arguments and confirm `serve` is not in the target list while a shell tab is.

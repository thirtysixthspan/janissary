# Insert `\$janissary` when a task is picked in a codex harness

**Complexity: 2/10** — ~10 added lines, 3 files, 3 requirements, 4 scenarios (p=4.27)

## Goal

Picking a Janissary task on a harness tab types `execute $janissary/ai/tasks/<path>` into that harness. Codex gives `$` a meaning of its own in its composer, where it starts a skill mention, so the inserted command gets in the way there. Janissary should type `\$` in codex and leave every other destination unchanged. The scope is the task picker, its spec, and the pages that quote the inserted command.

## Requirements

1. Picking a Janissary task on a codex harness tab types `execute \$janissary/ai/tasks/<path>`. ("inject \$ instead of $ when injecting shortcuts into codex")
2. Picking a Janissary task on any other harness tab, on an ssh tab, or into a command line keeps `$janissary` unescaped. ("(only)")
3. Picking a Project task on a codex harness tab types its path verbatim, even when the path contains a `$`.

## Design decisions

- "Shortcuts" are the path variables that `ai/guidelines/shortcuts.md` names. The task picker is the only place Janissary types one into a harness, so it is the only place that changes.
- The choice follows the tab's harness name, which the client already has, so no wire change is needed.
- Text the user wrote, such as a `send`, a queued line, a schedule, or a clipboard paste, is not rewritten. Janissary did not add the `$` there.
- Only the `$` of the variable is escaped. A task path is still inserted as the picker read it.

## Preserved behavior

1. Another harness must still receive the unescaped command. Pinned by `pickTask sends the $janissary form into the harness for a janissary-source task` in `web/src/pickers/useTaskPicker.test.ts`.
2. A command line must still receive the unescaped command. Pinned by `pickTask on a janissary-source task inserts execute $janissary/ai/tasks/<path>` in `web/src/pickers/useTaskPicker.test.ts`.

## Assumptions

1. `src/tab/harness-view.ts:10` `name: string; program: string; ptyId: string` carries the harness name to the client, and `src/ssh-manager.ts:64` `name: 'ssh'` keeps ssh tabs distinct.

## Existing functionality

1. `web/src/pickers/useTaskPicker.ts` `const pickTask = useCallback` builds the command and chooses where it goes.
2. `web/src/pickers/usePickerOverlays.ts` `const harnessPtyId = pickerTab?.view === 'harness'` reads the harness of the tab the picker acts on.

## Implementation steps

Pass the harness name beside the PTY id from `usePickerOverlays` through `usePopulatePickers` to `useTaskPicker`, and have `pickTask` write `\$janissary` when that name is `codex`. Run `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/task-picker.md` and `documentation/user-documentation/command-bar/tasks.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. In a codex tab, the text that appears in the composer after picking a Janissary task starts with `execute \$janissary/`. The picker looks and behaves as before.

## Tests

`web/src/pickers/usePickerOverlays.test.tsx` picks a task through the assembled pickers and checks the exact text sent to the terminal:

- A Janissary task on a codex tab is escaped (requirement 1).
- A Janissary task on a claude tab and on an ssh tab is not (requirement 2).
- A Project task on a codex tab whose path holds a `$` is verbatim (requirement 3).

`web/src/pickers/usePopulatePickers.test.ts` keeps pinning the order of the forwarded options, now with the harness name.

## Out of scope

- Rewriting `$` in text the user typed, pasted, sent, queued, or scheduled.
- Prompts that delegation writes into a harness.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then open a codex tab, press `Ctrl+A`, and pick a Janissary task. The composer shows `execute \$janissary/ai/tasks/<path>` with no skill popup. Repeat in a claude tab and confirm there is no backslash. A backslash in the claude tab, or none in the codex tab, is a failure.

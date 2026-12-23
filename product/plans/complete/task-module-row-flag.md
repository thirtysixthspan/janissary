# Send which task rows are modules from the server

**Complexity: 2/10** — 3 requirements, 4 test scenarios, ~6 added lines across 3 edited files (p=4.168)

## Goal

"The task picker's client code works out for itself whether a row is a task module, by matching the row's path against its name and a second copy of the module entry filename, although the server has already decided this and drops the answer." A change to the entry filename or to which directories count as modules has to be repeated in the client today, and nothing fails when it isn't. The server sends its answer with the row, and the client reads it.

## Requirements

1. The server marks each task module's row as a module ("the server has already decided this and drops the answer").
2. Rows of ordinary task files and folders carry no mark, and look the same on the wire as before.
3. The picker labels a marked row with its whole name, whatever its path is ("works out for itself whether a row is a task module").

## Design decisions

- **The shared `TaskRow` type gains an optional `module` field whose only value is `true`.** The server's walk sets it on a module's row and leaves it out everywhere else, so an ordinary row is unchanged. The client reads it through `@shared/protocol`, which gives the wire shape one definition.
- **The client keeps no copy of the entry filename or the module rule.** Both live only in `src/tasks.ts`. See [Assumptions](#assumptions) 1.
- **The label rule stays in the client,** because hiding `.md` is presentation. Only the fact it depends on moves.
- **Nothing a person sees changes.** This replaces the first design decision of `product/plans/complete/task-module-row-label.md`, and keeps that plan's labels.

## Preserved behavior

1. A task file's row hides its `.md` ending, and must never start showing it. Pinned by "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx`.
2. A module's row has no chevron, and must never gain one. Pinned by "renders a task module row with its full directory name and no chevron" in `web/src/pickers/TaskPicker.test.tsx`.
3. Modules sort among the task files by directory name, and must never move among the folders. Pinned by "sorts a module by its directory name among the task files, above the folders" in `src/tasks.test.ts`.

## Assumptions

1. The walk already knows which entries are modules: `src/tasks.ts:33` `const isModule = isTaskModule(children)`.
2. The client receives the server's rows unchanged: `src/state/event.ts:24` `tasks: cachedTasks(controller.rootDir)`.

## Existing functionality

1. The row type to extend, already exported through `src/protocol.ts`: `src/tab/types.ts:286` `export type TaskRow`.
2. The place a module's row is built: `src/tasks.ts:51` `rows.push({ path: isModule ?`.
3. The label function to simplify: `web/src/pickers/task-picker-keys.ts:18` `export function taskRowLabel(`.

## Implementation steps

1. **Send the mark and read it.** Add the optional `module` field to `TaskRow` in `src/tab/types.ts`, set it on a module's row in `walk` in `src/tasks.ts`, and make `taskRowLabel` in `web/src/pickers/task-picker-keys.ts` read it in place of the path match. Update the comments beside each. `product/specs/task-picker.md` already describes the labels and doesn't change. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None of the picker's labels, chevrons, order, or inserted commands change.

## Tests

In `src/tasks.test.ts`:

- The existing module cases expect the mark on each module's row, in both sources (requirement 1).
- A module whose directory name ends in `.md`, listed beside a task file and a folder, is the only row with the mark, and the other rows have no such key (requirements 1 and 2).

In `web/src/pickers/task-picker-keys.test.ts`:

- A marked row whose path ends in a file name other than `task.md` keeps its full name, so the label can't depend on the path (requirement 3). This replaces the two cases that fed module paths without a mark.

In `web/src/pickers/TaskPicker.test.tsx`:

- The existing module row case carries the mark (requirement 3).

## Out of scope

- A test for a plain folder whose name ends in `.md`, which is a separate backlog entry.
- How runs are titled, which `task-modules-2-title-module-runs.md` owns.
- A marker on module rows and a mention of modules in `help/tasks.md`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project, create `ai/tasks/notes.md/task.md` and `ai/tasks/plain.md`, start a scratch instance, and open the task picker. The rows must read `notes.md` and `plain`, and picking `notes.md` must insert `execute ./ai/tasks/notes.md/task.md`. A row that reads `notes` is a failure.

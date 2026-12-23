# Show a task module's full directory name in the task picker

**Complexity: 2/10** — 2 requirements, 5 test scenarios, ~7 added lines across 2 edited files (p=3.96)

## Goal

"The task picker drops the ending from the label of a task module whose directory name ends in ".md", so the row doesn't show the directory's name." A module at `ai/tasks/notes.md/task.md` is labelled `notes`, but `agent execute notes` reports an unknown task and only `agent execute notes.md` works. The label must be the name the user can type.

## Requirements

1. A module's row shows its directory name in full, including a `.md` ending ("A module's row displays its directory name", `product/specs/task-picker.md`).
2. The rule holds for a module at any depth, and for a module whose directory is itself named `task.md`.

## Design decisions

- **The client works out that a row is a module from its `path` and `name`.** A module's path is its directory name followed by `/task.md`, and no task file's row can have that shape, so the shared row type gains no field. See [Assumptions](#assumptions) 1 and 2.
- **The label rule is a plain function beside the picker's other row logic,** and the component only renders its result, because a rule that needs its own unit test stays out of JSX.
- **Only the label changes.** The row gets no chevron, marker, or other decoration, and the path it inserts is untouched.

## Preserved behavior

1. A task file's row hides its `.md` ending, and must never start showing it. Pinned by "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx`.
2. A folder's row shows its name with a chevron, and must never lose either. Pinned by "renders a directory row with its name and a chevron" in `web/src/pickers/TaskPicker.test.tsx`.
3. Picking a row passes its path unchanged, and must never pass the label. Pinned by "calls onPick with the full path when a file row is clicked" in `web/src/pickers/TaskPicker.test.tsx`.

## Assumptions

1. A module's row has the directory's name and the path of its entry file: `src/tasks.ts:45` `rows.push({ path: isModule ?`.
2. A directory that directly holds a regular `task.md` is always listed as a module, so a task file's row never has a path ending in its own name followed by `/task.md`: `src/tasks.ts:27` `dirent.isDirectory() && isTaskModule(`.

## Existing functionality

1. The label expression to replace: `web/src/pickers/TaskPicker.tsx:38` `row.name.replace(/\.md$/, '')`.
2. The module that owns the picker's row logic: `web/src/pickers/task-picker-keys.ts:11` `export function taskRowKey(`.

## Implementation steps

1. **Label module rows by their directory name.** Build command: `$janissary/scripts/run.mjs check-diff`.
   - Add a `taskRowLabel` function to `web/src/pickers/task-picker-keys.ts`. It returns the whole name for a folder or a module, and the name without `.md` for a task file. A comment says why the path identifies a module.
   - Render its result in `web/src/pickers/TaskPicker.tsx` in place of the inline expression.
   - In the “Listing” section of `product/specs/task-picker.md`, say that a module's row keeps a `.md` ending in its directory name.

## UI design

1. The task picker's list, drawn by the existing `TaskPicker` rows. The text of a module's row changes only when its directory name ends in `.md`. Placement, interaction, focus, and styling stay as they are.

## Tests

In `web/src/pickers/TaskPicker.test.tsx`:

- A module row for `notes.md/task.md` shows `notes.md` and has no chevron (requirement 1).

In `web/src/pickers/task-picker-keys.test.ts`:

- A module nested in a folder, and a module whose directory is named `task.md`, each keep the full directory name (requirement 2).
- A `task.md` directly in `ai/tasks/`, and a task file inside a folder whose name ends in `.md`, each still lose the ending (the other side of requirement 2's rule).

## Out of scope

- How runs are titled or labelled, which `task-modules-2-title-module-runs.md` owns.
- The directory walk's second read and the test of the module sort order, which are separate backlog entries.
- A marker on module rows and a mention of modules in `help/tasks.md`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project, create `ai/tasks/notes.md/task.md` and `ai/tasks/plain.md`, start a scratch instance, and open the task picker. The rows must read `notes.md` and `plain`, and picking `notes.md` must insert `execute ./ai/tasks/notes.md/task.md`. A row that reads `notes` is a failure.

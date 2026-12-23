# Keep shared task guidance beside its tasks and out of the task picker

**Complexity: 4/10** — 6 requirements, 5 test scenarios, ~12 added lines across 10 edited files, most of them path updates (p=5.22)

## Goal

"move $root/ai/shared/analysis.md to $root/ai/tasks/analysis/shared.md and update task picker to ignore shared.md files or shared/ sub directories". Only the analysis tasks and the review that runs them use these rules, so the file belongs beside those tasks. The picker lists every Markdown file under `ai/tasks/` today, so without a rule it would offer the shared file as a task to run.

## Requirements

1. `ai/shared/analysis.md` lives at `ai/tasks/analysis/shared.md`, with its text otherwise unchanged ("move $root/ai/shared/analysis.md to $root/ai/tasks/analysis/shared.md").
2. Every live reference to the old path names the new one (follows from requirement 1).
3. The task picker lists no file named `shared.md`, at any depth ("ignore shared.md files").
4. The task picker lists no directory named `shared` and nothing beneath it, at any depth ("or shared/ sub directories").
5. Both rules hold for the Project and the Janissary sections, and a Janissary folder that holds only shared files has no row.
6. A name that only contains the word, such as `shared-notes.md` or `shared-tools/`, is still listed.

## Design decisions

- **The filter sits in `listTasks`, not in the directory walk.** `listTasks` serves only the picker. The walk also serves the `agent` command's bare-filename lookup, which the request doesn't mention (see [Assumptions](#assumptions) 1 and 2).
- **The filter runs before shadowing.** The existing rule that drops a Janissary folder with no remaining files then covers a folder that holds only shared files.
- **Names match exactly, in lower case**, as the request writes them.
- **Completed plans keep the old path.** They record what was true when they were written.

## Preserved behavior

1. The `agent` command keeps finding a bare task filename anywhere under `ai/tasks/`, and this change must never narrow that search. Pinned by the bare-filename tests in `src/agent/task-resolution.test.ts`.
2. The picker keeps listing ordinary subdirectories with their children and must never drop one. Pinned by "recurses into a non-special subdirectory, listing it as a dir row followed by its children" in `src/tasks.test.ts`.

## Assumptions

1. `listTasks` feeds only the picker's listing: `src/state/listings.ts:34` `listTasks(projectDir)`.
2. The `agent` command uses the unfiltered lister: `src/agent/task-resolution.ts:70` `listTasksFromRoot(root, source, true)`.
3. The review's own rules already include every file under `ai/tasks/`, so the moved file may still come from the installation: `ai/shared/analysis.md:27` "The review's own rules are the files under `ai/tasks/` and `ai/shared/`".

## Existing functionality

1. Folders left without files are dropped from the Janissary section: `src/tasks.ts:70` `builtInRows.filter((row) => janissaryPaths.has(row.path))`.

## Implementation steps

1. Filter shared rows out of both sources in `listTasks` in `src/tasks.ts`, and add the tests below. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Move the file with `git mv`. Update its path in the six analysis tasks and `ai/tasks/feature/review-pull-request.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/task-picker.md`, `product/specs/agent-guidance.md`, and `documentation/user-documentation/command-bar/tasks.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The task picker loses rows and gains none. Its layout, keys, and empty state stay as they are.

## Tests

In `src/tasks.test.ts`:

- `shared.md` is left out at the top level and in a subdirectory, while its neighbors stay (requirement 3).
- A `shared` directory is left out with everything beneath it, at the top level and nested (requirement 4).
- A Janissary folder that holds only shared files has no row, and shared files are left out of the Janissary section (requirement 5).
- `shared-notes.md` and `shared-tools/` are still listed (requirement 6).
- `listTasksFromRoot` still returns shared files (preserved behavior 1).

## Out of scope

- Moving any other file out of `ai/shared/`. Those are used by tasks in several folders.
- Hiding shared files from the `agent` command.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, which must report no errors.
2. List the tasks of this repository. `analysis` must show its six tasks and no `shared.md`.
3. Search for `shared/analysis`. A hit outside `product/plans/complete/` means a reference was missed.

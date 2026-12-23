# List a task module as one task

**Complexity: 5/10** — 11 requirements, 12 test scenarios, ~20 added lines across 2 edited files (p=5.43)

## Goal

"allow a single task to be a directory of files used only for that task". A directory beneath `ai/tasks/` that directly holds a `task.md` is a task module. This subplan teaches the shared directory walk to return such a directory as one task, so the task picker shows the module and none of its parts, and `agent execute <module>` runs it by its directory name. No directory in the repository is a module yet, so nothing changes for the tasks that ship today until `task-modules-3-move-the-review.md` lands.

This is subplan 1 of 4 of `product/plans/complete/task-modules.md`. It depends on no earlier subplan.

## Requirements

1. A directory beneath `ai/tasks/` that directly holds a regular file named exactly `task.md` is a task module ("The module must contain a task file").
2. The task picker shows a module as one task row named after its directory ("Only review-pull-request is shown in the task picker").
3. The task picker shows nothing else from inside a module: no other task file, script, asset, or sub-directory, at any depth ("The module may contain other task files, scripts or assets", "The modules may contain sub-directories for organization purposes").
4. Picking a module inserts the `execute` command for its `task.md`, such as `execute ./ai/tasks/feature/review-pull-request/task.md` ("The task is executed `execute review-pull-request/task.md`").
5. A module's row sorts by its directory name among its folder's tasks, above the sub-folders (user answer: "Among the tasks, in alphabetical order").
6. A `task.md` directly in `ai/tasks/` stays an ordinary task and never turns the whole tree into a module.
7. A project module hides the built-in module at the same path as a whole (user answer: "A project module overrides a built-in module at the same path, as a whole").
8. A single-file task in one source and a module of the same name in the other don't hide each other, and each is listed in its own section (user answer: "Other mixes list both, each under its own section").
9. `agent execute <module>` with a bare directory name runs that module's `task.md` (user answer: "Find a module by its directory name").
10. A bare name never matches a file inside a module, `task.md` included (user answer: "Files inside a module are no longer found by bare name").
11. Two modules with the same directory name in one source stop with the existing error, such as `Agent: ambiguous task "review": one/review/task.md, two/review/task.md.`

## Design decisions

- **The directory walk returns a module as one file row and doesn't descend into it.** The row's path is the module's `task.md`, its name is the directory's name, and `dir` is false. The client already inserts a row's path and shows its name, so it needs no change. See [Assumptions](#assumptions) 3 and 4.
- **The picker and the `agent` command share that walk.** The `agent` command already compares a bare name with each file row's name, so it finds a module by its directory name, stops finding the files inside, and reports two matches as ambiguous, all without a change to the resolver. See [Assumptions](#assumptions) 1, 2, and 5.
- **A directory is classified before its folder is sorted,** so a module lands in the tasks group and not among the sub-folders. Within that group the existing name comparison applies as it is, with the module's bare directory name beside file names that keep their `.md`.
- **The entry file is matched against the directory's own listing,** not by asking the filesystem for the path, because a case-insensitive filesystem would accept `Task.md`. Like every other task file, it must be a regular file and not a symlink.
- **A directory that can't be read while it is classified still fails the walk,** as it does today. The `agent` command's strict search then reports the error, and the picker's tolerant one lists nothing for that source. Never catch the error and treat the directory as a folder or skip it.
- **The rule that hides shared guidance is unchanged.** It still drops any path with a `shared` folder in it, so a module named `shared`, or one inside a `shared/` folder, isn't listed in the picker.
- **The `ai/tasks/` root is never classified.** Only a directory found while walking it can be a module.
- **Shadowing needs no new code.** A project module and a built-in one at the same place have the same row path, so the existing rule hides the built-in one whole. A single-file task and a module have different row paths, so neither hides the other.

## Preserved behavior

1. A folder without a `task.md` stays an expandable row with its tasks beneath it, and must never collapse into a single task row. Pinned by "recurses into a non-special subdirectory, listing it as a dir row followed by its children" in `src/tasks.test.ts`.
2. A project file hides the built-in file at the same path, and must never hide a built-in task at another path. Pinned by "keeps both source trees when a project task shadows one file in a shared directory" in `src/tasks.test.ts`.
3. The `agent` command finds an ordinary task by file name in any folder, project first, and must never skip a folder that isn't a module. Pinned by "chooses a recursive project task before the installed copy and snapshots its text" in `src/agent/task-resolution.test.ts`.

## Assumptions

1. The bare-name lookup compares the request with each file row's name in the shared listing: `src/agent/task-resolution.ts:71` `!row.dir && row.source === source && row.name === filename`.
2. The picker's listing comes from that walk in tolerant mode, for each source: `src/tasks.ts:73` `listOne(projectDir, 'project', strict)` and `src/tasks.ts:75` `listOne(janissaryDir, 'janissary', strict)`, reached from `src/state/listings.ts:30` `listTasks(projectDir)`.
3. The client inserts a row's path unchanged: `web/src/pickers/useTaskPicker.ts:49` `execute ./ai/tasks/${path}`.
4. The client shows a file row's name with any `.md` removed: `web/src/pickers/TaskPicker.tsx:38` `row.name.replace(/\.md$/, '')`.
5. The bare-name lookup reads the same walk in strict mode: `src/agent/task-resolution.ts:70` `listTasksFromRoot(root, source, true)`, through `src/tasks.ts:56` `return listOne(root, source, strict)`.

## Existing functionality

1. The directory walk to extend: `src/tasks.ts:11` `function walk(`.
2. The rule that a project file hides the built-in file at the same path: `src/tasks.ts:76` `!projectFiles.has(row.path)`.
3. The rule that hides shared guidance: `src/tasks.ts:61` `function isShared(`.
4. The ambiguous-task error: `src/agent/task-resolution.ts:74` `ambiguous task "${filename}"`.

## Implementation steps

1. **List modules.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - Extend `walk` in `src/tasks.ts` as the design decisions describe. Both of its modes, strict and tolerant, get modules from that one change.
   - Correct the comments that a module makes wrong: the one above `walk`, the one above `listTasks` (`src/tasks.ts:66` "recursed into any subdirectory"), and the one above `TaskRow` (`src/tab/types.ts:282` "always contains the *full* recursive tree").
   - In `src/agent/task-resolution.test.ts`, the test "resolves a project task without walking an unreadable installed task root" looks up a bare `task.md` in the folder `local`, which is now a module. Rename its file to `local/build.md` and look up `build.md`, so it still tests an ordinary task. Every other test that looks up a bare `task.md` keeps the file directly in `ai/tasks/`, so leave those alone.
   - Update the “Listing” section of `product/specs/task-picker.md`. It must say what makes a directory a module, that a module is one row among the tasks, and that a `shared` module stays hidden. Four of its statements become wrong: that any subdirectory is a collapsed row of its own, that a folder lists only its own task files before its subdirectories, that a file row shows its file name with `.md` hidden, and that shadowing applies to files and not directories. A project module hides the built-in one whole, and a single-file task and a module of the same name are both listed.
   - Update the “Task resolution” section of `product/specs/agent-command.md`. Its first sentence, "A bare task filename is matched recursively by basename", must also say that a module matches by its directory name and that no file inside a module matches.

## UI design

1. The task picker's list, drawn by the existing `TaskPicker` rows.
   - **Placement.** A module sorts by its directory name among its folder's tasks, above the sub-folders.
   - **Appearance.** The row shows the directory name with no chevron and no marker, the same as a single-file task.
   - **Interaction.** Return or a click inserts the command and closes the picker. Right does nothing and Left moves to the parent folder, as on any task row. There is no new key binding.
   - **States.** The empty, overflow, and shrinking-list behavior is unchanged. When a directory gains or loses its `task.md`, the next listing refresh turns it into a task row or back into a folder.

## Tests

In `src/tasks.test.ts`:

- A directory inside a `feature` folder, with a `task.md`, a second task file, a script, and a sub-directory holding its own `task.md`, gives exactly one row, with the directory's name and the path of its `task.md`. `feature` itself stays a folder row above it (requirements 1 to 4).
- A module sorts among the task files and above a folder whose name comes first in the alphabet (requirement 5).
- A `task.md` in the root is listed beside the other tasks and folders (requirement 6).
- A directory holding only `Task.md`, and another whose `task.md` is a symlink to a regular file, each stay a folder (requirement 1).
- A project module hides the built-in module at the same path, even when the built-in one has more files (requirement 7).
- A project `review.md` and a built-in `review/task.md` are both listed (requirement 8).

In `src/agent/task-resolution.test.ts`:

- A bare directory name resolves to the module's `task.md`, from the project first and then from the installation (requirement 9).
- A bare `task.md` and a bare name of another file in the module each give the unknown-task error naming the request (requirement 10).
- Two modules with one name give the ambiguous-task error with both paths (requirement 11).

## Out of scope

- The titles of module runs, which `task-modules-2-title-module-runs.md` changes. Until it lands, a module's run is titled `task.md`.
- Turning any task into a module.
- A marker on module rows, and a mention of modules in `help/tasks.md`. The user declined both.
- Matching a single-file task in one source with a module in the other.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project, create `ai/tasks/demo/task.md`, `ai/tasks/demo/part.md`, and `ai/tasks/another/plain.md`. Make the project a git repository with a scratch `origin`, and commit and push the files, because step 3 resolves tasks in a fresh clone of `origin`. Start a scratch instance on it and open the task picker. `demo` must appear once, as a task with no chevron and above `another`, and picking it must insert `execute ./ai/tasks/demo/task.md`. A `demo` row that expands, or a visible `part`, is a failure.
3. In a shell tab's command bar in the same instance, run `agent using model none execute task.md`. It must report `Agent: unknown task "task.md".` Then run `agent using model none execute demo`. It must report `Agent: unknown model "none".`, which means the task was found, because the model is checked only after the task resolves.

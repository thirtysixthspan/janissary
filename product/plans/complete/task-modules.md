# Let a task be a directory of files, and make the pull request review the first one

**Complexity: 7/10** — 18 requirements, 13 test scenarios, ~130 added lines across 23 edited files, most of them path updates in prompts (p=7.08)

## Goal

"allow a single task to be a directory of files used only for that task". A task made of several files, such as the pull request review and its eight dimension tasks, is spread over two folders today, and the task picker offers its parts as if each were a task of its own. A task module keeps those files in one directory, and the picker shows that directory as one task. The pull request review becomes the first module: "reorganize the review-pull-request.md task into a module".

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
12. A run of a module's `task.md` is titled with the module's directory name, as in `Agent: review-pull-request`, in the monitor tab, connection rows, and saved records (user answer: "The module's directory name").
13. A run of any other task file keeps its file name as its title (user answer: "Ordinary tasks keep their file name").
14. The review module is `ai/tasks/feature/review-pull-request/`, holding `task.md`, `completeness.md`, `description-fidelity.md`, `functionality-gaps.md`, `plan-fidelity.md`, `security.md`, `shared.md`, `technical-debt.md`, `test-quality.md`, and `user-interface.md` (user answer: "Under feature/, no forwarding file").
15. Neither `ai/tasks/feature/review-pull-request.md` nor `ai/tasks/analysis/` remains (user answer: "no forwarding file").
16. Each dimension's task file can still be run directly by path, judging the checked-out branch and printing its findings (user answer: "Each review dimension can run on its own"). It is a prompt, so it is checked by hand and not by a test.
17. The review and its dimension tasks still read their instructions from `master`, at the module's new paths, and never from the branch under review (user answer: "The review follows master's instructions, not the branch's"). They are prompts, so this is checked by hand and not by a test.
18. A guideline says when to use a module, what `task.md` must hold, and how a module's files refer to each other (user answer: "A guideline for writing task modules").

## Design decisions

- **The directory walk returns a module as one file row and doesn't descend into it.** The row's path is the module's `task.md`, its name is the directory's name, and `dir` is false. The client already inserts a row's path and shows its name, so it needs no change. Sources: https://agentskills.io/client-implementation/adding-skills-support.md, https://gohugo.io/content-management/page-bundles/, https://docs.rs/crate/zagens-cli/0.8.2/source/src/skills/mod.rs, https://doc.rust-lang.org/cargo/guide/project-layout.html
- **The picker and the `agent` command share that walk.** The `agent` command already compares a bare name with each file row's name, so it finds a module by its directory name, stops finding the files inside, and reports two matches as ambiguous, all without a change to the resolver. See [Assumptions](#assumptions) 1.
- **A directory is classified before its folder is sorted,** so a module lands in the tasks group and not among the sub-folders.
- **The entry file is matched against the directory's own listing,** not by asking the filesystem for the path, because a case-insensitive filesystem would accept `Task.md`. Like every other task file, it must be a regular file and not a symlink.
- **The rule that hides shared guidance is unchanged.** It still drops any path with a `shared` folder in it, so a module named `shared`, or one inside a `shared/` folder, isn't listed in the picker.
- **The `ai/tasks/` root is never classified.** Source: https://discourse.gohugo.io/t/when-content-index-md-exists-no-other-files-in-content-get-rendered/11328
- **Shadowing needs no new code.** A project module and a built-in one at the same place have the same row path, so the existing rule hides the built-in one whole. Sources: https://agentskills.io/client-implementation/adding-skills-support.md, https://docs.rs/defect-config/latest/src/defect_config/skills.rs.html, https://geminicli.com/docs/cli/using-agent-skills/, https://ampcode.com/docs/customize/skills, https://code.claude.com/docs/en/skills
- **One pure helper, `taskDisplayName` in `src/tasks.ts`, names a task from its path.** It returns the parent directory's name when the path ends in `task.md` and has at least one folder between its last `ai/tasks/` and that file. Otherwise it returns the last path segment, as today. So `/project/task.md`, `ai/tasks/task.md`, and a bare selector keep their current titles. It works on the path alone, because a run's title is captured before its workspace exists. A `task.md` nested deeper in a module and run by explicit path is titled by its own folder.
- **The default command text uses the same helper.** A run without a captured command shows `agent execute review-pull-request`, which requirement 9 makes valid.
- **References between module files use the full project path wherever a file is opened** (user answer: "Full paths wherever a file is opened"). A mention that only names a sibling dimension, such as "belongs to `security.md`", stays as it is.
- **Every mention of `review-pull-request.md` by name becomes `ai/tasks/feature/review-pull-request/task.md`,** because `task.md` alone doesn't say which task is meant.

## Preserved behavior

1. A folder without a `task.md` stays an expandable row with its tasks beneath it, and must never collapse into a single task row. Pinned by "recurses into a non-special subdirectory, listing it as a dir row followed by its children" in `src/tasks.test.ts`.
2. A project file hides the built-in file at the same path, and must never hide a built-in task at another path. Pinned by "keeps both source trees when a project task shadows one file in a shared directory" in `src/tasks.test.ts`.
3. The `agent` command finds an ordinary task by file name in any folder, project first, and must never skip a folder that isn't a module. Pinned by "chooses a recursive project task before the installed copy and snapshots its text" in `src/agent/task-resolution.test.ts`.

## Assumptions

1. The bare-name lookup compares the request with each file row's name in the shared listing: `src/agent/task-resolution.ts:71` `!row.dir && row.source === source && row.name === filename`.
2. The picker's listing comes from the same walk: `src/tasks.ts:56` `return listOne(root, source, strict)`, and `src/state/listings.ts:30` `listTasks(projectDir)`.
3. The client inserts a row's path unchanged: `web/src/pickers/useTaskPicker.ts:49` `execute ./ai/tasks/${path}`.
4. The client shows a file row's name with any `.md` removed: `web/src/pickers/TaskPicker.tsx:38` `row.name.replace(/\.md$/, '')`.
5. No directory beneath `ai/tasks/` holds a `task.md` today, so no existing folder turns into a module.
6. The review falls back to the installation for each file that `master` lacks: `ai/tasks/analysis/shared.md:35` "When `master` has no copy, read the installation's at `$janissary/<path>`".

## Existing functionality

1. The directory walk to extend: `src/tasks.ts:11` `function walk(`.
2. The rule that a project file hides the built-in file at the same path: `src/tasks.ts:76` `!projectFiles.has(row.path)`.
3. The ambiguous-task error: `src/agent/task-resolution.ts:74` `ambiguous task "${filename}"`.
4. The places that shorten a task path to its file name, which the helper replaces: `src/acp-records/model.ts:11` `path.basename(source.taskPath)`, `src/agent/monitor-tab.ts:13` `const taskName`, `src/agent/manager.ts:53` `agent execute`, `src/agent/run.ts:71` `agent execute`, and `src/agent/run.ts:100` `task: this.snapshot.taskPath`.
5. The agent lint checks that every task path cited under `ai/` exists: `agent-lint/src/rules/missing-task-reference/rule.ts`.

## Implementation steps

1. **List modules.** Extend `walk` in `src/tasks.ts` as the design decisions describe. The comments there and above `TaskRow` in `src/tab/types.ts` gain a sentence on modules. In `src/agent/task-resolution.test.ts`, the test "resolves a project task without walking an unreadable installed task root" looks up a bare `task.md` in a folder, which is now a module. Rename its file so it still tests an ordinary task. Update the listing sections of `product/specs/task-picker.md` and the “Task resolution” section of `product/specs/agent-command.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Title module runs.** Add `taskDisplayName` and use it at the five places listed under Existing functionality 4. Update the title wording in `product/specs/agent-command.md`, `product/specs/connections-tab.md`, `product/specs/acp-records.md`, and `product/specs/subagent.md`. Subagent titles come from the same function, so they follow the same rule. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Move the review into its module,** in one commit so no reference is ever broken. Build command: `$janissary/scripts/run.mjs check-diff`.
   - Move `ai/tasks/feature/review-pull-request.md` to `task.md` and all nine files of `ai/tasks/analysis/` beside it with `git mv`.
   - Replace the old paths in the moved files, `ai/tasks/feature/build-a-feature.md`, `build-a-complex-feature.md`, `test-pull-request.md`, and `work-pull-request-issue.md` in the same folder, `ai/guidelines/harness-delegation.md`, and `ai/guidelines/shared-memory.md`. The text that names the folder `ai/tasks/analysis/` names the module instead.
   - Fix the relative links in the moved files, which sit one folder deeper, and the two links to the review in `test-pull-request.md`.
   - Change no other wording. Completed plans, research reports, and the changelog keep the old paths as a record of their time.
   - Update the “Shared instruction templates” section of `product/specs/agent-guidance.md`, which says the review's shared rules sit in a folder of tasks. They now sit in the review's module.
4. **Write the guideline** `ai/guidelines/task-modules.md` and add its row to the table in `AGENTS.md`, read when creating, moving, or reorganizing a task file. It covers when to use a module (a task with files no other task needs), when not to (guidance several tasks share stays in `ai/shared/` or a `shared.md`), that `task.md` holds the whole task and is its only entry point, that the rest of the module is private to it, and that files are cited by full project path. Build command: `$janissary/scripts/run.mjs check-diff`.

Steps 1 and 2 land before step 3, so the picker already understands a module when the review becomes one. While this change is under review, `master` and the installation still hold the review only at its old path, but the branch's copy of the delegation guideline names the new one. A review of this pull request must therefore name `ai/tasks/feature/review-pull-request.md` in both its command and its `context`, or the reviewer finds no copy on `master` and stops.

## UI design

1. The task picker's list, drawn by the existing `TaskPicker` rows.
   - **Placement.** A module sorts by its directory name among its folder's tasks, above the sub-folders. The review keeps its place between `research-a-feature` and `screen-shot-feature`.
   - **Appearance.** The row shows the directory name with no chevron and no marker, the same as a single-file task.
   - **Interaction.** Return or a click inserts the command and closes the picker. Right does nothing and Left moves to the parent folder, as on any task row. There is no new key binding.
   - **States.** The empty, overflow, and shrinking-list behavior is unchanged. When a directory gains or loses its `task.md`, the next listing refresh turns it into a task row or back into a folder.
2. Titles of agent runs in the monitor tab, connection rows, and saved records. Only the text changes, for a module's `task.md`.

## Tests

In `src/tasks.test.ts`:

- A directory with a `task.md`, a second task file, a script, and a sub-directory holding its own `task.md` gives exactly one row, with the directory's name and the path of its `task.md` (requirements 1 to 4).
- A module sorts among the task files and above a folder whose name comes first in the alphabet (requirement 5).
- A `task.md` in the root is listed beside the other tasks and folders (requirement 6).
- A directory holding only `Task.md` stays a folder (requirement 1).
- A project module hides the built-in module at the same path, even when the built-in one has more files (requirement 7).
- A project `review.md` and a built-in `review/task.md` are both listed (requirement 8).
- `taskDisplayName` returns the directory name for a module path, absolute, relative, and starting with `$janissary/`, and the last segment for `ai/tasks/task.md`, `/project/task.md`, an ordinary task, and a bare selector (requirements 12 and 13).

In `src/agent/task-resolution.test.ts`:

- A bare directory name resolves to the module's `task.md`, from the project first and then from the installation (requirement 9).
- A bare `task.md` and a bare name of another file in the module are unknown tasks (requirement 10).
- Two modules with one name give the ambiguous-task error with both paths (requirement 11).

In `src/acp-records/model.test.ts` and `src/commands/agent.test.ts`:

- A record's title uses the module's name (requirement 12).
- A monitor tab opened for a module is titled with the module's name (requirement 12).

No test covers the files under `ai/`, as the testing practices require.

## Out of scope

- Turning any other task into a module.
- A marker on module rows, and a mention of modules in `help/tasks.md`. The user declined both.
- Matching a single-file task in one source with a module in the other.
- A forwarding file at the review's old path.
- Changing how the review chooses between `master` and the installation, file by file.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error. A missing task reference or broken link means a path was missed in step 3.
2. Search `ai/`, `AGENTS.md`, `src/`, and `product/specs/` for `tasks/analysis` and `review-pull-request.md`. Any hit is a missed reference.
3. Start a scratch instance on this repository, open the task picker, and expand `feature`. `review-pull-request` must appear once, as a task with no chevron, and there must be no `analysis` folder. Picking it must insert `execute ./ai/tasks/feature/review-pull-request/task.md`.
4. Read `task.md` and one dimension file in the new module. Every path they tell a reader to open must exist, and every instruction to read from `master` must name the module's new path.
5. After the change is on `master`, run `execute ./ai/tasks/feature/review-pull-request/security.md` on a branch with a commit. It must print a result that starts with `Dimension: security` and change no file.

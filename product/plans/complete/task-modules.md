# Let a task be a directory of files, and make the pull request review the first one

**Complexity: 7/10** — 18 requirements, 13 test scenarios, ~130 added lines across 23 edited files, most of them path updates in prompts (p=7.08)

## Goal

"allow a single task to be a directory of files used only for that task". A task made of several files, such as the pull request review and its eight dimension tasks, was spread over two folders, and the task picker offered its parts as if each were a task of its own. A task module keeps those files in one directory, and the picker shows that directory as one task. The pull request review is the first module: "reorganize the review-pull-request.md task into a module".

A module also has to work once it runs. Its runs are titled with its directory name, a subagent is told where the module's files are and what to do when it can't open them, and a guideline tells authors how to write one.

## Requirements

Listing and finding a module:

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
12. A module's row shows its directory name in full, even when that name ends in `.md`, because that is the name `agent execute` accepts.
13. A folder that gains a `task.md` while the tasks are being listed is shown as the folder it was when it was read, without the new file.

Titles:

14. A run of a module's `task.md` is titled with the module's directory name, as in `Agent: review-pull-request`, in the monitor tab, connection rows, and saved records (user answer: "The module's directory name").
15. A run of any other task file keeps its file name as its title (user answer: "Ordinary tasks keep their file name"). Once the run is resolved, that includes a `task.md` outside the task folder of a project that itself sits beneath some other `ai/tasks` directory, in the monitor tab and the live connection row. A saved record is titled from the selector typed at launch, so when that selector is an absolute path to such a file, the record can be titled after the file's folder.

What a subagent is told:

16. A subagent launched with a task file gets the task's path on the line directly above the task text. For a task inside the run's workspace the path is relative to the workspace, which is the form its file commands accept, so it can open a module's other files.
17. A task outside the workspace is named by its absolute path. The prompt says that the file commands refuse absolute paths, that the task's other files may therefore not open, and that a project file that only shares a name with one of them is not a substitute.
18. When the relative path contains whitespace, the prompt says that the commands for reading, listing, and searching files don't accept such a path, so the task's other files may not open.
19. Every prompt that names a task file asks the subagent to name in its final result each instruction file it was told to follow and couldn't open, and not to report the work as complete without saying so.
20. A remote subagent gets the path the remote host worked out. A host that sends no relative path has the task named by its absolute path there.
21. A subagent with no task file gets its assignment with no path line, no request, and no reason.

The review module and the guideline:

22. The review module is `ai/tasks/feature/review-pull-request/`, holding `task.md`, `completeness.md`, `description-fidelity.md`, `functionality-gaps.md`, `plan-fidelity.md`, `security.md`, `shared.md`, `technical-debt.md`, `test-quality.md`, and `user-interface.md` (user answer: "Under feature/, no forwarding file").
23. Neither `ai/tasks/feature/review-pull-request.md` nor `ai/tasks/analysis/` remains (user answer: "no forwarding file").
24. Each dimension's task file can still be run directly by path, judging the checked-out branch and printing its findings (user answer: "Each review dimension can run on its own"). It is a prompt, so it is checked by hand and not by a test.
25. The review and its dimension tasks still read their instructions from `master`, at the module's new paths, and never from the branch under review (user answer: "The review follows master's instructions, not the branch's"). They are prompts, so this is checked by hand and not by a test.
26. A guideline says when to use a module, what `task.md` must hold, and how a module's files refer to each other (user answer: "A guideline for writing task modules"). It also covers running a module's script, including in a module that works on a branch it doesn't trust, and moving or renaming a task, a module, or a part.
27. `AGENTS.md` sends an agent to the guideline when it creates, edits, moves, or reorganizes a task file, or cites a module's file from elsewhere.

Shared modules, naming a task, and runs without one:

28. The picker lists neither a module named `shared` nor one inside a `shared` folder, and that folder has no row.
29. An explicit path names the task file itself, so the path of a module's directory is an unknown task, as in `Agent: unknown task "./ai/tasks/feature/review".`
30. The `subagent` usage line reads `--task <task>`, in the command's reply, its help pages, and its spec, because a module's name isn't a `.md` file.
31. The help pages of `subagent` and `agent` say that, without a path, an ordinary task goes by its file name with its `.md` ending and a module goes by its directory name. The primer for ask and tell agents says that `"task"` takes a task file's name or a task module's directory name.
32. A subagent run with no task file is marked as inline from the moment it is created, on a local run and on a remote one. A run with a task file never is. A snapshot that carries both the mark and a path in the workspace doesn't compile.

## Design decisions

Listing:

- **The directory walk returns a module as one file row and doesn't descend into it.** The row's path is the module's `task.md`, its name is the directory's name, and `dir` is false. The client already inserts a row's path, so picking a module needed no change. Sources: https://agentskills.io/client-implementation/adding-skills-support.md, https://gohugo.io/content-management/page-bundles/, https://docs.rs/crate/zagens-cli/0.8.2/source/src/skills/mod.rs, https://doc.rust-lang.org/cargo/guide/project-layout.html
- **The server marks the row as a module.** The shared `TaskRow` type has an optional `module` field whose only value is `true`, set on a module's row and left out everywhere else. The client keeps no copy of the entry file name or of the rule for what a module is.
- **The label rule stays in the client,** in `taskRowLabel` beside the picker's other row logic. It hides `.md` for a task file and shows the whole name for a folder or a module.
- **The picker and the `agent` command share the walk.** The `agent` command already compares a bare name with each file row's name, so it finds a module by its directory name, stops finding the files inside, and reports two matches as ambiguous, all without a change to the lookup. See [Assumptions](#assumptions) 1.
- **The path of a module's directory isn't resolved to its `task.md`.** An explicit path names the task file itself, so the resolver is unchanged. See [Assumptions](#assumptions) 9.
- **A directory is classified before its folder is sorted,** so a module lands in the tasks group and not among the sub-folders.
- **The walk reads each directory once.** The entries that classify a directory are the ones its rows are built from, so the two can't disagree.
- **A directory that can't be read fails the walk,** as before. The `agent` command's strict search reports the filesystem's error, and the picker's tolerant one lists nothing for that source and still lists the other.
- **The entry file is matched against the directory's own listing,** not by asking the filesystem for the path, because a case-insensitive filesystem would accept `Task.md`. Like every other task file, it must be a regular file and not a symlink.
- **The rule that hides shared guidance is unchanged.** It still drops any path with a `shared` folder in it, so a module named `shared`, or one inside a `shared/` folder, isn't listed in the picker.
- **The `ai/tasks/` root is never classified.** Source: https://discourse.gohugo.io/t/when-content-index-md-exists-no-other-files-in-content-get-rendered/11328
- **Shadowing needed no new code.** A project module and a built-in one at the same place have the same row path, so the existing rule hides the built-in one whole. Sources: https://agentskills.io/client-implementation/adding-skills-support.md, https://docs.rs/defect-config/latest/src/defect_config/skills.rs.html, https://geminicli.com/docs/cli/using-agent-skills/, https://ampcode.com/docs/customize/skills, https://code.claude.com/docs/en/skills

Titles:

- **One pure helper, `taskDisplayName` in `src/tasks.ts`, names a task from its path.** It returns the parent directory's name when the last path segment is exactly `task.md` and at least one folder sits between the path's last `ai/tasks/` and that file. Otherwise it returns the last path segment. It compares whole segments and normalizes the path first, so `ai/tasks/feature/mytask.md`, `/work/openai/tasks/demo/task.md`, `ai/tasks/./task.md`, `/project/task.md`, and a bare selector keep their last segment. It never reads the filesystem, because a run's title is captured before its workspace exists. A `task.md` nested deeper in a module and run by explicit path is titled by its own folder. A comment in the helper says that it judges the path alone, so it can differ from the listing: a directory whose `task.md` is a symlink is listed as a folder, but a run of that `task.md` is named after the directory.
- **A resolved run is named from its path in the workspace when that is known,** and from its absolute path otherwise. An `ai/tasks` directory above the workspace is then never mistaken for the workspace's own. The run's view makes that choice, and the monitor tab takes its title from the view, so the tab and the connection row agree.
- **Each title keeps the moment it is taken from.** A record's title comes from the task selector captured at launch and never changes. The connection row of an ordinary agent run follows the resolved path. A subagent's row uses its record's title.
- **The default command text uses the same helper.** A run without a captured command shows `agent execute review-pull-request`, which requirement 9 makes valid.

What a subagent is told:

- **The resolver works out the workspace-relative path.** `resolveAgentSnapshot` runs on the host that holds the files, for local and remote runs alike, and compares the task's real path with the workspace's real path. That gives a relative path even when the workspace is reached through a symlink. The snapshot carries it as the optional `workspaceTaskPath`, absent for a task outside the workspace. `taskPath` stays the real absolute path.
- **The remote reply carries the field without a protocol version bump.** A peer that never heard of it leaves the prompt with the absolute path. A reply whose value is present but isn't a non-empty string is refused as malformed.
- **Both run prompts build the path line in one place,** `taskSection` in `src/subagent/primer.ts`. The caller chooses the path. The ordinary `agent` prompt keeps the absolute path, because that agent has native file tools, and its wording is unchanged.
- **The request to report depends only on whether a task file is named, and the reason depends on the path.** Both sit in one paragraph before the path line, so the path line stays directly above the task text. The task text and the context stay verbatim.
- **The reasons say "may",** because nothing at launch knows whether the task has other files or whether they are in the clone.
- **A run with no task file is marked explicitly.** The launch sets `inlineTask` on the snapshot the run is created with and on the one it executes, and the prompt reads that instead of comparing the path with the title `inline`. The first snapshot of a local run is built in `createLocalAgentRun`, so the mark reaches it as a launch option.
- **`AgentSnapshot` is a union of a run with a task file and a run without one.** Each side forbids the other's field with an optional `never`, so the code that builds or reads a snapshot needs no cast.
- **`<task>` also replaces `<file.md>` in the JSON form that names a task,** in the help page and the spec, because it stands for the same value. The JSON usage line has no task field, so it stays.
- **The primer names only the two bare forms,** to stay short. An explicit path keeps working.

The move and the guideline:

- **References between module files use the full project path wherever a file is opened** (user answer: "Full paths wherever a file is opened"). A mention that only names a sibling dimension, such as "belongs to `security.md`", stays as it is.
- **Every mention of `review-pull-request.md` by name became `ai/tasks/feature/review-pull-request/task.md`,** because `task.md` alone doesn't say which task is meant.
- **The guideline is `ai/guidelines/task-modules.md`, and it links to the owners of the facts it uses.** The task picker spec owns the listing rules, the agent guidance spec owns where shared guidance goes, the subagent spec owns what an installed task can open, Shortcuts owns `$janissary`, the agent lint's README and configuration own what the lint skips, and the delegation guideline owns how a child reads a task from `master`.
- **`task.md` is a module's only entry point, and the rest is private to it.** A person can still run a part by its explicit path when the part is written to allow it, as the review's dimension files are.
- **A module that ships with Janissary carries its own fallback.** For any file it opens under `ai/`, it names `$janissary/<path>` as the place to look when the project has no copy. A guideline that describes the project comes only from the project, and the module goes on without it. `task.md` stops and reports when a file it needs can't be opened, and holds every required step itself if it should work for a Janissary subagent.
- **A module's script is run by its exact command and never through `$janissary/scripts/run.mjs`,** whose trust and permissions are for `scripts/` only. A shipped script depends only on Node built-ins or its shell's tools and on files in its own module, and finds those from its own location. A module that works on a branch it doesn't trust runs only the installation's copy of a script. `task.md` stops and reports when the script can't be run. `ai/guidelines/running-scripts.md` points to these rules.
- **The guideline warns about what a move leaves behind:** the old path and bare name elsewhere, a module's own full paths, bare mentions among siblings, references the agent lint doesn't check, and the old copy that `master` and the installation keep until the merge. Pages under `documentation/` are recorded for `ai/tasks/update-documentation.md`.

## Preserved behavior

1. A folder without a `task.md` stays an expandable row with its tasks beneath it, and must never collapse into a single task row. Pinned by "recurses into a non-special subdirectory, listing it as a dir row followed by its children" in `src/tasks.test.ts`.
2. A project file hides the built-in file at the same path, and must never hide a built-in task at another path. Pinned by "keeps both source trees when a project task shadows one file in a shared directory" in `src/tasks.test.ts`.
3. The `agent` command finds an ordinary task by file name in any folder, project first, and must never skip a folder that isn't a module. Pinned by "chooses a recursive project task before the installed copy and snapshots its text" in `src/agent/task-resolution.test.ts`.
4. A task file's row hides its `.md` ending, and must never start showing it. Pinned by "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx`.
5. The saved record keeps the selector the caller typed, and must never be rewritten by resolution. Pinned by "copies caller name and original task selector before later renames and snapshot resolution" in `src/agent/manager.test.ts`.
6. The subagent file commands must never accept an absolute path. Pinned by "refuses an absolute path as outside the workspace" in `src/file-read/policy.test.ts`.
7. `file read` must never start to accept a path containing a space. Pinned by "returns the usage line for a path containing a space" in `src/file-read/command.test.ts`.
8. A subagent run with no task file must never look up a task or lose its title `Subagent: inline`. Pinned by "uses the context as the task text with no task file and no resolution" in `src/subagent/launch.test.ts`.
9. A click on a folder row toggles it, and the picker must never ignore a click on a folder that is already open. Pinned by "visibleTasks hides a directory's children until toggleTaskDir expands it" in `web/src/pickers/useTaskPicker.test.ts`.
10. A plain `shared` folder and everything beneath it stay hidden, and must never appear in the picker. Pinned by "omits a shared directory and everything beneath it at every depth" in `src/tasks.test.ts`.
11. A built-in folder must disappear when every task in it is hidden. Pinned by "omits built-in directories when every task beneath them is shadowed" in `src/tasks.test.ts`.
12. A malformed flag form of `subagent` must answer with the usage line and never start a run. Pinned by "returns the exact flag usage for a malformed person form and starts nothing" in `src/subagent/integration.test.ts`.

## Assumptions

1. The bare-name lookup compares the request with each file row's name in the shared listing: `src/agent/task-resolution.ts:71` `!row.dir && row.source === source && row.name === filename`.
2. The picker's listing comes from the same walk: `src/tasks.ts:81` `return listOne(root, source, strict)`, and `src/state/listings.ts:30` `listTasks(projectDir)`.
3. The client inserts a row's path unchanged: `web/src/pickers/useTaskPicker.ts:49` `execute ./ai/tasks/${path}`.
4. The live connection row of an agent run reads the run's view, and a subagent's reads its record's title: `src/connection/manager.ts:41` `run.view().task`.
5. The subagent's file commands take only workspace-relative paths, and the read, list, and search ones split on whitespace: `src/file-read/policy.ts:62` `if (path.isAbsolute(requested)) return 'Outside the workspace'`, and `src/file-read/command.ts:36` `input.trim().split(/\s+/)`.
6. A remote host resolves a task through the same function: `src/remote/serve-agent-resolution.ts:19` `resolveAgentSnapshot(frame.task, frame.skills, {`.
7. No directory beneath `ai/tasks/` held a `task.md` before the review moved, so no existing folder turned into a module.
8. The review falls back to the installation for each of its own files that `master` lacks: `ai/tasks/feature/review-pull-request/shared.md:35` "When `master` has no copy, read the installation's at `$janissary/<path>`".
9. Any request with a slash is an explicit path, which must lead to a regular file: `src/agent/task-resolution.ts:84` `request.includes('/')`, and `src/agent/task-resolution.ts:36` `if (!statSync(realTarget).isFile())`.
10. The rule that hides shared guidance checks every segment of a row's path, for files and folders alike: `src/tasks.ts:99` `row.path.split('/').some((segment) => SHARED_NAMES.has(segment))`.
11. An explicit model isn't checked when a run is created, only when it executes: `src/agent/execute.ts:63` `selectedModel(model, managers.models.modelsFor('opencode'))`.

## Existing functionality

1. The directory walk that was extended: `src/tasks.ts:29` `function walk(`.
2. The rule that a project file hides the built-in file at the same path: `src/tasks.ts:114` `!projectFiles.has(row.path)`.
3. The ambiguous-task error: `src/agent/task-resolution.ts:74` `ambiguous task "${filename}"`.
4. The places that shortened a task path to its file name, which now use the helper: `src/acp-records/model.ts:11`, `src/agent/manager.ts:54`, `src/agent/run.ts:72`, and `src/agent/run.ts:101`, each a call of `taskDisplayName(`. The monitor tab takes its name from the last one.
5. Containment of an absolute path in a root, reused for the workspace-relative path: `src/path-containment.ts:16` `export function containedAbsolute(`.
6. The agent lint checks that every Markdown path with a slash cited under `ai/` exists: `agent-lint/src/rules/missing-task-reference/rule.ts:149` `id: 'missing-task-reference'`.
7. `npm run typecheck` covers the type tests, the `src/**/*.test-d.ts` files, through `tsconfig.type-tests.json`.

## Implementation steps

1. **List modules.** Build command: `$janissary/scripts/run.mjs check-diff`.
   - `walk` in `src/tasks.ts` takes the entries of the directory it lists, reads each sub-directory once, classifies it with `isTaskModule`, and passes the entries down. `listOne` reads the root in both modes.
   - `TaskRow` in `src/tab/types.ts` gains the optional `module` field. `taskRowLabel` in `web/src/pickers/task-picker-keys.ts` reads it, and `web/src/pickers/TaskPicker.tsx` renders the result.
   - The “Listing” section of `product/specs/task-picker.md` and the “Task resolution” section of `product/specs/agent-command.md` describe modules.
2. **Tell a subagent about its task file.** Build command: `$janissary/scripts/run.mjs check-diff`.
   - `AgentSnapshot` in `src/agent/types.ts` becomes a union with `workspaceTaskPath` on one side and `inlineTask` on the other. `resolveAgentSnapshot` in `src/agent/task-resolution.ts` sets the first, and `src/subagent/launch.ts` sets the second on a run with no task file. `LocalAgentRunOptions` in `src/agent/workspace-types.ts` gains `inlineTask`, which `createLocalAgentRun` in `src/agent/workspace-execution.ts` copies to the snapshot it creates.
   - `src/remote/frame/decode-agent.ts` decodes `workspaceTaskPath`, and the history comment in `src/remote/protocol.ts` records it.
   - `subagentTaskPrompt` in `src/subagent/primer.ts` takes the run's snapshot and adds the request, the reason, and the path line. `agentPrimer` in `src/agent/command-tools.ts` uses the same `taskSection`.
   - `SUBAGENT_PRIMER` in `src/subagent/primer.ts` says what the task value is, and `SUBAGENT_FLAG_USAGE` in `src/subagent/parse.ts` reads `--task <task>`. `help/subagent.md`, `help/agent.md`, and `help/commands.md` match.
   - The “Task prompt”, “Single-entry execution”, “Command primer”, and usage sections of `product/specs/subagent.md` and the resolution text of `product/specs/remote-server.md` describe the result.

   The prompt for an installed module ends like this:

   ```text
   The task path below is absolute, and your file commands accept only paths relative to your workspace, so ...

   Task (/opt/janissary/ai/tasks/review/task.md):
   <task text>
   ```

3. **Title module runs.** Build command: `$janissary/scripts/run.mjs check-diff`.
   - `taskDisplayName` is used at the places listed under Existing functionality 4. `openAgentMonitorTab` in `src/agent/monitor-tab.ts` takes the finished name, which `src/agent/launch.ts` reads from the run's view.
   - `product/specs/agent-command.md` defines the task name once. `product/specs/connections-tab.md`, `product/specs/connection.md`, `product/specs/acp-records.md`, and `product/specs/subagent.md` use the term, and so do `help/agent.md`, `help/connections.md`, and `help/subagent.md`. `product/specs/acp-records.md` also says that a saved record's name is judged from the text of the selector alone.
4. **Move the review into its module,** in one commit so no reference is ever broken. Build command: `$janissary/scripts/run.mjs check-diff`.
   - `ai/tasks/feature/review-pull-request.md` became `task.md`, and all nine files of `ai/tasks/analysis/` moved beside it.
   - The old paths were replaced in the moved files, in `build-a-feature.md`, `build-a-complex-feature.md`, `test-pull-request.md`, and `work-pull-request-issue.md` under `ai/tasks/feature/`, and in `ai/guidelines/harness-delegation.md` and `ai/guidelines/shared-memory.md`. Text that named the folder `ai/tasks/analysis/` names the module instead.
   - The relative links in the moved files were fixed, along with the two links to the review in `test-pull-request.md`. No other wording changed. Completed plans, research reports, and the changelog keep the old paths as a record of their time.
   - The “Shared instruction templates” section of `product/specs/agent-guidance.md` says that the review's shared rules sit in its module.
5. **Write the guideline** `ai/guidelines/task-modules.md`, add its row to the table in `AGENTS.md`, and point to its script rules from `ai/guidelines/running-scripts.md`. Two `ready` items in `product/backlog/documentation.md`, to be worked after the merge, record the user documentation page that still gives the review's old path and the three pages that still title every run with a file name. Build command: `$janissary/scripts/run.mjs check-diff`.

Steps 1 to 3 land before step 4, so the picker and the runs already understand a module when the review becomes one.

Until this change is on `master`, `master` holds the review only at its old path, while the branch's copy of the delegation guideline names the new one. A review of this pull request must therefore name `ai/tasks/feature/review-pull-request.md` in both its command and its `context`, or the reviewer finds no copy on `master` and stops. After the merge it is the other way round for a pull request opened earlier, whose branch still holds the review at its old path. It needs a rebase before a review started from its checkout finds the module's files.

## UI design

1. The task picker's list, drawn by the existing `TaskPicker` rows.
   - **Placement.** A module sorts by its directory name among its folder's tasks, above the sub-folders. The review keeps its place between `research-a-feature` and `screen-shot-feature`, and the `analysis` folder is gone.
   - **Appearance.** The row shows the directory name in full, with no chevron and no marker, the same as a single-file task.
   - **Interaction.** Return or a click inserts the command and closes the picker. Right does nothing and Left moves to the parent folder, as on any task row. There is no new key binding.
   - **States.** The empty, overflow, and shrinking-list behavior is unchanged. When a directory gains or loses its `task.md`, the next listing refresh turns it into a task row or back into a folder. An open folder stays open when the picker closes, as before.
2. Titles of agent and subagent runs in the monitor tab, connection rows, and saved records. Only the text changes, for a module's `task.md`.

## Tests

In `src/tasks.test.ts`:

- A directory with a `task.md`, a second task file, a script, and a sub-directory holding its own `task.md` gives exactly one row, with the directory's name, the path of its `task.md`, and the module mark. No other row has the mark (requirements 1 to 4).
- A module sorts by its directory name, before `scan.md`, which it would follow if it sorted by `task.md`, and above a folder whose name comes first in the alphabet (requirement 5).
- A `task.md` in the root is listed beside the other tasks and folders (requirement 6).
- A directory holding only `Task.md`, and one whose `task.md` is a symlink, each stay a folder (requirement 1).
- A module at `shared/task.md`, and one at `shared/review/task.md`, give no row, while an ordinary module beside them does (requirement 28).
- A project module hides the built-in module at the same path, even when the built-in one has more files, and the built-in folder keeps its other task (requirement 7).
- A project `review.md` and a built-in `review/task.md` are both listed (requirement 8).
- A folder that gains a `task.md` straight after it is read is listed with its original tasks only (requirement 13).
- An unreadable folder makes the strict search throw, and leaves only the other source in the picker's listing.
- `taskDisplayName` returns the directory name for a module path, absolute, relative, and starting with `$janissary/`, and the last segment for a root `task.md`, an ordinary task, a bare selector, and lookalike paths (requirements 14 and 15).

In `src/agent/task-resolution.test.ts`:

- A bare directory name resolves to the module's `task.md`, from the project first and then from the installation (requirement 9).
- A bare `task.md` and a bare name of another file in the module are unknown tasks (requirement 10).
- The path of a module's directory is an unknown task, while its bare name finds the module (requirement 29).
- Two modules with one name give the ambiguous-task error with both paths (requirement 11).
- A workspace reached through a symlink gives the relative path, and an installed task gives none (requirements 16 and 17).

In `web/src/pickers/task-picker-keys.test.ts` and `web/src/pickers/TaskPicker.test.tsx`:

- A marked row keeps its full name whatever its path is, a plain folder named `notes.md` keeps its full name, and a task file loses its `.md` (requirement 12).
- A module's row shows `notes.md` with no chevron (requirements 2 and 12).

In `src/acp-records/model.test.ts`, `src/agent/manager.test.ts`, `src/agent/run.test.ts`, and `src/commands/agent.test.ts`:

- Agent and subagent record titles, the live connection row, the default command, and the monitor tab all use the module's name (requirement 14).
- Resolving a run changes its name from the selector's to the resolved path's, both with and without a known path in the workspace (requirements 14 and 15).
- A `./docs/task.md` in a clone beneath another `ai/tasks` is titled `Agent: task.md` (requirement 15).

In `src/subagent/primer.test.ts`, `src/subagent/launch.test.ts`, `src/subagent/integration.test.ts`, `src/subagent/remote.integration.test.ts`, and `src/agent/command-tools.test.ts`:

- The exact prompt for a relative path, an absolute path, a relative path with a space or a no-break space, a workspace whose own location has a space, and an inline assignment, with whitespace in the task text and context kept (requirements 16 to 19 and 21).
- A module launched by its bare name is named by a path that opens its second file with `file read`. An installed module, and one in a directory named with a space, launch with the matching reason, and `file read` doesn't return their second file (requirements 16 to 18).
- A remote launch uses the relative path the host sent and gives no reason, or uses the absolute one with the absolute-path reason when it sent none (requirement 20).
- The snapshot a run is created with carries the inline mark only when no task file is named, on a local and a remote run (requirement 32).
- The primer says that a task goes by its file name and a module by its directory name (requirement 31).
- The ordinary agent prompt is unchanged and names the absolute path.

In `src/remote/protocol.test.ts` and `src/remote/serve-agent-resolution.test.ts`:

- The relative path survives the wire, a value of the wrong type is refused, and the host works it out against a clone reached through a symlink (requirement 20).

In `src/subagent/parse.test.ts`, `src/subagent/integration.test.ts`, and `src/commands.test.ts`:

- The usage line, the help page, and the commands table read `--task <task>` (requirement 30).

In `src/agent/types.test-d.ts`:

- A snapshot with both the inline mark and a path in the workspace is a type error, while one with either alone compiles (requirement 32).

No test covers the files under `ai/`, as the testing practices require. The help pages' note on naming a task is checked by reading.

## Out of scope

- Turning any other task into a module.
- A marker on module rows, and a mention of modules in `help/tasks.md`. The user declined both.
- Telling apart a task file and a module of the same name in one folder. The two read the same in the picker.
- Matching a single-file task in one source with a module in the other.
- Resolving a module from the path of its directory.
- A forwarding file at the review's old path. The user declined it.
- Changing how the review chooses between `master` and the installation, file by file.
- Opening, copying, or bundling installed files for a subagent, refusing an installed task at launch, and any change to the file policy.
- Quoting or escaping in the file commands.
- Retitling records saved before this change.
- Correcting a saved record's title once its run resolves. Requirement 15 names the one case where the title can be the folder's.
- A project whose `ai/tasks` is a symlink to a folder with another name. The resolved path has no `ai/tasks/` in it, so the monitor tab and the connection row still read `Agent: task.md` there.
- User and developer documentation, including the page that still gives the review's old path and the pages that still title every run with a file name. `ai/tasks/update-documentation.md` owns it.
- Any change to the agent lint, the script runner, the sandbox, or an agent permission file.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error. A missing task reference or broken link means a path was missed in the move.
2. Search `ai/`, `AGENTS.md`, `src/`, and `product/specs/` for `tasks/analysis` and `review-pull-request.md`. Any hit is a missed reference.
3. Start a scratch instance on this repository, open the task picker, and expand `feature`. `review-pull-request` must appear once, as a task with no chevron, and there must be no `analysis` folder. Picking it must insert `execute ./ai/tasks/feature/review-pull-request/task.md`.
4. In a shell tab, run `agent using model none execute task.md` in a project whose only `task.md` is inside a module named `demo`. It must report `Agent: unknown task "task.md".` Then run `agent using model none execute demo`. It must report `Agent: unknown model "none".`, which means the task was found, because the model is checked only after the task resolves.
5. In a project with a `research` role and a pushed module `ai/tasks/demo/`, run `subagent --role research --task demo` and open the run's record. It must be titled `Subagent: demo`, and its prompt must show the request to report unopened files directly before `Task (ai/tasks/demo/task.md):`.
6. Read `task.md` and one dimension file in the new module. Every path they tell a reader to open must exist, and every instruction to read from `master` must name the module's new path.
7. After the change is on `master`, run `execute ./ai/tasks/feature/review-pull-request/security.md` on a branch with a commit. It must print a result that starts with `Dimension: security` and change no file.
8. Search `src/`, `help/`, and `product/specs/` for `<file.md>`. Any hit is usage text that was missed.

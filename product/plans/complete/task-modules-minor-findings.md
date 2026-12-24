# Fix the fourteen minor findings in the task module change

**Complexity: 5/10** — 15 small requirements across 5 production files, with ~8 added lines of code (p=5.55)

## Goal

Clear the last backlog entry of pull request #2717. The entry lists fourteen small faults in the task module change: five wrong or missing statements in the pull request description, a stale spec sentence, an unexplained refusal, an outdated usage line, two undocumented rules, a missing flag, repeated and loose tests, and a gap in the authoring guideline. None of them breaks a run. Each one can mislead a reader or a later change.

## Requirements

Numbers match the findings in the backlog entry.

1. The description says the prompt gives the whitespace reason only when the task file's own path contains whitespace. From the entry: “the description is what is wrong”.
2. The description says an older pull request needs a rebase before a review started from its checkout finds the module's files. From the entry: “the limit the description dropped”.
3. The description says that a remote host's reply gains the optional workspace path, and what the prompt does when a host doesn't send it. From the entry: “The description never mentions that the `agent-resolve-result` reply gains the optional `workspaceTaskPath`”.
4. The picker example and step 6 of How to verify cite code or tests that prove the whole claim. From the entry: “cite tests that prove only half of them”.
5. Step 3 of How to verify cites the line that defines `pickTask`. From the entry: “the blank line directly above the function”.
6. The “Single-entry execution” section of the subagent spec describes the recorded input of a run with a task file, the request, the reason, and the path line included. From the entry: “the spec sentence is what is stale”.
7. An explicit path to a module's directory stays an unknown task. The agent command spec says so, and a test pins it. From the entry: “no test passes an explicit path to a module's directory”.
8. The subagent usage line, its help pages, and its spec ask for `<task>` instead of `<file.md>`. From the entry: “`subagent --role research --task review` now runs `review/task.md`”.
9. The canonical plan's out-of-scope list says that a task file and a module of the same name in one folder read the same in the picker. The picker doesn't change.
10. The snapshot an inline run is created with carries `inlineTask`, on a local run and on a remote one. A run with a task file never carries it. From the entry: “neither the remote one in the same file nor the local placeholder”.
11. A comment on `taskDisplayName` says that it judges the path alone, why, and where it can differ from the listing. From the entry: “`taskDisplayName` has no comment”.
12. The three integration tests that launch a real module share one setup helper and keep every assertion they have. From the entry: “copy one setup block”.
13. The guideline says that a module that works on a branch it doesn't trust runs only the installation's copy of a script. From the entry: “The section makes no exception for a module that works on an untrusted branch”.
14. The installed-module integration test fails if the prompt gives the whitespace reason in place of the absolute-path one. From the entry: “it checks only the phrase” both reasons share.
15. A `ready` item in `product/backlog/documentation.md` records the user pages this pull request makes stale.

## Design decisions

- **The refusal of a directory path stays.** An explicit path names the task file itself. The spec states the rule and the resolver is unchanged.
- **`inlineTask` reaches the local placeholder as a launch option,** because `startLocalAgentRun` builds that snapshot and receives only a title. `launchSubagent` works the mark out once and gives it to both the local options and the remote snapshot.
- **The JSON form's `"task":"<file.md>"` changes along with the flag form,** in the spec and the help page. It stands for the same value in the same sentence. The JSON usage line has no task field, so it stays.
- **The comment sits inside `taskDisplayName`,** so the line the description cites for the function stays right.
- **The shared test helper always points the resolver at a scratch installation,** so a test for a module in the clone can't depend on what the real installation holds.
- **No user or developer documentation changes here.** `ai/tasks/update-documentation.md` owns it and works from recorded items.

## Preserved behavior

1. A module launched by its bare name must still open its second file through a clone reached by a symlink, and must never be named by a path the subagent can't open. Pinned by “names a module launched by its bare name by a path that opens its second file” in `src/subagent/integration.test.ts`.
2. An inline run must never resolve a task or lose its title `Subagent: inline`. Pinned by “uses the context as the task text with no task file and no resolution” in `src/subagent/launch.test.ts`.
3. A malformed flag form must still answer with the usage line and start nothing. Pinned by “returns the exact flag usage for a malformed person form and starts nothing” in `src/subagent/integration.test.ts`.
4. A bare name must never find a file inside a module. Pinned by “does not find %s inside a module by its bare name” in `src/agent/task-resolution.test.ts`.

## Assumptions

1. The prompt gives the whitespace reason from the task file's own path: `src/subagent/primer.ts:30` `/\s/.test(task.workspaceTaskPath)`.
2. Any request with a slash takes the explicit path, which accepts only a regular file: `src/agent/task-resolution.ts:84` `request.includes('/')`, and `src/agent/task-resolution.ts:36` `if (!statSync(realTarget).isFile())`.
3. The picker inserts a row's path unchanged: `web/src/pickers/useTaskPicker.ts:46` `const pickTask = useCallback(`.
4. An explicit model isn't checked when the run is created, only when it executes: `src/agent/manager.ts:43` `options.model ?? selectedModel(`, and `src/agent/execute.ts:63` `selectedModel(model, managers.models.modelsFor('opencode'))`.
5. The review reads its files from `master`, so an older branch needs no rebase when the review starts from an updated `master`: `ai/tasks/feature/review-pull-request/task.md` `git show 'origin/master:<path>'`.
6. No page under `documentation/` shows the `--task` usage line. The command reference pages are generated from `help/`.

## Existing functionality

1. `src/agent/types.ts:21` `inlineTask?: true;` is the mark that the created snapshots lack.
2. `src/agent/workspace-types.ts:10` `export type LocalAgentRunOptions` carries a subagent's other launch facts to the local placeholder.
3. `src/subagent/launch.test.ts` has `fakeRemote` and `onlyRun`, which reach the snapshot of a run before provisioning starts.

## Implementation steps

1. **Mark the created snapshots.** `LocalAgentRunOptions` gains an optional `inlineTask`. `createLocalAgentRun` in `src/agent/workspace-execution.ts` copies it to the placeholder, and `launchSubagent` in `src/subagent/launch.ts` sets it for a launch without a task, on both the local options and the remote snapshot. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Change the placeholder.** Replace `<file.md>` with `<task>` in `SUBAGENT_FLAG_USAGE`, `help/subagent.md`, `help/commands.md`, `product/specs/subagent.md`, and the tests that pin the text. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Comment `taskDisplayName`** in `src/tasks.ts`, and correct the one line number in the canonical plan that the comment moves. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **Work on the tests** as listed below. Build command: `$janissary/scripts/run.mjs check-diff`.
5. **Correct the documents.** Update the “Single-entry execution” section of `product/specs/subagent.md`, the “Task resolution” section of `product/specs/agent-command.md`, the “Running a module's script” section of `ai/guidelines/task-modules.md`, and the out-of-scope list of `product/plans/complete/task-modules.md`. Record the documentation item. Build command: `$janissary/scripts/run.mjs check-diff`.
6. **Correct the description after the push.** Read the live body, replace only the sentences and citations requirements 1 to 5 name, and apply it with `gh pr edit --body-file`.

## Tests

- `src/subagent/launch.test.ts`: the snapshot a run is created with, read before provisioning, carries `inlineTask` for an inline launch and lacks it for a launch with a task file, each on a local and a remote run (requirement 10).
- `src/agent/task-resolution.test.ts`: the path of a module's directory is an unknown task, while its bare name finds the module (requirement 7).
- `src/subagent/integration.test.ts`: the three module tests share one helper, and the installed one checks the absolute-path reason itself (requirements 12 and 14).
- `src/subagent/parse.test.ts`, `src/subagent/integration.test.ts`, and `src/commands.test.ts`: the usage text reads `<task>` (requirement 8).

The description, the specs, the plans, the comment, and the guideline are checked by reading.

## Out of scope

- Resolving a module from the path of its directory.
- A marker on module rows, or any other change to the picker.
- Any change to the file policy, a path check, the script runner, the sandbox, or an agent permission file.
- A mention of modules in `help/tasks.md`.
- Any edit under `documentation/`.
- The rest of the pull request description, its title, and its screenshots.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error or a new warning.
2. Search the repository for `<file.md>` outside `product/plans/`. A hit in `src/`, `help/`, or `product/specs/` means the usage text was missed somewhere.
3. Compare the live description with a copy taken before the edit. Only the lines for requirements 1 to 5 may differ, and the line cited for `pickTask` must be the one that defines it.

# Title a task module's runs with its directory name

**Complexity: 4/10** — 2 requirements, 16 test scenarios, ~21 added lines across 5 edited files (p=4.857)

## Goal

A task module's entry file is always called `task.md`, so a run titled with its file name says nothing about which task is running. This subplan titles a module's runs with the module's directory name everywhere a run is named, and leaves every other title as it is.

This is subplan 2 of 4 of `product/plans/complete/task-modules.md`. It depends on `task-modules-1-list-modules.md`, which makes `agent execute <module>` find a module by its directory name.

## Requirements

1. A run of a module's `task.md` is titled with the module's directory name, as in `Agent: review-pull-request`, in the monitor tab, connection rows, and saved records (user answer: "The module's directory name").
2. A run of any other task file keeps its file name as its title (user answer: "Ordinary tasks keep their file name").

## Design decisions

- **One pure helper, `taskDisplayName` in `src/tasks.ts`, names a task from its path.** It returns the parent directory's name when the last path segment is exactly `task.md` and at least one folder sits between the path's last `ai/tasks/` and that file. Otherwise it returns the last path segment, as `path.posix.basename` gives it. It compares whole segments, so `ai/tasks/feature/mytask.md` and `/work/openai/tasks/demo/task.md` keep their file names. It normalizes the path before looking for the folder, so `ai/tasks/./task.md` is still `task.md`. `/project/task.md`, `ai/tasks/task.md`, and a bare selector also keep their current titles.
- **The helper works on the path alone,** because a run's title is captured before its workspace exists. It never reads the filesystem. A `task.md` nested deeper in a module and run by explicit path is titled by its own folder.
- **The default command text uses the same helper.** A run without a captured command shows `agent execute review-pull-request`, which `task-modules-1-list-modules.md` makes valid.
- **Subagent titles come from the same function as agent titles,** `recordTitle` in `src/acp-records/model.ts`, so they follow the same rule.
- **Each title keeps the path it uses today.** A record's title comes from the task selector captured at launch and never changes. The connection row and the monitor tab of an ordinary agent run use the resolved path once there is one. A bare `demo` therefore reads `demo` before and after it resolves to `ai/tasks/demo/task.md`.

## Preserved behavior

None found

## Assumptions

1. An ordinary agent run's connection row takes its text from the run's view: `src/connection/manager.ts:41` `run.view().task`.
2. A subagent run's connection row takes its text from its record's title: `src/connection/manager.ts:41` `record.title`.
3. `src/tasks.ts` can be imported from `src/acp-records/` and `src/agent/` without a cycle, because its only runtime import from this repository is `src/tasks.ts:3` `import { janissaryRoot }`.
4. Its other import from this repository is erased when compiled: `src/tasks.ts:4` `import type { TaskRow }`.
5. The monitor tab's body shows the name from the same run view as the connection row, so it needs no client change: `web/src/plugins/agent-monitor/view.tsx:26` `run.task`.

## Existing functionality

1. The only places in `src/` and `web/src/` that shorten a task path to its file name, which the helper replaces: `src/acp-records/model.ts:11` `path.basename(source.taskPath)`, `src/agent/monitor-tab.ts:13` `const taskName`, `src/agent/manager.ts:53` `agent execute`, `src/agent/run.ts:71` `agent execute`, and `src/agent/run.ts:100` `task: this.snapshot.taskPath`.

## Implementation steps

1. **Title module runs.** Add `taskDisplayName` to `src/tasks.ts` and use it at the five places listed under Existing functionality 1. That leaves the `node:path` import in `src/acp-records/model.ts` unused, so remove it. `src/agent/run.ts` is close to the 200-line limit, but it gains only an import, so nothing needs extracting. Build command: `$janissary/scripts/run.mjs check-diff`.

   Update the title wording in the specs in the same commit. Define the task name once in `product/specs/agent-command.md`, where it says what a run's creation captures: a module's directory name for its `task.md`, and the file name for any other task. Then replace `<task filename>` with `<task name>` in every `Agent: <task filename>` and `Subagent: <task filename>` in that file, `product/specs/connections-tab.md`, `product/specs/acp-records.md`, `product/specs/subagent.md`, and `product/specs/connection.md`, whose caller's window shows the same row. Leave "A bare task filename" in the “Task resolution” section of `product/specs/agent-command.md` alone, because it describes finding a task and belongs to `task-modules-1-list-modules.md`.

## UI design

1. Titles of agent and subagent runs in connection rows and saved records, and the title and task name in an agent run's monitor tab. Only the text changes, and only for a module's `task.md`. Layout, focus, key bindings, and every state stay as they are.

## Tests

In `src/tasks.test.ts`:

- `taskDisplayName` returns the directory name for a module path, absolute, relative, and starting with `$janissary/` (requirement 1).
- It returns the file's own folder for a `task.md` nested deeper in a module (requirement 1).
- With two `ai/tasks/` in the path, the last one decides: `/a/ai/tasks/b/ai/tasks/task.md` gives `task.md` (requirement 2).
- It returns the last segment for `ai/tasks/task.md`, `ai/tasks/./task.md`, `/project/task.md`, an ordinary task in a folder, and a bare selector (requirement 2).
- It returns the last segment for the lookalikes `ai/tasks/feature/mytask.md` and `/work/openai/tasks/demo/task.md` (requirement 2).

In `src/acp-records/model.test.ts`:

- The record title of an agent run and of a subagent run uses the module's name, as `Agent: demo` and `Subagent: demo` (requirement 1).

In `src/commands/agent.test.ts`, beside "opens a run-bound monitor for headed local runs and detaches it when closed", with the module's `task.md` written into the clone fixture:

- A monitor tab opened for a module is titled with the module's name (requirement 1).

In `src/agent/manager.test.ts`, which reads rows from the real connection manager. The runs in `src/connection/manager.test.ts` are stubs that would pass without the change:

- The caller's connection row for a live module run reads `Agent: demo` (requirement 1).
- A module run created without a command shows `agent execute demo` in its view (requirement 1).

In `src/agent/run.test.ts`:

- An `AgentRun` constructed without metadata for a module shows `agent execute demo` in its view (requirement 1).

Existing tests that expect `Agent: task.md` or `Subagent: task.md` use paths outside a module, such as `/task.md`, `/tasks/task.md`, and `ai/tasks/task.md`. They must pass unedited (requirement 2). If one fails, the helper is wrong.

## Out of scope

- Retitling records saved before this change.
- Any change to how a task is found or listed.
- Turning any task into a module.
- The help pages, which describe these titles as `<task filename>`.
- A project whose `ai/tasks` is a symlink to a folder with another name. The resolved path has no `ai/tasks/` in it, so the monitor tab and the connection row still read `Agent: task.md` there.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project that is a git repository with an enabled OpenCode model, create `ai/tasks/demo/task.md` and `ai/tasks/plain.md`, each asking for a 1,000-word story so the run stays live long enough to look at. Commit both, because a run clones the project and doesn't see uncommitted files. Start a scratch instance on it.
   - Run `agent in a tab execute ai/tasks/demo/task.md`. The monitor tab and, while the run is live, the row in the caller's connections window must read `Agent: demo`. Then run `connections` and hover over the run's row. Its Name is `agent:<tab name>`, and its tooltip must contain `Agent: demo`.
   - Run `agent in a tab execute demo`. The same three places must read `Agent: demo`.
   - Run `agent in a tab execute plain.md`. The same three places must still read `Agent: plain.md`.

   `Agent: task.md` anywhere is a failure.

# Title a run from its task's path in the workspace

**Complexity: 2/10** — ~4 added lines, 3 files, 4 requirements, 4 scenarios (p=4.25)

## Goal

"An ordinary `task.md` outside the task folder is titled with an unrelated directory name when the project itself sits beneath some other `ai/tasks` directory." Once a run resolves its task, its title is worked out from an absolute path, so an `ai/tasks` directory above the workspace is mistaken for the workspace's own. This fix reads the name from the task's path in the workspace when that path is known, so the live titles agree with the saved record.

## Requirements

1. A resolved run of a `task.md` outside the workspace's task folder is named `task.md` in the run's view, and so in the live connection row, even when the workspace is beneath another `ai/tasks` directory ("the monitor tab and the live connection row show the wrong name").
2. The monitor tab of that run is titled `Agent: task.md` ("Before this change all of them read `task.md`").
3. A module in such a workspace is still named after its directory, before and after it resolves.
4. A resolved run with no known path in the workspace is still named from its absolute path. This covers an installed task and a remote host that sends no such path.

## Design decisions

- **The run's view picks the path.** It passes `workspaceTaskPath` to `taskDisplayName` when the snapshot has one, and `taskPath` otherwise. A resolved snapshot already carries the field. See [Assumptions](#assumptions) 1 and 2.
- **The monitor tab takes the name from the run's view.** `openAgentMonitorTab` receives the task name in place of a path, so the choice of path is made once and the tab and the connection row can't disagree.
- **`taskDisplayName` does not change.** It stays a pure function of a path.
- **The default command text does not change.** It is built when the run is created, from the selector the caller typed, before any path is resolved. See [Assumptions](#assumptions) 3.

## Preserved behavior

1. A module named by path keeps its directory name in the monitor tab, and must never be titled `task.md`. Pinned by "titles the monitor of a task module with its directory name" in `src/commands/agent.test.ts`.
2. An ordinary task directly in `ai/tasks/` keeps its file name in the monitor tab, and must never take a directory's name. Pinned by "opens a run-bound monitor for headed local runs and detaches it when closed" in `src/commands/agent.test.ts`.
3. The saved record keeps the selector the caller typed, and must never be rewritten by resolution. Pinned by "copies caller name and original task selector before later renames and snapshot resolution" in `src/agent/manager.test.ts`.

## Assumptions

1. A resolved snapshot carries the relative path when the task is in the workspace: `src/agent/task-resolution.ts:113` `...(workspaceTaskPath !== undefined && { workspaceTaskPath }),`.
2. The workspace directory is always the root of a tracked workspace, never a folder inside one, so the relative path keeps its `ai/tasks/` part: `src/workspace/manager.ts:170` `if (!this.refs.has(dir)) throw new Error(`.
3. A run starts with the typed selector as its task path: `src/agent/workspace-execution.ts:46` `const placeholder: AgentSnapshot = { taskPath: task,`.
4. The live connection row reads the run's view: `src/connection/manager.ts:41` `run.view().task`.

## Existing functionality

1. The name of a task path: `src/tasks.ts:84` `export function taskDisplayName(taskPath: string): string`.
2. The same preference for the relative path in the subagent prompt: `src/subagent/primer.ts:43` `task.workspaceTaskPath ?? task.taskPath`.

## Implementation steps

1. **Name the run from its path in the workspace.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - In `src/agent/run.ts`, have `view()` name the task from the snapshot's `workspaceTaskPath`, falling back to `taskPath`.
   - In `src/agent/monitor-tab.ts`, have `openAgentMonitorTab` take the task name and use it in the title.
   - In `src/agent/launch.ts`, pass the name from the run's view.

`agent in a tab execute ./docs/task.md` in a project at `/home/me/ai/tasks/proj` then opens a tab titled `Agent: task.md` where it read `Agent: docs`.

No spec changes. `product/specs/agent-command.md` already says the task name is "the module's directory name for a task module's `task.md`" and "the file name for any other task", which is what the fix restores.

## Tests

- `src/agent/run.test.ts`: in a workspace beneath another `ai/tasks`, a `docs/task.md` and a module keep their names in the view before and after they resolve (requirements 1 and 3). A resolved module with no path in the workspace is named from its absolute path (requirement 4).
- `src/commands/agent.test.ts`: launching `./docs/task.md` in a clone beneath another `ai/tasks` opens a monitor tab titled `Agent: task.md` (requirement 2).

## Out of scope

- A project whose `ai/tasks` is a symlink to a folder with another name.
- The other recorded entry, about a repeated test case for `taskDisplayName`.
- Help pages, which don't describe run titles.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project at a path such as `<scratch>/ai/tasks/proj` with a committed `docs/task.md`, run `agent in a tab execute ./docs/task.md`. The monitor tab and the caller's connection row must read `Agent: task.md`. `Agent: docs` in either is a failure.

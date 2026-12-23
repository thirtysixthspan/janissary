# Test that resolving a run's task updates its name

**Complexity: 1/10** — 3 requirements, 3 test scenarios, no production files edited (p=3.07)

## Goal

"The agent run task name tests can't tell whether resolving a run's task updates its name, because every case expects the name the run already had when it was created." A run is created with the selector the caller typed and learns its real path later, so its name can change. Give the resolved cases a selector whose name differs from the resolved name, so that a run that never updates its name fails.

## Requirements

1. A run resolved to a task with a known path in the workspace changes from the selector's name to the name of that path ("The missing input is a run created with a selector that gives one name and then resolved to a path that gives another, once with `workspaceTaskPath`").
2. A run resolved to a task with no known path in the workspace changes from the selector's name to the name of its absolute path ("and once without").
3. Every case whose title says the run is resolved calls `setSnapshot` ("never calls `setSnapshot`").

## Design decisions

- **Change the inputs of the existing cases and add none.** The three cases already cover the right paths. Only their starting selectors hide the change.
- **Start each run from a symlinked selector.** A symlink is how one path gives a name that differs from the resolved one. See [Assumptions](#assumptions) 1 and 2.
- **Start the `docs/task.md` row from a module path and the module row from an ordinary file.** The unresolved run is then still named once as a module and once as an ordinary task, as it is today.
- **Start the case with no path in the workspace from an installed task.** An installed task is outside the workspace, so its resolved snapshot has no `workspaceTaskPath`.
- **Keep the titles.** They already state what each changed case checks.
- **Leave the source alone.** The behavior is correct, and the finding is about the tests.

## Preserved behavior

1. A resolved run of `docs/task.md` in a workspace beneath another `ai/tasks` is named `task.md`, and must never take the name `docs` from its absolute path. Pinned by "names a task.md outside the task folder of a workspace beneath another ai/tasks from its path in the workspace once resolved" in `src/agent/run.test.ts`.
2. The default command names a module by its directory, and must never read `agent execute task.md` for one. Pinned by "names a task module by its directory when constructed without metadata" in `src/agent/run.test.ts`.

## Assumptions

1. Resolving a selector follows symlinks, so the resolved path can end in another name: `src/agent/task-resolution.ts:35` `realTarget = realpathSync(target);`.
2. A run starts with the typed selector as its task path: `src/agent/workspace-execution.ts:46` `const placeholder: AgentSnapshot = { taskPath: task,`.
3. A resolved snapshot has `workspaceTaskPath` only when the task is in the workspace: `src/agent/task-resolution.ts:113` `...(workspaceTaskPath !== undefined && { workspaceTaskPath }),`.
4. The view names the run from its current snapshot: `src/agent/run.ts:101` `task: taskDisplayName(this.snapshot.workspaceTaskPath ?? this.snapshot.taskPath),`.

## Existing functionality

1. The table test and the case beside it, whose structure is reused: `src/agent/run.test.ts:31` `describe('agent run task name', () => {`.

## Implementation steps

1. **Change the starting selectors.** Everything is in `src/agent/run.test.ts` and lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - Give each row of the table a selector and the name it gives. The `docs/task.md` row starts from `ai/tasks/notes/task.md`, named `notes`. The module row starts from `./next.md`, named `next.md`.
   - Create each run from its selector and expect the selector's name. Then set the resolved snapshot and expect the resolved name.
   - In the case with no path in the workspace, create the run from `$janissary/ai/tasks/next.md` and expect `next.md`. Then set a snapshot with the absolute path alone and expect `demo`.

No spec changes. `product/specs/agent-command.md` already says a run's title "follows the task path once the run resolves it".

## Tests

- `src/agent/run.test.ts`: `notes` becomes `task.md`, and `next.md` becomes `demo`, from the path in the workspace (requirements 1 and 3).
- `src/agent/run.test.ts`: `next.md` becomes `demo` from the absolute path (requirements 2 and 3).

To prove the cases, make each of these temporary mistakes in `src/agent/run.ts` alone, confirm a failure, and restore the source exactly:

- Compute the name once in the constructor. All three cases must fail.
- Ignore `workspaceTaskPath`. The `docs/task.md` row must fail with `docs`.
- Keep the old name when a resolved snapshot has no `workspaceTaskPath`. The case with no path in the workspace must fail with `next.md`.

## Out of scope

- Any change to `src/agent/run.ts` or `taskDisplayName`.
- The monitor title tests in `src/commands/agent.test.ts` and the saved record tests, which check other promises.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. Run `npx vitest run --project server src/agent/run.test.ts` with each temporary mistake from the Tests section in place. A run in which every test passes means the gap is still open.
3. Restore `src/agent/run.ts` and run the same command. Every test must pass, and `git diff -- src/agent/run.ts` must print nothing.

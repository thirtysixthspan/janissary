# Share the headed run steps and the workspace stubs in the agent command tests

**Complexity: 1/10** — no production lines or files, 2 requirements, 3 scenarios (p=2.86)

## Goal

"The new monitor title test for a clone beneath another `ai/tasks` copies the headed-run sequence and the default workspace lease stub instead of sharing them." This change gives each of those one home in `src/commands/agent.test.ts`, so a change to how a headed run settles or to the lease contract is made once. Only test code changes.

## Requirements

1. The steps that start a gated headed run, find its monitor, and complete the run are written once and used by both monitor title tests ("repeats the headed-run steps of the test directly above it").
2. The workspace stubs that hand out a clone directory and lend only that directory, with the `Cannot borrow untracked workspace` refusal, are written once and used by the `beforeEach` and the nested clone test ("also repeats the `acquireAgentLease` stub from the file's `beforeEach`").

## Design decisions

- **One helper opens a headed run and returns its live monitor and a way to finish it.** Each test then keeps its own title check while the run is live, as it does now. Finishing completes the run and checks that it settled as completed.
- **One helper points the workspace stubs at a clone directory.** It sets both `create` and `acquireAgentLease`, because the two must name the same directory. See [Assumptions](#assumptions) 1.
- **"opens a run-bound monitor for headed local runs and detaches it when closed" uses the headed run helper too.** Its gate, wait, lookup and completion steps are identical, and its own checks fall between opening and finishing or after finishing, so every check stays.
- **Other tests keep their own stubs.** They settle runs differently or lend other directories.

## Preserved behavior

1. A task module's monitor is titled with its directory name, and must never be titled `task.md`. Pinned by "titles the monitor of a task module with its directory name" in `src/commands/agent.test.ts`.
2. A `task.md` outside the task folder keeps its file name when the clone is beneath another `ai/tasks`, and must never take a directory's name. Pinned by "titles the monitor of a task.md outside the task folder by its file name when the clone is beneath another ai/tasks" in `src/commands/agent.test.ts`.
3. Closing a monitor leaves its run live, and must never end the run or reopen the tab on completion. Pinned by "opens a run-bound monitor for headed local runs and detaches it when closed" in `src/commands/agent.test.ts`.

## Assumptions

1. Before this change, the `beforeEach` stubs lend only the directory that `create` returns: `src/commands/agent.test.ts:51` `if (dir === cloneWorkspace) return workspaceRelease;`.
2. The run's view chooses the path that names the task: `src/agent/run.ts:101` `taskDisplayName(this.snapshot.workspaceTaskPath ?? this.snapshot.taskPath)`.

## Existing functionality

1. The file's local helpers, which the new ones sit beside: `src/commands/agent.test.ts:86` `async function run(`.

## Implementation steps

1. **Add the two helpers and use them.** Everything lands in one commit in `src/commands/agent.test.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
   - Add `stubClone`, which takes a directory. Call it from the `beforeEach` with the default clone and from the nested clone test with its own directory.
   - Add `openHeadedRun`, which takes a command line and returns the monitor tab and a `finish` function. Use it in the two title tests and the run-bound monitor test.

No spec changes, because no behavior changes.

## Tests

No new cases. The three tests named in [Preserved behavior](#preserved-behavior) are rebuilt on the helpers and keep every check. Two temporary source changes, both reverted, show that the title tests still reject a wrong implementation:

- With the run's view ignoring `workspaceTaskPath`, the nested clone title test must fail.
- With `taskDisplayName` always returning the last path segment, the module title test must fail.

## Out of scope

- The other recorded entry, about the agent run task name tests.
- The gates and lease stubs of the file's other tests.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. Search `src/commands/agent.test.ts` for `Cannot borrow untracked workspace`. It must appear once. A second hit means a copy of the stub is left.

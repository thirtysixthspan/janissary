# Tell a subagent the path of its task file

**Complexity: 3/10** — 4 requirements, 5 test scenarios, ~12 added lines across 3 edited files (p=4.54)

## Goal

"A subagent launched with a task module's name receives only the text of the module's entry file and is never told which directory the module's other files are in." A module's entry file can name its parts relative to itself, so a subagent that never learns the path has to search for them, skip them, or read a same-named file from another folder. The ordinary `agent` command already names the resolved path ahead of the task text. This fix gives the subagent's prompt the same line.

## Requirements

1. A subagent launched with a task file receives the task's resolved path directly ahead of the task text ("is never told which directory the module's other files are in").
2. A subagent launched with a module's bare name receives the path of that module's `task.md`, in the copy that was resolved ("or whether the project's copy or the installed one was chosen").
3. A remote subagent receives the path the remote host resolved ("for both local and remote runs").
4. A subagent launched with no task file receives no path and no placeholder for one ("An inline subagent with no task file must not gain a made-up path").

## Design decisions

- **The prompt uses the wording the ordinary agent prompt uses,** `Task (<path>):` on the line above the text, so both kinds of run read alike. See [Existing functionality](#existing-functionality) 1.
- **`subagentTaskPrompt` takes the run's snapshot instead of the bare text.** The snapshot already carries the path and the text together, on local and remote runs alike, so nothing new is passed between the launch and the attempt. See [Assumptions](#assumptions) 1.
- **An inline run is recognized by the placeholder path its launch already sets.** The constant moves from `src/subagent/launch.ts` to `src/subagent/primer.ts`, because `launch.ts` reaches `primer.ts` through the attempt and the reverse import would be a cycle. A resolved task can't be mistaken for it, because resolved paths are absolute. See [Assumptions](#assumptions) 2 and 3.

## Preserved behavior

1. The task text and the context reach the subagent verbatim and in that order, and must never be trimmed or swapped. Pinned by "orders the lead-in, task text and context verbatim" in `src/subagent/primer.test.ts`.
2. The record stores the same prompt the provider receives, with the primer kept apart, and must never lose or repeat either one. Pinned by "records the full provider preamble once and keeps the raw prompt unchanged" in `src/subagent/attempt.test.ts`.
3. A run with no task file resolves nothing and is titled `Subagent: inline`, and must never look up a task. Pinned by "uses the context as the task text with no task file and no resolution" in `src/subagent/launch.test.ts`.

## Assumptions

1. The attempt reads the resolved snapshot from the run: `src/subagent/attempt.ts:160` `subagentTaskPrompt(run.snapshot.taskText, context)`, after `src/subagent/launch.ts:77` `run.setSnapshot(snapshot)`.
2. An inline run's snapshot carries a placeholder and not a path: `src/subagent/launch.ts:22` `const SUBAGENT_INLINE_TASK_PATH = 'inline'`.
3. A resolved task path is always absolute, because it comes from `src/agent/task-resolution.ts:35` `realTarget = realpathSync(target)`.

## Existing functionality

1. The ordinary agent prompt's path line: `src/agent/command-tools.ts:18` `Task (${snapshot.taskPath}):`.
2. The subagent prompt to extend: `src/subagent/primer.ts:22` `export function subagentTaskPrompt(`.

## Implementation steps

1. **Name the path in the prompt.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - In `src/subagent/primer.ts`, export the inline placeholder constant and change `subagentTaskPrompt` to take the snapshot's path and text with the optional context. It puts the path line directly above the text, unless the path is the placeholder.
   - In `src/subagent/attempt.ts`, pass the run's snapshot. In `src/subagent/launch.ts`, import the constant.
   - Update the “Task prompt” section of `product/specs/subagent.md` to say that the resolved path comes directly before the text, what it is on a remote run, and that a run with no task file gets none.

## Tests

In `src/subagent/primer.test.ts`:

- A task with a path gives the exact prompt, with the path line between the lead-in and the text (requirement 1).
- An inline assignment gives the exact prompt with no path line (requirement 4).

In `src/subagent/integration.test.ts`:

- A launch by a module's bare name, with the real task lookup over a fixture project, sends the absolute path of the module's `task.md` directly above its text (requirements 1 and 2).
- A launch with only a context sends a prompt that ends with the lead-in and the context, with no path line (requirement 4).

In `src/subagent/remote.integration.test.ts`:

- A remote launch sends the path the remote host answered with (requirement 3).

## Out of scope

- How runs are titled or labelled, which `task-modules-2-title-module-runs.md` changes.
- The ordinary agent prompt, which already names the path.
- Moving the review files and writing the module guideline, which subplans 3 and 4 of the task modules plan own.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project with a `research` role and a committed, pushed `ai/tasks/demo/task.md`, run `subagent --role research --task demo` and open the run's record. The prompt must hold `Task (<clone>/ai/tasks/demo/task.md):` directly above the task's text. Then run `subagent --role research --context "Say hello"`. Its prompt must hold no `Task (` line. A missing path in the first, or `Task (inline):` in the second, is a failure.

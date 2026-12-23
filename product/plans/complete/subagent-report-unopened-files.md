# Ask every subagent with a task file to report instruction files it cannot open

**Complexity: 2/10** — 3 requirements, 3 test scenarios, ~7 added lines in 1 edited file (p=3.81)

## Goal

"The subagent prompt asks for unopened instruction files to be reported only when the task path is absolute, so a subagent running a project task that cannot open a file the task requires is never told to say so." Paths with whitespace have since gained the request too, but a workspace path without whitespace still gets none. Such a task can still depend on a file the subagent can't open, for example one that sends its reader to an installed file, or a module part that is missing from the clone. The run then settles as `completed` and the caller has no sign that part of the task was skipped. This fix sends the request with every task file. What the subagent can open stays the same.

## Requirements

1. When the prompt names a task by a workspace-relative path without whitespace, it asks the subagent to name each instruction file it couldn't open in its final result, and not to report the work as complete without saying so ("is never told to say so").
2. The request uses the words the other two cases already use ("name that file in your final result, and do not report the work as complete without saying so").
3. That prompt gives no reason why files may not open, because none is known at launch. Whitespace that is only in the workspace's own location doesn't add one.

## Design decisions

- **The request depends only on whether a task file is named.** The reason depends on the path. An inline assignment has no task file, so it gets neither.
- **One function returns the whole note.** It replaces the function that picked only a reason, so the prompt builder has one optional paragraph to place.
- **The request sits where the notes sit,** as its own paragraph before the path line, so the path line stays directly above the task text.

## Preserved behavior

1. The prompt for a task outside the workspace must never change. Pinned by "says the files beside a task named by its absolute path may not open, then names the path directly above the text" in `src/subagent/primer.test.ts`.
2. The prompt for a workspace task whose path contains whitespace must never change. Pinned by "says the files beside a workspace task may not open when its relative path contains %s" in `src/subagent/primer.test.ts`.
3. The prompt for an inline assignment must never gain the request. Pinned by "places an inline assignment verbatim and only once, with no task path" in `src/subagent/primer.test.ts`.
4. The file commands must never accept an absolute path. Pinned by "refuses an absolute path as outside the workspace" in `src/file-read/policy.test.ts`.

## Assumptions

1. An inline run is marked explicitly: `src/subagent/primer.ts:28` `if (task.inlineTask === true) return undefined;`.
2. The final result is all the caller receives: `src/subagent/primer.ts:41` "only the contents reach the caller".

## Existing functionality

1. The request, already separate from the reasons: `src/subagent/primer.ts:25` `const REPORT_UNOPENED_FILES`.
2. The function that picks the reason: `src/subagent/primer.ts:27` `function unopenedFilesReason(`.

## Implementation steps

1. **Send the request with every task file.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - In `src/subagent/primer.ts`, replace `unopenedFilesReason` with a function that returns the request alone, the request after a reason, or nothing for an inline run. `subagentTaskPrompt` places what it returns.
   - Correct the "Task prompt" section of `product/specs/subagent.md`.

   A prompt for a project task then ends like this:

   ```text
   If the task tells you to follow an instruction file you cannot open, name that file in your final result, and ...

   Task (ai/tasks/review/task.md):
   <task text>
   ```

## Tests

These update the exact tests in `src/subagent/primer.test.ts` that pin the changed prompt. Each fails without the fix.

- The exact prompt for a workspace-relative path has the request alone before the path line (requirements 1, 2 and 3).
- The exact prompt for a workspace whose own location contains a space is the same (requirement 3).
- The exact prompt with a context keeps the lead-in, request, task text and context in order (requirement 1).

A case label in `src/subagent/remote.integration.test.ts` says a relative path comes without a note. Reword it to say that no reason is given, which is what the case checks.

## Out of scope

- Any change to the file policy, the workspace runner, or the file commands, including expanding `$janissary` in them.
- Refusing or warning at launch.
- Run titles, which `task-modules-2-title-module-runs.md` covers.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project with a `research` role and a pushed `ai/tasks/review.md`, run `subagent --role research --task review.md` and open the run's record. The prompt must show the request directly before `Task (ai/tasks/review.md):`. A missing request, or one that follows a reason, is a failure.

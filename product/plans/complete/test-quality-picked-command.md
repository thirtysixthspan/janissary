# Say what to change in a test-quality command picked from the task picker

**Complexity: 1/10** — 3 requirements, ~1 added line in 1 agent file, no test scenarios (p=3.00)

## Goal

Resolve the pull request #2690 finding "In the Janissary repository, the task picker starts the test-quality review from the working tree's copy, which is the start the task tells people to avoid." The picker inserts a `./ai/` command for every project task. For this task, that opens the pull request's own copy whenever its branch is checked out. The task, the spec, and the pull request description recommend the `$janissary` path but never say that a picked command has to be changed to it.

## Requirements

1. The task says that the picker inserts the `./ai/` path for a Project task, and that the reader must change it to `$janissary/ai/` before running it ("The task, the spec, and the description never say that a picked command has to be changed to the `$janissary` path").
2. The "Test-quality review" spec section says the same about the picked command ("The task, the spec, and the description never say that a picked command has to be changed").
3. The pull request description says it where it mentions the picker ("doesn't mention which command it inserts").

## Design decisions

- The picker and its tests don't change. The caller settled this: its behavior is correct for tasks in general, and changing it is outside this pull request.
- Each document gets one sentence. The task and the spec already explain why the working tree's copy is the wrong start, so the sentence only adds what the picker inserts and what to change.
- The task and the spec name the Project section, because a task picked from the Janissary section already carries the `$janissary` path (Assumption 2).

## Preserved behavior

None found

## Assumptions

1. A Project task inserts the relative path: `web/src/pickers/useTaskPicker.ts:49` `` `execute ./ai/tasks/${path}` ``.
2. A Janissary task inserts the installed path: `web/src/pickers/useTaskPicker.ts:48` `` `execute $janissary/ai/tasks/${path}` ``.
3. The Janissary repository shows only Project tasks: `product/specs/task-picker.md:183` "shows only the Project section".
4. A picked command can be edited before it runs: `product/specs/task-picker.md:217` "Nothing is sent until Return is pressed on the command line itself."

## Existing functionality

1. The advice the new sentence completes: `ai/tasks/analysis/test-quality.md:9` "Start from the installed copy."

## Implementation steps

1. **Task.** In the "Start from the installed copy" paragraph of `ai/tasks/analysis/test-quality.md`, add one sentence after the one about the `./ai/` path. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In the "Test-quality review" section of `product/specs/pull-request-review.md`, add one sentence after the source-checkout case. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Description.** After the push, add one sentence after "The existing task picker lists the new task without a code change." Leave everything else as it is.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The task picker, its tests, and `product/specs/task-picker.md`, which already describes both inserted forms.
- The other entries in `product/backlog/pull-request.md`.
- `ai/tasks/feature/review-pull-request.md`, as requirement 24 of `product/plans/complete/test-standards-and-quality-review.md` demands.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. Read the task's preamble, the spec's "Test-quality review" section, and the description's "Screenshots" section. Confirm that each says what a picked command opens and that it must be changed to the installed copy. A document that only recommends the `$janissary` path is incomplete.
3. Confirm `git diff origin/master...HEAD -- ai/tasks/feature/review-pull-request.md web/ src/` prints nothing.

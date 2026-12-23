# Drop the repeated nested case from the task display name tests

**Complexity: 1/10** — 2 requirements, 1 test scenario, no production files edited (p=2.61)

## Goal

The test for a `task.md` nested deeper in a module repeats a path shape that the module naming table already covers. Its separate title suggests that nesting inside a module has its own protection, but `taskDisplayName` sees only the path and can't tell the two apart. Remove the repeated case so each case in the suite can fail for a reason of its own.

## Requirements

1. `src/tasks.test.ts` no longer holds the test "names a task.md nested deeper in a module after its own folder" (backlog entry: "The task display name test for a `task.md` nested deeper in a module repeats a path shape that the module naming table already covers").
2. The rule that the folder directly holding `task.md` gives the name stays protected. A `taskDisplayName` that returns the outermost folder under `ai/tasks/` must fail the table row for `/project/ai/tasks/feature/demo/task.md` (backlog entry: "A plausible mistake such as returning the outermost folder fails the first table row and the nested case together").

## Design decisions

- **Delete the case and add nothing in its place.** The first table row already has two folders between `ai/tasks/` and `task.md` and expects the inner one, and the second row already covers a relative path. See assumptions 1 and 2.
- **Keep the source and every other case as they are.** The finding is about the test, and the behavior is correct.

## Preserved behavior

1. A module's `task.md` is named after the folder that directly holds it. It must never take the name of an outer folder. Pinned by "names the module at /project/ai/tasks/feature/demo/task.md after its directory" in `src/tasks.test.ts`.
2. A path that isn't a module's `task.md` keeps its last segment. It must never take a folder's name. Pinned by "keeps the last segment of ai/tasks/task.md" in `src/tasks.test.ts`.

## Assumptions

1. The first table row has the same two-folder shape as the nested case: `src/tasks.test.ts:350` `['/project/ai/tasks/feature/demo/task.md']`.
2. The second table row is a relative path: `src/tasks.test.ts:351` `['ai/tasks/demo/task.md']`.
3. The helper reads only the path, and both inputs reach the same final return: `src/tasks.ts:90` `path.posix.basename(folder)`.

## Existing functionality

1. The module naming table that keeps the rule covered: `src/tasks.test.ts:349` `it.each([`.

## Implementation steps

1. **Remove the repeated case.** In `src/tasks.test.ts`, delete the test named in requirement 1 and the blank line after it. Leave both tables in the `taskDisplayName` block alone. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

No test is added. In `src/tasks.test.ts`, the remaining table rows cover requirement 2. To prove it, temporarily make `taskDisplayName` return the outermost folder, confirm that the row for `/project/ai/tasks/feature/demo/task.md` fails, and restore the source exactly.

## Out of scope

- Any change to `src/tasks.ts` or to how a run is titled.
- The other `taskDisplayName` cases.
- The specs. `product/specs/agent-command.md` already says a module's directory name is its task name.
- `product/plans/complete/task-modules-2-title-module-runs.md`, which asked for the nested case. It stays as the record of that work.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. Run `npx vitest run --project server src/tasks.test.ts -t taskDisplayName` with the temporary mistake from the Tests section in place. The first table row must fail, showing `feature` where `demo` is expected. If every row passes, the rule has lost its protection.
3. Restore `src/tasks.ts` and run the same command. Every row must pass, and `git diff -- src/tasks.ts` must print nothing.

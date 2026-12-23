# Pin the task module sort key in the listing test

**Complexity: 1/10** — no production code, 2 requirements, 1 scenario (p=2.61)

## Goal

Make the test for a task module's position fail when a module is sorted by its entry filename, `task.md`, instead of its directory name. Today its fixture gives the same order under both keys, so a change that placed every module under "t" in the picker would pass the whole suite.

## Requirements

1. The test "sorts a module by its directory name among the task files, above the folders" fails when a module is sorted by `task.md` ("The test that a task module sorts by its directory name would also pass if the module sorted by its entry filename, task.md").
2. The same test still checks that the module sits above a folder whose name comes first in the alphabet ("Keep the assertion that the module sits above a folder whose name comes first in the alphabet").

## Design decisions

- Add one ordinary task, `scan.md`, to the existing fixture. Its name falls between `review` and `task.md`, so sorting by the directory name puts the module before it and sorting by `task.md` puts the module after it (Assumption 1).
- Extend the existing test instead of adding another. Its title already names the behavior, and only its fixture is too weak.
- Leave the source alone, because it already sorts by the directory name (Assumption 1).

## Preserved behavior

1. Task files are listed before folders, each group in alphabetical order. A folder must never move above a task. Pinned by "lists every task file before the subdirectories, each group alphabetical" in `src/tasks.test.ts`.
2. A `task.md` directly in the root stays an ordinary task sorted by its filename. It must never turn the root into a module. Pinned by "keeps a task.md in the root as an ordinary task beside the others" in `src/tasks.test.ts`.

## Assumptions

1. The walk sorts tasks by the entry's own name, which for a module is its directory name: `src/tasks.ts:38`, `a.name.localeCompare(b.name)`.
2. The spec already states the behavior, so it needs no edit: `product/specs/task-picker.md:182`, "sorted by its directory".

## Existing functionality

1. `writeTask` creates a task file and its parent directories in the temporary root: `src/tasks.test.ts:26`, `function writeTask`.

## Implementation steps

1. In `src/tasks.test.ts`, add `scan.md` to the fixture of the module sort test and expect its row between `review` and `zebra.md`. The expected order becomes `alpha.md`, `review`, `scan.md`, `zebra.md`, then the `aardvark` folder and its task. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/tasks.test.ts`, "sorts a module by its directory name among the task files, above the folders": the module is listed before `scan.md` (requirement 1) and above the `aardvark` folder (requirement 2).

## Out of scope

- Any change to `src/tasks.ts` or to the picker's behavior.
- How task module runs are titled, which `product/plans/ready/task-modules-2-title-module-runs.md` owns.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`. It passes.
- Temporarily sort a module by `task.md` in `walk` and run `src/tasks.test.ts`. The module sort test fails with `scan.md` listed before `review`. If it passes, the fixture is still too weak. Restore the source and confirm `git diff` shows no change to it.

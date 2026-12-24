# Test that shared task modules stay out of the picker

**Complexity: 1/10** — no production code, 0 files, 2 requirements (p=2.76)

## Goal

Protect the rule that keeps a task module named `shared`, and a module inside a `shared` directory, out of the task picker. The code already hides both, but every `shared` directory in the listing tests is a plain folder with no `task.md`. A change that exempted module rows from the rule would pass every test.

## Requirements

1. `listTasks` returns no row for a module at `shared/task.md`. From the picker spec: “A module named `shared`, or one inside a `shared` directory, stays hidden too.”
2. `listTasks` returns no row for a module at `shared/review/task.md`, nor for the `shared` folder that holds it. From the same sentence of the spec.

## Design decisions

- Add one parameterized test with a case for each path. The two can't share a fixture, because `shared/task.md` makes `shared` a module and the listing then never reaches `shared/review` (assumption 1).
- Put an ordinary module beside the shared one in each case and expect exactly its row. An empty listing would also pass if modules weren't listed at all.
- Leave `src/tasks.ts` as it is, because it already hides both (assumption 2).

## Preserved behavior

1. A plain `shared` directory and everything beneath it stay hidden, and the new test must never replace that coverage. Pinned by “omits a shared directory and everything beneath it at every depth” in `src/tasks.test.ts`.
2. A module with an ordinary name is still listed as one row, and must never be hidden along with the shared ones. Pinned by “lists a directory holding task.md as one task named after the directory” in `src/tasks.test.ts`.

## Assumptions

1. A module is one row and its directory isn't walked: `src/tasks.ts:51`, `} else if (isModule) {`.
2. The shared rule checks every segment of a row's path, for files and folders alike: `src/tasks.ts:96`, `return row.path.split('/').some((segment) => SHARED_NAMES.has(segment));`.

## Existing functionality

1. `writeTask` creates a task file and its folders in a temporary root that is removed after each test: `src/tasks.test.ts:26`, `function writeTask(base: string, name: string, content = 'x'): void {`.

## Implementation steps

Add the parameterized test to `src/tasks.test.ts`, directly after “omits a shared directory and everything beneath it at every depth”. Then break `isShared` in the two ways under Verification, confirm that both cases fail each time, and restore `src/tasks.ts`. Remove the resolved entry from `product/backlog/pull-request.md` and move this plan to `product/plans/complete/`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/tasks.test.ts`, “omits a module named shared or inside a shared directory” runs once for each path:

- `shared/task.md` covers requirement 1.
- `shared/review/task.md` covers requirement 2. A rule that checked only the row's own name would pass the first case and fail this one.

## Out of scope

- Any change to `src/tasks.ts` or to the picker spec, which already states the rule.
- The other entry in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then limit `isShared` in `src/tasks.ts` to folder rows and run `npx vitest run --project server src/tasks.test.ts`. Both new cases should fail because the shared module's row appears. If either passes, the test doesn't protect the rule. Three older tests fail with them, so also exempt only module rows from `isShared`. Now the two new cases should be the only failures. Restore the file after each change and confirm that `git diff -- src/tasks.ts` is empty.

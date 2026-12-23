# Find a project's tests by its own naming in the test-quality review

**Complexity: 2/10** — 7 requirements, ~5 changed lines in 1 agent file, no test scenarios (p=3.73)

## Goal

Resolve the pull request #2690 finding "In a project with no testing practices of its own, the test-quality review takes Janissary's test naming for the project's, so it can miss every test and report that there were none to judge." The task falls back to the installation's copy of any file `master` lacks, and the installation's testing practices describe Janissary's tests. A pull request whose tests are named `rename.spec.ts` or `test_rename.py` then gets a report saying it has none. The fix separates files that hold the task's rules, which may fall back, from files that describe a project, which may not. That closes the gap for every such file and not only this one.

## Requirements

1. The task never reads the testing practices from the installation ("The installation's copy describes Janissary").
2. The same rule covers every other file the run can reach that describes a project instead of the task's rules (caller instruction: "so this class of gap is closed once").
3. When `master` has no testing practices, or they don't name the tests, the task takes the naming from the project itself on `master` ("Neither the task nor the "Test-quality review" section of `product/specs/pull-request-review.md` says how to find the test naming of a project that has no such guideline").
4. When the project doesn't settle the naming for a language, the task uses that language's usual test file names, so a project's first tests are still found (same quote).
5. A test case is recognized in a framework that has no `it` or `test` block ("defines a test case as "one `it` or `test` block"").
6. In the Janissary repository the test naming stays `.test.ts`, `.test.tsx`, and `.test.mjs` (caller instruction).
7. The review spec states the same rules as the task.

## Design decisions

- The rule goes in the task's preamble, beside the fallback it limits, and names the files. Three kinds of file qualify: `ai/guidelines/testing-practices.md`, `AGENTS.md`, and the project's lint and test runner configuration. Everything else Step 1 or a later step reads this way holds rules or formats of the review itself, so it keeps the fallback: this task, `test-standards.md`, `backlog.md`, the files in `ai/shared/`, and the steps of `review-pull-request.md` (Assumptions 1 to 3).
- The rule also holds for a file reached through another one, because `test-standards.md` links to the testing practices and `ai/shared/agents.md` mentions `AGENTS.md` (Assumptions 2 and 3).
- The lint configuration's own "don't read the installation's" clause goes, since the preamble's rule now covers it. The instruction to go on without a configuration stays.
- The naming comes from `master`, like everything else that sets the review's rules, so a pull request can't hide its tests by changing the naming.
- The order is the testing practices, then the test runner's configuration or its default patterns, then the names of existing test files, then the language's usual names. The first source that settles the naming for a language wins, so a project whose testing practices name its tests, such as Janissary, is reviewed as before (Assumption 4).

## Preserved behavior

None found

## Assumptions

1. The fallback applies to every guideline, shared file, and step: `ai/tasks/analysis/test-quality.md:11` "When `master` has no copy, read the installation's at `$janissary/<path>`."
2. A rules file sends the reader to the testing practices: `ai/guidelines/test-standards.md:3` "[Testing practices](testing-practices.md) owns what to cover".
3. A shared file the run follows mentions `AGENTS.md`: `ai/shared/agents.md:27` "hook rejections in this repo (see AGENTS.md)".
4. Janissary's testing practices name its tests, under "Writing and placing tests": `ai/guidelines/testing-practices.md:14` "Use `.test.ts` or `.test.tsx` under `src/` and `web/src/`, and `.test.mjs` under `scripts/`."

## Existing functionality

1. The rule already made for one such file: `ai/tasks/analysis/test-quality.md:61` "don't read the installation's, which describes another project".
2. The reading list entry to extend: `ai/tasks/analysis/test-quality.md:57` "for how the project names and places its tests".

## Implementation steps

1. **Task.** In `ai/tasks/analysis/test-quality.md`, add the limit on the fallback to the preamble, after the `master` paragraph, for requirements 1 and 2. Extend the testing practices entry in Step 1 for requirements 3 and 4, and shorten the lint configuration entry. In Step 3, point item 2 at the naming from Step 1 and widen the definition of a test case in item 3, for requirements 5 and 6. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In the "Test-quality review" section of `product/specs/pull-request-review.md`, state which files never come from the installation and how the tests are found. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, including the one about the order in which the task reads tests and requirements.
- Tests written inside a source file, such as a Rust `#[cfg(test)]` module. The review picks files by name, and finding these would mean opening the implementation first.
- `ai/tasks/feature/review-pull-request.md`, as requirement 24 of `product/plans/complete/test-standards-and-quality-review.md` demands.
- The same fallback in other tasks.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. Read the task as a reviewer of a project that has no `ai/` directory and names its tests `rename.spec.ts`, then of one with `test_rename.py`. Each file must be picked out and its cases listed. An instruction that leads to `$janissary/ai/guidelines/testing-practices.md` means the edit is wrong.
3. Read it as a reviewer of a Janissary pull request. The naming must still be `.test.ts`, `.test.tsx`, and `.test.mjs`.
4. List every file the task reads and confirm that each one is either named in the preamble's rule or holds the review's own rules.
5. Read the spec section beside the task and confirm the two agree. Confirm `git diff origin/master...HEAD -- ai/tasks/feature/review-pull-request.md` prints nothing.

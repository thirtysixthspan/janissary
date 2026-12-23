# Read the requirements before the tests in the test-quality review

**Complexity: 2/10** — 7 requirements, ~14 added lines in 1 agent file, no test scenarios (p=3.93)

## Goal

Resolve the pull request #2690 finding "The test-quality task reads the tests before the requirements, although its plan, its spec, and the pull request description all say the requirements come first." Step 3 of the task reads the diff of every changed test file to list the cases, so the agent has seen the expected values before Step 4 reads the plan, the specs, and the description. An agent that has already read a wrong expected value can read the requirement as agreeing with it. The fix limits what Step 3 reads in aggregate scope to what the list needs, and makes Step 5 the first place the assertions are read.

## Requirements

1. In `aggregate` scope, Step 3 lists the cases by file, title, and added or changed mark without reading a test's body, parameter rows, or assertions (caller's decision: "Limit what Step 3 reads in aggregate scope to what the list needs (file, title, added or changed)").
2. In `aggregate` scope, Step 5 is the first place the assertions are read, after the requirements (caller's decision: "make Step 5 the first place the assertions are read, after the requirements").
3. A renamed or moved test whose body is unchanged is still not judged, and one whose body changed still is (caller's decision: "Check that Step 3 can still tell an unchanged moved test from a changed one").
4. Each row of a parameterized block that the diff adds or changes is still judged as a case of its own.
5. When no case is left once Step 5 has settled the list, the run records nothing and reports "no tests to judge".
6. `commit` and `range` scopes keep their order: they read the test diffs in Step 3, no plan, spec, or description, and then the code (requirement 15 of `product/plans/complete/test-standards-and-quality-review.md`).
7. The steps keep their order and numbers (caller's decision: "Keep the step order and numbering").

## Design decisions

- Step 3 builds the aggregate list from two searches that print no assertion: the test titles with their line numbers, at `HEAD` and at the merge base, and the changed line ranges from the diff's hunk headers (Assumptions 1 and 2).
- Titles and ranges can't show whether a moved test's body changed, or which parameter rows are in scope. Step 3 lists a case whenever it can't tell, and Step 5 settles the list from the diff before it judges anything. So Step 3 no longer decides the moved case alone, but the review as a whole still does.
- Step 3's scope rules stay the only statement of what is in scope. Step 5 applies them instead of repeating them.
- Step 4 tells the agent to leave the test files closed as well as the implementation, because the reason it already gives covers both.
- The report's note that Step 4 never ran is tied to an empty list in Step 3, because a list that empties in Step 5 comes after the requirements were read.

## Preserved behavior

None found

## Assumptions

1. `git grep -o` prints only the text its pattern matches, so a pattern that ends at the title shows no assertion. Running it on `src/acp/run-prompt.test.ts` confirmed that, at a commit and at its parent.
2. `git diff -U0` piped into `grep -o` for the hunk headers prints line ranges and no changed text. For a renamed file it needs both paths: for `src/search/matches.test.ts` in commit `fedb67320`, the new path alone gave the whole file as added, and both paths gave only the two changed import lines.
3. The task's command rule allows that pipe: `ai/shared/agents.md` "no piping into `tail`/`head`, no `>` redirects, no `$(...)` capture".
4. Step 4 needs the list to choose the specs: `ai/tasks/analysis/test-quality.md:99` "Read the specs for the behavior the listed tests exercise".

## Existing functionality

1. The instruction to replace: `ai/tasks/analysis/test-quality.md:79` "Then read the diff of each of those files alone."
2. The scope rules Step 5 applies: `ai/tasks/analysis/test-quality.md:82` "These are not in scope:".
3. The spec sentence the task must match: `product/specs/pull-request-review.md:11` "An aggregate review reads the plan, the specs, and the description first, then the tests".

## Implementation steps

1. **Task.** In `ai/tasks/analysis/test-quality.md`, split how Step 3 builds the list by scope for requirements 1, 3, 4, and 6. Have Step 4 keep the test files closed, and have Step 5 settle the list first in `aggregate` scope for requirements 2 to 5. Tie the closing note of Step 10 to an empty list in Step 3. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In the "Test-quality review" section of `product/specs/pull-request-review.md`, say that an aggregate review only lists the tests by file and title before it reads the requirements. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entry in `product/backlog/pull-request.md`.
- The pull request description, which already states the order this fix delivers.
- `ai/tasks/feature/review-pull-request.md`, which `product/plans/complete/test-standards-and-quality-review.md` forbids editing.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. Follow Steps 3 to 5 for an `aggregate` run. Any instruction to open a test file or its diff before Step 5 means the edit is incomplete.
3. Follow them for a test moved to another file with its body unchanged, and for one moved with a changed assertion. Step 3 must list both, and Step 5 must drop only the first.
4. Follow them for a `commit` run. It must read the test diffs in Step 3, no requirements, and the code last.
5. Run Step 3's two commands on a commit that changes a test file, and confirm that the output holds titles and line ranges but no assertion.

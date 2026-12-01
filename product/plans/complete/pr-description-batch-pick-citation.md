# Re-point the PR 2279 How to verify pick-array citation

**Complexity: 1/10** — 0 added lines, 0 edited files, 3 requirements, no test scenarios (p=2.56)

## Goal

The How to verify Happy paths step 3 in pull request 2279 says a batch's `pick` value comes back as a JSON array, then cites an executor test that only covers a batch of one `choose` item and one `ask` item. A reviewer who runs that check cannot confirm the array shape the sentence promises. This plan keeps the sentence and moves the citation for the pick shape to the formatter test that pins a pick array inside a compact JSON record, while leaving the executor test cited for the `choose` and `ask` values it does cover. No code changes, so the fix is a description correction.

## Requirements

1. Step 3 cites only tests that exist on origin/feat/question-batch and that cover what the sentence claims. The pick-array shape is cited to `src/shared/question-choice.test.ts` "serializes a record as compact JSON object text with pick arrays intact", and the executor test stays cited only for the compact id-keyed object with its `choose` and `ask` values.
2. The Expect sentence of step 3 keeps its wording, and only its citation changes.
3. Every other paragraph of the pull request body stays exactly as the author wrote it, with no change to the title.

## Design decisions

- Cite the existing formatter test instead of adding an executor-level batch pick test. The executor serializes every answer through `formatQuestionAnswer` (see the Assumptions below), so the formatter test pins the shape the tool returns. This follows the backlog Proposal and needs no code change.
- The live pull request body changes only after the commit is pushed to `feat/question-batch`, so the description never describes work that is not on the branch.

## Preserved behavior

1. A batch record reaches the agent as compact JSON object text with its pick array intact, so the array is not flattened into a joined string and the record is not re-serialized with spaces. Negative assertion: the pick array must not be turned into a string or padded with spaces. Test: `src/shared/question-choice.test.ts` "serializes a record as compact JSON object text with pick arrays intact".

## Assumptions

1. The batch test in `src/mcp/executor.test.ts` at line 206, "registers a batch on the resolved tab and returns compact JSON object text", has only a `choose` item named `release` and an `ask` item named `notes`, and no pick item.
2. `src/shared/question-choice.test.ts` at line 240 asserts `formatQuestionAnswer({ release: 'stable', sections: ['Intro'], notes: 'ship it' })` returns `{"release":"stable","sections":["Intro"],"notes":"ship it"}`.
3. `src/mcp/executor.ts` at line 35 returns `formatQuestionAnswer(answer)` as the tool text for every resolved answer.

## Existing functionality

1. `formatQuestionAnswer` in `src/shared/question-choice.ts` at line 85, whose record branch returns `JSON.stringify(answer)` as the id-keyed object text.
2. The How to verify section of the pull request body, which holds the step 3 sentence and its citation.

## Implementation steps

1. Read the live pull request body with `gh pr view 2279 --json body` and save it to `./temp/pr-body.md` without adding a trailing newline. Preparing the file does not touch GitHub. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `./temp/pr-body.md`, replace only the parenthetical citation at the end of step 3's Expect line. Keep the sentence before it unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Remove the resolved entry from `product/backlog/pull-request.md` and leave the second entry unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
4. After the commit is pushed to `feat/question-batch`, apply the body with `gh pr edit 2279 --body-file ./temp/pr-body.md`, then confirm with `gh pr view 2279 --json body`. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change touches no user-visible behavior, component, or key binding.

## Tests

No application behavior changes and no code is introduced, so no tests are added. Tests of documentation should not be introduced. The citation is checked by reading the cited files and confirming that each title matches the test it names.

## Out of scope

- Any change to source, tests, specs, help pages, or the `documentation/` trees.
- Changing the title of pull request 2279 or any paragraph other than step 3's citation.
- Adding an executor-level test for a batch with a pick item. That would be a new test and a separate change.
- The second entry in `product/backlog/pull-request.md`, which concerns the batch-use sentence in the advertised schema test. It stays recorded.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/shared/question-choice.test.ts` and confirm line 240 carries the title "serializes a record as compact JSON object text with pick arrays intact". Read `src/mcp/executor.test.ts` at line 206 and confirm its batch has only a `choose` item and an `ask` item. Finally run `gh pr view 2279 --json body` and confirm that step 3 cites the formatter test for the pick shape, that the executor test is cited only for the `choose` and `ask` values, and that the rest of the body reads as it did before. A failure would be a citation that names a test which does not contain the title, or body text changed outside step 3.

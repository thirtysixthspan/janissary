# Re-point the batch parser citation in the pull request description to parseQuestionBatchCommand

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 4 requirements, 0 scenarios (p=2.71)

## Goal

The description of pull request 2279 says that `src/question-batch-command.ts:33` parses a typed `question batch` command. Line 33 is the token splitter `splitBatchSegments`, not the parser. The exported entry point is `parseQuestionBatchCommand`, declared at line 59 of the same file. A reviewer who follows the citation lands on a splitting helper and may doubt that batch validation happens where the description says. This plan corrects every stale citation of that line so each one names the parser and its current line. No code, test, spec, or help file changes.

## Requirements

1. The description's What section names `parseQuestionBatchCommand` at `src/question-batch-command.ts:59` as the module that parses a typed command, where it cites `src/question-batch-command.ts:33` today. Source: the backlog entry's "Edit only the sentence in the description's What section that cites src/question-batch-command.ts" and the orchestrator's instruction to correct every occurrence.
2. The description's How to verify step 1 names `parseQuestionBatchCommand` at `src/question-batch-command.ts:59` where it cites `src/question-batch-command.ts:33` today. Source: the same stale line is cited for the same typed-command parser in that step.
3. After the correction, the description contains no `src/question-batch-command.ts:33` citation.
4. Every other sentence, citation, heading, and line of the description is byte-for-byte unchanged, and the title is not touched.

## Design decisions

- Correct both occurrences, not only the What section named by the backlog entry, because the How to verify step cites the same token splitter for the same parser claim. Linked to Assumption 4.
- Name the symbol and the current line together, so the citation stays meaningful when the line shifts. Linked to Assumption 2.
- Apply the description change only after the fix is pushed to the head branch, through `gh pr edit` with `--body-file`, as the task's publication step requires. Linked to the task's Step 8 ordering.

## Preserved behavior

1. `parseQuestionBatchCommand` keeps parsing a well-formed typed `question batch` line into its two segments. Negative assertion: it must not return a usage error for that input. Existing test: "parses the two-segment example through the command parser" in `src/question-batch-command.test.ts`.
2. A malformed typed batch still returns the usage text without registering a batch. Negative assertion: it must not open a pending batch. Existing test: "returns usage without registering a malformed batch" in `src/question-batch-command.test.ts`.

## Assumptions

1. `src/question-batch-command.ts:33` declares the non-exported `function splitBatchSegments(tokens: string[])`, which splits the tokens after `question batch` into segments.
2. `src/question-batch-command.ts:59` declares `export function parseQuestionBatchCommand(tokens: string[])`, the exported parser, and its line 63 calls `splitBatchSegments`.
3. `src/question-command.ts:27` routes a line whose second token is `batch` to `parseQuestionBatchCommand`, so it is the typed-command entry point for batches.
4. The description body contains exactly two occurrences of `src/question-batch-command.ts:33`: the What section sentence "`src/question-batch-command.ts:33` parses a typed command" and How to verify step 1 "(`src/question-batch-command.ts:33`; `src/question-batch-command.test.ts`".

## Existing functionality

1. `parseQuestionBatchCommand` at `src/question-batch-command.ts:59`, the exported entry point that the corrected citations name.
2. `gh pr edit <reference> --body-file` as Step 8 of `ai/tasks/feature/work-pull-request-issue.md` prescribes for description corrections. No new publication mechanism is needed.

## Implementation steps

Each step's build command is `$janissary/scripts/run.mjs check-diff`.

1. Remove the first entry of `product/backlog/pull-request.md`, the one that starts with the parser anchor bullet, and leave the other three entries byte-for-byte unchanged. Move this plan from `product/plans/ready/` to `product/plans/complete/` as the publication step stages it. Run the check-diff command after the edits.
2. Commit the change and push the head branch through the upstream configured by `gh pr checkout`, retrying under the task's bounded policy if the remote advanced.
3. After the push succeeds, fetch the current description without its trailing newline into a scratch copy under `./temp/`, copy it to `./temp/pr-body.md`, replace the two occurrences of the stale citation with the corrected citation from Requirements 1 and 2, and apply it with `gh pr edit 2279 --body-file ./temp/pr-body.md`. Change nothing else in the body and keep the trailing newline count unchanged.

## UI design

None. The change touches no user interface surface.

## Tests

No application behavior changes and no code is introduced, so no new tests are written. The two existing tests in Preserved behavior are run by the check-diff command as part of the regular gate. Their names are the representative pins for the parser behavior this plan relies on.

## Out of scope

- Any source, test, spec, or help file change, including `product/specs/` and `help/`.
- The other three entries in `product/backlog/pull-request.md`: the test-name citation for the advertised questions schema, the pick-value array citation in How to verify, and the batch-use sentence pin. Each stays recorded.
- The PR title and any description text other than the two citations.
- `product/backlog/issues.md` and any master backlog.
- `documentation/user-documentation/` and `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after the bookkeeping edits and after the description change, and fix any failure before publishing.

Then perform this reading check. Read `src/question-batch-command.ts` at lines 33 and 59: line 33 must be `function splitBatchSegments`, not exported, and line 59 must be `export function parseQuestionBatchCommand`. Read `src/question-command.ts` at line 27 and confirm it calls `parseQuestionBatchCommand`. Then run `gh pr view 2279 --json body` and confirm the body contains the corrected citation in the What section and in How to verify step 1, contains no `src/question-batch-command.ts:33`, and that a diff of the body before and after the edit shows only those two lines changed. If line 33 is not the token splitter or line 59 is not the exported parser, the citations were not corrected correctly.

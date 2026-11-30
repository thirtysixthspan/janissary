# Amend the question command alias promises to match the defining module

**Complexity: 1/10** — 0 production lines, 0 files, 7 requirements, 2 scenarios (p=3.45)

## Goal

The batch feature's completed plan promised that the question command module keeps `QUESTION_USAGE`, `dispatchQuestionTokens`, and `ParsedSingleQuestion` public through named aliases. A later repair removed those aliases so that importers name the neutral module `src/shared/question-single.ts` directly, which follows the imports guideline. The owner decided to keep the aliases removed. The code is therefore correct, and the completed plans that still promise the aliases are wrong. This change corrects only those promise sentences so the plan record describes the code that exists.

## Requirements

1. The let-one-question plan's command-entry bullet states that the command entry re-exports none of `QUESTION_USAGE`, `dispatchQuestionTokens`, and `ParsedSingleQuestion`, and that importers import them from `src/shared/question-single.ts` directly.
2. The let-one-question plan's `question batch` step (item 3) states that the command module re-exports none of the three symbols and that importers take them from `src/shared/question-single.ts`.
3. The let-one-question plan's `src/shared/question-single.test.ts` test bullet states that the symbols are imported from `src/shared/question-single.ts` directly and that `src/question-command.ts` re-exports none of them, replacing the claim that the usage equals the one the command module re-exports.
4. The let-one-question plan's verification step 5 states that the command entry re-exports none of the three symbols, which are imported from the neutral module directly, replacing the claim that the three public aliases remain.
5. The verify-malformed-batch plan's test-pointer bullet states that `QUESTION_USAGE` is defined only in `src/shared/question-single.ts` and that the command entry re-exports none of it, replacing the claim that it is the same string the command entry exposes.
6. `product/plans/complete/question-command-direct-imports.md` stays byte-for-byte unchanged, because its Goal and Requirement 1 already state the decision.
7. No file under `src/`, `web/src/`, `product/specs/`, `help/`, or `documentation/` changes.

## Design decisions

- The resolution amends the promise and keeps the aliases removed. Restoring them would reverse a decision the user has already made, and would reopen the one-direction import guarantee the direct-imports refactor established.
- Only the promise sentences that name a command-module alias or re-export change. Historical anchors such as line numbers and test titles in other completed plans remain as the record of their time, as the plan template treats completed plans as records and not as living documents.
- The corrected wording reuses the phrase "re-exports none of" so a reader can find every corrected promise with one search.
- The neutral module remains the single definition, as `ai/guidelines/imports-and-barrel-files.md` requires (see Assumptions 3 and 4).

## Preserved behavior

1. The question command's usage text and parse results stay unchanged. Negative: no usage line is dropped from the usage text and no parse result changes. Pinned by `src/question-command.test.ts`, test `ends with the batch line`.
2. A malformed batch returns the shared usage text verbatim and registers nothing. Negative: no batch is registered and no text other than `QUESTION_USAGE` is returned. Pinned by `src/question-batch-command.test.ts`, test `returns usage without registering a malformed batch`.

## Assumptions

1. `src/question-command.ts:7-8` imports `ParsedSingleQuestion`, `dispatchQuestionTokens`, and `QUESTION_USAGE` from `'./shared/question-single.js'`, and its exported symbols at `src/question-command.ts:24`, `:31`, `:35`, `:49`, and `:55` (`parseQuestionCommand`, `isQuestionCommandLine`, `extractQuestionCommand`, `runQuestionCommand`, `QUESTION_PRIMER`) include none of the three names.
2. `src/question-batch-command.ts:1` imports `dispatchQuestionTokens` and `QUESTION_USAGE` from `'./shared/question-single.js'`, so the batch parser already imports the defining module.
3. The owner decided to keep the aliases removed and not to restore them; this decision is settled and is not reopened by this plan.
4. `ai/guidelines/imports-and-barrel-files.md` requires importers to name the module that defines a symbol, so the neutral module is the correct import source.
5. No product spec names `QUESTION_USAGE`, `dispatchQuestionTokens`, or `ParsedSingleQuestion`, so no spec promises aliases and no spec changes.

## Existing functionality

1. The defining module `src/shared/question-single.ts:5` `export const QUESTION_USAGE`, which holds the usage text returned for every malformed form.
2. The existing test `src/shared/question-single.test.ts`, `describe('QUESTION_USAGE')` with `it('is owned by this module and opens with the single-question grammar')` at lines 22 and 23, which already asserts the neutral module owns the usage text.
3. The direct-import refactor `product/plans/complete/question-command-direct-imports.md`, whose Goal and Requirement 1 record the removal of the aliases.

## Implementation steps

1. In `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`, rewrite the command-entry bullet at line 74 so it says the command entry re-exports none of the three symbols and importers import them from `src/shared/question-single.ts` directly.
2. In the same file, rewrite the phrase at line 151 that says the three symbols stay public through named aliases so it says the command module re-exports none of them and importers take them from the neutral module.
3. In the same file, rewrite the clause at line 190 that says the usage equals the one re-exported by `src/question-command.ts` so it says the symbols are imported from the neutral module directly and the command module re-exports none of them.
4. In the same file, rewrite the phrase at line 216 that says the three public aliases remain on the command entry so it says the command entry re-exports none of them.
5. In `product/plans/complete/verify-malformed-batch-transcript-in-pr-description.md`, rewrite the sentence at line 24 that says `QUESTION_USAGE` is the same string the command entry exposes so it says the string is defined only in the neutral module and the command entry re-exports none of it.
6. Leave `product/plans/complete/question-command-direct-imports.md` unchanged.
7. Run `$janissary/scripts/run.mjs check-diff`. The change touches only plan files, so the run may report no checks; record that result.

## User interface

None. The change alters no rendered surface.

## Tests

No application behavior or code changes, so no new tests are added. The existing tests named in Preserved behavior keep passing, and `check-diff` runs them as part of the diff-scoped check. Test titles in completed plans are not rewritten; the superseded title in the verify-malformed plan stays as a historical record.

## Out of scope

- Restoring `QUESTION_USAGE`, `dispatchQuestionTokens`, or `ParsedSingleQuestion` as re-exports on `src/question-command.ts`, and any change under `src/` or `web/src/`.
- Changing the PR description, which already states that the command module re-exports none of the three symbols.
- Changing any spec, help page, or documentation page.
- Rewriting historical line-number anchors or superseded test titles in other completed plans.
- Editing `product/plans/complete/question-command-direct-imports.md`, which already states the decision.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must be green or report no checks for this plan-only change.

Manual reading check: run `grep -n "re-exports none" product/plans/complete/let-one-question-call-ask-several-questions-at-once.md product/plans/complete/verify-malformed-batch-transcript-in-pr-description.md`. A correct change shows four matching lines in the let-one-question plan (its command-entry bullet, the `question batch` step, the `src/shared/question-single.test.ts` bullet, and verification step 5) and one in the verify-malformed plan. Then run `grep -n "through named aliases\|public aliases\|remain on the command entry\|same string the command entry exposes" product/plans/complete/let-one-question-call-ask-several-questions-at-once.md product/plans/complete/verify-malformed-batch-transcript-in-pr-description.md` and confirm it prints nothing. A failure looks like any surviving promise phrase, or any match in `src/question-command.ts` for `export const QUESTION_USAGE`, `export const dispatchQuestionTokens`, or `export type ParsedSingleQuestion`.

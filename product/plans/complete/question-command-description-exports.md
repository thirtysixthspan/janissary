# Correct the description's claim about question-command re-exports

**Complexity: 1/10** — 0 production lines, 0 files, 7 requirements, 0 scenarios (p=3.04)

## Goal

Pull request #2279 describes the question command module as keeping `QUESTION_USAGE`, `dispatchQuestionTokens`, and `ParsedSingleQuestion` public through `src/question-command.ts`. The repair in commit `ae9c47f1` removed those re-export aliases, so the description now misleads a reader who looks for the names on the command module. This change corrects the one sentence in the pull request description so it names the defining module and states that the command module re-exports none of the three. No code changes.

## Requirements

1. The pull request description's sentence that says `QUESTION_USAGE`, `dispatchQuestionTokens`, and `ParsedSingleQuestion` stay public on `src/question-command.ts` is replaced.
2. The replacement says the per-kind token dispatcher, usage text, and parsed types are defined in `src/shared/question-single.ts`.
3. The replacement says callers import `QUESTION_USAGE`, `dispatchQuestionTokens`, and `ParsedSingleQuestion` from that module directly.
4. The replacement says `src/question-command.ts` re-exports none of the three names.
5. The replacement contains no line-range anchor such as `:14` or `:17`.
6. Every other sentence and paragraph of the pull request description is preserved exactly, and the title is not changed.
7. The branch receives no code, test, or spec change for this entry.

## Design decisions

- The fix is a description correction, not a code change, because the code already matches the intended shape: the command module imports the three symbols from `src/shared/question-single.ts` and exports none of them. This follows the direct-import repair recorded in `product/plans/complete/question-command-direct-imports.md`.
- The corrected sentence names the defining module by path only, so a later line shift cannot make it wrong. This follows the entry's proposal to replace the line-range anchor.
- The correction is applied after the branch push, as the work-item task requires, so the description never describes work that is not yet on the branch.

## Preserved behavior

None found

## Assumptions

1. `src/question-command.ts:24`, `:31`, `:35`, `:49`, and `:55` are the only exports of the command module, naming `parseQuestionCommand`, `isQuestionCommandLine`, `extractQuestionCommand`, `runQuestionCommand`, and `QUESTION_PRIMER`, none of them one of the three forwarded names.
2. `src/question-command.ts:7` and `:8` import `ParsedSingleQuestion`, `dispatchQuestionTokens`, and `QUESTION_USAGE` from `'./shared/question-single.js'` without re-exporting them, as the commit `ae9c47f1` diff shows.
3. `src/shared/question-single.ts:5` defines `export const QUESTION_USAGE`, `:47` defines `export type ParsedSingleQuestion`, and `:122` defines `export function dispatchQuestionTokens`, so the defining module is where each name is declared.
4. The pull request description at HEAD contains the sentence beginning "The per-kind token dispatcher, usage text, and parsed types moved into the neutral" and ending "stay public on `src/question-command.ts:14`–`:17`." That is the only description sentence that names the three symbols on the command module.

## Existing functionality

1. The description paragraph in the pull request body that carries the sentence is the text to change; its other sentences are left as written.
2. The body is read with `gh pr view 2279 --json body` and written with `gh pr edit <url> --body-file ./temp/pr-body.md`, the mechanism the work-item task prescribes for description corrections.

## Implementation steps

1. Confirm at HEAD, by reading `src/question-command.ts` and grepping for the three names across `src` and `web/src`, that the command module exports none of them. No file changes.
2. After the entry is removed from `./product/backlog/pull-request.md` and this plan is moved to `./product/plans/complete/`, the work-item task publishes the commit to the PR head branch through the push step.
3. After the push, read the current body, replace only the sentence named in Requirement 1 with the sentence described in Requirements 2 to 4, write the full body to `./temp/pr-body.md`, and apply it with `gh pr edit <url> --body-file ./temp/pr-body.md`. The title is left as it is.
4. Run `$janissary/scripts/run.mjs check-diff` once after the backlog and plan bookkeeping, as the task requires after each change.

## User interface

None. The change alters no rendered surface.

## Tests

No application behavior changes and no code is introduced, so no test is added. The existing suite continues to pass unchanged, and the only check is the reading-based verification below.

## Out of scope

- Any code, import, or export change in `src/question-command.ts` or the defining module.
- The other sentences of the pull request description, including the tabbable claim, the anchors, and the spec claims, which are separate backlog entries.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`.
- The pull request title and its merge state.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must be green.

Manual check, reading-based: open `src/question-command.ts` and confirm the only `export` statements name `parseQuestionCommand`, `isQuestionCommandLine`, `extractQuestionCommand`, `runQuestionCommand`, and `QUESTION_PRIMER`. Then run `gh pr view 2279 --json body` and confirm the description's sentence names `src/shared/question-single.ts`, says callers import the three names from it directly, says `src/question-command.ts` re-exports none of them, and contains no `:14` or `:17` anchor. A failure looks like any export of the three names from the command module, or a description sentence that still says they stay public on `src/question-command.ts`.

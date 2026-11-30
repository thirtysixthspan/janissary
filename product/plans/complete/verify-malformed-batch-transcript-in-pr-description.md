# Verify the malformed-batch usage transcript in the pull request description matches the shared usage text

**Complexity: 1/10** — 0 added production lines, 0 files, 4 requirements, 2 scenarios (p=3.12)

## Goal

The pull request description for the question batch feature shows what a malformed `question batch` command prints. A reviewer flagged that the transcript omits the `question pick` grammar line that the shared usage text prints, and asked for it to be added. Checked against the code, the transcript already has all five lines of the shared usage text, so this plan confirms that the description is correct and records that no edit is needed. The point is to keep the documented output tied to the real output, so a reader can trust the other examples in the same description.

## Requirements

1. The malformed-batch transcript under "Behavior examples" in pull request #2279's body lists the five lines of the shared usage text, including the line that begins `question pick "<question>"`.
2. Each line of that transcript equals the corresponding string in the `QUESTION_USAGE` array, byte for byte, so a reader comparing the two finds no missing or altered line.
3. The description is edited only if requirement 2 fails. When it holds, the pull request body is left unchanged.
4. The resolved entry is removed from `product/backlog/pull-request.md`, and the other entries stay byte-for-byte unchanged.

## Design decisions

- The description is left as written, because the transcript already matches the shared usage text (see Assumptions 1 and 2). Rewriting the body would change a live artifact with no correction to make.
- The match is decided by comparing the transcript with the array strings, not by trusting the reviewer's description of the omission.

## Preserved behavior

1. The malformed batch returns the shared usage text verbatim and registers nothing. Negative: no batch is registered and no text other than `QUESTION_USAGE` is returned. Test: `src/question-batch-command.test.ts` "returns usage without registering a malformed batch".
2. `QUESTION_USAGE` is defined only in `src/shared/question-single.ts`; the command entry re-exports none of it. Negative: the two strings must not diverge. Test: `src/shared/question-single.test.ts` "is the same string the command entry exposes".

## Assumptions

1. The malformed-batch transcript is the block under the heading `# A malformed batch opens no panel and returns the shared usage text verbatim.` in the pull request body under "### Behavior examples", anchored by the quoted line `$ question batch --id a --header ThisHeaderIsTooLong ask "Hi?"`.
2. `QUESTION_USAGE` is the five-string array at `src/shared/question-single.ts:5` through `:11`, anchored by `export const QUESTION_USAGE = [` and `].join('\n')`.
3. The example header `ThisHeaderIsTooLong` exceeds the twelve-code-point limit at `src/shared/question-batch.ts:18`, anchored by `const MAX_HEADER_CODE_POINTS = 12`, so the batch parser refuses it and returns usage.

## Existing functionality

1. The shared usage constant `QUESTION_USAGE` at `src/shared/question-single.ts:5`, anchored by `export const QUESTION_USAGE`.
2. The batch parser's usage return at `src/question-batch-command.ts:35`, anchored by `return { error: QUESTION_USAGE };`.

## Implementation steps

1. Read the pull request body with `gh pr view 2279 --json body` and compare its malformed-batch transcript with the five strings of `QUESTION_USAGE`. Every line matches, so the body is not edited. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved entry from `product/backlog/pull-request.md`, from its lead bullet through its Proposal paragraph and separating blank lines, and leave the other entries unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Commit the plan and the backlog change to the pull request head branch. No source file changes. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change touches no user-visible surface.

## Tests

No tests are added. The plan changes no application behavior and introduces no code, so there is no new behavior to cover. The two existing tests named under Preserved behavior must keep passing, and `$janissary/scripts/run.mjs check-diff` runs them.

## Out of scope

- Any edit to the pull request body. It is needed only if requirement 2 fails.
- Any change to the wording of `QUESTION_USAGE` or to the malformed-batch behavior.
- The other entries in `product/backlog/pull-request.md`, including the ones about the cancellation step and the tool-table test.
- The user and developer documentation trees, which `update-documentation.md` owns.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. It must pass with no lint, typecheck, or test failures.

Then read the two sources and confirm the match. Run `gh pr view 2279 --json body --jq .body`, find the malformed-batch transcript under "Behavior examples", and read `src/shared/question-single.ts` lines 5 to 11. Each of the five transcript lines must equal the matching string of `QUESTION_USAGE`, and the fourth line must read `question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...`. A failure is a missing, reordered, or altered line; in that case correct only that transcript with `gh pr edit 2279 --body-file` and leave every other paragraph as written.

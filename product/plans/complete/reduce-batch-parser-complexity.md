# Bring the batch question parser under the cognitive-complexity warning limit by extracting its token splitting

**Complexity: 4/10** — one production file and one new helper, about 40 added lines, 8 requirements, and 9 test scenarios (8 pinned by the existing suite, 1 new) (p=5.10)

## Goal

`parseQuestionBatchCommand` in `src/question-batch-command.ts` carries four jobs at once: the header guard, the token loop that builds segments and tracks the value-flag escape state, the segment loop, and the final shape-validation ternary. Its sonarjs cognitive-complexity count sits above the warning limit of 15, so the lint step warns on the parser that every future batch syntax change lands in. This plan moves the token loop into its own helper in the same module so the parser body becomes a short composition of splitting, segment parsing, and shape validation. The goal is a lint-clean parser with no change in what any command returns, so the next real defect in this function is not hidden behind a warning that people learned to ignore.

## Requirements

1. `parseQuestionBatchCommand` produces no `sonarjs/cognitive-complexity` warning under `$janissary/scripts/run.mjs check-diff`, which the backlog entry names as the defect: the parser "currently puts parseQuestionBatchCommand over the lint warning limit."
2. The token splitting is extracted from `parseQuestionBatchCommand` into a named helper in `src/question-batch-command.ts` that owns the segment-building loop, its `isFlagValue` state, and its calls to `armsValueEscape`.
3. The helper returns the segments built from the tokens after `question batch`, or `undefined` when a token before the first `--id` is not a flag, so the caller can return the shared usage text.
4. A token that is a value flag before any `--id` returns the shared usage text, exactly as the current loop does.
5. A command with no segments returns the shared usage text, exactly as the current `segments.length === 0` check does.
6. A value flag arms the escape only when `armsValueEscape` says so for the segment's kind at index 5 or later, so an escaped `--id` after `--option`, `--description`, or `--default` stays inside its segment, as the current behavior does.
7. The header guard, the segment loop calling `parseSegment`, the `validateBatchShape` call, and the final ternary return the same values for the same inputs as they do today.
8. No file touched by this change reaches 200 non-blank, non-comment lines, and no file is compacted, stripped of comments, or respaced to get under the limit.

## Design decisions

- The helper lives in `src/question-batch-command.ts` beside `parseSegment` and `armsValueEscape`, because the file stays far below the 200-line limit after the extraction, so a new module would add an import without removing any complexity. This follows the backlog entry's "keep the helper in that file unless the file grows past 200 non-blank non-comment lines" rule.
- The helper signals a usage failure by returning `undefined` rather than `{ error: QUESTION_USAGE }`, so the splitting function stays a pure segment builder and the one place that turns a failure into the shared usage text is `parseQuestionBatchCommand`. This keeps the error text in one place and matches the backlog entry's "undefined result for a leading flag" wording.
- The empty-segments check stays in `parseQuestionBatchCommand`, not in the helper, because the helper's only failure is a leading flag or a leading non-flag token. The helper returns an empty array for an empty tail, and the parser maps an empty array to usage in the same branch that maps `undefined` to usage.
- The helper's per-token logic is moved without rewriting its branches. Reordering or merging the `if`/`else if` chain would change which token wins when a value flag and `--id` are both present, so the branch order is preserved verbatim, per Assumption 3.
- `parseSegment`, `armsValueEscape`, and `QUESTION_USAGE` are not changed. This keeps the existing segment-level behavior out of the diff.
- No new export is added. The helper is module-private, so the public surface of `question-batch-command.ts` stays `ParsedBatchQuestion` and `parseQuestionBatchCommand`.

## Preserved behavior

1. An escaped `--id` option label stays inside its batch segment and does not start a new one. Negative assertion: an escaped `--id` after `--option` must not produce a second segment or a parse error. Pinned by the existing test `keeps an escaped --id option label inside a batch segment` in `src/question-batch-command.test.ts`.
2. An unescaped `--id` still starts the next segment even when it follows an escaped label. Negative assertion: the unescaped `--id` must not be swallowed as a label value. Pinned by `starts a new segment at an unescaped --id next to an escaped label`.
3. An escaped `--id` prefill after `ask --default` stays inside its segment. Negative assertion: the escaped prefill must not start a new segment or be dropped. Pinned by `keeps an escaped --id prefill inside an ask segment and starts the next segment`.
4. A question text that spells a value flag does not change where its segment ends. Negative assertion: the question text must not be treated as a flag value that swallows the following `--id`. Pinned by `starts the next segment after a question quoted as %s`, represented by the `--option` case.
5. A batch with no `--id` segment returns the shared usage text. Negative assertion: no batch may be registered from an empty tail. Pinned by `returns the shared usage text for a malformed batch` for the `question batch` case.
6. A token before the first `--id` that is not a flag returns the shared usage text. Negative assertion: no segment may be built from a leading `ask` or `--header` token. Pinned by `returns the shared usage text for a malformed batch` for the `question batch --id a ask "Q"` case.
7. The two-segment example parses to the same two questions in the same order. Negative assertion: the segments must not merge or reorder. Pinned by `parses the two-segment example through the command parser`.

## Assumptions

1. `src/question-batch-command.ts` is 68 lines before the change, counted by `wc -l`, so the helper fits in the file without reaching the 200-line limit. Anchored at `src/question-batch-command.ts:1` with the quoted import `dispatchQuestionTokens, QUESTION_USAGE, QUESTION_VALUE_FLAGS`.
2. `QUESTION_VALUE_FLAGS` is a `ReadonlySet<string>` of lowercase flag names, so `QUESTION_VALUE_FLAGS.has(lower)` is the test the loop uses. Anchored at `src/shared/question-single.ts:13` with the quoted identifier `QUESTION_VALUE_FLAGS`.
3. The loop's branch order decides which token wins when a value flag and `--id` both appear, so the order of `isFlagValue`, value-flag, `--id`, and the `current === undefined` branch is fixed. Anchored at `src/question-batch-command.ts:33` with the quoted fragment `if (isFlagValue) {`.
4. The shared usage text is the only error text the batch parser returns, so mapping every splitting failure to `QUESTION_USAGE` in one place is behavior-preserving. Anchored at `src/question-batch-command.ts:35` with the quoted fragment `return { error: QUESTION_USAGE };`.
5. The file is linted with `max-lines` set to 200 and `skipBlankLines` and `skipComments` on, and with `sonarjs/cognitive-complexity` at `warn` and a limit of 15. Anchored at `eslint.config.mjs:62` with the quoted fragment `'max-lines': ['error', { max: 200`, and at `eslint.config.mjs:98` with the quoted fragment `'sonarjs/cognitive-complexity': ['warn', 15]`.

## Existing functionality

1. `dispatchQuestionTokens` in `src/shared/question-single.ts:122` parses a single question's tokens and is already used by `parseSegment` at `src/question-batch-command.ts:11`. The batch parser reuses it unchanged.
2. `armsValueEscape` at `src/question-batch-command.ts:24` already decides, per kind, whether a value flag at index 5 or later arms the escape. The helper calls it unchanged.
3. `validateBatchShape` in `src/shared/question-batch.ts` already checks the id and header rules of the assembled batch. The parser calls it unchanged after the segment loop.
4. The `ParsedBatchQuestion` type at `src/question-batch-command.ts:5` is already exported and is the parser's return shape. It is not changed.

## Implementation steps

1. Add a module-private helper in `src/question-batch-command.ts`, placed between `armsValueEscape` and `parseQuestionBatchCommand`, that takes the tokens after `question batch`, runs the existing token loop with its `isFlagValue` and `current` state, and returns the built segments. Where the loop today returns `{ error: QUESTION_USAGE }`, the helper returns `undefined`. Where the loop completes, the helper returns the segments array, which may be empty. Run `$janissary/scripts/run.mjs check-diff` after this step, because the file must still lint and typecheck before the parser calls the helper.
2. Rewrite `parseQuestionBatchCommand` so the header guard stays first, then calls the helper on `tokens.slice(2)`, returns the shared usage text when the helper returns `undefined` or an empty array, then runs the existing segment loop over the returned segments, then runs `validateBatchShape` and the final ternary exactly as today. Run `$janissary/scripts/run.mjs check-diff` after this step. The existing tests in `src/question-batch-command.test.ts` must pass without any edit to that file.
3. Confirm the parser's sonarjs warning is gone by reading the eslint output from the lint step of `$janissary/scripts/run.mjs check-diff`. Do not run `npm run check`.

## UI design

None. The change touches only the parser module and changes no panel, form, focus behavior, key binding, or rendered text.

## Tests

The existing tests in `src/question-batch-command.test.ts` pin every preserved behavior listed above, and they must pass without any edit to their bodies. One new case is added to the malformed-batch list in that file, so the value-flag-before-first-`--id` path covered by Requirement 4 is tested, since no existing case reaches it:

- `question batch --option stable --id a --header A ask "Q"` returns the shared usage text, covering Requirement 4. It is added as one more entry in the existing `it.each` array titled `returns the shared usage text for a malformed batch: %s`, and the existing entries are unchanged.

The tests run as part of `$janissary/scripts/run.mjs check-diff` through the server test project.

## Out of scope

- The per-token branch logic of the helper is moved verbatim; it is not restructured into smaller functions. The lint output decides whether the helper itself needs further splitting, and this plan does not split it unless that output shows a warning.
- `parseSegment`, `armsValueEscape`, `validateBatchShape`, and `QUESTION_USAGE` are unchanged.
- No file outside `src/question-batch-command.ts` is edited, and no test file is edited.
- `product/specs/agent-questions.md` is not edited. The change alters no user-visible behavior, and the spec already describes every behavior the parser keeps.
- No help page is edited. No command, flag, or key binding changes.
- The `documentation/` tree is not touched.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then read the eslint output from its lint step and confirm that no `sonarjs/cognitive-complexity` warning names `parseQuestionBatchCommand` or the new helper in `src/question-batch-command.ts`, and that no `max-lines` error names that file.

Manual check: run `npx vitest run src/question-batch-command.test.ts` and confirm the batch tests pass with no edits to the test file, showing in the output the test titles `keeps an escaped --id option label inside a batch segment` and `returns the shared usage text for a malformed batch`. Then open `src/question-batch-command.ts` and confirm that `parseQuestionBatchCommand` contains the header guard, one call that splits the tokens, the segment loop, and the `validateBatchShape` ternary, with the token loop in the helper above it. A failure would show as a red test, as a usage-text result where a valid batch was expected, or as the cognitive-complexity warning still naming `parseQuestionBatchCommand` in the lint output.

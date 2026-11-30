# Let an approve option spelled like a value flag still end its segment at the next --id

**Complexity: 2/10** — ~8 added production lines, 1 file, 4 requirements (p=4.22)

## Goal

A batch segment whose kind is `approve` and whose option is spelled like a value flag, such as `--option`, currently arms the batch splitter's value-flag escape, so the following unescaped `--id` is swallowed into the approve step's options and two questions merge into one. The escape is armed by position alone: any value flag at the sixth token or later of any segment arms it, whatever the kind. This change arms it only for the kinds that take that flag, so an approve option is read literally, an unescaped `--id` always starts the next segment, and an `ask` segment ending in a bare `--option` is refused rather than split. Agents can then offer a flag-shaped approve label in a batch without merging the batch's questions.

## Requirements

1. An `approve` segment whose last option is quoted or spelled as `--option` ends at the next unescaped `--id`, so `question batch --id a --header A approve "Q" --option --id b --header B ask "R"` parses as two questions, the first an approve step whose options are `["--option"]` (existing issue: "an approve segment's bare option labelled --option swallows the following unescaped --id").
2. The same holds for an approve option spelled `--description`, `--max`, or `--default` under the same rule: each is read as a literal label, and the following unescaped `--id` starts the next segment.
3. An `ask` segment whose trailing bare `--option` is followed by an unescaped `--id` still returns the shared usage text verbatim and opens no panel, because the `ask` kind takes no option flag and the segment fails validation (proposal: "an ask segment ending with --option followed by an --id marker still returns the shared usage text").
4. The escape stays armed where the kind takes the flag: a `choose` or `pick` option flag at or after the sixth token still keeps an escaped `--id` as a label or description, an `ask --default` at the sixth token still keeps an escaped `--id` as the prefill, and the existing escape cases in `src/question-batch-command.test.ts` keep their results.

## Design decisions

- The escape is armed by the kind of the segment and the flag, not by position alone. A `choose` or `pick` segment arms it for a value flag at or after the sixth token, as before. An `ask` segment arms it only for `--default`, which is its prefill. An `approve` segment never arms it, because its options are literal labels with no value flags (Assumption 2 and Assumption 3).
- The rule lives in one helper called from `parseQuestionBatchCommand`'s token loop, next to the existing `isFlagValue` state. `parseSegment`, `validateBatchShape`, and the shared `QUESTION_VALUE_FLAGS` set in `src/shared/question-single.ts` are unchanged, so the single question form's grammar is untouched (Assumption 4).
- The product spec's batch paragraph gains one sentence stating that an approve option may spell a value flag without changing where its segment ends. The help pages do not describe the escape, so they are not changed (see Out of scope).

## Preserved behavior

1. An escaped `--id` option label stays inside its choose segment. Negative assertion: the `--id` must not start a new segment and must not appear as a separate question. Test: `keeps an escaped --id option label inside a batch segment`.
2. An escaped `--id` description value stays inside its choose segment. Negative assertion: the `--id` must not start a new segment. Test: `keeps a --id description value inside a batch segment`.
3. An escaped `--id` default label stays inside its choose segment. Negative assertion: the `--id` must not start a new segment. Test: `keeps a --id default label inside a batch segment`.
4. An unescaped `--id` directly after an escaped label starts a new segment. Negative assertion: the `--id` must not be swallowed into the previous segment. Test: `starts a new segment at an unescaped --id next to an escaped label`.
5. A malformed batch returns the shared usage text and never a batch. Negative assertion: no malformed input may parse to a `batch` result. Test: `returns the shared usage text for a malformed batch`.
6. An `ask --default` text moves into the step prefill and is not treated as a question. Negative assertion: the default must not become a separate segment or question. Test: `moves an ask --default text into the step prefill`.

## Assumptions

1. A valid segment places its header at the third token and its kind at the fourth, with the question at the fifth: `src/question-batch-command.ts:10` reads `const header = segment[2];` and `src/question-batch-command.ts:12` reads `const rest = segment.slice(3);`, so the kind is `segment[3]`.
2. An approve option is a literal label with no flag handling: `src/shared/question-single.ts:128` reads `if (kind === 'approve' && tokens.length >= 4 && question && tokens.slice(3).every(Boolean)) {` and `src/shared/question-single.ts:129` returns `options: tokens.slice(3)`, so `--option` is accepted as an option label.
3. The `ask` kind takes no option flag, and its only value flag in a segment is the `--default` prefill: `src/shared/question-single.ts:127` reads `if (kind === 'ask' && tokens.length === 3 && question) return { kind, question };`, and `src/question-batch-command.ts:15` reads `if (rest[0]?.toLowerCase() === 'ask' && rest[2]?.toLowerCase() === '--default') {`.
4. The escape state is a boolean armed by the flag token and consumed by the next token: `src/question-batch-command.ts:39` declares `let isFlagValue = false;` and `src/question-batch-command.ts:48` sets `isFlagValue = armsValueEscape(current, lower);`.

## Existing functionality

1. The shared value-flag set `QUESTION_VALUE_FLAGS` at `src/shared/question-single.ts:13` (`export const QUESTION_VALUE_FLAGS: ReadonlySet<string> = new Set([`) is already used by the batch splitter and the single form, and is reused unchanged.
2. The segment accumulator `current` in `parseQuestionBatchCommand` at `src/question-batch-command.ts:33` (`export function parseQuestionBatchCommand(tokens: string[])`) gives the kind and position of each token within its segment without new state.
3. The single-question dispatcher `dispatchQuestionTokens` at `src/shared/question-single.ts:122` validates each segment's kind arguments through `parseSegment` at `src/question-batch-command.ts:7`, so an `ask` segment with a stray `--option` is refused with no new validation.

## Implementation steps

1. In `src/question-batch-command.ts`, add a module-level helper `armsValueEscape(segment, flag)` beside `parseSegment`. It returns false when the segment has fewer than five tokens, reads the kind from `segment[3]` lowercased, returns true for `choose` and `pick`, and returns true for `ask` only when the flag is `--default`; otherwise it returns false. Run `$janissary/scripts/run.mjs check-diff` after this step; the existing cases must still pass.
2. In the same file, change the value-flag branch of `parseQuestionBatchCommand` so `isFlagValue` is set from `armsValueEscape(current, lower)` instead of `current.length >= 5`. The flag token is still pushed to the current segment in every case. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the new test cases to `src/question-batch-command.test.ts` (see Tests). Run `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/agent-questions.md`, add one sentence to the batch paragraph saying an approve option may literally spell `--option`, `--description`, `--default`, or `--max` without changing where its segment ends. Run `$janissary/scripts/run.mjs check-diff`.

No file under `src/shared/` changes, and `src/question-command.test.ts` is not touched.

## User interface

None. The change is in the command parser; no panel, layout, focus, or key binding changes.

## Tests

In `src/question-batch-command.test.ts`, inside the `parseQuestionBatchCommand` describe block:

- An `it.each` over `--option`, `--max`, `--description`, and `--default` that parses `question batch --id a --header A approve "Q" <flag> --id b --header B ask "R"` through `parseQuestionCommand` into an `approve` question with id `a`, question `Q`, and options `[<flag>]`, followed by an `ask` question with id `b` and question `R` (Requirements 1 and 2). This case fails before the change for every flag.
- A case that parses `question batch --id a --header A ask "Q" --default --id --id b --header B ask "R"` into an `ask` question `a` with `defaultOption` `--id`, followed by an `ask` question `b` (Requirement 4, guarding the `ask --default` arm).
- The malformed-batch `it.each` gains `question batch --id a --header A ask "Q" --option --id b --header B ask "R"`, which must return the shared usage text (Requirement 3).

Existing cases, including the escape cases for `choose` and `pick` and the malformed list, stay unchanged (Requirement 4). `src/question-command.test.ts` is not modified.

## Out of scope

- Changing `parseSegment`, `validateBatchShape`, or `QUESTION_VALUE_FLAGS`.
- Changing how a value flag in the header or kind position is treated; such a segment is already refused by `parseSegment`.
- Arming the escape per individual flag within a kind (for example refusing `--max` on `choose` at the splitter). Such a segment is already refused by the single-question dispatcher, so the outcome is the same usage text.
- Help pages: `help/question.md`, `help/commands.md`, and `help/ask.md` describe the batch form but not the escape, so nothing there changes.
- Anything under `documentation/user-documentation/` or `documentation/developer-documentation/`.
- The pull request description and title.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass with the new cases and every existing case in `src/question-batch-command.test.ts` green.

Manual check: in a tab, have the agent end its reply with a `janissary` fenced block containing `question batch --id a --header A approve "Q" --option --id b --header B ask "R"`. The expected result is a two-step batch panel whose first step asks `Q` with the single option `--option`, and whose second step asks `R`. Before the fix the first step instead carries the options `--option`, `--id`, `b`, `--header`, `B`, `ask`, and `R`, and only one step appears, so that is the failure to look for.

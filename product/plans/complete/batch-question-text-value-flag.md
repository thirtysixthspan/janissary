# Let a batch question text spelled like a value flag still split into the following segment

**Complexity: 2/10** — ~2 added production lines, 1 file, 5 requirements (p=4.04)

## Goal

A batch question text that is spelled like a value flag such as `--option` currently arms the batch splitter's value-flag escape, so the following `--id` marker is swallowed into the segment and the whole batch is refused with the shared usage text. The single question form accepts the same question text. This change makes the batch parser arm the escape only for a value flag at a position where a per-kind value flag can occur, so a question text never changes segmentation and the batch grammar matches the single-question grammar. Agents can then ask a flag-shaped question in a batch without rewording it.

## Requirements

1. A batch segment whose question is quoted as `--option` (`ask "--option"`) ends at the next unescaped `--id`, so `question batch --id a --header A ask "--option" --id b --header B ask "R"` parses as two questions (existing issue: "a segment whose question is quoted as --option swallows the following --id marker and the whole batch is refused").
2. A batch segment whose question is quoted as `--max` (`ask "--max"`) ends at the next unescaped `--id` under the same rule (Proposal: "the same with ask "--max" as the first question").
3. A batch segment whose question is quoted as `--description` or `--default` ends at the next unescaped `--id` under the same rule, because question text never arms the escape (Proposal: "so a question text never arms the escape").
4. A value flag at or after the sixth token of a segment still arms the escape, so `choose "Q" --option --id stable` keeps `--id` as an option label (Proposal: "every other --id keeps its current boundary behaviour").
5. A malformed batch keeps returning the shared usage text verbatim, and the existing escape cases for `--option --id`, `--description --id`, and `--default --id` keep their current results.

## Design decisions

- The escape is armed only by a value-taking flag whose position within its segment is the sixth token or later. Valid segments place the question at the fifth token, so no valid question text can arm it (Assumptions 1 and 2).
- The rule lives in `parseQuestionBatchCommand`'s token loop. `parseSegment`, `validateBatchShape`, and the shared `QUESTION_VALUE_FLAGS` set are unchanged, so the single question form's grammar is untouched (Assumption 3).
- The product spec's batch paragraph gains one sentence stating that a question text may spell a value flag without changing segmentation. The help pages do not describe the escape, so they are not changed (see Out of scope).

## Preserved behavior

1. An escaped `--id` option label stays inside its segment. Negative assertion: the `--id` must not start a new segment and must not appear as a separate question. Test: `keeps an escaped --id option label inside a batch segment`.
2. An escaped `--id` description value stays inside its segment. Negative assertion: the `--id` must not start a new segment. Test: `keeps a --id description value inside a batch segment`.
3. An escaped `--id` default label stays inside its segment. Negative assertion: the `--id` must not start a new segment. Test: `keeps a --id default label inside a batch segment`.
4. An unescaped `--id` directly after an escaped label starts a new segment. Negative assertion: the `--id` must not be swallowed into the previous segment. Test: `starts a new segment at an unescaped --id next to an escaped label`.
5. A malformed batch returns the shared usage text and never a batch. Negative assertion: no malformed input may parse to a `batch` result. Test: `returns the shared usage text for a malformed batch`.
6. An `ask --default` text moves into the step prefill and is not treated as a question. Negative assertion: the default must not become a separate segment or question. Test: `moves an ask --default text into the step prefill`.

## Assumptions

1. A valid segment places its header at the third token and its kind at the fourth, with the question at the fifth: `src/question-batch-command.ts:10` reads `const header = segment[2];` and `src/question-batch-command.ts:12` reads `const rest = segment.slice(3);`.
2. The earliest value flag a valid segment can carry is the `--default` prefill of an `ask`, which sits at the sixth token: `src/question-batch-command.ts:15` checks `rest[2]?.toLowerCase() === '--default'`, which is segment index 5.
3. The single question form accepts a flag-shaped question: `src/shared/question-single.ts:127` reads `if (kind === 'ask' && tokens.length === 3 && question) return { kind, question };` with no flag check on the question.
4. The escape state is a boolean armed by the flag token and consumed by the next token: `src/question-batch-command.ts:32` declares `let isFlagValue = false;` and `src/question-batch-command.ts:40` sets `isFlagValue = true;`.

## Existing functionality

1. The shared value-flag set `QUESTION_VALUE_FLAGS` at `src/shared/question-single.ts:13` (`export const QUESTION_VALUE_FLAGS: ReadonlySet<string> = new Set([`) is already used by the batch splitter and the single form, and is reused unchanged.
2. The segment accumulator `current` and its length, in `parseQuestionBatchCommand` at `src/question-batch-command.ts:26` (`export function parseQuestionBatchCommand(tokens: string[])`), gives the position of each token within its segment without new state.
3. The single-question dispatcher `dispatchQuestionTokens` at `src/shared/question-single.ts:122` validates each segment's kind arguments through `parseSegment` at `src/question-batch-command.ts:7`, so no new validation is needed.

## Implementation steps

1. In `src/question-batch-command.ts`, change the value-flag branch of `parseQuestionBatchCommand` so the escape is armed only when the flag token's position in the current segment is the sixth token or later (a segment index of five or more). The flag token is still pushed to the current segment in every case, and a value flag before that position is pushed without arming the escape. Run `$janissary/scripts/run.mjs check-diff` after this step; the existing cases must still pass.
2. Add the new test cases to `src/question-batch-command.test.ts` (see Tests). Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, add one sentence to the batch paragraph (line 15) saying that a question text may literally spell `--option`, `--description`, `--default`, or `--max` without changing segmentation, and that an unescaped `--id` still starts the next segment. Run `$janissary/scripts/run.mjs check-diff`.

No file under `src/shared/` changes, and `src/question-command.test.ts` is not touched.

## User interface

None. The change is in the command parser; no panel, layout, focus, or key binding changes.

## Tests

In `src/question-batch-command.test.ts`, inside the `parseQuestionBatchCommand` describe block (Requirements 1 to 3):

- A case, or an `it.each` over `--option`, `--max`, `--description`, and `--default`, that parses `question batch --id a --header A ask "<flag>" --id b --header B ask "R"` through `parseQuestionCommand` into two `ask` questions with ids `a` and `b`, the first having question `<flag>`. The proposal's two named cases are `--option` and `--max`; `--description` and `--default` are added in the same table because they follow the same code path.

Existing cases in that file, including the `it.each` malformed list and the escape cases at lines 25 to 72, stay unchanged (Requirements 4 and 5). `src/question-command.test.ts` is not modified.

## Out of scope

- Changing `parseSegment`, `validateBatchShape`, or `QUESTION_VALUE_FLAGS`.
- Changing how a value flag in the header or kind position is treated beyond what the position rule implies; such a segment is already refused by `parseSegment`.
- Help pages: `help/question.md`, `help/commands.md`, and `help/ask.md` describe the batch form but not the escape, so nothing there changes.
- Anything under `documentation/user-documentation/` or `documentation/developer-documentation/`.
- The pull request description and title.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass with the new cases and every existing case in `src/question-batch-command.test.ts` green.

Manual check: in a tab, have the agent end its reply with a `janissary` fenced block containing `question batch --id a --header A ask "--option" --id b --header B ask "R"`. The expected result is a two-step batch panel whose first step asks `--option` and whose second step asks `R`. Before the fix the reply returns the shared usage text and opens no panel, so that is the failure to look for.

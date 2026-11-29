# Parse the question batch command and extend the primer

**Complexity: 5/10** — ~110 added lines, 9 requirements, 12 scenarios (p=5.67)

## Goal

An agent or a human should be able to write one `question batch` line with an id, a header, and a kind for each question. This subplan adds a pure batch parser, routes it from the existing command parser, and teaches the usage text and primer the new syntax. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on `let-one-question-call-ask-several-questions-at-once-3-batch-validation-and-formatting.md` for `validateBatchShape`. It lands before `let-one-question-call-ask-several-questions-at-once-13-command-inventory-and-echo.md`, which registers the parsed form in the command inventories.

## Requirements

1. A batch command is `question batch` followed by one segment per question (user answer: "Flag segments").
2. Each segment starts with `--id <id>` and then `--header <text>`, followed by the kind word and that kind's existing arguments, e.g. `question batch --id release --header Release choose "Release?" stable beta --id notes --header Notes ask "Notes?"` (user answer: "Flag segments").
4. Each segment's kind arguments follow that kind's existing grammar and validation, and any invalid segment makes the whole command malformed (feature text: "each with … its own kind and options"). The dispatcher hands each slice to the same per-kind parser a single command uses, and any refusal becomes `QUESTION_USAGE` for the whole line.
5. Inside a batch an `ask` segment accepts `--default <text>` after its question, which prefills that step's text field (user answer: scope extra "Step defaults for `ask`").
10. A malformed `question batch` command — no segments, a missing, blank, or duplicate id, a missing, blank, or over-long header, or an invalid segment — returns the shared usage text verbatim and opens no panel (user answers: "Required id + header", "At least 1").
11. The shared usage text gains the line `       question batch --id <id> --header <text> <kind> "<question>" ... [--id <id> ...]` as its last line (user answer: "`question batch`").
39. The question primer adds the syntax line `  question batch --id <id> --header <text> <kind> "<question>" ... [--id <id> ...]` after the `pick` syntax line (feature text: "primer").
42. The primer adds the sentence `A batch asks several questions one after another in one panel; its answer is a JSON object keyed by each --id.` (user answer: "Short sentence").
43. The primer adds the example `question batch --id env --header Env choose "Deploy where?" staging prod --id notes --header Notes ask "Release notes?"` through `commandExample`, after the `pick` example (user answer: "Short sentence").

## Design decisions

- Split `parseQuestionCommand` into its quoted-token wrapper and an exported token-level dispatcher over the four kinds. The dispatcher takes the token slice for one segment and returns the existing parsed-question shape or a usage error, so a batch segment runs through exactly the same grammar and validation as a single command.
- A new `src/question-batch-command.ts` owns a pure `parseQuestionBatchCommand` that splits the token list at each reserved `--id`, reads `--header`, removes an `ask` segment's `--default <text>` into its prefill field, hands the remaining slice to the dispatcher, and checks the result with `validateBatchShape`. It lives in its own module because `src/question-command.ts` is already 175 lines and the 200-line limit is binding.
- The `--id` marker cannot collide with a bare-word option label: `parseOptionTail` already escapes flag-shaped labels with `--option`. Ids and headers are validated only by the batch validator, never restated here.
- Every malformed path returns the shared `QUESTION_USAGE` string verbatim; no panel is opened because a parse error returns before registration.
- `runQuestionCommand` and its private `registerQuestion` helper widen their parsed-input type to admit the batch result and pass it to `Questions.register`, so the new parse arm stays type-correct. The answer text still comes from the shared formatter; no second echo path is introduced.
- `isQuestionCommandLine` is also consumed by the ACP tool table to decide which final lines are commands, so adding `batch` to the regex is enough to recognize a batch there; no tool-table change is needed.
- The primer additions go in the existing `QUESTION_PRIMER` array at the stated positions; the usage line is appended as the last line of `QUESTION_USAGE`.

## Preserved behavior

1. Single `question ask`, `approve`, `choose`, and `pick` commands keep their syntax and answer format. Negative assertion: a single command must not return JSON object text or require `--id` or `--header`. Test that pins it: `src/question-command.test.ts` "registers a parsed pick question with its defaults and cap".

## Assumptions

1. Quoted-token splitting is already a pure function: `src/question-command.ts:36` `function words(input: string): string[] | undefined`.
2. Per-kind parsing is currently inline in one function: `src/question-command.ts:120` `export function parseQuestionCommand(` dispatches `choose`, `pick`, `ask`, and `approve` by token.
3. Flag-shaped option labels are escaped: `src/question-command.ts:48` `function parseOptionTail(` returns a choice for a bare token and refuses an unknown `--` token.
4. The shared usage text is one string constant: `src/question-command.ts:8` `export const QUESTION_USAGE = [`.
5. The primer is one string constant with examples appended through the shared helper: `src/question-command.ts:158` `export const QUESTION_PRIMER = [`.
6. Command-line extraction matches the four kinds today: `src/question-command.ts:134` `export function isQuestionCommandLine(line: string): boolean`.
7. The batch shape validator is pure and available: `src/shared/question-batch.ts` `validateBatchShape`.
8. The parser's result is passed to registration through one helper: `src/question-command.ts:142` `async function registerQuestion(` and `src/question-command.ts:152` `export function runQuestionCommand(`.
9. The command-line predicate is also used by the ACP tool table: `src/acp/tool-table.ts:65` `isCommandLine: (line) => isQuestionCommandLine(line),`.

## Existing functionality

1. The quoted tokenizer: `src/question-command.ts:36` `function words(input: string)`.
2. The per-kind parsers: `src/question-command.ts:73` `parseChooseCommand` and `src/question-command.ts:90` `parsePickCommand`.
3. The shared usage constant: `src/question-command.ts:8` `export const QUESTION_USAGE`.
4. The shared primer constant and example helper: `src/question-command.ts:158` `export const QUESTION_PRIMER` and `src/acp/command-example.ts` `commandExample`.
5. The shared choice and pick request validators: `src/shared/question-choice.ts:7` `validateChoiceRequest` and `src/shared/question-choice.ts:28` `validatePickRequest`.
6. The ACP tool table that reuses the command-line predicate: `src/acp/tool-table.ts:65` `isCommandLine: (line) => isQuestionCommandLine(line),`.

## Implementation steps

1. In `src/question-command.ts`, extract the token-level dispatch of the four kinds into an exported function that the existing `parseQuestionCommand` calls after tokenizing. Keep `parseQuestionCommand`'s return shape unchanged. Build command: `$janissary/scripts/run.mjs check-diff`; all existing command tests must pass.
2. Create `src/question-batch-command.ts` with the pure batch parser described above, importing the dispatcher and `validateBatchShape` directly with `.js` extensions. Route `question batch` from `parseQuestionCommand`, widen `registerQuestion` and `runQuestionCommand` to pass the batch result to `Questions.register`, and extend `isQuestionCommandLine` so a `question batch` line is recognized by both command lookup and the ACP tool table. Append the usage line as the last line of `QUESTION_USAGE`. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
3. Add the primer syntax line after the `pick` line, the sentence, and the example after the `pick` example. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Add the parser and usage/primer tests. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None found. This subplan changes command parsing and agent-facing text; no panel code is touched here.

## Tests

- New `src/question-batch-command.test.ts`: parses the Requirement 2 example, a batch with an `ask --default`, and a `pick` segment with `--max` and `--default` (Requirements 1, 2, 5); returns `QUESTION_USAGE` for every malformed case named in Requirement 10, including no segments, blank or duplicate ids, blank or over-long headers, and an invalid kind argument; a batch with one valid segment and one invalid segment returns usage rather than a partial parse (Requirement 4).
- `src/question-command.test.ts`: the usage text ends with the batch line (Requirement 11); the primer contains the exact syntax line, sentence, and example (Requirements 39, 42, 43); `extractQuestionCommand` finds a `question batch` line; the preserved-behavior test named above keeps passing.
- `src/acp/tool-table.test.ts`: its existing command-line predicate fixture keeps passing, and a `question batch` line is recognized as a command line so an agent's batch block is not treated as prose.
- An unregistered batch in a test with a stub manager opens no panel; the parser returns usage before any `Questions.register` call.

## Out of scope

1. Adding `question batch` to the command registry, native ACP inventory, or default roles; that is `let-one-question-call-ask-several-questions-at-once-13-command-inventory-and-echo.md`.
2. Terminal echo of a typed batch; that is the same following subplan.
3. The panel, MCP tool, specs, and help pages.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. End-to-end check at the parser boundary: in a test or a small script, feed the Requirement 2 example to `parseQuestionCommand` and confirm two segments with the right kinds and the `ask` prefill; feed a batch with a thirteen-code-point header and confirm the exact multi-line usage text comes back with no registration. A reader should find the usage line last and the primer example after the `pick` example.

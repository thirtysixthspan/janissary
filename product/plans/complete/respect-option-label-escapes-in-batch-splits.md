# Respect option-label escapes when splitting a question batch

**Complexity: 4/10** — ~20 added lines in 2 production files, 6 requirements, 7 test scenarios (p=4.87)

## Goal

The batch feature plan promises that a batch's reserved `--id` marker cannot collide with a flag-shaped option label escaped by `--option` (`product/plans/complete/let-one-question-call-ask-several-questions-at-once.md:59`). Today that promise fails: `parseQuestionBatchCommand` splits the token list at every `--id` before the shared per-kind dispatcher can consume the escape, so `question batch --id a --header A choose "Q" --option --id` is refused even though `question choose "Q" --option --id stable` is accepted. The fix makes escaped values stay inside their segment while leaving an unescaped `--id` as the segment marker.

## Requirements

1. "a token that is the value following an `--option`, `--description`, or `--default` flag is pushed into the current segment instead of starting a new one when it spells `--id`" — an `--option` value spelled `--id` reaches the parsed batch item as a choice label (review finding).
2. A `--description` value spelled `--id` reaches the parsed batch item as the preceding choice's description (review finding: same three-flag vocabulary).
3. A `--default` value spelled `--id` reaches the parsed batch item as that kind's default label (review finding: same three-flag vocabulary).
4. "keep the existing rule that an unescaped `--id` starts a segment" — an `--id` not consumed as a flag value still ends the current segment and begins the next (review finding).
5. "The existing malformed-batch cases in that file and the single-command option-escape tests in src/question-command.test.ts cover the behavior that must not move" — malformed batches still return `QUESTION_USAGE` verbatim and single commands still take literal flag-shaped labels after `--option` (review finding; `product/specs/agent-questions.md:15`).
6. "Use the same flag vocabulary the dispatcher in src/shared/question-single.ts already applies so the two parsers cannot drift" — the batch splitter and the dispatcher read one set of value-taking flags (review finding).

## Design decisions

- The value-taking flag vocabulary is defined once in `src/shared/question-single.ts`, beside `QUESTION_USAGE` and `dispatchQuestionTokens`, and exported for `src/question-batch-command.ts` to import. It lists `--default`, `--description`, `--max`, and `--option`: every flag whose following token the dispatcher consumes as a literal value. The dispatcher's own flag comparisons read the same set, so adding a value-taking flag to one parser means updating the shared vocabulary rather than a second local list (Requirement 6).
- `--max` is part of the vocabulary even though its numeric value cannot spell `--id`, because the dispatcher applies it (`src/shared/question-single.ts:86`) and omitting it would let the two parsers drift.
- The batch splitter tracks only the immediately preceding token. A token consumed as a flag value is appended to the current segment verbatim, whatever it spells; every other `--id` remains the segment marker. Per-kind parsing and validation stay in `dispatchQuestionTokens` and `parseSegment`, so the escape is honored by the parser that already understands it.
- The batch's own `--id` and `--header` flags keep their current handling; only values of per-kind flags are protected from splitting.
- `product/specs/agent-questions.md` states the user-visible escape rule. No help page changes: the command, flag, and key-binding syntax is unchanged, so nothing in `help/` describes a changed surface.

## Preserved behavior

1. An unescaped `--id` still starts a new batch segment. Negative assertion: two ordinary segments must not be merged into one question even when the first has option labels. Test: `src/question-batch-command.test.ts` "parses the two-segment example through the command parser".
2. A malformed batch still returns the shared usage text and opens no panel. Negative assertion: an escaped value must not turn an otherwise malformed batch into a parsed one or suppress the usage reply. Test: `src/question-batch-command.test.ts` "returns the shared usage text for a malformed batch: question batch --id a --header A choose \"Q\" \"\"".
3. A single `question choose` still takes a literal flag-shaped label after `--option`. Negative assertion: a label spelled like a flag must not be reinterpreted as that flag now that the vocabulary is shared. Test: `src/question-command.test.ts` "takes a literal label after --option even when it looks like a flag".
4. A batch `pick` segment keeps its `--max` and `--default` grammar. Negative assertion: protecting `--max`'s value from splitting must not change the parsed cap or defaults. Test: `src/question-batch-command.test.ts` "parses a pick segment with a cap and a default".

## Assumptions

1. The token after `--option` or `--description` is consumed as a literal value with no flag-shape check: `src/shared/question-single.ts:36` `function parseOptionTail`.
2. A choose `--default` value is taken literally: `src/shared/question-single.ts:66` `if (tokens[index]?.toLowerCase() === '--default')`.
3. A pick `--max` and `--default` values are taken literally: `src/shared/question-single.ts:86` `if (flag === '--max')`.
4. Every `--id` token currently starts a segment: `src/question-batch-command.ts:33` `if (token.toLowerCase() === '--id')`.
5. An `ask` segment's prefill uses the same `--default` flag: `src/question-batch-command.ts:15` `rest[2]?.toLowerCase() === '--default'`.
6. The spec already documents quoted flags as escapes via `--option`: `product/specs/agent-questions.md:11` "`--option` introduces a label that starts with `--`, because quoting a flag does not escape it".
7. The batch parser and the dispatcher already share a module for the usage text and parsed types: `src/question-batch-command.ts:1` `import { dispatchQuestionTokens, QUESTION_USAGE } from './shared/question-single.js'`.
8. `src/question-batch-command.ts` is 51 lines and `src/shared/question-single.ts` is 118 lines, both below the 200-line `max-lines` limit, so no module extraction is needed.

## Existing functionality

1. The per-kind token dispatcher that owns the flag grammar: `src/shared/question-single.ts:108` `dispatchQuestionTokens`.
2. The shared usage text returned for every malformed form: `src/shared/question-single.ts:5` `QUESTION_USAGE`.
3. Flag-aware option-tail parsing with literal escapes: `src/shared/question-single.ts:36` `parseOptionTail`.
4. Conversion of one segment slice into a batch item: `src/question-batch-command.ts:7` `parseSegment`.
5. Batch-level id and header validation after parsing: `src/shared/question-batch.ts` `validateBatchShape`, called at `src/question-batch-command.ts:49`.
6. An existing single-command escape test to mirror for batches: `src/question-command.test.ts:62` "takes a literal label after --option even when it looks like a flag".
7. The spec paragraph describing batch command syntax: `product/specs/agent-questions.md:15`.

## Implementation steps

Every step's build command is `$janissary/scripts/run.mjs check-diff`.

1. **Shared value-flag vocabulary.** In `src/shared/question-single.ts`, export `QUESTION_VALUE_FLAGS` as a read-only set of the value-taking flags `--default`, `--description`, `--max`, and `--option`, and route the dispatcher's flag comparisons in `parseOptionTail`, `parseChooseCommand`, and `parsePickCommand` through one small flag recognizer backed by that set. Keep the existing rejection of unknown `--`-prefixed tokens and every parse result byte-for-byte the same. Build: `$janissary/scripts/run.mjs check-diff`.
2. **Escape-aware batch splitting.** In `src/question-batch-command.ts`, import `QUESTION_VALUE_FLAGS` and replace the `for...of` segment loop with an indexed loop that remembers whether the previous token was a value-taking flag. When it was, append the token to the current segment even if it spells `--id`; otherwise keep the current `--id` boundary, the refusal of tokens before any segment, and the push of ordinary tokens. Leave `parseSegment`, the `validateBatchShape` call, and the returned shapes untouched. Build: `$janissary/scripts/run.mjs check-diff`.
3. **Spec.** Extend the `question batch` paragraph of `product/specs/agent-questions.md` with the user-visible rule that a label, description, or default introduced by its own flag may literally spell `--id`, while an unescaped `--id` still starts the next segment. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. The change is confined to command-line token parsing; no panel, control, layout, focus rule, or key binding is added or altered.

## Tests

- `src/question-batch-command.test.ts`: a `choose` segment declaring `--option --id` parses with a choice labelled `--id` (Requirement 1); a `--description --id` value becomes that choice's description (Requirement 2); a `--default --id` paired with `--option --id` parses with `--id` as the default (Requirement 3); an unescaped `--id` immediately after an escaped label still starts a second segment (Requirement 4). The existing `it.each` malformed cases and `src/question-command.test.ts`'s `--option --default` escape case keep passing unchanged (Requirement 5).

## Out of scope

1. A segment id or header whose value itself spells `--id`; the finding names only per-kind flag values.
2. Changes to single-command grammar, `QUESTION_USAGE`, the primer, role inventories, or answer validation.
3. Help page edits, since no command, flag, or key binding changed.
4. Any edit under `documentation/user-documentation/` or `documentation/developer-documentation/`.
5. A PR description correction; the finding calls for none.
6. New modules or a rewrite of per-kind parsing beyond the shared flag vocabulary.

## Verification

1. `$janissary/scripts/run.mjs check-diff`
2. In a shell tab, type `question batch --id release --header Release choose "Release?" --option --id --id notes --header Notes ask "Notes?"`. A panel opens with a `choose` step whose options include one literally labelled `--id`, followed by a `Notes` step; no usage text appears. Choose `--id`, press **Next**, type an answer, and press **Submit**: the terminal shows one JSON object with `"release":"--id"`. A failure looks like the five-line usage text with no panel, or a `Notes` header rendered inside the first step.
3. Type `question batch --id a --header A choose "Q" --option --id` and confirm it still opens a single-step panel with the escaped label, proving an escaped `--id` at the end of a batch is not mistaken for a new marker.
4. Type `question batch --id a --header A choose "Q" --id` and confirm the shared usage text appears and no panel opens, proving a trailing unescaped marker still leaves a malformed segment.

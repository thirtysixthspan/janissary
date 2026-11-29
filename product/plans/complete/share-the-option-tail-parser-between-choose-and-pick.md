# Share the option-tail parser between choose and pick

**Complexity: 4/10** — ~26 added production lines, 1 edited file, 9 requirements and 6 test scenarios (p=4.95).

## Goal

Remove the second copy of the option-tail token walk introduced for `question pick` so `choose` and `pick` parse option labels, `--option`, and `--description` through one pure helper. The two commands keep their own leading flags and still produce the same result they do today.

## Requirements

1. One pure helper walks the option tail from a given token index and returns either the ordered `QuestionChoice[]` or an invalid result.
2. The helper treats the token after `--option` as a literal label even when it looks like a flag.
3. The helper attaches a `--description` to the choice immediately before it and rejects a second description for the same choice.
4. The helper rejects any other token beginning with `--` in the option tail.
5. `question choose` still accepts a single `--default` immediately after the question and no other leading flag.
6. `question pick` still accepts `--max` once and repeated `--default` flags before the option tail.
7. Each parser hands the helper's choices to its own existing validator and returns the same result shape as before.
8. Neither command's accepted grammar nor `QUESTION_USAGE` changes, including the two published syntax lines.
9. A regression test feeds the same option tail to a `question choose` and a `question pick` command and asserts the resulting choices and descriptions are identical.

## Design decisions

- The helper is a local function in `src/question-command.ts`, named `parseOptionTail`, taking `(tokens: string[], start: number)`. The Proposal asks for one helper in that file, and the file is 188 lines, so a ~22-line helper stays under the 200-line `max-lines` limit; no new module is needed.
- The helper returns `QuestionChoice[] | undefined`, where `undefined` means invalid grammar. Both callers already map every validation failure to `{ error: QUESTION_USAGE }`, so each maps this signal the same way. Keeping the helper local means it can stay pure without importing `QUESTION_USAGE` from the file that imports it, which would be a cycle.
- The helper body is moved, not rewritten: it keeps the existing case-insensitive flag comparisons, the shared `choices.at(-1)` description target, and the `token.startsWith('--')` rejection. Only the surrounding function boundary and the return value change.
- Each parser keeps its own leading flags in place. `parseChooseCommand` keeps its single optional `--default` and starts the walk after it; `parsePickCommand` keeps its `--max`/`--default` loop and starts the walk wherever that loop breaks. The helper sees only the remaining tokens.
- No validator, tokenizer, usage string, primer, help page, or spec text changes. This is an internal consolidation with no user-visible behavior change.

## Preserved behavior

1. `question choose` with one `--default` still registers that default and must not drop or duplicate it; `src/question-command.test.ts` "parses a choose question with and without a default".
2. `question pick` with `--max` and repeated `--default` still registers the cap and each default in declaration order and must not merge or reorder them; `src/question-command.test.ts` "parses a cap, repeated defaults, and descriptions in declaration order".
3. `--option` still introduces a flag-looking label and must not be parsed as a flag; `src/question-command.test.ts` "takes a literal label after --option even when it looks like a flag".
4. A repeated `--description` for one option still returns usage and must not overwrite the first description; `src/question-command.test.ts` "rejects malformed choose command: %s".
5. An unknown `--foo` token in the option tail still returns usage and must not be kept as a label; `src/question-command.test.ts` "rejects an unknown flag with usage".
6. Each published grammar line is still present in `QUESTION_USAGE` and must not be reworded; `src/question-command.test.ts` "publishes the pick grammar in the usage text".

## Assumptions

1. `src/question-command.ts:59` and `src/question-command.ts:108` contain byte-identical option-tail loops with the same `--option`, `--description`, and bare `--` branches.
2. `src/question-command.ts:8` defines `QUESTION_USAGE` in the same module, so a local helper can stay pure and need no usage-text parameter.
3. `src/question-command.ts:188` is 188 lines and `eslint.config.mjs:62` sets `max-lines` to 200, so a local helper fits without extracting a new module.
4. `src/question-command.ts:3` already imports `QuestionChoice` from `./protocol/tab.js`, so the helper needs no new type import.
5. `src/question-command.ts:6` already imports both `validateChoiceRequest` and `validatePickRequest`, so each parser can pass the helper's result straight to its validator.
6. `src/question-command.test.ts:1` uses vitest `describe`/`it`/`expect` in a colocated server test, the style the regression case follows.

## Existing functionality

1. `src/question-command.ts:36` `words` tokenizes command input and drops quoting information, which is why `--option` is the only flag-value escape.
2. `src/question-command.ts:48` `parseChooseCommand` already owns choose's single leading `--default`.
3. `src/question-command.ts:84` `parsePickCommand` already owns pick's leading `--max` and repeated `--default` loop.
4. `src/shared/question-choice.ts:7` `validateChoiceRequest` already validates and normalizes choose choices and defaults.
5. `src/shared/question-choice.ts:28` `validatePickRequest` already validates and normalizes pick choices, defaults, and cap.
6. `src/question-command.ts:8` `QUESTION_USAGE` is the single error text both parsers return on any failure.

## Implementation steps

Land two checkpoints in order. Each leaves the tree green; the build and green-tree check for every checkpoint is `$janissary/scripts/run.mjs check-diff`. Use `.js` relative imports in `src/`; this change adds no imports. If a file would pass 200 lines, extract a focused module instead of compacting code.

1. **Add the pure helper.** In `src/question-command.ts`, add `parseOptionTail(tokens, start): QuestionChoice[] | undefined` above `parseChooseCommand`. Move the body of one duplicated loop into it verbatim — the `--option` literal-label branch, the single `--description` branch, the bare `--` rejection, and the bare-label push — returning the accumulated choices, or `undefined` on any invalid form. Do not change flag matching, order, or validation semantics. Run `$janissary/scripts/run.mjs check-diff`.

2. **Route both parsers through it.** In `parseChooseCommand`, delete the local `choices` array and the inline loop; after the existing single `--default` handling, call `parseOptionTail(tokens, index)`, map `undefined` to `{ error: QUESTION_USAGE }`, and pass the resulting array to `validateChoiceRequest` as before. In `parsePickCommand`, make the same substitution after its existing `--max`/`--default` loop and pass the array to `validatePickRequest`. Leave both leading-flag blocks, both validator calls, and both return shapes untouched. Confirm the file is still under 200 lines. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

None. This change moves parsing code between functions in one server module; it adds or changes no user interface surface, control, state, or key binding.

## Tests

- `src/question-command.test.ts`: requirement 9. Add one case that builds the same option tail — an `--option` label followed by a `--description`, then an ordinary label with its own `--description`, then a trailing label — and feeds it to `question choose "Release?" …` and `question pick "Release?" …`. Assert each parse's full result (kind, question, choices) and assert the two `choices` arrays are equal, pinning identical labels and descriptions.
- Keep the existing `src/question-command.test.ts` malformed-flag and repeated-description tables for both forms unchanged; they pin requirements 3, 4, 5, and 6 and must still pass (Preserved 3–5).
- Keep the existing default/cap cases and the two usage-text assertions unchanged; they pin Preserved 1, 2, and 6.
- No new test file: the change is covered by the existing colocated server suite.

## Out of scope

- Changing the accepted grammar, flag names, case sensitivity, or any text in `QUESTION_USAGE`, `QUESTION_PRIMER`, help pages, or specs.
- Changing `validateChoiceRequest`, `validatePickRequest`, the tokenizer, or the shape of parsed results.
- Extracting a new module: a local helper fits under the 200-line limit.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then, in the running app, type `question choose "Release?" --option --default --description "Flag label" stable --description "Stable release" beta` on a tab's command line and verify the panel shows three options — `--default` described as “Flag label”, `stable` as “Stable release”, and `beta` — in that order. Repeat with `question pick "Release?" ` followed by the identical tail and verify the same three options and descriptions, with no default or cap selected. Finally type `question choose "Release?" --foo stable` and verify usage text is returned and no panel opens. A mismatch between the two panels, or an option accepted where usage was expected, means the helper was not wired into both parsers.

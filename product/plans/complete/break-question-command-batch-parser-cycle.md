# Break the circular import between the question command and the batch parser

**Complexity: 5/10** — ~120 added lines, 2 existing files edited, 11 requirements (p=5.573)

## Goal

The question command entry and the new batch parser currently import from each other: the batch parser takes `dispatchQuestionTokens` and `QUESTION_USAGE` from `src/question-command.ts`, while that entry imports `parseQuestionBatchCommand` back. The bindings happen to be safe only because they are read inside functions at call time. Lift the shared dispatcher, usage text, and single-question parsed types into a neutral module so both entry points import in one direction only, with no change to command behavior or to the public surface existing callers rely on.

## Requirements

1. `src/question-command.ts` and `src/question-batch-command.ts` form a one-way import graph rather than a two-module cycle (finding: "leaving a two-module cycle whose bindings are safe only because they are read inside functions at call time").
2. The dispatcher, usage text, and parsed-question types move into one neutral module that imports from neither command module (Proposal: "Extract `dispatchQuestionTokens`, `QUESTION_USAGE`, and the single-question parsed types (`ParsedQuestion`, `ParsedChooseQuestion`, `ParsedPickQuestion`, `ParsedSingleQuestion`) from `src/question-command.ts` into a new neutral module such as `src/shared/question-single.ts`").
3. Both entry points take the shared symbols from the neutral module (Proposal: "then import them from there in both `src/question-command.ts` and `src/question-batch-command.ts`").
4. `src/question-command.ts` keeps `parseQuestionCommand`, `runQuestionCommand`, `isQuestionCommandLine`, and `QUESTION_PRIMER` as its top-level entry (Proposal: "keep `parseQuestionCommand`, `runQuestionCommand`, `isQuestionCommandLine`, and `QUESTION_PRIMER` as the top-level entry in `src/question-command.ts`").
5. `QUESTION_USAGE` stays exported from `src/question-command.ts` with byte-identical text, including its last line (finding: "Preserve the existing public exports and parsing behavior").
6. `dispatchQuestionTokens` stays exported from `src/question-command.ts` (finding: "Preserve the existing public exports and parsing behavior").
7. `ParsedSingleQuestion` stays exported as a type from `src/question-command.ts` (finding: "Preserve the existing public exports and parsing behavior").
8. Parsing results and usage errors are unchanged for both single and batch commands (Proposal: "with no command behavior change").
9. `src/commands/question.ts`, `src/acp/tool-table.ts`, and `web/src/plugins/shell/markdown-block.test.ts` keep their current import statements and behavior (finding: "callers such as `src/commands/question.ts`, `src/acp/tool-table.ts` and `web/src/plugins/shell/markdown-block.test.ts` see no change").
10. `src/question-command.test.ts` and `src/question-batch-command.test.ts` pass unchanged, without edits to either file (Proposal: "confirm the tests in `src/question-command.test.ts` and `src/question-batch-command.test.ts` pass unchanged").
11. The documented out-of-band circular-import check no longer reports the two-module cycle (Proposal: "Verify with the repository's documented out-of-band circular-import check that no cycle remains").

## Design decisions

- A new `src/shared/question-single.ts` holds `QUESTION_USAGE`, the four parsed-question types, the private `parseOptionTail`/`parseChooseCommand`/`parsePickCommand` helpers, and the exported `dispatchQuestionTokens`. Its only imports are protocol types and the shared choice validators, so neither command module is reachable from it.
- The code is moved verbatim. No parsing branch, validation call, error string, or return shape is rewritten, which keeps every existing parse result byte-identical.
- `src/question-command.ts` keeps the quoted-token wrapper `words`, `parseQuestionCommand`, `extractQuestionCommand`, `registerQuestion`, `runQuestionCommand`, and `QUESTION_PRIMER`. The token wrapper stays with the entry because only the entry needs it.
- The three symbols that were public on `src/question-command.ts` stay public through alias declarations: `export const QUESTION_USAGE = singleQuestionUsage;` and `export const dispatchQuestionTokens = dispatchSingleQuestionTokens;`, plus `export type ParsedSingleQuestion = SingleParsedQuestion;`. No `export ... from` is used, so the enforced direct-import rule (`eslint.config.mjs:150`) holds. `unicorn/prefer-export-from` would still ask for a re-export, so each value alias carries the same targeted `// eslint-disable-next-line unicorn/prefer-export-from -- no-restricted-syntax forbids re-exports here; keep the existing import path by assignment` comment `src/file-read/read.ts:9` already uses for this exact conflict.
- `src/question-batch-command.ts` imports the dispatcher and usage from the neutral module instead of from the command entry. The only remaining edge between the two command modules is `question-command.ts → question-batch-command.ts`.
- madge already reports hundreds of cycles, most of them type-only, so success means the specific `question-command.ts > question-batch-command.ts` entry disappears rather than a zero total.
- No spec, help, or documentation page changes: the fix is internal structure with no observable behavior.

## Preserved behavior

1. Single `ask`, `approve`, `choose`, and `pick` commands keep returning the same parsed shapes and the same usage error text. Negative assertion: none of these commands may start producing batch-shaped results or route through the batch parser. Test that pins it: `src/question-command.test.ts` "registers a parsed pick question with its defaults and cap".
2. A `question batch` command keeps returning the same per-segment parsed shape and the shared usage text for every malformed case. Negative assertion: batch parsing must not get a second usage string or skip `validateBatchShape`. Test that pins it: `src/question-batch-command.test.ts` "parses the two-segment example through the command parser".
3. `QUESTION_USAGE` keeps its exact multi-line text and its exported name on `src/question-command.ts`. Negative assertion: no second usage constant may be introduced and the last line must remain the batch syntax line. Test that pins it: `src/question-command.test.ts` "ends with the batch line".
4. The ACP tool table keeps the same question-line predicate and primer. Negative assertion: `isQuestionCommandLine` and `QUESTION_PRIMER` must not change value or move out of `src/question-command.ts`. Test that pins it: `src/question-command.test.ts` "teaches the labelled block rule and keeps the no-trailing-command rule".
5. The web shell still renders the full multi-line question usage after a malformed pick command. Negative assertion: `parseQuestionCommand` must stay importable from `@shared/question-command` and must keep returning the same usage error. Test that pins it: `web/src/plugins/shell/markdown-block.test.ts` "draws the full multi-line question usage after a malformed pick command".

## Assumptions

1. `src/question-command.ts:127` `export function dispatchQuestionTokens` is the token-level dispatcher both modules use.
2. `src/question-command.ts:10` `export const QUESTION_USAGE` is the single usage string both modules return.
3. `src/question-command.ts:39` `export type ParsedSingleQuestion` is the only one of the four parsed types that is currently public.
4. `src/question-batch-command.ts:1` `import { dispatchQuestionTokens, QUESTION_USAGE } from './question-command.js';` is the back edge of the cycle.
5. `src/question-command.ts:3` `import type { ParsedBatchQuestion } from './question-batch-command.js';` is the forward edge of the cycle.
6. `eslint.config.mjs:136` documents the working cycle check as `npx madge --circular --extensions ts,tsx src`.
7. `eslint.config.mjs:150` `'no-restricted-syntax'` rejects `ExportNamedDeclaration[source]`, so no `export ... from` line may be added.
8. `src/shared/question-choice.ts:9` `validateChoiceRequest` and `src/shared/question-choice.ts:30` `validatePickRequest` are pure and already shared by the single-question parser.
9. `web/tsconfig.json:14` `"@shared/*": ["../src/*"]` makes `@shared/question-command` resolve to `src/question-command.ts`, so the web test's import must keep working.
10. A baseline madge run reports 371 cycles, including entry 48 `question-command.ts > question-batch-command.ts`.

## Existing functionality

1. The shared choice and pick request validators: `src/shared/question-choice.ts:9` `validateChoiceRequest` and `src/shared/question-choice.ts:30` `validatePickRequest`.
2. The quoted-token wrapper remains in the entry: `src/question-command.ts:43` `function words(input: string)`.
3. The batch shape validator: `src/shared/question-batch.ts:35` `validateBatchShape`.
4. The primer example helper: `src/acp/command-example.ts` `commandExample`.
5. The documented cycle checker: `eslint.config.mjs:136` `npx madge --circular --extensions ts,tsx src`.

## Implementation steps

1. Create `src/shared/question-single.ts`. Move in `QUESTION_USAGE`, the four parsed-question types (exporting only `ParsedSingleQuestion`), the private `parseOptionTail`, `parseChooseCommand`, and `parsePickCommand`, and the exported `dispatchQuestionTokens`. Bring along only the imports those functions need: `QuestionKind` and `QuestionChoice` types plus `validateChoiceRequest` and `validatePickRequest`. Keep every function body, literal string, and return shape exactly as it was. Build command: `$janissary/scripts/run.mjs check-diff`; at this checkpoint the existing tests still pass with the original definitions untouched.
2. Change `src/question-batch-command.ts:1` so `dispatchQuestionTokens` and `QUESTION_USAGE` are imported from `./shared/question-single.js` with `.js` extensions, leaving its own `ParsedBatchQuestion`, `parseSegment`, and `parseQuestionBatchCommand` in place. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `src/question-command.ts`, remove the moved constant, types, and helpers, then import the dispatcher, usage text, and type from `./shared/question-single.js` under local aliases. Re-expose them as public aliases with the targeted `unicorn/prefer-export-from` disable comment described in Design decisions, so the module's public surface and every existing import path are unchanged. Drop type imports no longer used by the remaining code. Leave `words`, `parseQuestionCommand`, `extractQuestionCommand`, `registerQuestion`, `runQuestionCommand`, and `QUESTION_PRIMER` where they are. Build command: `$janissary/scripts/run.mjs check-diff`; the unchanged `src/question-command.test.ts` and `src/question-batch-command.test.ts` must both pass.
4. Add `src/shared/question-single.test.ts` as described under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None found. This change moves parser code between server modules; no command, flag, panel, key binding, or agent-facing text is added or altered.

## Tests

- New `src/shared/question-single.test.ts`, following the `src/shared/question-choice.test.ts` style: `dispatchQuestionTokens` returns the same shapes as `parseQuestionCommand` for representative `choose`, `pick`, `ask`, and `approve` token slices, and returns the neutral module's `QUESTION_USAGE` for a malformed slice (Requirements 2, 4, 8); the neutral module's `QUESTION_USAGE` equals the one re-exported by `src/question-command.ts` (Requirements 5, 8).
- `src/question-command.test.ts` and `src/question-batch-command.test.ts` stay byte-for-byte unchanged and keep passing (Requirements 4, 5, 6, 7, 10).
- `web/src/plugins/shell/markdown-block.test.ts` stays unchanged and keeps passing (Requirement 9).
- The cycle check in Verification covers Requirement 11. There are no new tests of documentation.

## Out of scope

1. Adding a cycle-detection script, test, or CI gate; the documented madge command is used as-is.
2. Editing `product/specs/`, `help/`, `documentation/user-documentation/`, or `documentation/developer-documentation/`.
3. Changing `parseQuestionBatchCommand`, `validateBatchShape`, `Questions.register`, or the primer text.
4. Migrating any caller to import from the neutral module; every existing importer keeps its current path.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. Run `npx --yes madge --circular --extensions ts,tsx src` and confirm the baseline entry `question-command.ts > question-batch-command.ts` no longer appears; a count one lower than the baseline 371 is expected, and other pre-existing entries remain.
3. Read the import headers of `src/shared/question-single.ts`, `src/question-command.ts`, and `src/question-batch-command.ts`: the neutral module must import from neither command module, the batch parser must import dispatcher and usage from the neutral module, and the command entry must still export `QUESTION_USAGE`, `dispatchQuestionTokens`, and `ParsedSingleQuestion`.
4. Run `npx vitest run --project server src/question-command.test.ts src/question-batch-command.test.ts src/shared/question-single.test.ts` and confirm every case passes without either existing test file having been edited.

# Import question-single symbols from their defining module

**Complexity: 3/10** — ~3 added production lines, 1 file, 8 requirements, 6 scenarios, 0 new units (p=4.44)

## Goal

The question command module re-exports three symbols from the question-single module by constant assignment, and two `eslint-disable` comments silence the rule that forbids those re-exports. The imports guideline requires each symbol to be imported from the module that defines it, so the command module becomes a second public path that defeats the guideline and invites later callers to copy the shortcut. This change removes the aliases and the suppressions, points every importer at the defining module, and leaves the question command's behavior unchanged.

## Requirements

1. The command module `src/question-command.ts` exports no `QUESTION_USAGE`, no `dispatchQuestionTokens`, and no `ParsedSingleQuestion`.
2. The command module contains no `eslint-disable` comment.
3. The command module imports `QUESTION_USAGE` and `dispatchQuestionTokens` from `./shared/question-single.js` and uses those names where it used the aliases.
4. Every test and web importer that took `QUESTION_USAGE` through `./question-command.js` or `@shared/question-command` imports it from its defining module, `src/shared/question-single.ts`.
5. The web importer reaches the defining module through the `@shared` alias as `@shared/shared/question-single`, because `@shared/*` maps to `src/*`.
6. The usage text, the parse results, and the registered question for every existing command stay identical; no runtime output changes.
7. The parity test in `src/shared/question-single.test.ts` that asserts `QUESTION_USAGE` is the same string the command entry exposes is replaced by a check that the usage text is the neutral module's own first line, because a single definition makes the parity assertion trivially true.
8. No file under `src/` or `web/src/` exceeds the 200-line `max-lines` limit after the change.

## Design decisions

- The question-single module is the single definition of the question usage text and of the single-question dispatcher. Importers name it directly; no alias or barrel stands in for it. This follows `ai/guidelines/imports-and-barrel-files.md`.
- The command module keeps `parseQuestionCommand`, `runQuestionCommand`, `QUESTION_PRIMER`, and the other symbols it owns; only the three forwarded names leave it.
- The parity test is replaced rather than deleted so the file still asserts something about the usage text, which now belongs to the neutral module alone. Its behavioral dispatch-versus-entry test stays, because it still compares the dispatcher with the command entry's parse result.
- The type alias `ParsedSingleQuestion` is imported as a type from the defining module, because the command module uses it only inside its own union type.

## Preserved behavior

1. The command entry's parse result for a single question equals the dispatcher's result for the same tokens. The negative assertion is that no parse result differs between the two paths. Pinned by `src/shared/question-single.test.ts`, test `dispatches a choose slice exactly as the command entry does`.
2. A malformed single question returns the usage text, and the command entry returns that same text without registering a question. The negative assertion is that a malformed command never calls `register`. Pinned by `src/question-command.test.ts`, test `returns usage without registering a malformed pick`.
3. The usage text ends with the batch line. The negative assertion is that the batch line is never dropped from the usage. Pinned by `src/question-command.test.ts`, test `ends with the batch line`.
4. The web transcript renders the full usage text with its placeholders literal. The negative assertion is that no placeholder is swallowed as HTML. Pinned by `web/src/shared/transcript/markdown.test.ts`, test `renders the full multi-line question usage with its pick line and placeholders literal`.

## Assumptions

1. `src/question-command.ts:7-17` imports the three symbols from `'./shared/question-single.js'` and re-exports them through `export const QUESTION_USAGE = singleQuestionUsage;`, `export const dispatchQuestionTokens = dispatchSingleQuestionTokens;`, and `export type ParsedSingleQuestion = SingleParsedQuestion;`, each preceded by an `eslint-disable-next-line unicorn/prefer-export-from` comment.
2. `web/tsconfig.json:14` and `web/vite.config.ts:51` map `@shared` to `src/`, so `@shared/shared/question-single` resolves to `src/shared/question-single.ts`, the same way `web/src/shared/command-availability.ts:2` resolves `@shared/shared/command-matching`.
3. `src/question-batch-command.ts:1` already imports `dispatchQuestionTokens` and `QUESTION_USAGE` directly from `'./shared/question-single.js'`, so the defining module is already a valid import target from the batch module.
4. `src/acp/tool-table.test.ts:2-9` uses `importOriginal` with `typeof QuestionCommand` and no direct reference to the three forwarded names, so it is unaffected by their removal.
5. `src/acp/tool-table.ts:2` imports only `isQuestionCommandLine` and `QUESTION_PRIMER` from the command module, which keep their exports.

## Existing functionality

1. The direct-import form used by `src/question-batch-command.ts:1`, `import { dispatchQuestionTokens, QUESTION_USAGE, QUESTION_VALUE_FLAGS } from './shared/question-single.js';`, is the mechanism the command module adopts.
2. The `@shared/shared/<module>` alias form used by `web/src/shared/command-availability.ts:2`, `@shared/shared/command-matching`, is the mechanism the web test adopts.
3. The `.js`-suffixed relative import in `src/question-command.ts` is the NodeNext form the server side already uses.

## Implementation steps

1. In `src/question-command.ts`, import `QUESTION_USAGE`, `dispatchQuestionTokens`, and the `ParsedSingleQuestion` type from `./shared/question-single.js` as ordinary names, delete the two `eslint-disable-next-line` comments and the three alias statements, and use the imported names at the existing call sites in `parseQuestionCommand` and in the `ParsedQuestionCommand` union. Run `$janissary/scripts/run.mjs check-diff` after this step.
2. In `src/question-command.test.ts`, remove `QUESTION_USAGE` from the named import of `./question-command.js` and import it from `./shared/question-single.js`. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/question-batch-command.test.ts`, split the `./question-command.js` import so `QUESTION_USAGE` comes from `./shared/question-single.js`. Run `$janissary/scripts/run.mjs check-diff`.
4. In `web/src/shared/transcript/markdown.test.ts`, change the `@shared/question-command` import of `QUESTION_USAGE` to `@shared/shared/question-single`. Leave `web/src/plugins/shell/markdown-block.test.ts`, which imports `parseQuestionCommand` from the command module, unchanged. Run `$janissary/scripts/run.mjs check-diff`.
5. In `src/shared/question-single.test.ts`, drop the `QUESTION_USAGE as entryUsage` alias from the `../question-command.js` import, keep `parseQuestionCommand` there, and replace the `describe('QUESTION_USAGE')` parity case with a case asserting the usage text begins with `Usage: question ask "<question>"`. Run `$janissary/scripts/run.mjs check-diff`.
6. Remove the entry from `./product/backlog/pull-request.md` as the task file requires, then run `$janissary/scripts/run.mjs check-diff` once more.

## User interface

None. The change alters no rendered surface; the transcript usage text is asserted unchanged by the existing web test.

## Tests

No new behavior is added, so no new test case is required beyond the parity-test replacement. The existing tests pin the preserved behavior:

- `src/shared/question-single.test.ts`: the dispatch-versus-entry cases (Requirement 6, Preserved behavior 1) and the replaced usage-text case (Requirement 7).
- `src/question-command.test.ts`: the usage tests, including `ends with the batch line` (Requirement 6, Preserved behavior 3), and `returns usage without registering a malformed pick` (Preserved behavior 2).
- `src/question-batch-command.test.ts`: `returns usage without registering a malformed batch`, which imports `QUESTION_USAGE` from the defining module after Step 3 (Requirement 4).
- `web/src/shared/transcript/markdown.test.ts`: `renders the full multi-line question usage with its pick line and placeholders literal` (Requirement 5, Preserved behavior 4).

Requirement 1 and Requirement 2 are checked by reading the command module and by the lint rule that forbids re-exports in `src/`, which `check-diff` runs.

## Out of scope

- Any change to `src/shared/question-single.ts` itself or to the usage text.
- Any other re-export or barrel in the repository; the rule in `ai/guidelines/imports-and-barrel-files.md` already covers them.
- The other backlog entries in `./product/backlog/pull-request.md`.
- Documentation under `documentation/`, which `update-documentation.md` owns.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must be green.

Manual check, reading-based: open `src/question-command.ts` and confirm the top of the file imports `QUESTION_USAGE`, `dispatchQuestionTokens`, and `ParsedSingleQuestion` from `./shared/question-single.js` with no `export` statement naming any of them and no `eslint-disable` comment. Then run `grep -rn "question-command" src web/src` and confirm that no line imports `QUESTION_USAGE` or `dispatchQuestionTokens` from a question-command path, and that the only remaining `@shared/question-command` importer is `web/src/plugins/shell/markdown-block.test.ts`, which imports `parseQuestionCommand`. A failure looks like any remaining `export const QUESTION_USAGE` line in the command module or any importer still naming the command module for the forwarded symbols.

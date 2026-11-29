# Parse the question pick command

**Complexity: 7/10** — ~55 added lines across 5 production files, 23 requirements, 26 test scenarios (p=6.71)

Source plan: add-a-multi-select-checkbox-question-to-the-question-tool.md
Depends on: add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md, add-a-multi-select-checkbox-question-to-the-question-tool-2-pick-request-validation.md

## Goal

Teach the pure command parser the `question pick` grammar and publish the form everywhere commands are discovered. A well-formed command registers a pending question on the issuing tab; every malformed form returns `QUESTION_USAGE` and registers nothing. This subplan owns the grammar, the shared usage line, the agent primer, the command match and forms, the role inventories, and the command-table row. The checkbox panel, the MCP kind, the prose help pages, and the specs arrive in later subplans.

## Requirements

1. Per the feature text, a well-formed `question pick "<question>" <option> [<option> …]` registers a pending question on the issuing tab (source requirement 1).
2. Per the user's answer "Same as choose" (source requirement 12), a `pick` with a blank question returns the shared usage text and opens no panel.
3. Per "Same as choose" (source requirement 13), a `pick` with zero options returns the shared usage text and opens no panel.
4. Per "Same as choose" (source requirement 14), a `pick` with a blank label returns the shared usage text and opens no panel.
5. Per "Same as choose" (source requirement 15), a `pick` with a duplicate label returns the shared usage text and opens no panel.
6. Per "Same as choose" (source requirement 16), a `pick` using the reserved label `Type your own answer` returns the shared usage text and opens no panel.
7. Per "Same as choose" (source requirement 17), an unknown flag-shaped token in a `pick` command returns the shared usage text and opens no panel.
8. Per the scope extra chosen by the user (source requirement 25), a `--description <text>` after an option attaches a description shown beneath that option's checkbox.
9. Per the scope extra chosen by the user (source requirement 26), a repeatable `--default <label>` starts each named label checked.
10. Per the user's answer "Before options" (source requirement 29), the grammar is `question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...`.
11. Per "Before options" (source requirement 30), a `--max` or `--default` after the first option returns the shared usage text and opens no panel.
12. Per "Before options" (source requirement 31), `--option <label>` introduces a label that starts with `--`.
13. Per the user's answer "Strict" (source requirement 32), a `--max` that is not a whole number of at least 1 returns the shared usage text.
14. Per "Strict" (source requirement 33), a repeated `--max` returns the shared usage text.
15. Per "Strict" (source requirement 34), a `--default` naming an undeclared label returns the shared usage text.
16. Per "Strict" (source requirement 35), the same `--default` given twice returns the shared usage text.
17. Per "Strict" (source requirement 36), more `--default` labels than `--max` returns the shared usage text.
18. Per "Strict" (source requirement 37), a `--max` above the option count is accepted.
19. Per the user's answer "Mirror choose" (source requirement 51), `QUESTION_USAGE` gains the exact line `       question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...` after the `choose` line.
20. Per the feature text (source requirement 57), `QUESTION_PRIMER` teaches the `pick` syntax, includes a `pick` example, and states that a JSON-list answer is the checked labels.
21. Per source requirement 57, the command match and samples, the application-command forms, the native ACP vocabulary, and the `ask` and `tell` role grants list `question pick`.
22. Per source requirement 57, the in-app command table has a `question pick` row after `question choose`, and the hard-coded question form list in `src/commands.test.ts` includes it.
23. Per source requirement 57, the native vocabulary grows from 27 to 28 and the two hard-coded length assertions read 28.

## Design decisions

- Add `parsePickCommand` beside `parseChooseCommand` in `src/question-command.ts`, which has 116 lines (106 after skipping blanks). The parser, one usage line, and the primer lines leave it near 160 code lines, under the 200-line `max-lines` limit at `eslint.config.mjs:62`. Decision: keep everything in this file and do not create `src/question-parse.ts`; no extraction is needed, and no code is compacted to fit.
- Mirror `parseChooseCommand`'s token walk: leading flags before the first option, then options with at most one trailing `--description` each, with `--option` as the escape for a label starting with `--`. Flags are matched case-insensitively, as `parseChooseCommand` does at `src/question-command.ts:45`. A `--description` before any option, or a second one for the same option, returns usage.
- Convert the `--max` token with `Number` and pass the resulting number to `validatePickRequest` from `src/shared/question-choice.ts`. Decimal spellings such as `1e2` therefore become 100 and are valid whole numbers; there is no separate token regex. The validator owns the finite/whole/at-least-1 checks. Because its contract takes one cap, the parser rejects a second `--max` during the token walk, before the validator is called. This is the split subplan 2 records for source requirement 33.
- Collect `--default` labels in declaration order into a list and let the validator own the undeclared, repeated, and more-than-cap decisions. The parser turns any `undefined` validator result into `QUESTION_USAGE` and never invents a different error string. Requirements 2–6 and 13–18 are shared with subplan 2: it pins the validator's decision, this subplan pins the parser's observable usage-text result.
- Extend `parseQuestionCommand`'s return union with the pick result and dispatch to the parser when `tokens[1]` is `pick`. `runQuestionCommand` needs no edit: subplan 1 already widened `Questions.register` and `QuestionRequest` to carry `defaultOptions` and `max`, so a pick result registers as-is. Keep `words`, `parseQuestionCommand`, `isQuestionCommandLine`, `extractQuestionCommand`, and `runQuestionCommand` pure and text-only.
- Widen both command-recognition definitions, `isQuestionCommandLine` at `src/question-command.ts:89` and the `question` command's `match` at `src/commands/question.ts:29`; they are separate expressions and changing only one leaves final-line extraction or typed-command dispatch broken.
- Add `question pick` immediately after `question choose` in every inventory: the command's `samples`, `COMMAND_FORMS`, `NATIVE_ACP_COMMANDS`, both role grant lists, and the help command table. `ROLES_PAYLOAD_SCHEMA_VERSION` stays 4 and no saved role file is rewritten, following the roles spec's "gains on next edit" rule.
- The native vocabulary grows to 28, so the length assertions at `src/plugins/roles/roles-file.test.ts:108` and `web/src/plugins/roles/RolesTab.test.tsx:173` change to 28 in this same commit. The `tell` grant is defined as every native command except `tab` at `src/plugins/roles/roles-file.test.ts:104`, so it covers `question pick` without a second edit.
- Two more suites keep their own hard-coded copies of the same vocabulary and grants: `src/acp/native-commands.test.ts:9` pins the full ordered `NATIVE_ACP_COMMANDS` array, and `src/acp/ask-role.test.ts:36-47` pins `ASK_COMMANDS` and `TELL_COMMANDS`, which four expectations use verbatim. Both must gain `question pick` immediately after `question choose` in the same step as the inventory change, or `test:diff:server` fails on pins of the very list this subplan grows. These are assertion updates to existing pins, not new test scenarios.
- `src/commands.test.ts:288` hard-codes the question subcommand list and reads `help/commands.md`, not `COMMAND_FORMS`. Add `question pick` there in the same step as the table row, or the row is left unpinned; keep the description under the 200-character limit checked at `src/commands.test.ts:265`.
- Land this subplan after subplans 1 and 2. Subplan 1 supplies the `pick` kind and the widened `QuestionRequest`; subplan 2 supplies `validatePickRequest` in the same shared module. Their completed files are enough for this subplan's `$janissary/scripts/run.mjs check-diff` to be green at its own commit.

## Preserved behavior

1. `question choose` still parses with and without a default. It must not return usage text, drop its choices, or change its default once `pick` dispatch is added. Test: `src/question-command.test.ts` "parses a choose question with and without a default".
2. `extractQuestionCommand` still extracts a final-line `question choose` from a reply. It must not return `null` or a different line when the predicate is widened. Test: `src/question-command.test.ts` "extracts a choose command from the final agent reply line".
3. The primer keeps the labelled-block rule, the no-trailing-command rule, and the three existing fenced examples. Adding a fourth example must not rewrite or remove the ask, approve, or choose examples. Test: `src/question-command.test.ts` "teaches the labelled block rule and keeps the no-trailing-command rule" (it counts three `janissary` fences today).
4. A malformed command still returns usage text without registering. Adding `pick` must not register a question on any usage path. Test: `src/question-command.test.ts` "returns usage without registering a malformed command".
5. The existing 27 native forms and the `tell` grant that mirrors every native form except `tab` stay intact as the list grows. Adding `pick` must not drop or reorder an existing form. Test: `src/plugins/roles/roles-file.test.ts` "creates eight default roles with the exact ask, tell, and user-interface entries and grants".
6. Saved roles files stay byte-for-byte untouched. The vocabulary change must not bump the schema version or rewrite a file on read. Test: `src/plugins/roles/roles-file.test.ts` "keeps a saved project file in effect and preserves both files byte for byte".

## Assumptions

1. `parseQuestionCommand` at `src/question-command.ts:75` (`export function parseQuestionCommand(`) is the single pure parser entry point.
2. `isQuestionCommandLine` at `src/question-command.ts:89` (`/^question\s+(ask|approve|choose)\b/i`) decides which final line is a command.
3. `QUESTION_USAGE` at `src/question-command.ts:8` (`export const QUESTION_USAGE`) is the shared usage text returned by every invalid parse.
4. `words` at `src/question-command.ts:27` (`function words(`) tokenizes quoted arguments and rejects garbage between tokens, which is why `--option` is the escape for a label starting with `--`.
5. `validatePickRequest` is added by subplan 2 to `src/shared/question-choice.ts`; it returns a normalized request or `undefined` and takes one optional numeric cap. It does not exist at the current commit.
6. Subplan 1 adds `'pick'` to `QuestionKind` at `src/protocol/tab.ts:65` (`export type QuestionKind = 'ask' | 'approve' | 'choose';`) and adds `defaultOptions?: string[]` and `max?: number` to `QuestionRequest` at `src/questions.ts:6` (`export type QuestionRequest = {`).
7. `QUESTION_PRIMER` at `src/question-command.ts:102` (`export const QUESTION_PRIMER`) is the agent-facing syntax text and currently ends with three `commandExample` blocks.
8. `ROLES_PAYLOAD_SCHEMA_VERSION` at `src/plugins/roles/shared.ts:1` is `4`; adding one vocabulary entry does not change the payload shape.
9. `src/acp/native-commands.test.ts:9` (`expect(NATIVE_ACP_COMMANDS).toEqual([`) hard-codes the ordered 27-entry vocabulary, and `src/acp/ask-role.test.ts:36` (`const ASK_COMMANDS = [`) and `:41` (`const TELL_COMMANDS = [`) hard-code the default ask and tell grants that four expectations compare against built-in role settings. Neither suite derives these lists from `NATIVE_ACP_COMMANDS` or `DEFAULT_ROLES`, so growing the inventories requires updating both test files in this subplan.

## Existing functionality

1. `parseChooseCommand` at `src/question-command.ts:39` (`function parseChooseCommand(`) is the model for leading flags, trailing descriptions, and the `--option` escape.
2. `findLastCommandLine` at `src/acp/command-line.ts:12` (`export function findLastCommandLine(`) backs `extractQuestionCommand` at `src/question-command.ts:92` and needs only a widened predicate. The source file is `command-line.ts`; the import specifier `./acp/command-line.js` at `src/question-command.ts:1` is the NodeNext spelling.
3. `validateChoiceRequest` at `src/shared/question-choice.ts:7` (`export function validateChoiceRequest(`) owns the question, label, description, and reserved-label rules that `validatePickRequest` reuses.
4. `NATIVE_ACP_COMMANDS` at `src/plugins/roles/shared.ts:3` is the native vocabulary; `nativeCommandTool` at `src/acp/native-commands.ts:19` (`export function nativeCommandTool(`) routes a listed form not matched earlier to `'question'` (`return 'question';` at line 29), so one list entry makes `pick` agent-callable.
5. `COMMAND_FORMS` at `src/commands/forms.ts:3` (`export const COMMAND_FORMS`) holds the `question` form list at line 27 (`forms: ['question ask', 'question approve', 'question choose']`).
6. The `question` command's `match` at `src/commands/question.ts:29` and its `samples` at line 30 are the typed-command dispatch and example surface.
7. `DEFAULT_ROLES` at `src/plugins/roles/default-roles.ts:3` (`export const DEFAULT_ROLES`) holds the `ask` grants at line 45 and the `tell` grants at line 61.
8. `commandExample` at `src/acp/command-example.ts`, imported at `src/question-command.ts:2`, is the existing helper for the primer's fenced examples.
9. The in-app command table at `help/commands.md:104` carries a row per fixed form (the `question choose` row), and `src/commands.test.ts:288` pins the `question` subcommand rows.
10. `src/acp/native-commands.test.ts:9` and `src/acp/ask-role.test.ts:36-47` are existing assertion pins of the native vocabulary and the default grants, alongside `src/plugins/roles/roles-file.test.ts` and `web/src/plugins/roles/RolesTab.test.tsx`; all four must agree after the form is added.

## Implementation steps

Land both steps in one commit, after subplans 1 and 2. Each step names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves it green, and each must leave the tree green at this commit without waiting on a later subplan.

1. **Parser, usage line, and primer.** In `src/question-command.ts`, add a `ParsedPickQuestion` result beside `ParsedChooseQuestion` with a `kind: 'pick'` discriminator carrying the question, the ordered choices, and optional default-label list and cap. Add `parsePickCommand` beside `parseChooseCommand`. Its contract: walk tokens from index 3; before the first option accept one `--max` followed by a value token and zero or more `--default` tokens each followed by a label; after the first option accept option labels, `--option <label>` for a label beginning with `--`, and at most one trailing `--description <text>` per option. Return `QUESTION_USAGE` for a missing value, a second `--max`, a late flag, a misplaced or repeated description, or any other `--` token. Convert the cap with `Number`; pass the question, choices, default list, and cap to `validatePickRequest`, and return usage when it returns `undefined`. Dispatch `pick` from `parseQuestionCommand`, widen that function's return union, widen `isQuestionCommandLine`'s alternation, append the source-plan `pick` line to `QUESTION_USAGE` after the `choose` line, and add pick syntax, a `commandExample`-wrapped pick example, and the JSON-list-answer rule to `QUESTION_PRIMER`. Keep all edits in this one file; no new module and no line compaction. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. **Inventories and lengths.** Add `question pick` immediately after `question choose` in the `question` command's match alternation and samples in `src/commands/question.ts`, in the `forms` list at `src/commands/forms.ts:27`, in `NATIVE_ACP_COMMANDS` at `src/plugins/roles/shared.ts:3`, and in both the `ask` and `tell` grant lists in `src/plugins/roles/default-roles.ts`. Add the `question pick` row to `help/commands.md` immediately after `question choose`, with a description within the 200-character limit, and add `question pick` to the hard-coded `forms.question` array at `src/commands.test.ts:288` in the same edit. Change `toHaveLength(27)` to 28 at `src/plugins/roles/roles-file.test.ts:108` and `web/src/plugins/roles/RolesTab.test.tsx:173`. In that same inventory edit, add `question pick` immediately after `question choose` to the hard-coded ordered array at `src/acp/native-commands.test.ts:9` and to both `ASK_COMMANDS` and `TELL_COMMANDS` at `src/acp/ask-role.test.ts:36-47`, so the expectations built from those constants stay green. Leaving either test file out leaves `test:diff:server` red at this commit even though the production inventories are correct. Leave `ROLES_PAYLOAD_SCHEMA_VERSION`, saved role files, and the prose help pages untouched. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The only user-visible surface in this subplan is the `question pick` row in the in-app command table (`help/commands.md`), placed between `question choose` and `queue` in the same plain row shape, with a description under the 200-character limit.
2. No panel or control changes here. A valid `pick` registers a pending question, but the checkbox form and its focus rules land in later subplans. At this commit the question falls through to the generic option/footer branch at `web/src/shared/questions/QuestionPanel.tsx:69`, so the panel may show only Cancel. That is expected at this checkpoint, not a bug to fix here.

## Tests

- `src/question-command.test.ts`: a well-formed pick parses with no flags, with `--max`, with repeated `--default`, with `--description`, and with `--option` for a label starting with `--` (requirements 1, 8, 9, 10, 12); a `--max` above the option count is accepted (18); flag matching is case-insensitive.
- `src/question-command.test.ts`: usage text for a blank question, zero options, a blank label, a duplicate label, the reserved label, an unknown flag, a flag after the first option, a non-whole or repeated `--max`, an undeclared or repeated `--default`, more defaults than the cap, and a flag with no value (requirements 2–7, 11, 13–17).
- `src/question-command.test.ts`: `QUESTION_USAGE` contains the exact pick line (requirement 19); the primer teaches pick syntax, has four `janissary` examples, and states the JSON-list rule (20); a final-line pick is extracted (1); `runQuestionCommand` registers a valid pick and returns usage without registering a malformed one (1 and 7).
- `src/commands.test.ts`: the hard-coded question form list includes `question pick` and its table row exists (requirement 22); descriptions stay under 200 characters.
- `src/application-commands.test.ts`: the `question pick` form resolves with native tool `question` (requirement 21).
- `src/plugins/roles/roles-file.test.ts` and `web/src/plugins/roles/RolesTab.test.tsx`: native vocabulary length is 28 and the existing ask/tell grants still mirror the filtered vocabulary (requirement 23).
- `src/acp/native-commands.test.ts` and `src/acp/ask-role.test.ts`: the hard-coded ordered vocabulary and the hard-coded ask/tell grant lists place `question pick` immediately after `question choose`, and the expectations built from those constants stay green (requirements 21 and 23).
- The existing choose parsing, choose extraction, primer, and malformed-command cases keep passing (preserved behavior 1–4).

## Out of scope

- Checkbox rendering, descriptions under checkboxes, defaults, the cap hint, and Select all / Clear all, which belong to later subplans.
- The MCP tool kind, its argument keys, and its error strings; the functional specs; and the prose help pages `help/question.md`, `help/roles.md`, `help/ask.md`, and `help/tell.md`. This subplan touches only the command-table row.
- Migration of saved role files and any schema version bump.
- JSON serialization of list answers (subplan 1) and answer validation on submission (subplan 3).
- User-documentation pages under `documentation/user-documentation/`; any gap there is a separate follow-up, not a requirement of this subplan.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual end-to-end check against the running app: start Janissary, open a shell tab, and use its command line.

- Run `question pick "Which sections?" --max 2 --default Intro Intro Body --description "Main text" Conclusion`. No usage text should print and a pending question panel should open on that tab. At this checkpoint the panel may show only Cancel because the checkbox form arrives later; an open panel is the parser result to check here.
- Run `question pick "Q" Intro --max 1`. The command output must be exactly `QUESTION_USAGE`, including the new `question pick` line, and no panel may open.
- Run `help commands` and confirm a `question pick` row sits immediately after `question choose`.

Reading check for the inventories: read `src/question-command.ts`, `src/commands/forms.ts`, `src/commands/question.ts`, `src/plugins/roles/shared.ts`, and `src/plugins/roles/default-roles.ts` together. Each must carry `question pick` directly after `question choose`; the usage and primer must both mention the form; `src/plugins/roles/roles-file.test.ts:108` and `web/src/plugins/roles/RolesTab.test.tsx:173` must read 28 while `ROLES_PAYLOAD_SCHEMA_VERSION` stays 4. Also read `src/acp/native-commands.test.ts` and `src/acp/ask-role.test.ts`: their hard-coded vocabulary and ask/tell grant lists must carry `question pick` directly after `question choose` as well.

A failure looks like usage text on the valid command, a panel opening for the malformed one, a missing command-table row, a stale count of 27, or an inventory that omits `question pick` while another one has it.

# Accept the pick kind through the MCP question tool

**Complexity: 6/10** — ~32 added lines across 3 production files, 12 requirements (including serialization shared with subplan 1), 15 test scenarios (p=5.78)

Source plan: add-a-multi-select-checkbox-question-to-the-question-tool.md
Depends on: add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md, add-a-multi-select-checkbox-question-to-the-question-tool-2-pick-request-validation.md

## Goal

Let an agent call the MCP `question` tool with `kind: "pick"`, pass object options plus the new `defaultOptions` and `max` keys, and receive the answer as text through the existing executor path. This subplan is MCP-only: it consumes the widened question types and `formatQuestionAnswer` from `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md` and `validatePickRequest` from `add-a-multi-select-checkbox-question-to-the-question-tool-2-pick-request-validation.md`. It adds no parser, panel, command inventory, or help-page change.

## Requirements

Source requirements carried here: 2, 18, 38, 47–50, 52, 53, and 54–56. Requirements 10–12 are shared with subplan 1, which implements the serialization; this subplan only carries the answer through it at the executor edge.

1. The feature text asks for a matching Janissary tool kind: the MCP `question` tool accepts `kind: "pick"`. (source requirement 2)
2. Per the user's answer "Same as choose", the MCP tool refuses a malformed `pick` request without opening a panel. (source requirement 18)
3. Per the user's answer "Strict", the MCP tool refuses invalid `max` and default values without opening a panel. (source requirement 38)
4. Per the user's answer "New keys", `pick` options are a list of `{label, description?}` objects, as for `choose`. (source requirement 47)
5. Per the user's answer "New keys", `pick` defaults arrive in a new `defaultOptions` key holding a list of labels. (source requirement 48)
6. Per the user's answer "New keys", the cap arrives in a new `max` key holding a whole number. (source requirement 49)
7. Per the user's answer "New keys", `defaultOptions` and `max` are refused on any kind other than `pick`. (source requirement 50)
8. Per the user's answer "Mirror choose", an invalid `pick` request returns exactly `Invalid pick question.` (source requirement 52)
9. Per the user's answer "Mirror choose", the kind error reads exactly `kind must be "ask", "approve", "choose", or "pick".` (source requirement 53)
10. Per the user's answer "JSON list only", a checked-label answer reaches the agent through the MCP text result as compact JSON array text such as `["Introduction","Conclusion"]`. (source requirement 54, shared with subplan 1)
11. Per the user's answer "JSON list only", an empty list reaches the agent through the MCP text result as `[]`. (source requirement 55, shared with subplan 1)
12. Per the user's answer "JSON list only", a typed answer reaches the agent through the MCP text result as its plain trimmed text. (source requirement 56, shared with subplan 1)

## Design decisions

- Reuse `readChoices` for the `pick` options, then call `validatePickRequest` with `defaultOptions` and `max`; the shared validator from subplan 2 owns every semantic request rule (question, labels, defaults, cap), so this module restates none of them (Assumption 3 and subplan 2's contract).
- Add one `QUESTION_ERROR.invalidPick` constant rather than inlining the string, so the parser-shaped tests, the relay assertion, and the in-app help page owned by `add-a-multi-select-checkbox-question-to-the-question-tool-5-command-inventory-and-help.md` can be checked against one literal.
- Make `Invalid pick question.` the single refusal for every malformed `pick` request, including bad option shapes, bad `defaultOptions` shapes, bad `max`, and the two new keys supplied on `ask`, `approve`, or `choose`. This mirrors `choose`'s single `invalidChoice` refusal and is the behavior the manual check below asserts; no other error string is introduced for `pick`.
- Decide the new keys' shapes here because the schema is `unknown`-typed: `defaultOptions` must be an array of strings when present, and `max` must be a whole number of at least 1. An absent or empty `defaultOptions` means no defaults; a `max` above the option count is accepted. Undeclared or repeated defaults, more defaults than `max`, and the question and label rules belong to subplan 2's validator, not to this module.
- Carry `defaultOptions` and `max` through `QuestionArgs` and the `register` call in `createLocalExecutor`; subplan 1 already widened `QuestionRequest` and added `formatQuestionAnswer`, so no new wire field or remote frame is needed here. Keep the tool result text-only by relying on the formatter subplan 1 put at the executor edge. If that call is absent because subplan 1 has not landed, land subplan 1 first rather than adding a second formatter in this subplan.
- Both MCP entry points already delegate to `validateQuestionArgs`: the HTTP handler calls it at `src/mcp/handler.ts:22` (`const validated = validateQuestionArgs(`) and the remote relay at `src/remote/mcp-relay.ts:20` (`return validateQuestionArgs(`). Change the validator once; neither source file needs an edit. The relay's `createLocalExecutor` at `src/remote/mcp-relay.ts:24` (`const execute = createLocalExecutor(managers, restoredTab);`) likewise picks up the new kind and result with no relay change.
- Put the pick-specific field-shape checks in one small local helper beside `readChoices` so `validateQuestionArgs` stays an early-return chain and clears `sonarjs/cognitive-complexity` 15. Import `validatePickRequest` directly from the shared module with the `.js` extension required in `src/`; add no barrel. The three touched production files are 73, 36, and 36 lines, so none approaches the 200-line `max-lines` limit.

## Preserved behavior

1. An MCP `choose` call still delivers its choices and single default to the question manager with the same values. It must not drop, reshape, or replace `choices` or `defaultOption` when the two new keys are added to the register object. Test: `src/mcp/executor.test.ts` "registers a choose with choices and defaultOption reaching the question manager" (its `toMatchObject` assertion tolerates extra keys, so this test must stay green unchanged).

## Assumptions

1. `questionInputSchema` at `src/mcp/tools.ts:11` (`export const questionInputSchema = z.object({`) is the input schema for the `question` tool, wired into the tool definition at `src/mcp/tools.ts:34` (`inputSchema: questionInputSchema,`).
2. `validateQuestionArgs` at `src/mcp/question-tool.ts:50` (`export function validateQuestionArgs(`) is the single MCP argument validator; `src/mcp/handler.ts:22` (`const validated = validateQuestionArgs(`) and `src/remote/mcp-relay.ts:20` (`return validateQuestionArgs(`) both call it.
3. `readChoices` at `src/mcp/question-tool.ts:33` (`function readChoices(`, with `if (typeof label !== 'string') return undefined;` at line 43) reads `{label, description?}` objects and an optional single `defaultOption` that must be a string.
4. `createLocalExecutor` at `src/mcp/executor.ts:19` (`export function createLocalExecutor(`) destructures `args as QuestionArgs` at line 21 and calls `managers.questions.register(` at line 27; it currently ends with `return { text: answer, isError: false };` at line 34. Subplan 1 changes that return to pass the answer through `formatQuestionAnswer`; this subplan relies on that change and only extends the `register` call object.
5. The kind union at `src/protocol/tab.ts:65` (`export type QuestionKind = 'ask' | 'approve' | 'choose';`) does not contain `pick` yet. Subplan 1 adds it, so this subplan's `pick` branch does not typecheck until that subplan has landed.

## Existing functionality

Reuse these rather than rebuilding them:

1. `QUESTION_ERROR` at `src/mcp/question-tool.ts:5` (`export const QUESTION_ERROR = {`) owns the exact MCP error strings; the new refusal joins it as a constant.
2. `readChoices` at `src/mcp/question-tool.ts:33` (`function readChoices(`) already validates object options and a string default for `choose`.
3. `validateChoiceRequest` at `src/shared/question-choice.ts:7` (`export function validateChoiceRequest(`) owns the label rules that subplan 2's `validatePickRequest` reuses.
4. `createLocalExecutor` at `src/mcp/executor.ts:19` (`export function createLocalExecutor(`) already forwards `QuestionArgs` fields into `Questions.register` and builds a text result.
5. `decodeCall` at `src/remote/mcp-relay.ts:10` (`function decodeCall(`) and `createHandler` at `src/mcp/handler.ts:14` (`export function createHandler(`) already route argument checking through `validateQuestionArgs`, so one validator edit covers both transports.
6. The `defaultOption: z.unknown().optional(),` field at `src/mcp/tools.ts:16` is the pattern for the two new schema fields.

`validatePickRequest` and `formatQuestionAnswer` are not in the tree yet: they arrive from `add-a-multi-select-checkbox-question-to-the-question-tool-2-pick-request-validation.md` and `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md` respectively. This subplan consumes them and must not reimplement either.

## Implementation steps

Land the five steps in order in one commit, after subplans 1 and 2 have landed. Each step names `$janissary/scripts/run.mjs check-diff` as both its build command and the check that proves it green, and each must leave the tree green without relying on a later subplan.

1. In `src/mcp/tools.ts`, add optional `defaultOptions` and `max` beside `defaultOption` in `questionInputSchema` at line 11, following the existing `defaultOption: z.unknown().optional(),` pattern at line 16. Append one sentence after the `choose` sentence in the tool's `description` at lines 30–33 stating that for kind `pick` the options are `{label, description?}` objects, `defaultOptions` is a list of exact labels, `max` is a whole number, and the answer is compact JSON array text. Keep the existing `choose` sentence intact. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/question-tool.ts`, add `pick` to the kind check at line 52, change `invalidKind` at line 7 to exactly `kind must be "ask", "approve", "choose", or "pick".`, and add `invalidPick: 'Invalid pick question.',` beside it in `QUESTION_ERROR`. Extend `QuestionArgs` at line 14 with `defaultOptions?: string[]` and `max?: number`, and add a direct import of `validatePickRequest` from the shared module with a `.js` extension. Keep the pick field-shape checks in one local helper next to `readChoices` so the validator stays under the complexity budget. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
3. In `validateQuestionArgs`, branch `pick` before the other kinds. Read choices through `readChoices(options, undefined)` because `pick` has no single-default key; require `defaultOptions` to be an array of strings and `max` to be a whole number of at least 1 when present; return `invalidPick` when either shape is wrong. Refuse `defaultOptions` or `max` on `ask`, `approve`, and `choose` with the same `invalidPick` error. Then call `validatePickRequest(question, choices, defaultOptions, max)` and return `invalidPick` when it yields `undefined`; otherwise return the tab, kind, question, choices, and any present `defaultOptions` and `max`, preserving the existing non-string-tab coercion to `''`. No panel is opened on any of these failure paths because the function returns an error before any executor runs. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
4. In `src/mcp/executor.ts`, read `defaultOptions` and `max` from the cast `QuestionArgs` at line 21 and include them in the `register` call object at lines 27–29 alongside `choices` and `defaultOption`. Leave the result construction to the formatter subplan 1 installed at line 34: confirm the awaited answer passes through `formatQuestionAnswer` before the text result is built, and do not add a second formatter or change the `ToolResult` shape. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
5. Update the two hard-coded kind-error assertions: the existing unknown-kind test in `src/mcp/question-tool.test.ts` at line 7 and the `an unknown kind` row of the `it.each` table in `src/remote/mcp-relay.test.ts` at line 234. Both must assert the new exact string; `src/mcp/handler.test.ts` uses `QUESTION_ERROR.invalidKind` symbolically at line 65 and needs no text edit. Add the new test cases listed in Tests, then run `$janissary/scripts/run.mjs check-diff` as both the build command and the green check. No source change is needed in `src/mcp/handler.ts` or `src/remote/mcp-relay.ts`.

## UI design

1. No user-visible surface changes; the tool is agent-facing. The in-app help page describing it belongs to `add-a-multi-select-checkbox-question-to-the-question-tool-5-command-inventory-and-help.md`, and the panel form belongs to subplans 8 and 9.

## Tests

Tie every case to a requirement; tests live beside the code as `src/**/*.test.ts`.

- `src/mcp/question-tool.test.ts`: a valid `pick` with object options, `defaultOptions`, and `max` is accepted (requirements 1, 4, 5, 6); malformed option, question, `defaultOptions`, and `max` values return exactly `Invalid pick question.` and never reach an executor (requirements 2, 3, 8); `defaultOptions` or `max` on `ask`, `approve`, or `choose` is refused with the same exact text (requirement 7); an empty `defaultOptions` and a `max` above the option count are accepted (subplan 2's contract). Update the existing unknown-kind assertion at line 7 to the new exact string (requirement 9). The existing `choose` case with choices and a default keeps passing (preserved 1).
- `src/mcp/executor.test.ts`: a `pick` registers with `choices`, `defaultOptions`, and `max` reaching the question manager (requirement 1); a resolved list becomes compact JSON text and a resolved string stays plain text (requirements 10–12). The existing `choose`, no-tab, cancel, and abort cases keep passing unchanged (preserved 1).
- `src/mcp/handler.test.ts`: add one validation row keyed on `QUESTION_ERROR.invalidPick` that returns an error tool result without calling the executor (requirements 2, 8), and one schema row showing the two new keys parse through `questionInputSchema` (requirements 5, 6). Its existing symbolic `invalidKind` row at line 65 picks up the new string automatically (requirement 9).
- `src/remote/mcp-relay.test.ts`: change the hard-coded `an unknown kind` expectation at line 234 to the new exact string (requirement 9). Every other row of that `it.each` table, including non-string tab coercion, keeps passing. No new relay row is needed because `decodeCall` at `src/remote/mcp-relay.ts:20` delegates to `validateQuestionArgs`, already pinned above.

## Out of scope

- The command-line parser, which belongs to `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`.
- The serialization itself (requirements 54–56), which belongs to subplan 1; this subplan only verifies the executor path applies it.
- Help pages and specs: prose help belongs to subplan 5, specs to `add-a-multi-select-checkbox-question-to-the-question-tool-10-specs.md`. This subplan names no page under `documentation/user-documentation/` or `documentation/developer-documentation/` as a requirement.
- Any source edit to `src/mcp/handler.ts` or `src/remote/mcp-relay.ts`; only the relay test's hard-coded string changes.
- `structuredContent` results and any change to the remote `mcp-result` frame, both explicitly out of scope in the source plan.
- Panel rendering, focus, and keyboard behavior, which belong to subplans 8 and 9.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual end-to-end check against the running app: start Janissary with an MCP-capable harness tab, have the agent call the `question` tool with `{ tab: 'build', kind: 'pick', question: 'Which sections?', options: [{label:'Intro'},{label:'Conclusion'}], defaultOptions: ['Intro'], max: 2 }`, check Intro and Conclusion in the panel, and submit. The tool result the agent sees must be exactly `["Intro","Conclusion"]`. Repeat with a typed alternative and confirm plain text, and with an empty list and confirm `[]`. Then call with `kind: 'choose'` plus `defaultOptions`, and with an unknown kind: both must refuse without opening a panel, the first with `Invalid pick question.` and the second with `kind must be "ask", "approve", "choose", or "pick".`.

Reading check: open `src/mcp/question-tool.test.ts` and `src/remote/mcp-relay.test.ts` and confirm both assert the new exact kind string; an old `kind must be "ask", "approve", or "choose".` left in either file means the change was not finished. Also confirm `src/mcp/executor.ts` passes the awaited answer through `formatQuestionAnswer` exactly once.

# Accept a questions array through the MCP tool

**Complexity: 5/10** — ~115 added lines, 5 requirements, 11 scenarios, 4 new units (p=5.51)

## Goal

A harness should be able to send several questions in one call instead of making a round trip per question. This subplan adds the flat `questions` array to the tool schema and validation, routes a validated batch into the existing queue, and keeps every single-call refusal text exact. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md` for batch registration, `let-one-question-call-ask-several-questions-at-once-6-question-rpc-contracts.md` for answer text, and `let-one-question-call-ask-several-questions-at-once-3-batch-validation-and-formatting.md` for `validateBatchShape`. It lands before `let-one-question-call-ask-several-questions-at-once-15-spec-and-help.md`.

## Requirements

12. The MCP `question` tool accepts a `questions` array of flat items carrying `id`, `header`, `kind`, `question`, and the existing per-kind `options`, `defaultOption`, `defaultOptions`, and `max`, used instead of the top-level `kind` and `question` (user answer: "`questions` on `question`").
13. An MCP `questions` item of kind `ask` carries its prefill in the existing `defaultOption` string field (user answer: "`defaultOption`").
14. A malformed batch sent through the MCP tool, including one that gives both `questions` and a top-level `kind` or `question`, is refused with exactly `Invalid question batch.` and opens no panel (user answers: "`question batch`", "giving both is refused").
15. A submitted batch reaches the agent as compact JSON object text keyed by question id through the MCP text result (user answer: "JSON object by id"). The executor keeps returning the shared formatter's text.
44. The MCP `question` tool description gains the sentence `For a batch, pass questions, a list of {id, header, kind, question, options?, defaultOption?, defaultOptions?, max?} items, instead of kind and question; the answer is compact JSON object text keyed by id.` (user answer: "Fields + answer").

## Design decisions

- Each item in the `questions` array is one flat object with a `kind` field and optional per-kind fields, checked in code rather than with a zod discriminated union, because `oneOf` output breaks some harness providers. The schema adds an optional array of unknown items and makes top-level `kind` and `question` optional so a batch call needs neither.
- `src/mcp/question-tool.ts` gains a new exact refusal `Invalid question batch.` and a batch validation path. A call carrying `questions` is refused when it also has a top-level `kind` or `question`, when `questions` is not an array of objects, when any item fails `validateQuestionArgs` run on that item with the call's tab, or when the items fail `validateBatchShape`. An `ask` item's `defaultOption` string is carried through as its prefill.
- `validateQuestionArgs`'s result type widens to the existing single args or a batch args shape with `kind: 'batch'`, so `src/mcp/handler.ts` and `src/remote/mcp-relay.ts` accept batches with no change of their own; both already call the one validator.
- `src/mcp/executor.ts` replaces its single-field destructuring with registering the validated request as given, single or batch, and keeps returning `formatQuestionAnswer` text. The tab resolution, abort-signal withdrawal, and notification behavior stay identical.
- A single call missing `kind` now reaches `validateQuestionArgs` and receives the existing exact unknown-kind text; one missing `question` receives the existing exact empty-question text. No single refusal string is reworded.
- The schema adds an optional array of flat objects and relaxes only the two required top-level fields; `options`, `defaultOption`, `defaultOptions`, and `max` keep their existing `z.unknown().optional()` declarations, so item checks remain in code. `src/mcp/question-tool.ts` is 100 lines today and stays under the 200-line limit even with the new validation arm; if it grows past that, extract the batch arm into a new module in the same directory.

## Preserved behavior

1. An aborted MCP call withdraws its question. Negative assertion: an aborted call must not leave its panel visible or block the next queued entry. Test that pins it: `src/mcp/executor.test.ts` "withdraws an aborted question, shows the next queued question, and records one notification".
2. Existing MCP refusal texts stay exact. Negative assertion: a refused single call must not return `Invalid question batch.` or any reworded text. Test that pins it: `src/mcp/question-tool.test.ts` "rejects an unknown kind with the exact error text".

## Assumptions

1. Both MCP entry points validate through one function: `src/mcp/handler.ts:22` `validateQuestionArgs(args as Record<string, unknown>)` and `src/remote/mcp-relay.ts:20` `return validateQuestionArgs(args as Record<string, unknown>);`.
2. The local executor destructures single fields before registering: `src/mcp/executor.ts:22` `const { tab: requested, kind, question, options, choices, defaultOption, defaultOptions, max } = args as QuestionArgs;`.
3. The tool schema currently requires top-level `kind` and `question`: `src/mcp/tools.ts:11` `export const questionInputSchema = z.object({`.
4. Single refusals are exact constants: `src/mcp/question-tool.ts:5` `export const QUESTION_ERROR = {` including `invalidKind` and `emptyQuestion`.
5. The tool description is one string array in the tool definition: `src/mcp/tools.ts:31` `name: 'question',` followed by the description lines.
6. Answer text is formatted at the executor edge: `src/mcp/executor.ts:35` `return { text: formatQuestionAnswer(answer), isError: false };`.
7. The batch shape validator is pure and available: `src/shared/question-batch.ts` `validateBatchShape`.
8. The executor's single-field destructuring is the only place that needs widening in the execution path: `src/mcp/executor.ts:22` `const { tab: requested, kind, question, options, choices, defaultOption, defaultOptions, max } = args as QuestionArgs;`.
9. The tool result text is produced by the shared formatter: `src/mcp/executor.ts:35` `return { text: formatQuestionAnswer(answer), isError: false };`.

## Existing functionality

1. The shared MCP argument validator: `src/mcp/question-tool.ts:72` `export function validateQuestionArgs(`.
2. The tool input schema: `src/mcp/tools.ts:11` `questionInputSchema`.
3. The shared refusal constants: `src/mcp/question-tool.ts:5` `QUESTION_ERROR`.
4. The local executor that registers with the tab queue: `src/mcp/executor.ts:28` `managers.questions.register(`.
5. The relay that reuses the same validator: `src/remote/mcp-relay.ts:20` `return validateQuestionArgs(args as Record<string, unknown>);`.
6. The shared answer formatter: `src/shared/question-choice.ts:68` `export function formatQuestionAnswer(`.

## Implementation steps

1. In `src/mcp/tools.ts`, add the optional `questions` array of flat items, make top-level `kind` and `question` optional, and append the Requirement 44 sentence to the `question` tool description. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/question-tool.ts`, add the `invalidBatch` refusal and the batch validation path described above, widening the result type to single or batch args. Run each item through the existing validator with the call's tab and check the shape with `validateBatchShape`. Keep every single refusal branch untouched. Build command: `$janissary/scripts/run.mjs check-diff`; the handler and relay compile unchanged because both consume the widened union.
3. In `src/mcp/executor.ts`, register the validated request as given and keep returning `formatQuestionAnswer` text. Build command: `$janissary/scripts/run.mjs check-diff`; the aborted-call test must keep passing.
4. Add the MCP tests listed below. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None found. This subplan changes MCP request validation and result text; the panel is unchanged.

## Tests

- `src/mcp/question-tool.test.ts`: accepts a valid `questions` array including an `ask` `defaultOption` (Requirements 12 and 13); refuses every malformed case and the mixed top-level call with exactly `Invalid question batch.` (Requirement 14); a single call missing `kind` returns the exact unknown-kind text (design decision on the optional schema fields). The preserved-behavior test "rejects an unknown kind with the exact error text" keeps passing.
- `src/remote/mcp-relay.test.ts`: a relayed call carrying `questions` registers one batch and relays the JSON object text (Requirement 12).
- `src/mcp/executor.test.ts`: a batch registers on the resolved tab and returns compact JSON object text, and a cancelled batch returns `Question cancelled.` (Requirements 15 and 26). The preserved-behavior withdrawal test named above keeps passing unchanged.

## Out of scope

1. The `question batch` command line, usage text, and primer; that is `let-one-question-call-ask-several-questions-at-once-12-question-batch-command.md`.
2. Tool description text in specs and help pages; that is `let-one-question-call-ask-several-questions-at-once-15-spec-and-help.md`.
3. Any new transport or MCP endpoint.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. End-to-end check through the local MCP endpoint: send one `question` call with a two-item `questions` array and confirm the panel shows one step at a time and the tool returns one compact JSON object keyed by the two ids. Send a call with both `questions` and a top-level `kind` and confirm the exact text `Invalid question batch.` with no panel. A reader should find no reworded single refusal and an aborted batch leaving the next queued entry visible.

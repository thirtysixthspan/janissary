# Widen the question answer pipeline and serialize list answers

**Complexity: 6/10** — ~22 added lines across 8 production files, 17 test scenarios (p=5.91)

Source plan: add-a-multi-select-checkbox-question-to-the-question-tool.md
Depends on: none

## Goal

Let a question resolve to either a string or a list of selected labels, and keep both agent-visible text edges text-only by serializing a list as compact JSON. This is the shared foundation the `pick` kind builds on: no producer of lists exists yet, so every existing kind keeps its current answer text. This subplan adds no `pick` parser, validator, MCP kind, panel, inventory, help, or spec change; those arrive in later subplans.

## Requirements

1. Per the source plan's design decision "either one value or a list of selected labels", the value `Questions.register` resolves and `QueuedQuestion.resolve` carries accepts `string | string[]`.
2. Per the same design decision, `ask`, `approve`, and `choose` accept only a string answer; a list answer to any of them is refused and the question stays open.
3. Per the source plan's first implementation step "Add `'pick'` to `QuestionKind`", the kind union includes `pick` before any producer of a `pick` answer exists.
4. Per that step's "add the optional `defaultOptions` and `max` fields to `PendingQuestionView` and to `QuestionRequest`", both types carry `defaultOptions?: string[]` and `max?: number`.
5. Per that step's "project the two new fields" in `pendingFor`, `Questions.pendingFor` puts both fields on the pending view.
6. Per the user's answer "JSON list only", `formatQuestionAnswer` returns a string answer unchanged.
7. Per the user's answer "JSON list only", `formatQuestionAnswer` returns a list answer as compact `JSON.stringify` text such as `["Introduction","Conclusion"]`.
8. Per the user's answer "JSON list only", an empty list becomes `[]`.
9. Per the user's answer "JSON list only", the remote `mcp-result` frame stays text-only because both text edges format a possible list before building their result.

## Design decisions

- Widen the shared types in place rather than adding a parallel `registerPick` path: one holder of the list form, per the source plan's design decision.
- Serialize only at `runQuestionCommand` output and the MCP executor's text result, so the wire protocol and remote relay frame are untouched (requirement 9).
- Keep `runQuestionCommand` at `string | Promise<string>` by mapping the registered promise through `formatQuestionAnswer` inside that function. `finishQuestion(result: Promise<string>, …)` at `src/commands/question.ts:21` and `appendCommandOutput` take strings, so mapping at a later call site would not typecheck.
- Leave the client and the three-kind producers alone here: `respond` stays `string | null` at `web/src/shared/questions/QuestionPanel.tsx:38` (`const respond = (value: string | null) =>`), and `isQuestionCommandLine` at `src/question-command.ts:88` and the MCP kind check at `src/mcp/question-tool.ts:52` keep listing only `ask`, `approve`, and `choose`. Subplans 4, 6, 8, and 9 own those changes.
- Build this subplan green on its own: the widened union is additive, no list can reach the agent until a `pick` producer lands, and cancel always resolves the `QUESTION_CANCELLED` string rather than a list or `null`.
- Defer `pick` list validation to `add-a-multi-select-checkbox-question-to-the-question-tool-3-pick-answer-validation.md`. This subplan accepts any list for a `pick` question as-is: undeclared labels, duplicates, and lists over `max` are not checked here, and empty lists are allowed.
- Land this subplan before every other `add-a-multi-select-checkbox-question-to-the-question-tool-*` subplan; the later ones consume the widened types, the projected fields, and `formatQuestionAnswer`.

## Preserved behavior

1. Cancelling a question resolves the waiting caller with the `QUESTION_CANCELLED` string `Question cancelled.` and never a list or `null`. Test: `src/questions.test.ts` "reports cancellation to the waiting agent".
2. A second question on the same tab stays queued until the first resolves, with no reordering and no bypass from the widened value. Test: `src/questions.test.ts` "holds a second question until the first resolves".
3. A list answer to an `ask`, `approve`, or `choose` question is refused and the question stays open. Test: the existing kind-validation case "refuses a blank or whitespace-only choose answer and keeps the question open" in `src/questions.test.ts` pins the validation behavior; add the list-refusal assertions beside it (Requirements 2 and its test entry).

## Assumptions

1. The `answerQuestion` RPC params are declared at `src/protocol/core-rpc.ts:34` as `{ method: 'answerQuestion'; params: { tab: string; id: string; answer: string | null } }`.
2. The remote MCP relay frame is text-only at `src/remote/protocol-frames.ts:197`: `{ type: 'mcp-result'; call: string; text: string; isError: boolean }`.
3. `isStringArray` exists at `src/client-params/guards.ts:30` (`export function isStringArray(value: unknown): boolean`) and is the guard extension point for the RPC decoder.
4. The answer-helper module is already shared by server and web: `src/shared/question-choice.ts:5` (`export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`) is imported on the client at `web/src/shared/questions/ChoiceQuestionForm.tsx:3` (`import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';`).

## Existing functionality

1. Per-tab active question and FIFO queue live in `Questions` at `src/questions.ts:22` (`export class Questions`), with `private queued` at `src/questions.ts:24` (`private queued = new Map<string, QueuedQuestion[]>();`).
2. `QueuedQuestion.resolve` is the promise settlement point at `src/questions.ts:18` (`resolve: (value: string) => void;`).
3. `Questions.pendingFor` projects the pending view at `src/questions.ts:50` (`pendingFor(tab: string): PendingQuestionView | undefined {`).
4. `runQuestionCommand` keeps the command path text-only at `src/question-command.ts:96` (`export function runQuestionCommand(input: string, tab: string, questions: Questions, signal?: AbortSignal): string | Promise<string>`).
5. `finishQuestion` at `src/commands/question.ts:21` (`async function finishQuestion(result: Promise<string>, command_: string, label: string, managers: CommandManagers): Promise<string>`) requires the formatter to run before `runQuestionCommand` returns.
6. `createLocalExecutor` builds the MCP text result at `src/mcp/executor.ts:19` (`export function createLocalExecutor(managers: Managers, restoredTab?: RestoredMcpTab): ToolExecutor`), returning it at `src/mcp/executor.ts:34` (`return { text: answer, isError: false };`).
7. The `answerQuestion` decoder is at `src/client-params/core.ts:33` (`p.answer === null || isString(p.answer)`).
8. `Controller.answerQuestion` is at `src/controller.ts:74` (`answerQuestion(tab: string, id: string, answer: string | null): void`).
9. The server ingress forwards all three params unchanged at `src/message/handler.ts:58` (`case 'answerQuestion':`); widening the controller signature needs no edit there.
10. `src/shared/question-choice.ts` is the existing home for answer helpers: `CUSTOM_ANSWER_LABEL` at line 5 (`export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`) and `validateChoiceRequest` at line 7 (`export function validateChoiceRequest(`).

## Implementation steps

Land the three steps in this order in one commit; each step names `$janissary/scripts/run.mjs check-diff` as its build command and the check that proves it green, and each must leave the tree green.

1. **Shared types and `Questions`.** Add `'pick'` to `QuestionKind` at `src/protocol/tab.ts:65` (`export type QuestionKind = 'ask' | 'approve' | 'choose';`), and add optional `defaultOptions?: string[]` and `max?: number` to `PendingQuestionView` there and to `QuestionRequest` at `src/questions.ts:6` (`export type QuestionRequest = {`). Widen `QueuedQuestion.resolve` (`src/questions.ts:18`), `register` (`src/questions.ts:29`), and the private `finish` (`src/questions.ts:115`, `private finish(entry: QueuedQuestion, value: string): void`) to carry `string | string[]`; widen `answer` (`src/questions.ts:64`) to `string | string[] | null`. Apply the existing approve membership check and choose blank check only when the answer is a string, reject a list for every kind other than `pick` (including `ask`), and keep `null` as the cancel path. Project `defaultOptions` and `max` in `pendingFor` (`src/questions.ts:50`). Do not add `pick` list validation here. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. **RPC params, decoder, and controller.** Widen the `answerQuestion` params in `src/protocol/core-rpc.ts:34` to `string | string[] | null`; widen its decoder in `src/client-params/core.ts:33` to also accept a string list through `isStringArray(p.answer)`, imported from `./guards.js` with the `.js` extension; widen `Controller.answerQuestion` in `src/controller.ts:74` to match. Leave `src/message/handler.ts:58` and the client send at `web/src/shared/questions/QuestionPanel.tsx:38` unchanged, since widening is additive and the panel subplan owns the client side. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
3. **Serialization at the two text edges.** Add `formatQuestionAnswer` beside `validateChoiceRequest` in `src/shared/question-choice.ts`: a string passes through, a list becomes compact `JSON.stringify` text, and an empty list becomes `[]`. Import it from `./shared/question-choice.js` in `src/question-command.ts` and from `../shared/question-choice.js` in `src/mcp/executor.ts`. Keep `runQuestionCommand` returning `string | Promise<string>` by mapping the promise from `questions.register` through the formatter before returning; that keeps `finishQuestion` (`src/commands/question.ts:21`) and `appendCommandOutput` on strings. Map the awaited answer in `createLocalExecutor` through the formatter before building the text result at `src/mcp/executor.ts:34`, so the `mcp-result` frame at `src/remote/protocol-frames.ts:197` stays text-only. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user-visible surface changes in this subplan; it is a type and serialization foundation. The panel form arrives in `add-a-multi-select-checkbox-question-to-the-question-tool-8-pick-question-form.md` and its dispatch in `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`.
2. `QuestionPanel`'s `respond` stays `string | null` at `web/src/shared/questions/QuestionPanel.tsx:38`; no checkbox, hint, or focus behavior changes here.

## Tests

- `src/shared/question-choice.test.ts`: `formatQuestionAnswer` returns a string unchanged (requirement 6), a two-label list as `["Introduction","Conclusion"]` (requirement 7), and an empty list as `[]` (requirement 8).
- `src/questions.test.ts`: a `pick` question projects `defaultOptions` and `max` through `pendingFor` (requirement 5) and resolves with a list verbatim (requirement 1); a list answer to `ask`, `approve`, and `choose` is refused and the question stays open (requirement 2), asserted beside the existing "refuses a blank or whitespace-only choose answer and keeps the question open" case (preserved 3). The cancellation and queue cases (preserved 1 and 2) keep passing.
- `src/client-params/core.test.ts`: add a valid `answer` list and a list holding a non-string to the existing `answerQuestion` row of `CASES` (requirement 1 RPC edge).
- `src/question-command.test.ts`: the existing text-answer cases keep passing; add a case with a stubbed `Questions` whose `register` resolves a list and assert `runQuestionCommand` returns its compact JSON text (requirement 7).
- `src/mcp/executor.test.ts`: the existing text-answer cases keep passing; assert that a stubbed `register` resolving a list produces compact JSON text in the result (requirements 7 and 9).
- `src/message/handler.test.ts` and `src/controller.test.ts`: the existing string-answer cases keep passing; no new tests are needed because those layers only forward the widened value.

## Out of scope

- `pick` request and answer validation, the parser, the MCP kind, the panel, command inventories, in-app help, and specs, which are later subplans. In-app help updates belong to `add-a-multi-select-checkbox-question-to-the-question-tool-5-command-inventory-and-help.md`; this subplan names no documentation page as a requirement.
- Widening the client's `respond` or dispatching a `pick` form, which belongs to `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`.
- Returning labels in click order or changing the answer text of `ask`, `approve`, or `choose` (apart from refusing lists).
- Any change to the wire shape beyond `answerQuestion`'s `answer`; the `mcp-result` frame stays exactly `{ type: 'mcp-result'; call: string; text: string; isError: boolean }`.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual end-to-end check against the running app: start Janissary, open a shell tab, and answer a question from its command line.

- `question ask "Port?"`, answered with `8080`, prints exactly `8080` as the command output, not quoted or wrapped.
- `question choose "Pick one" --default stable stable beta`, submitted with the preselected label, prints exactly `stable`.
- `question approve "Deploy?" yes no`, cancelled with Cancel, prints exactly `Question cancelled.`.
- A failure looks like JSON brackets around a string answer, a changed label, or a cancel resolving to anything other than `Question cancelled.`.

Because no `pick` producer exists yet in this subplan, confirm the list path by reading `src/shared/question-choice.ts`, `src/question-command.ts`, and `src/mcp/executor.ts` together: both `runQuestionCommand` and `createLocalExecutor` must pass the registered or awaited answer through `formatQuestionAnswer` before building their text result. A missing call would let a list reach the agent as an array value or reshape the remote frame; the formatter cases in `src/shared/question-choice.test.ts` pin the text it should produce.

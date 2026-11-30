# Widen the answer RPC and add the draft RPC

**Complexity: 5/10** — ~25 added lines, 6 files, 5 requirements, 14 scenarios, 1 new method (p=5.40)

## Goal

The client needs one wire path to send a batch answer and another to save a step change. This subplan widens `answerQuestion` to carry an id-keyed record, adds `updateQuestionDraft` through the full client-message pipeline, and extends the shared answer formatter to serialize a record. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md` for `Questions.updateDraft` and the record-accepting `Questions.answer`, and through it on subplans 1, 2, and 3. It has no dependency on `let-one-question-call-ask-several-questions-at-once-5-batch-view-projection.md`: that subplan populates the draft's view field, which this one neither reads nor changes. Land it after subplan 4 and before `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`, `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`, `let-one-question-call-ask-several-questions-at-once-13-command-inventory-and-echo.md`, and `let-one-question-call-ask-several-questions-at-once-14-mcp-questions-array.md`, which send or consume these contracts.

## Requirements

15. A submitted batch reaches the agent as compact JSON object text keyed by question id, e.g. `{"release":"stable","sections":["Intro"],"notes":"ship it"}`, through both command output and the MCP text result (user answer: "JSON object by id"). This subplan adds the serialization and the wire path; the command and MCP edges consume them in `let-one-question-call-ask-several-questions-at-once-13-command-inventory-and-echo.md` and `let-one-question-call-ask-several-questions-at-once-14-mcp-questions-array.md`.
16. Within that object a `pick` value is a JSON array of checked labels, or the plain typed alternative string, and every other kind's value is a string (user answer: "pick values stay arrays, every other kind is a string"). The formatter preserves a list as a JSON array and emits other values as strings.
17. A one-question batch still returns the JSON object keyed by its id (user answer: "At least 1"). The formatter's record branch applies to a one-entry record exactly as to a larger one.
31. "The saved step and answers also survive a page reload while the batch is pending" (user answer: "Server-held draft … so they also survive a page reload"). This subplan carries the step and the id-keyed answers through the `updateQuestionDraft` wire contract; the manager's draft store lands in `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md` and the view's carry-back in `let-one-question-call-ask-several-questions-at-once-5-batch-view-projection.md`.
33. "A draft update for an id that is not the tab's pending batch, or with a step outside the batch, is ignored and changes nothing" (user answer: "Server-held draft"; the server validates every request per `ai/guidelines/architecture-principles.md` §1). At this wire edge an ignored update receives the normal `'ack'` reply rather than an RPC error.

## Design decisions

- `answerQuestion.answer` widens from `string | string[] | null` to also accept a record from question id to `string | string[]`. The record is recognized with the re-exported `isRecord` guard (`src/client-params/guards.ts:10`) and every value must pass `isString` or `isStringArray`; a record whose values are not strings or string lists is refused (Assumption 12). `null` still decodes and cancels through `Questions.answer` (Assumption 6).
- `updateQuestionDraft` carries `tab`, the batch entry's server id (the `id` of `PendingBatchView`, not a caller question id), a zero-based integer `step`, and `answers`, a partial record from caller question id to the `string | string[]` value shape. Its decoder uses the existing `isString`, `isInteger`, `isStringArray`, and `isRecord` helpers from `src/client-params/guards.ts` (Assumptions 2, 12); a non-integer step or a value that is neither a string nor a string list is refused. Whether the id and step belong to the tab's pending batch is decided by the manager per Requirement 33, so a stale id still decodes and is ignored rather than refused at ingress.
- The new method is acknowledged as `'ack'` in `CLIENT_METHOD_CONTRACTS` and dispatched in `src/message/handler.ts` beside `answerQuestion`. `src/controller.ts` gains a forwarding method named `updateQuestionDraft` that passes all four fields to `Questions.updateDraft` and does not throw on an ignored draft, while a refused batch answer keeps throwing as a refused single answer does today (Assumption 6). The existing `answerQuestion` dispatch arm is unchanged; only the controller's `answer` parameter type widens so the record reaches the manager (Assumption 1).
- Serialization stays at the agent-facing text edges: `formatQuestionAnswer` in `src/shared/question-choice.ts` gains a record branch ahead of the list branch and serializes with `JSON.stringify`, so keys keep insertion order and a `pick` list stays a JSON array. The record branch tests `isRecord`, which excludes arrays (`src/value-guards.ts:11` `!Array.isArray(value);`), before the existing `Array.isArray` branch. Widening its accepted type is additive: the only production callers, `src/question-command.ts:149` and `src/mcp/executor.ts:35`, need no change at this commit (Assumptions 7, 8, 9).
- No web file changes at this commit: `QuestionPanel.respond` at `web/src/shared/questions/QuestionPanel.tsx:39` still sends a scalar or list under the widened union (Assumption 11); the record sender is the batch form in `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`, wired in `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`.
- Keeping the controller change to one forwarding method follows the delegate-only rule in `ai/guidelines/architecture-principles.md` §3 and keeps `src/controller.ts` — 145 lines today — under the 200-line `max-lines` at `eslint.config.mjs:62`.

## Preserved behavior

1. A scalar `ask` answer still reaches the agent verbatim, not as quoted or object text. Negative assertion: `formatQuestionAnswer` must not wrap a string in quotes or an id-keyed object for a single question. Test: `src/shared/question-choice.test.ts` "returns a string answer unchanged" in its `formatQuestionAnswer` describe.
2. A `pick` list still reaches the agent as compact JSON array text, including an empty list. Negative assertion: a single question's list answer must not become an id-keyed object. Test: `src/shared/question-choice.test.ts` "serializes a list answer as compact JSON".
3. A scalar answer still decodes at the websocket ingress boundary. Negative assertion: the widened `answerQuestion` guard must not refuse a string or change the malformed-value verdict. Test: `src/client-params/core.test.ts` "accepts the answerQuestion params the client sends".
4. A string-list answer still decodes at the ingress boundary. Negative assertion: the widened guard must not treat a list as a record or refuse it. Test: `src/client-params/core.test.ts` "accepts a string list answer on answerQuestion".
5. A `null` answer still reaches the manager as cancellation. Negative assertion: widening the answer type must not turn `null` into a refused value or an error reply. Test: `src/controller.test.ts` "accepts a null answer, which is how a question is dismissed".
6. A refused answer still makes the controller throw so the dispatcher answers with an RPC error. Negative assertion: an unknown id must not be silently acknowledged or receive `'ok'`. Test: `src/controller.test.ts` "throws for a question no tab is waiting on".
7. A scalar answer still reaches the controller through the dispatcher unchanged. Negative assertion: adding the new dispatch arm must not alter the fields forwarded for `answerQuestion`. Test: `src/message/handler.test.ts` "routes answerQuestion through the controller façade".

## Assumptions

1. The answer RPC is declared in the core RPC union: `src/protocol/core-rpc.ts:34` `| { method: 'answerQuestion'; params: { tab: string; id: string; answer: string | string[] | null } }`.
2. Its parameter decoder is keyed by the union so a new method cannot ship without one: `src/client-params/core.ts:18` `export const CORE_PARAMS: Record<CoreRpcCall['method'], ParamsDecoder> = {`.
3. The reply-mode table is keyed by every client method: `src/client-message.ts:89` `} as const satisfies Record<ClientMessage['method'], ClientReplyMode>;`.
4. `answerQuestion` is acknowledged today: `src/client-message.ts:9` `answerQuestion: 'ack',`.
5. The dispatcher's default branch fails the build for an unhandled method: `src/message/handler.ts:141` `default: { return unhandledClientMethod(message); }`.
6. A refused answer makes the controller throw: `src/controller.ts:75` `if (!this.managers.questions.answer(tab, id, answer)) throw new Error('question not found');`.
7. Answers are serialized to agent text by one shared formatter: `src/shared/question-choice.ts:68` `export function formatQuestionAnswer(answer: string | string[]): string`.
8. The command edge calls that formatter once: `src/question-command.ts:149` `return formatQuestionAnswer(await registered);`.
9. The MCP edge calls it once: `src/mcp/executor.ts:35` `return { text: formatQuestionAnswer(answer), isError: false };`.
10. The manager owns pending-question state and answer validation, so the draft method belongs there: `src/questions.ts:31` `export class Questions`; subplan 4 adds `updateDraft` to this class and widens `answer` to accept a record.
11. The web panel sends only scalar or list answers and needs no change: `web/src/shared/questions/QuestionPanel.tsx:39` `const respond = (value: string | string[] | null) => {`.
12. The websocket guard module already re-exports a record check: `src/client-params/guards.ts:10` `export { isRecord } from '../value-guards.js';`.

## Existing functionality

1. The answer RPC shape: `src/protocol/core-rpc.ts:34` `answerQuestion`.
2. The answer decoder: `src/client-params/core.ts:33` `answerQuestion: (p) => isString(p.tab) && isString(p.id)`.
3. The string guard: `src/client-params/guards.ts:12` `export function isString(`.
4. The integer guard: `src/client-params/guards.ts:26` `export function isInteger(`.
5. The string-list guard: `src/client-params/guards.ts:30` `export function isStringArray(`.
6. The record guard: `src/client-params/guards.ts:10` `export { isRecord } from '../value-guards.js';`.
7. Its array-excluding definition: `src/value-guards.ts:11` `!Array.isArray(value);`.
8. The reply contract table: `src/client-message.ts:7` `export const CLIENT_METHOD_CONTRACTS = {`.
9. The client-message dispatcher: `src/message/handler.ts:22` `function dispatch(controller: Controller, message: ClientMessage, send: Reply): unknown`.
10. The controller delegation point: `src/controller.ts:74` `answerQuestion(tab: string, id: string, answer: string | string[] | null): void`.
11. The shared text formatter: `src/shared/question-choice.ts:68` `export function formatQuestionAnswer(`.
12. The command edge that already calls it: `src/question-command.ts:149` `return formatQuestionAnswer(await registered);`.
13. The MCP edge that already calls it: `src/mcp/executor.ts:35` `return { text: formatQuestionAnswer(answer), isError: false };`.
14. The one union composition point that carries a new method to the client: `src/protocol.ts:159` `| CoreRpcCall`.
15. The one decoder registry that spreads the core decoders: `src/client-params/index.ts:19` `...CORE_PARAMS,`.

## Implementation steps

Land after `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`, which supplies `Questions.updateDraft` and the record-accepting `Questions.answer`; subplans 1, 2, and 3 land transitively before it. No client form exists until subplan 9 and no dispatcher caller until subplans 13 and 14, so every step leaves the tree green at its own commit. Each step's build command is `$janissary/scripts/run.mjs check-diff`, and that same command is the check that proves the step green.

1. In `src/protocol/core-rpc.ts`, widen `answerQuestion.answer` and add the `updateQuestionDraft` variant with `tab`, batch id, `step`, and `answers` parameter fields. In `src/client-params/core.ts`, widen the answer decoder to admit a record whose values pass `isString` or `isStringArray` and add a decoder for `updateQuestionDraft` that requires a string tab and id, an integer step, and a record of string or string-list answers. In `src/controller.ts`, widen `answerQuestion`'s `answer` parameter to the same record type so the dispatcher's forwarded value still typechecks and reaches the manager. Build command and green check: `$janissary/scripts/run.mjs check-diff`; scalar, list, and `null` answer cases stay green while no new record caller exists yet.
2. In `src/client-message.ts`, add `updateQuestionDraft: 'ack'`. In `src/message/handler.ts`, add a dispatch case beside `answerQuestion` that forwards the four payload fields to the controller. In `src/controller.ts`, add the `updateQuestionDraft` forwarding method that calls `Questions.updateDraft` without throwing on an ignored draft, leaving the existing refused-answer throw untouched. Build command and green check: `$janissary/scripts/run.mjs check-diff`; the exhaustive dispatcher check proves no method was left unhandled and the tree stays green.
3. In `src/shared/question-choice.ts`, widen `formatQuestionAnswer` to accept the id-keyed record and serialize it with `JSON.stringify` in a new branch ahead of the list branch, preserving the existing plain-string and JSON-list branches. Build command and green check: `$janissary/scripts/run.mjs check-diff`; the formatter's string and list cases keep passing and the two existing callers keep compiling because the added input type is additive.
4. In `src/questions.ts`, widen `QueuedQuestion.resolve` to `(value: QuestionAnswer) => void`, widen `register`'s return type to `Promise<QuestionAnswer>`, and drop the `as string | string[]` cast in `finish` so a batch's id-keyed record keeps its honest type all the way to the agent-facing formatter. In `src/questions.test.ts`, add a case asserting a batch's awaited promise resolves to the exact id-keyed record. Scope expansion carrying the review finding declined as "subplan-6 work": it is coupled to step 3's formatter widening, because the widened return type must be accepted by the two formatter callers, and it touches no later subplan's Requirements or Out of scope items. Rating stays 5/10. Build command and green check: `$janissary/scripts/run.mjs check-diff`; the null cancellation and single-question validation paths stay untouched.

## UI design

1. None found. This subplan changes wire contracts and text serialization; the form that sends these intents is built in `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`, and `QuestionPanel.respond` keeps sending a scalar or list under the widened union (`web/src/shared/questions/QuestionPanel.tsx:39`).

## Tests

- `src/client-params/core.test.ts` (colocated `src/**/*.test.ts`): the `answerQuestion` guard accepts an id-keyed record and refuses a record with a non-string value; the `updateQuestionDraft` guard accepts a valid payload and refuses a non-integer step (Requirements 15, 31, 33). The scalar and string-list cases named under Preserved behavior keep passing.
- `src/shared/question-choice.test.ts`: `formatQuestionAnswer` serializes a record as compact JSON object text with `pick` arrays intact, including a one-entry record (Requirements 15, 16, 17). The existing string and list cases named under Preserved behavior keep passing.
- `src/message/handler.test.ts`, beside "routes answerQuestion through the controller façade": `updateQuestionDraft` reaches `controller.updateQuestionDraft` with all four fields, and an ignored draft produces only the `'ok'` ack reply with no error (Requirement 33). `src/message/handler-exhaustive.test.ts` needs no new case: the added contract, decoder, and dispatch arm keep the `never` check green.
- `src/controller.test.ts`, in its `Controller answerQuestion` describe: `updateQuestionDraft` forwards all four fields to `Questions.updateDraft` and does not throw when the manager reports an ignored draft (Requirement 33).
- `src/questions.test.ts`: a batch's awaited promise resolves to the exact id-keyed record (step 4's type-contract widening). The null cancellation and single-question validation cases keep passing unchanged.
- The other existing tests named under Preserved behavior keep passing unchanged; this subplan adds no duplicate cases for them.

## Out of scope

1. The command-line echo of an answer record; that lands in `let-one-question-call-ask-several-questions-at-once-13-command-inventory-and-echo.md`.
2. The MCP `questions` array and its tool description; that lands in `let-one-question-call-ask-several-questions-at-once-14-mcp-questions-array.md`.
3. Any client form behavior, including sending the record from the batch form; that lands in `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md` and `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. End-to-end check against the running app: build and start it with `npm run build` and `node bin/janus.mjs --no-open <scratch project dir>` as described in `ai/tasks/workspace/start-application.md`, connect, and in a shell tab type `question ask "Anything?"`. Answer `8080`. The panel closes and the transcript shows the typed command with `8080` on the answer line beneath it — not `"8080"`, not an id-keyed object, and not an RPC error. No batch command or panel exists yet (subplans 12 and 10), so this proves the scalar path the widened contract must keep. A failure looks like quoted or object text for a single answer, a crash on load, or an error reply naming `answerQuestion`.
3. Reading-based check plus a focused test run: read `src/protocol/core-rpc.ts`, `src/client-params/core.ts`, `src/client-message.ts`, `src/message/handler.ts`, `src/controller.ts`, and `src/shared/question-choice.ts`. Confirm `updateQuestionDraft` appears in all five pipeline points (protocol union, decoder, reply table, dispatcher, controller), that `answerQuestion`'s controller signature and decoder accept the id-keyed record while `null` still cancels, that an ignored draft never throws and receives no error reply, and that formatting a one-entry record yields `{"id":"value"}` while a `pick` value stays a JSON array. Confirm `formatQuestionAnswer`'s two callers are unchanged. A reader should find no new RPC that lacks a decoder, a reply mode, or a dispatch arm.

# Add pure batch shape, draft, and answer validators

**Complexity: 5/10** — ~125 added lines, 7 requirements, 20 scenarios (p=5.26)

## Goal

Batch requests need their own checks before any manager accepts one. This subplan adds a pure server module that validates the caller's ids and headers, validates a whole answer record and a saved draft against the batch, and projects a batch entry to the `PendingBatchView` type delivered earlier. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on `let-one-question-call-ask-several-questions-at-once-1-shared-question-value-check.md` for the shared per-question value check `refusesQuestionAnswer` and on `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md` for `PendingBatchView` and its per-question and draft types. Land it after both of those and before `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`, which is the first consumer of these exports.

## Requirements

3. A batch may contain `ask`, `approve`, `choose`, and `pick` questions (user answer: "All four"). The shape validator accepts a mixed four-kind batch.
6. Every question in a batch carries an id that is non-blank and unique within the batch (user answer: "Required id + header").
7. Every question in a batch carries a header that is non-blank and at most 12 characters (user answer: "Required id + header"). Length is counted in code points, so a twelve-code-point header passes and a thirteen-code-point header fails.
8. A batch holds at least one question (user answer: "At least 1").
9. A batch has no upper limit on its number of questions (user answer: "no limit, not 3"). The validator imposes no maximum.
25. "The server refuses a batch answer that leaves any question unanswered, names an unknown id, or carries a value that fails that question's kind check, and the batch stays pending" (user answer: "All-or-nothing"). This subplan supplies the pure verdict: `validateBatchAnswer` decides completeness, unknown ids, and per-kind value validity for a whole record. Keeping a refused batch pending and routing the record into the manager land in `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`.
33. A draft update for an id that is not the tab's pending batch, or with a step outside the batch, is ignored and changes nothing (user answer: "Server-held draft"; the server validates every request per `ai/guidelines/architecture-principles.md` §1). The pure `validateBatchDraft` supplies the refusal for an out-of-range step and an unknown id; the manager's ignoring behavior lands in `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`.

## Design decisions

- A new `src/shared/question-batch.ts` owns the batch item type and four pure exports: `validateBatchShape`, `validateBatchAnswer`, `validateBatchDraft`, and `toPendingBatchView`. The item type reuses the fields of `export type QuestionRequest = {` at `src/questions.ts:7` and adds the caller's `id` and `header`; an `ask` item may carry its prefill in the existing `defaultOption?: string;` field at `src/questions.ts:14` (Assumption 5).
- The functions return a decoded value or a refusal, never throw, and perform no I/O, matching the parse-pure rule in `ai/guidelines/architecture-principles.md` §4. Concretely `validateBatchShape` returns the validated item list or `undefined`, as `validateChoiceRequest` does at `src/shared/question-choice.ts:7`; `validateBatchAnswer` and `validateBatchDraft` return a boolean verdict, as `validatePickAnswer` does at `src/shared/question-choice.ts:51`.
- Non-blank means `trim()` leaves an empty string, as `validateChoiceRequest` checks at `src/shared/question-choice.ts:12` `if (question.trim() === '') return undefined;`; uniqueness uses a `Set` the same way `src/shared/question-choice.ts:16`–`:20` does. Ids are compared exactly and case-sensitively.
- Per-question validation is never restated. `validateBatchAnswer` and `validateBatchDraft` call the exported per-question value check `refusesQuestionAnswer` delivered in `let-one-question-call-ask-several-questions-at-once-1-shared-question-value-check.md` (Assumption 1), once per value with that item's `kind`, `options`, `choices`, and `max`. Only the batch-level checks are new: at least one item, ids, headers, answer completeness and unknown ids, and a draft's step range and unknown ids (Requirements 3, 6, 7, 8, 9, 25, 33).
- Header length is counted in code points rather than UTF-16 units, so a supplementary character counts as one: iterate the header with `for...of` rather than reading `String.length`.
- A draft carries only steps the human has left, so its `answers` record is partial: `validateBatchDraft` requires every present key to be a known id and every present value to pass `refusesQuestionAnswer`, but does not require every batch id. A step is a zero-based integer in `[0, item count)`, checked with `Number.isSafeInteger` as `validatePickRequest` does at `src/shared/question-choice.ts:35`; a negative, fractional, or out-of-range step is refused.
- The pure `toPendingBatchView` projection from a batch entry to `PendingBatchView` lives in this module so a later manager change stays small and the file remains under the 200-line limit (`eslint.config.mjs:62`); the file is new, so extraction is not needed. `src/question-command.ts` is 175 lines, which is the same reason `let-one-question-call-ask-several-questions-at-once-12-question-batch-command.md` gives its batch parser a separate module.
- Ordering: no caller changes in this subplan — the validators are added alongside existing code and are first consumed by `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`. Land after subplans 1 and 2 and before subplan 4; every step below leaves the tree green at its own commit because no production caller uses these exports until then.

## Preserved behavior

None found. At this commit no production caller imports the new module and no existing path changes behavior.

## Assumptions

1. The shared per-question value check is one export named `refusesQuestionAnswer` in `src/shared/question-choice.ts`, added beside the existing `export function validatePickAnswer(` at `src/shared/question-choice.ts:51` by `let-one-question-call-ask-several-questions-at-once-1-shared-question-value-check.md`; it replaces the private `function refusesAnswer(` at `src/questions.ts:25`.
2. The batch wire shape is one type named `PendingBatchView` in `src/protocol/tab.ts`, declared beside the existing `export type PendingQuestionView = {` at `src/protocol/tab.ts:74` by `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md`, which also declares `PendingBatchQuestionView` and `PendingBatchDraft`.
3. A `pick` answer's cap, label membership, and duplicates are already checked: `src/shared/question-choice.ts:51` `export function validatePickAnswer(`, with the cap at `:58` `if (max !== undefined && answer.length > max) return false;` and membership and duplicates at `:62` `if (!labels.has(label) || seen.has(label)) return false;`.
4. A blank free-text answer is valid today: `web/src/shared/questions/FreeTextQuestionForm.tsx:20` `onSubmit(answer);` runs with no blank check.
5. The single-question request type carries the fields a batch item reuses: `src/questions.ts:7` `export type QuestionRequest = {`, with `kind` at `:9`, `question` at `:10`, `options` at `:12`, `choices` at `:13`, `defaultOption` at `:14`, `defaultOptions` at `:15`, and `max` at `:16`.

## Existing functionality

1. The shared per-question value check `refusesQuestionAnswer` delivered in the first subplan: it lands in `src/shared/question-choice.ts` beside `export function validatePickAnswer(` at `src/shared/question-choice.ts:51`.
2. The batch view types delivered in the second subplan: `PendingBatchView`, `PendingBatchQuestionView`, and `PendingBatchDraft`, declared in `src/protocol/tab.ts` beside `export type PendingQuestionView = {` at `src/protocol/tab.ts:74`.
3. The `pick` answer validator reused by the new check: `src/shared/question-choice.ts:51` `export function validatePickAnswer(`.
4. The existing single-question request validators whose blank and duplicate rules are not duplicated: `src/shared/question-choice.ts:7` `export function validateChoiceRequest(` and `src/shared/question-choice.ts:28` `export function validatePickRequest(`.
5. The request type whose fields a batch item reuses: `src/questions.ts:7` `export type QuestionRequest = {`.

## Implementation steps

1. Create `src/shared/question-batch.ts`. Declare the batch item type by reusing the fields of `QuestionRequest` (`src/questions.ts:7`) and adding the caller's `id` and `header`, and add `validateBatchShape` with the rule set in Requirements 3 and 6 to 9. State its contract in prose: it takes an ordered item list, checks at least one item, unique non-blank ids, and non-blank headers of at most 12 code points, and returns the item list on success or `undefined` on the first refusal, as `validateChoiceRequest` does at `src/shared/question-choice.ts:7`. Import nothing from `src/questions.ts`; import wire types from `../protocol/tab.js` and the shared value check from `./question-choice.js` with the `.js` extensions required by `eslint.config.mjs:135`. Build command and green check: `$janissary/scripts/run.mjs check-diff` must pass with no new failures; the file is new and no production caller imports it yet, so the tree stays green at this commit.
2. In the same module, add `validateBatchAnswer`: given the validated item list and a record keyed by caller id, it returns `true` only when every batch id appears exactly once, no unknown key is present, and each value passes `refusesQuestionAnswer` with that item's `kind`, `options`, `choices`, and `max` (Requirement 25). Add `validateBatchDraft`: given the item list, a zero-based integer step checked with `Number.isSafeInteger`, and a partial `answers` record, it returns `true` only when the step is within the batch, every present key is a known id, and every present value passes that same check (Requirement 33). Add the pure `toPendingBatchView` projection to `PendingBatchView`, carrying the batch `id` and `tab`, each item's caller `id`, `header`, and kind fields, and any supplied draft. Build command and green check: `$janissary/scripts/run.mjs check-diff`; the tree stays green because no production caller uses these exports yet — the first consumer is `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`.

## UI design

1. None found. This subplan adds server-side pure functions only; the step panel is built in `let-one-question-call-ask-several-questions-at-once-8-reusable-fieldsets-and-batch-step-fields.md`.

## Tests

- New `src/shared/question-batch.test.ts` (a colocated `src/**/*.test.ts`): `validateBatchShape` accepts a mixed four-kind batch (Requirement 3), a one-item batch (Requirement 8), a header of exactly twelve code points, a twelve-code-point header that includes a supplementary character, and a batch of 50 items (Requirement 9); it refuses an empty batch (Requirement 8), a blank id, a duplicate id (Requirement 6), a blank header, and a thirteen-code-point header (Requirement 7).
- Same file: `validateBatchAnswer` accepts a complete record whose `ask` value is `""` and refuses a record missing an id, one with an unknown id, one with an `approve` label absent from `options`, one with a whitespace-only `choose`, and one with a `pick` list over `max` (Requirement 25).
- Same file: `validateBatchDraft` accepts a partial `answers` record with a valid step and known ids, and refuses a step outside the batch and a record with an unknown id (Requirement 33).
- Same file: `toPendingBatchView` carries the batch `id`, `tab`, and each item's caller `id`, `header`, and `kind` into the per-question views, plus a supplied draft (Requirements 6, 7).

## Out of scope

1. Registering a batch or answering one through `Questions`; that lands in `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`.
2. Serializing an answer record to JSON text; that lands in `let-one-question-call-ask-several-questions-at-once-6-question-rpc-contracts.md`.
3. Command or MCP parsing of a batch; those land in `let-one-question-call-ask-several-questions-at-once-12-question-batch-command.md` and `let-one-question-call-ask-several-questions-at-once-14-mcp-questions-array.md`.
4. Manager-side consequences of a refusal — keeping a refused batch pending, notifications, and the answer and draft RPCs; those land in `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md` and `let-one-question-call-ask-several-questions-at-once-6-question-rpc-contracts.md`.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. End-to-end check against the running app: build and start it with `npm run build` and `node bin/janus.mjs --no-open <scratch project dir>` as described in `ai/tasks/workspace/start-application.md`, connect, and in a shell tab type `question ask "Anything?"` and answer it. No batch command or panel exists yet (those land in subplans 12 and 10), so the single-question flow must look exactly as before: one question in the panel, the answer text in the transcript, no step header and no JSON object. A failure looks like a crash on module load, a panel that renders a step, or a changed answer format.
3. Reading-based check plus a focused test run: read `src/shared/question-batch.ts` and confirm four pure exports — `validateBatchShape`, `validateBatchAnswer`, `validateBatchDraft`, and `toPendingBatchView` — that none throws or does I/O, that no per-kind rule is restated (the only value check is the call to `refusesQuestionAnswer`), that ids are checked with a `Set`, that header length is counted with code-point iteration rather than `String.length`, that a draft's `answers` is treated as partial, and that no maximum batch size appears. In `src/shared/question-batch.test.ts`, a reader should find a twelve-code-point header and a twelve-code-point header with a supplementary character accepted, a thirteen-code-point header refused, a 50-item batch accepted, and no import of `src/questions.ts`. A failure looks like a `.length` header check, a required full `answers` record in the draft validator, or a restated `pick` rule.

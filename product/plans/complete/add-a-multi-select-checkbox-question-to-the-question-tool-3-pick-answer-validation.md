# Validate pick answers and enforce the cap on submission

**Complexity: 4/10** — ~20 added lines in 2 files, 5 requirements, 14 test scenarios (p=4.99)

Source plan: `./product/plans/complete/add-a-multi-select-checkbox-question-to-the-question-tool.md`
Depends on: `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-2-pick-request-validation.md`

## Goal

Make `Questions.answer` the single server-side gate for a submitted `pick` answer: an empty list is a valid "none of these", a non-empty list must be declared, unique, and within the cap, and a typed string must be non-blank. An invalid answer keeps the question open. Every answer channel funnels through this gate: `Controller.answerQuestion` at `src/controller.ts:75` (`if (!this.managers.questions.answer(tab, id, answer)) throw new Error('question not found');`) forwards the widened RPC value here, so no second path needs the same rules.

## Requirements

1. Per the user's answer "Zero allowed", `Questions.answer` accepts an empty list for a `pick` question.
2. Per the user's answer "Declared and unique", `Questions.answer` rejects a `pick` list containing a label the question did not declare and keeps the question open.
3. Per the user's answer "Declared and unique", `Questions.answer` rejects a `pick` list that repeats a label and keeps the question open.
4. Per source requirement 24, `Questions.answer` rejects a blank or whitespace-only string answer to a `pick` question and keeps it open, following the `choose` rule "refuses a blank or whitespace-only choose answer".
5. Per the user's answer "Block Submit", `Questions.answer` rejects a `pick` list longer than the cap and keeps the question open.

## Design decisions

- Add a pure `validatePickAnswer` to `src/shared/question-choice.ts`, beside `validatePickRequest`, and have `Questions.answer` delegate `pick` checks to it. The validator receives the declared choices, the optional cap, and the submitted answer; it returns a boolean. Extend that module rather than creating a new one: it is 26 lines today (`src/shared/question-choice.ts:1`, `import type { QuestionChoice } from '../protocol/tab.js';`) and subplans 1 and 2 add only `formatQuestionAnswer` and `validatePickRequest`, so it stays well under the 200-line `max-lines` limit.
- Declaration order is a property of the declared `choices`, so the validator only checks membership and uniqueness. No separate ordering helper is needed; the answer already arrives in declaration order from the panel's pure module `web/src/shared/questions/pick-selection.ts` owned by `add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md`.
- Compare labels exactly, with the same case-sensitive, whitespace-significant rule `validateChoiceRequest` uses at `src/shared/question-choice.ts:24` (`!labels.has(defaultOption)`). Declared labels are already non-blank and unique through subplan 2's reuse of `validateChoiceRequest`, so a blank entry or a case/whitespace variant of a declared label is simply undeclared and rejected (requirement 2).
- Apply the cap only when `max` is defined, by comparing the list length with `max`; never derive a cap from `choices.length`. That matches subplan 2's decision that a cap above the option count imposes no effective cap. An empty list is accepted regardless of the cap (requirement 1).
- Treat a string answer as typed text: accept any non-blank string verbatim, including one equal to `CUSTOM_ANSWER_LABEL` or shaped like JSON, and never check it against declared labels. `choose` already accepts a nonblank answer that is not a listed label at `src/questions.test.ts:112` ("accepts a nonblank choose answer verbatim even when it is not a listed label"); only blank and whitespace-only text is rejected (requirement 4, Assumption 4).
- Keep the non-`pick` branches in `Questions.answer` exactly as they are: `approve` still checks membership in `options`, `choose` still rejects a blank string, and the list refusal for every kind other than `pick` added by subplan 1 still runs before the new `pick` branch. This subplan adds one branch; it does not rewrite the other kinds.
- Land this subplan after subplans 1 and 2. Subplan 1 widens the answer type and the `max`/`defaultOptions` fields; subplan 2 puts `validatePickRequest` in the same shared module. No `pick` producer exists until subplans 4, 6, and 9, so this subplan has no new callers and stays green at its own commit.

## Preserved behavior

1. An `approve` answer with a declared label still resolves the waiting caller with that label verbatim. It must not resolve with a different value after the answer type widens. Test: `src/questions.test.ts` "resolves an answered question with the given value".
2. A `choose` answer still rejects a blank or whitespace-only string and keeps the question open. It must not resolve the caller or clear the pending view for blank text. Test: `src/questions.test.ts` "refuses a blank or whitespace-only choose answer and keeps the question open".

## Assumptions

1. Subplan 1 widens `answer` at `src/questions.ts:64` (`answer(tab: string, id: string, answer: string | null): boolean` in today's code) to accept `string | string[] | null`; this subplan adds validation inside that gate.
2. Every submitted answer reaches that gate through `Controller.answerQuestion` at `src/controller.ts:75` (`if (!this.managers.questions.answer(tab, id, answer)) throw new Error('question not found');`); there is no second path that resolves a pending answer.
3. After subplan 1 lands, `QuestionRequest` at `src/questions.ts:6` (`export type QuestionRequest = {`) carries `choices`, `defaultOptions`, and `max` for `pick` questions: `choices?: QuestionChoice[]` is there today and the other two are added by subplan 1.
4. `CUSTOM_ANSWER_LABEL` at `src/shared/question-choice.ts:5` (`export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`) is the reserved alternative label; after subplan 2 rejects it as a declared option, an answer equal to it can only be typed text.

## Existing functionality

1. `Questions.answer` at `src/questions.ts:64` (`answer(tab: string, id: string, answer: string | null): boolean`) owns kind validation and the active-entry id check.
2. `validateChoiceRequest` at `src/shared/question-choice.ts:7` (`export function validateChoiceRequest(`) establishes the shared reserved-label and exact-membership rules reused here.
3. `QUESTION_CANCELLED` at `src/questions.ts:4` (`export const QUESTION_CANCELLED = 'Question cancelled.';`) is the cancel value, unchanged by answer validation.
4. The exact-label `Set` at `src/shared/question-choice.ts:16` (`const labels = new Set<string>();`) is the membership-and-duplicate pattern `validatePickAnswer` reuses.

## Implementation steps

Land both steps in one commit after subplans 1 and 2. Each step names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves it green, and each must leave the tree green without waiting for a later subplan.

1. **Shared validator.** Add the pure `validatePickAnswer` to `src/shared/question-choice.ts` beside `validatePickRequest`, reusing the `Set` pattern at `src/shared/question-choice.ts:16`. Its contract: take the declared `QuestionChoice[]`, one optional numeric cap, and a `string | string[]` answer; return `true` for an empty list; for a non-empty list require every entry to match a declared label exactly, no repeats, and a length no greater than the cap when one is defined; for a string require non-blank text and accept it verbatim. Return `false` for every rejection, never an error string, and do no I/O. No new import is needed because the module already imports `QuestionChoice` with the `.js` extension. Add its cases to `src/shared/question-choice.test.ts` in this step. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. **Wire the gate.** In `src/questions.ts`, import `validatePickAnswer` directly from `./shared/question-choice.js` with the NodeNext `.js` extension and no barrel, then call it in `answer` when `entry.kind === 'pick'`, passing `entry.choices` and `entry.max`. Keep the active-entry id check, the `approve` membership check, the `choose` blank check, and subplan 1's list refusal for other kinds ahead of the new branch. A rejection returns `false` before `finish`; an accepted answer falls through to the existing `finish(entry, answer ?? QUESTION_CANCELLED)` call, so a rejected answer leaves `pendingFor` unchanged and the queue untouched. Add the `src/questions.test.ts` cases in this step. `src/questions.ts` is 128 lines and grows by one import and one branch, and the shared module stays far under 200 lines even after subplans 1 and 2, so no extraction is needed. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user-visible surface changes; this subplan closes the server-side gate. The panel's over-cap Submit state arrives in a later subplan.

## Tests

- `src/shared/question-choice.test.ts`: an empty list is accepted and a non-empty list of declared labels is accepted with no cap and with a cap at its length (requirement 1 and the cap decision).
- `src/shared/question-choice.test.ts`: an undeclared label including a case or whitespace variant is rejected (requirement 2), a repeated label is rejected (requirement 3), a blank or whitespace-only string is rejected and a non-blank string is accepted verbatim including the reserved label (requirement 4), and an over-cap list is rejected (requirement 5).
- `src/questions.test.ts`: a `pick` answer with an empty list resolves the waiting caller and clears `pendingFor` (requirement 1); an undeclared label, a repeat, a blank string, and an over-cap list each return `false` from `answer` and leave `pendingFor` unchanged with `finish` never called (requirements 2 through 5).
- `src/questions.test.ts`: the existing "resolves an answered question with the given value" and "refuses a blank or whitespace-only choose answer and keeps the question open" cases keep passing (preserved 1 and 2).

## Out of scope

- Preventing the human from checking more labels than the cap; that is the panel's later job and is deliberately allowed here.
- Parser and MCP request validation, which are separate subplans.
- Trimming typed text on the server, or deriving a cap from the option count; the panel trims in `add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md` and subplan 2 settled the cap rule.
- No user or developer documentation page is a requirement here; the specs belong to `add-a-multi-select-checkbox-question-to-the-question-tool-10-specs.md`.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual end-to-end check against the running app: start Janissary, open a shell tab, and run `question approve "Deploy?" yes no`; answering `yes` must print exactly `yes`. Then run `question choose "Ship?" stable beta`, answer with a whitespace-only string, and confirm the panel stays open and the command does not finish; answering `stable` must print exactly `stable`. A failure looks like a question resolving on the blank answer, a changed label, or a cancel resolving to anything other than `Question cancelled.`.

No `pick` producer exists until subplans 4, 6, and 9, so those commands cannot submit a `pick` answer yet. Confirm the new gate by reading `src/questions.ts` alongside `src/shared/question-choice.ts`: `answer` must call `validatePickAnswer` for every `pick` answer before `finish`, an empty list must pass, and an over-cap list must return `false` without resolving the caller. Cross-check the case names in `src/questions.test.ts` and `src/shared/question-choice.test.ts` against requirements 1 through 5; a missing case means the gate is not pinned. A failure looks like a resolved over-cap answer or a rejected empty list.

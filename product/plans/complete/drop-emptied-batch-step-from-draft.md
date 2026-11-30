# Drop an emptied batch step from the saved draft

**Complexity: 2/10** — ~4 added lines, 1 file, 5 requirements, 4 scenarios (p=4.08)

## Goal

The batch question panel saves the current step's answer in the server-held draft when the human presses **Next** or **Back**. When the step is a `choose` or `approve` step that is now empty, for example a cleared "Type your own answer" field, the panel keeps the step's earlier saved value. That value returns when the tab is re-entered, so the human sees a value they cleared and may submit it without noticing. This plan makes an emptied step leave no answer in the saved draft, as the source plan requires, so the draft holds only values the step's current input produces. It matters because the panel reseeds from the draft on every mount, and a stale value there looks like the human's own current input.

## Requirements

1. When **Next** or **Back** leaves a `choose` step whose answer is empty, the `updateQuestionDraft` request omits that step's id, so an earlier saved value for it does not survive. Source: "an invalid or empty step is left out of the draft" (`product/plans/complete/let-one-question-call-ask-several-questions-at-once.md:69`).
2. When **Next** or **Back** leaves an `approve` step with no label chosen, the `updateQuestionDraft` request omits that step's id. Source: the same line 69 rule.
3. When **Next** or **Back** leaves a `choose` or `approve` step that has a valid answer, the `updateQuestionDraft` request carries that answer under its id, as it does today.
4. A blank `ask` answer is still saved as an empty string under its id, because a blank `ask` is a valid answer (`product/plans/complete/let-one-question-call-ask-several-questions-at-once.md:24`).
5. Only the step being left is affected: every other id in the draft is sent unchanged.

## Design decisions

- The fix goes in the form's shared `advance` path, keyed on `stepAnswer` returning `undefined`, which is the existing signal for an empty `choose` or `approve` step (`web/src/shared/questions/batch-steps.ts`). It does not re-validate with `isStepSubmitEnabled`, because `stepAnswer` already encodes emptiness and a `pick` step's empty list is a valid answer that must still be sent (Assumption 3).
- The remaining answers are rebuilt from the previous state with the step's id left out, rather than deleting a key from the existing object, so the previous state is not mutated (Assumption 4).
- `batch-steps.ts` is unchanged; the rule lives where the draft is sent, in `BatchQuestionForm.tsx`.
- The spec gains one sentence stating the rule, because the spec currently promises that saved answers come back "intact" without saying what an emptied step does.

## Preserved behavior

1. Answers on steps that were left with a valid value are still sent in the draft and still seed the panel on remount. Negative assertion: a valid earlier answer must not be dropped when a later step is left. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "sends one draft on Next and one on Back, none while typing".
2. A blank `ask` answer is still sent as an empty string and is not treated as emptied. Negative assertion: a blank `ask` must not be omitted from the draft. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "saves a blank ask as an empty string in the draft" (renamed from "leaves a step with no value out of the draft" by this plan; the assertion is unchanged).
3. Back on a step with a valid answer keeps that answer when the human returns to it in the same mount. Negative assertion: returning to a left step must not clear its answer. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "keeps earlier answers when going Back".

## Assumptions

1. The server replaces the whole saved draft on each `updateQuestionDraft`: `src/questions.ts:99` reads `entry.draft = { step, answers };`, so an id missing from the request is missing from the saved draft.
2. `refusesQuestionAnswer` refuses a blank `choose` answer and an `approve` value absent from `options`: `src/shared/question-choice.ts:79` reads `if (kind === 'approve' && !options?.includes(answer)) return true;` and `src/shared/question-choice.ts:80` reads `return kind === 'choose' && answer.trim() === '';`.
3. `stepAnswer` returns `undefined` only for an empty `choose` or `approve` answer and returns `[]` for an empty `pick`: `web/src/shared/questions/batch-steps.ts` reads `return answer === '' ? undefined : answer;` for non-`ask` kinds, and `pickAnswer` returns a list.
4. `advance` builds the new answers from `state.answers`: `web/src/shared/questions/BatchQuestionForm.tsx` reads `const answers = answer === undefined ? state.answers : { ...state.answers, [question.id]: answer };`.
5. **Next** is disabled for an empty `choose` or `approve` step: `web/src/shared/questions/BatchQuestionForm.tsx` reads `disabled={!enabled}` on the submit button, and `isStepSubmitEnabled` is false for an empty value. So an emptied step is only ever left with **Back**, and an unanswered `approve` step cannot be left with **Next**.
6. An `approve` radio cannot be deselected, so an `approve` step can only be empty when the draft holds no value for it or holds an empty string: `web/src/shared/questions/batch-steps.ts` reads `return text ?? step.defaultOption ?? '';` for non-`choose`, non-`pick` kinds.

## Existing functionality

1. `stepAnswer` in `web/src/shared/questions/batch-steps.ts` returns `undefined` for an empty `choose` or `approve` answer, which is the signal the fix keys on.
2. The `advance` function in `web/src/shared/questions/BatchQuestionForm.tsx` already computes the step's answer and sends it with `updateQuestionDraft`; the fix changes only its `answers` expression.
3. `renderForm`, `makeStep`, `makeBatch`, and `answerCalls` in `web/src/shared/questions/BatchQuestionForm.test.tsx` already build a batch, render the form, and read the draft requests.
4. `CUSTOM_ANSWER_LABEL` imported from `@shared/shared/question-choice` already names the custom row that the existing focus tests address by role and name.

## Implementation steps

1. In `web/src/shared/questions/BatchQuestionForm.tsx`, change `advance` so that when `stepAnswer` returns `undefined`, the answers it sends and stores are `state.answers` without the current step's id. Build that object with `Object.fromEntries` over `Object.entries(state.answers)` filtered to ids other than `question.id`, so a `__proto__` id remains an own property. The non-empty branch keeps its `{ ...state.answers, [question.id]: answer }` assignment. Leave `web/src/shared/questions/batch-steps.ts` unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/BatchQuestionForm.test.tsx`, add the tests listed under Tests, and rename the test "leaves a step with no value out of the draft" to "saves a blank ask as an empty string in the draft" without changing its assertion. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, add one sentence to the batch draft paragraph stating that a step left empty with **Next** or **Back** is removed from the saved answers. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. Pressing **Back** on a `choose` step whose custom field was cleared moves to the previous step. The cleared step leaves no saved answer, so after the tab is switched away and back the step shows its unchosen state, with **Next** disabled.
2. Within the same mount, returning to the cleared step by **Next** after **Back** shows the field still empty and **Next** still disabled, because the local input for that step is unchanged.
3. Pressing **Back** on an `approve` step with no label chosen moves to the previous step; on return after a tab switch the step shows no radio selected.
4. No control, label, key binding, or focus rule changes. The footer buttons, the `Question <n> of <total>` hint, and the focus rules stay as they are.

## Tests

- `web/src/shared/questions/BatchQuestionForm.test.tsx`, in the `BatchQuestionForm drafts` block:
  - Requirement 1: a batch of `ask` "x", `choose` "c" with choices One and Two, and `ask` "d", mounted from a draft at step 1 with answers `{ x: 'hi', c: 'custom text' }`; clear the `CUSTOM_ANSWER_LABEL` textbox and press **Back**; expect one `updateQuestionDraft` with step 0 and answers `{ x: 'hi' }`. This fails before the fix because the earlier `c` value is kept.
  - Requirement 2: a batch of `ask` "x", `approve` "a" with options Yes and No, and `ask` "d", mounted from a draft at step 1 with answers `{ x: 'hi', a: '' }`; press **Back**; expect step 0 and answers `{ x: 'hi' }`. This fails before the fix. The plan presses **Back** rather than **Next**, because **Next** is disabled on an empty `approve` step (Assumption 5).
  - Requirement 4: the renamed "saves a blank ask as an empty string in the draft" test, unchanged in its assertion.
  - Requirement 3 and 5: the existing "sends one draft on Next and one on Back, none while typing" and "keeps earlier answers when going Back" tests must keep passing unchanged.

## Out of scope

- A `pick` step whose selection is over its cap is still sent in the draft; the server refuses the whole draft in that case. This is a separate gap and is not changed here.
- Changes to `web/src/shared/questions/batch-steps.ts`, `src/questions.ts`, or the server's draft validation.
- Changes to the seeding path on mount, to the submit path, or to the server-side draft store.
- Help pages: the fix changes no command, flag, or key binding.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; it must pass with no lint, typecheck, or test failures.
2. Manual check: run the app, start a `question batch` with three steps (an `ask`, a `choose` with choices One and Two, and an `ask`). On step 2 choose **Type your own answer**, type `temp`, press **Next** then **Back** so step 2 is saved with `temp`. On step 2, clear the custom field, press **Back** to step 1, press **Next** to return to step 2, then switch to another tab and return. Expected: the batch shows step 2 with no choice selected and **Next** disabled. Failure: the custom field shows `temp` again or **Next** is enabled.

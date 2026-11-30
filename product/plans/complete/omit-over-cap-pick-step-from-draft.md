# Omit an over-cap pick step from the saved draft

**Complexity: 2/10** — ~1 added production line, 1 file, 3 requirements, 3 scenarios (p=3.52)

## Goal

The batch question panel saves the current step's answer in the server-held draft when the human presses **Next** or **Back**. When the step is a `pick` step with more checkboxes checked than its `max` allows, the panel sends that over-cap selection anyway. The server refuses the whole draft update because the pick answer is over its cap, so the answers saved before it stay stale until the human returns to that step and unchecks the extra boxes. Every later **Next** or **Back** resends the over-cap answer inside the whole answers record, so every draft update is refused. This plan makes an over-cap pick step leave no answer in the saved draft, the same way an empty step does, so the stored progress stays current and the server accepts each draft update. It matters because a tab switch or page reload restores the saved draft, and a stale draft loses the answers given since the last accepted update.

## Requirements

1. When **Back** leaves a `pick` step whose checked labels exceed its `max`, the `updateQuestionDraft` request omits that step's id, so the over-cap selection is not sent and the earlier answers are still carried. Source: "an invalid or empty step is left out of the draft" (`product/plans/complete/let-one-question-call-ask-several-questions-at-once.md:69`).
2. When **Back** leaves a `pick` step whose checked labels equal its `max`, the `updateQuestionDraft` request carries that step's id with those labels, because a selection at the cap is valid. Source: the same line 69 rule, read with the server's cap check (`src/shared/question-choice.ts`, `validatePickAnswer`, "if (max !== undefined && answer.length > max) return false;").
3. When **Next** or **Back** leaves a `pick` step with no checked label, the request carries that step's id with an empty list, because an empty pick list is a valid answer the server accepts (`src/shared/question-choice.ts`, `validatePickAnswer`, "if (answer.length === 0) return true;").

**Next** is disabled while a `pick` step is over its cap, so Requirement 1 is the only way an over-cap step is left, and the draft-saving path for it is **Back**.

## Design decisions

- The fix goes in the form's shared `advance` path, which already decides what a left step contributes to the draft. The step's answer is computed only when the step is submittable under `isStepSubmitEnabled`; otherwise the step's id is left out, using the same branch that already removes an emptied step's id. This is the existing "invalid or empty step" rule from the source plan, applied to a pick over its cap (Assumption 1 and Assumption 2).
- Gating on `isStepSubmitEnabled` gives the same answer as the server for every state the panel can reach. For a `pick` step, the panel's own check is the cap alone, and a checkbox state can only be over the cap or within it; the server's other pick checks (declared labels, no repeats) hold by construction of the checkboxes (Assumption 1, Assumption 3).
- Clamping an over-cap selection to its first labels was rejected. The source rule says an invalid step is left out, and clamping would silently send a different answer than the one the human sees checked.
- `batch-steps.ts` and the server validator are unchanged. The rule lives where the draft is sent, in `BatchQuestionForm.tsx`, as it does for the emptied-step rule.
- The spec gains a clause in the existing sentence about steps removed from the saved answers, because the spec promises the saved answers are intact and does not yet say what an over-cap pick step does.

## Preserved behavior

1. Answers on steps that were left with a valid value are still sent in the draft. Negative assertion: a valid earlier answer must not be dropped when a later step is left. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "sends one draft on Next and one on Back, none while typing".
2. A blank `ask` answer is still sent as an empty string and is not treated as omitted. Negative assertion: a blank `ask` must not be omitted from the draft. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "saves a blank ask as an empty string in the draft".
3. A `choose` step whose custom answer was cleared is still omitted from the draft. Negative assertion: an emptied `choose` step must not keep its earlier value. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "omits a choose step whose custom answer was cleared from the draft".
4. An empty `pick` list is still accepted in the submitted record. Negative assertion: an empty `pick` list must not be replaced by a missing key. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "keeps a blank ask and an empty pick list in the record".

## Assumptions

1. The panel's pick check is the cap alone: `web/src/shared/questions/pick-selection.ts` reads `return max === undefined || state.checked.length <= max;` in `isPickSubmitEnabled`, and `isStepSubmitEnabled` in `web/src/shared/questions/batch-steps.ts` returns `isPickSubmitEnabled(pickState(step, input), asPickQuestion(step))` for `pick` steps.
2. The server refuses an over-cap pick answer: `src/shared/question-choice.ts` reads `if (max !== undefined && answer.length > max) return false;` in `validatePickAnswer`, and `refusesQuestionAnswer` returns `!validatePickAnswer(choices, max, answer)` for `pick`.
3. The server accepts an empty pick list: `src/shared/question-choice.ts` reads `if (answer.length === 0) return true;` in `validatePickAnswer`.
4. The checkbox state can exceed the cap on screen: `web/src/shared/questions/PickFieldset.tsx` renders each checkbox without a `disabled` attribute tied to `max`, so a human can check more than `max` labels, which is the situation this plan covers.
5. The server replaces the whole saved draft on each update: `src/questions.ts:99` reads `entry.draft = { step, answers };`, so an id missing from the request is missing from the saved draft.

## Existing functionality

1. `isStepSubmitEnabled` in `web/src/shared/questions/batch-steps.ts:52` already answers "is this step's current input valid" for every kind, and the form already computes it as `enabled` in `web/src/shared/questions/BatchQuestionForm.tsx:60`.
2. The `advance` function in `web/src/shared/questions/BatchQuestionForm.tsx:97` already builds the answers record with `Object.fromEntries` over the state's entries filtered by id, so an omitted step keeps the earlier answers and does not mutate state. The fix reuses that branch.
3. `stepAnswer` in `web/src/shared/questions/batch-steps.ts:57` returns the pick answer through the existing `pickAnswer` in `web/src/shared/questions/pick-selection.ts`, unchanged by this fix.
4. `renderForm`, `makeStep`, and `makeBatch` in `web/src/shared/questions/BatchQuestionForm.test.tsx` already build a batch, render the form, and read the draft requests, and the `pick` checkboxes are addressed by role and name as in `web/src/shared/questions/PickQuestionForm.test.tsx`.

## Implementation steps

1. In `web/src/shared/questions/BatchQuestionForm.tsx`, change the first line of `advance` so the step's answer is `stepAnswer(question, input)` only when `enabled` is true, and `undefined` otherwise. The existing omit branch and the non-empty branch stay as they are, so an over-cap pick is removed and an emptied `choose` or `approve` step is still removed. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/BatchQuestionForm.test.tsx`, add the tests listed under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, extend the sentence about steps removed from the saved answers so it names a pick step with more checkboxes than its cap. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. Checking two labels on a `pick` step with a cap of one still shows both checkboxes checked and leaves **Next** and **Submit** disabled, as before.
2. Pressing **Back** on that step moves to the previous step and sends a draft without the pick step's id; the earlier steps' answers are kept.
3. After a tab switch and return, the pick step shows no checkbox checked, because the over-cap selection was not saved, and **Next** is enabled for that empty selection.
4. No control, label, key binding, or focus rule changes.

## Tests

- `web/src/shared/questions/BatchQuestionForm.test.tsx`, in the `BatchQuestionForm drafts` block:
  - Requirement 1: "omits a pick step over its cap from the draft on Back". A batch of `ask` "x", a `pick` "p" with choices One and Two and `max: 1`, and `ask` "d", mounted from a draft at step 1 with answers `{ x: 'hi' }`; check One and Two, press **Back**; expect one `updateQuestionDraft` with step 0 and answers `{ x: 'hi' }`. This fails before the fix because the over-cap `p` value is sent.
  - Requirement 2: "sends a pick step at its cap in the draft on Back". The same batch mounted at step 1 with answers `{ x: 'hi' }`; check One only, press **Back**; expect step 0 and answers `{ x: 'hi', p: ['One'] }`. This passes before and after the fix and pins the boundary.
  - Requirement 3: "sends an unchecked pick step as an empty list in the draft". The same batch from step 0 with nothing checked; press **Next** twice; expect step 2 and answers `{ x: '', p: [] }`. This passes before and after the fix and guards the empty-list case.
  - Guard: the existing "sends one draft on Next and one on Back, none while typing" and "keeps earlier answers when going Back" tests must keep passing unchanged.

## Out of scope

- A server-side change. The server already refuses an over-cap pick, and the fix keeps such a value out of the draft, so `src/shared/question-batch.ts` and `src/questions.ts` are unchanged.
- Clamping an over-cap selection instead of omitting it.
- Disabling checkboxes past the cap. The on-screen behavior stays as it is.
- Changes to seeding on mount, to submit, or to the answer record sent on **Submit**.
- Help pages: the fix changes no command, flag, or key binding.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; it must pass with no lint, typecheck, or test failures.
2. Manual check: run the app, start a `question batch` with three steps (an `ask`, a `pick` with choices One, Two, and Three and `--max 1`, and an `ask`). On step 2 check One and Two, press **Back** to step 1, type `first` in step 1, press **Next** to return to step 2, then switch to another tab and return. Expected: the panel reopens on step 2 with no checkbox checked and **Next** enabled; pressing **Back** shows `first` on step 1. Failure: One and Two show checked again after the tab switch, or `first` is missing when step 1 is shown again.

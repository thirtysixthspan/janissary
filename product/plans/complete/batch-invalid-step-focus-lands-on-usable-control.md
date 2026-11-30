# Keep focus on a usable control when a batch choose or pick step arrives invalid

**Complexity: 2/10** — ~2 added production lines, 1 file, 5 requirements, 6 scenarios (p=4.10)

## Goal

When Next or Back shows a batch `choose` or `pick` step whose selection is not yet valid, such as a selected typed alternative with its text cleared or more pick checkboxes than the cap, the step's Next or Submit button is disabled. The focus rule in the batch form still targets that button, so keyboard focus lands on a control the human cannot use and is lost on arrival. This plan makes focus land on the step's first radio or checkbox in that case, so a keyboard or screen-reader user can operate the step at once. It matters because the answer panel is the only way the agent's question gets answered, and a lost focus position forces a Tab-through on every invalid arrival.

## Requirements

1. When a batch `choose` step arrives through Next or Back with a selected typed alternative whose text is empty, focus moves to the step's first radio.
2. When a batch `pick` step arrives through Next or Back with more checked labels than its cap, focus moves to the step's first checkbox.
3. When a batch `choose` or `pick` step arrives with a valid default or saved answer, focus still moves to the step's Next or Submit button.
4. When a batch `ask` or `approve` step arrives, focus behavior is unchanged: the text field for `ask`, the first radio for `approve`.
5. Focus moves on arrival only, not while the human edits the current step, so typing an invalid answer does not pull focus away from the field.

## Design decisions

- The focus rule chooses between Next or Submit and the step's first input using the same submit-enabled value that enables the footer button, so a disabled control is never the focus target. See Assumption 2.
- The existing once-per-step guard stays as it is, so the fix adds no new focus trigger. See Assumption 3.
- The fallback target is the step's first radio or checkbox, the selector the step already uses for an unselected arrival, rather than the Back control. This matches the single forms, which focus their first option when no valid default is selected. See Assumption 4.

## Preserved behavior

1. A batch `choose` or `pick` step that arrives with a valid default still focuses Next or Submit. Negative assertion: focus must not move to the step's first radio or checkbox in that case. Test: `focuses the advance control of a $kind step with a default` in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
2. A batch step of each kind focuses its first control on mount. Negative assertion: the form must not focus the footer button on an unselected step. Test: `focuses the first control of a $kind step on mount` in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
3. Tab and Shift+Tab wrap through the step and the enabled footer controls. Negative assertion: focus must not leave the form from the last enabled control or from the first one. Test: `wraps Tab and Shift+Tab through the step and the enabled footer controls` in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
4. Focus follows the next step's kind on Next and Back but not while typing. Negative assertion: focus must not move back to Next or the first radio while the human types in an ask field. Test: `follows the next step kind on Next and Back but not while typing` in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
5. Escape inside the form still reaches the form's key handler unchanged. Negative assertion: the form must not swallow the Escape keydown before it reaches `onKeyDown`. Test: `passes each keydown inside the form to onKeyDown, Escape included` in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
6. A pick step over its cap is omitted from the saved draft on Back. Negative assertion: an over-cap selection must not be saved as the step's answer. Test: `omits a pick step over its cap from the draft on Back` in `web/src/shared/questions/BatchQuestionForm.test.tsx`.

## Assumptions

1. A disabled button cannot take keyboard focus, so calling `focus()` on the disabled footer button leaves focus where it was. Anchor: `web/src/shared/questions/BatchQuestionForm.tsx:81`, `advanceRef.current?.focus()` on the button rendered with `disabled={!enabled}`.
2. `enabled` is the submit-enabled value for the current step, computed from `isStepSubmitEnabled` for the same input that `hasSelection` reads. Anchor: `web/src/shared/questions/BatchQuestionForm.tsx:60`, `const enabled = question ? isStepSubmitEnabled(question, input) : false;`.
3. The focus effect runs once per step key because it returns early when `focusedForRef.current === stepKey`, so a later change of `enabled` while typing does not refocus. Anchor: `web/src/shared/questions/BatchQuestionForm.tsx:72`, `if (!question || focusedForRef.current === stepKey) return;`.
4. The single forms focus their first option when no valid default is selected. Anchor: `product/specs/agent-questions.md`, section "Keyboard focus and navigation", sentence "focus starts on **Submit** when a default is selected and on the first option otherwise."
5. A choose step that arrives with an empty typed alternative is not valid, because `isStepSubmitEnabled` refuses it. Anchor: `web/src/shared/questions/batch-steps.ts`, `isStepSubmitEnabled` calling `refusesQuestionAnswer` with `stringAnswer`.

## Existing functionality

1. The per-step focus effect that already picks a control by kind, with the `hasSelection` branch and the `selector` fallback. Anchor: `web/src/shared/questions/BatchQuestionForm.tsx:71`, `useEffect` keyed on `[stepKey, question, hasSelection]`, and `const selector = question.kind === 'pick' ? 'input[type="checkbox"]' : 'input[type="radio"]';`.
2. The submit-enabled value already computed per step. Anchor: `web/src/shared/questions/BatchQuestionForm.tsx:60`, `const enabled`.
3. The first-control selector the effect already uses for unselected arrivals. Anchor: `web/src/shared/questions/BatchQuestionForm.tsx:83`, the `selector` constant.

## Implementation steps

1. In `web/src/shared/questions/BatchQuestionForm.tsx`, change the focus effect's `hasSelection` branch so it focuses the advance button only when `enabled` is also true. Otherwise the branch falls through to the first-control selector used for unselected arrivals. Add `enabled` to the effect's dependency array so the lint rule for hook dependencies stays satisfied; the once-per-step guard keeps this from refocusing while typing. The ask and approve branches are not touched. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/BatchQuestionForm.test.tsx`, add the two failing-before tests named in the Tests section to the `BatchQuestionForm keyboard and focus` describe block. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/agent-questions.md`, the batch sentence in "Keyboard focus and navigation" that names the step's Next or Submit focus rule, so it says that button is focused only when it is enabled. No help page describes focus on arrival, so `help/` is not touched. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A two-step batch whose first step is `ask` and whose second step is `choose` with choices `One` and `Two`. The human presses Next, selects the typed alternative without typing, presses Back, then presses Next again. The step shows its header, `Question 2 of 2`, the radios `One`, `Two`, and the typed alternative, with Submit disabled.
2. Keyboard focus lands on the radio `One`, not on the disabled Submit button.
3. When the typed alternative is filled, Submit enables; focus stays where the human left it.
4. Focus on a valid default still lands on Next or Submit, as in Preserved behavior entry 1.
5. A pick step over its cap behaves the same way: focus lands on its first checkbox.
6. Accessibility: the focused control is always enabled, so a screen-reader user announces a usable control on arrival.

## Tests

In `web/src/shared/questions/BatchQuestionForm.test.tsx`, in the `BatchQuestionForm keyboard and focus` describe block, one new test case:

- `focuses the first radio when a choose step arrives with an empty custom answer`. Two-step batch: `ask` then `choose` with `One` and `Two`. Press Next, select the typed alternative, press Back, press Next again, then expect Submit disabled and the radio `One` focused. Requirement 1. It fails before the fix, with focus on the disabled Submit button, and passes after it.
- `focuses the first checkbox when a pick step arrives over its cap`. Two-step batch: `ask` then `pick` with `One` and `Two` and `max` of 1. Press Next, check `One` and `Two`, press Back, press Next again, then expect Submit disabled and the checkbox `One` focused. Requirement 2. It fails before the fix and passes after it.

Requirement 3 is covered by the existing test named in Preserved behavior entry 1, and requirement 5 by the existing test named in Preserved behavior entry 4; both keep passing unchanged.

## Out of scope

- Changing the single choice and pick forms, which already focus their first option when no valid default is selected.
- Changing the Tab-wrap, the Escape handler, the over-cap omission from the draft, or the focus after Next. Those stay as they are.
- Changing the focus target for ask and approve steps.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Moving focus to the Back control. The step's first radio or checkbox is the target; Back is not used as a fallback.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. It must pass.

Manual check: start the app, open a batch question with a first step of `ask` and a second step of `choose` with two options, and press Next, select the typed alternative without typing, press Back, then press Next. Focus should be on the first radio, and the Submit button should be disabled. Failure looks like focus staying on the greyed-out Submit button, so pressing Tab moves to Cancel instead of the radio group.

Spec check: read `product/specs/agent-questions.md` section "Keyboard focus and navigation" and confirm the batch sentence says a `choose` or `pick` step focuses Next or Submit only when a default or saved answer is selected and that button is enabled, and its first option otherwise. The change was not made correctly if that sentence still says only "when a default or saved answer is selected."

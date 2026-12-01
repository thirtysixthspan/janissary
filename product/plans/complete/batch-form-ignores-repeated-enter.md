# Ignore auto-repeated Enter in the batch form so a held key cannot advance or submit several steps

**Complexity: 2/10** — ~2 added production lines, 1 file, 4 requirements, 6 scenarios (p=3.97)

## Goal

Holding Enter on a batch step makes the browser send repeated Enter keydowns, and each one currently advances the step, or submits the whole batch on the last step, because the step handler does not look at the keydown's repeat flag. A held key can therefore walk past steps the human has not read and submit a batch they did not finish, and a submitted answer cannot be recalled. The composition guard already added to the same handler must keep working. This plan makes a repeated Enter do nothing on the step-advance path and on the focused footer buttons, leaves the first press unchanged, and pins the behavior with tests.

## Requirements

1. A repeated Enter keydown on a batch step whose **Next** button is enabled does not advance the step and sends no draft ("Ignore auto-repeated Enter in the batch form so a held key cannot advance or submit several steps", the backlog entry on this branch).
2. A repeated Enter keydown on the last batch step does not submit the batch and sends no answer (the same backlog entry, the submit half of "advance or submit several steps").
3. A repeated Enter keydown on the focused **Next** or **Submit** button has its default prevented, so the native activation of that button does not run and no draft or answer is sent.
4. A first-press Enter keydown on the focused **Next** button is not prevented, so the button's native activation still runs and the step advances as before.

## Design decisions

- The step handler's existing early-return line in `onStepKeyDown` gains the repeat flag, so a repeated Enter returns before any advance or submit. The composition condition on the following line is untouched (Assumption 1).
- The form's `onFormKeyDown` handler calls `preventDefault` on any Enter keydown whose repeat flag is set, after forwarding the event to `onKeyDown`. Preventing the default is what suppresses the native click on a focused **Next** or **Submit** button and implicit submission, and the step handler alone cannot do that (Assumption 2).
- The prevention is gated on the repeat flag alone, so a first-press Enter is never prevented and the native click on a focused button still runs (Requirement 4).
- Escape, Tab wrap, focus placement, the over-cap omission, and the composition guard are not modified (Preserved behavior).
- No new helper is added: the change is one added condition and one added `if` line in the existing handlers.

## Preserved behavior

1. A first-press Enter advances an enabled non-last batch step. Negative assertion: an Enter while **Next** is disabled must not send a draft or move the step. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "advances on Enter only while Next is enabled".
2. A first-press Enter submits the batch on the last step once **Submit** is enabled. Negative assertion: an Enter while **Submit** is disabled must not send an answer. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "submits on Enter on the last step only while Submit is enabled".
3. A composing Enter does not advance or submit a batch step. Negative assertion: an Enter flagged as composing, by `isComposing` or keyCode 229, must send nothing and leave the step unchanged. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "does not advance on a composing Enter in the ask field (isComposing)".
4. Every keydown inside the form still reaches the panel's `onKeyDown`, so Escape keeps cancelling. Negative assertion: an Escape keydown must not be dropped before `onKeyDown` receives it. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "passes each keydown inside the form to onKeyDown, Escape included".
5. Tab and Shift+Tab wrap through the current step's controls and the enabled footer controls. Negative assertion: a Tab on the last control must not leave the form, and a Shift+Tab on the first control must not leave the form. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "wraps Tab and Shift+Tab through the step and the enabled footer controls".
6. A pick step over its cap is omitted from the saved draft on Back. Negative assertion: a pick step with more checked labels than its cap must not be saved with those labels. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "omits a pick step over its cap from the draft on Back".
7. The first control of a step receives focus on mount. Negative assertion: the first control of an `ask` step must not be left unfocused on mount. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "focuses the first control of a $kind step on mount".

## Assumptions

1. `web/src/shared/questions/BatchQuestionForm.tsx:116` reads `if (event.key !== 'Enter' || !enabled) return;` in `onStepKeyDown` (defined at line 115), with no check of `event.repeat`, so a repeated Enter reaches `advance` or `submit` today.
2. `web/src/shared/questions/BatchQuestionForm.tsx:124` defines `onFormKeyDown` on the form element, which receives each keydown after the step handler on the bubbling path, and it has no Enter branch, so a repeated Enter's default is never prevented today.
3. `fireEvent.keyDown` returns `false` when the dispatched keydown has its default prevented, and keydown events it creates are cancelable, so a test can read the prevention from the return value.
4. `product/specs/agent-questions.md:76` says "Enter presses **Next**, or **Submit** on the last step, only while that button is enabled" and says nothing about auto-repeated keydowns.
5. The keydown event exposes the auto-repeat flag as `event.repeat` on the React synthetic event, so the handler can read it without `nativeEvent`.

## Existing functionality

1. The Enter and enabled early return `if (event.key !== 'Enter' || !enabled) return;` in `onStepKeyDown` at `web/src/shared/questions/BatchQuestionForm.tsx:116`, which the repeat condition extends.
2. The composition guard `if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;` at `web/src/shared/questions/BatchQuestionForm.tsx:117`, which stays as it is.
3. The `onKeyDown?.(event)` forward at `web/src/shared/questions/BatchQuestionForm.tsx:125`, which runs before the new prevention so Escape is still delivered.
4. The `it.each` table of composition cases at `web/src/shared/questions/BatchQuestionForm.test.tsx:354`, the test pattern to mirror for the repeat cases.
5. `renderForm`, `makeStep`, `makeBatch`, and `answerCalls` at `web/src/shared/questions/BatchQuestionForm.test.tsx:10` to `:33`, which the new tests use.

## Implementation steps

1. Add the repeat cases listed under Tests to `web/src/shared/questions/BatchQuestionForm.test.tsx`, inside the existing `describe('BatchQuestionForm keyboard and focus')` block. Run `$janissary/scripts/run.mjs check-diff` before the handler changes and confirm the new repeat cases fail while the preserved tests pass. The failure is the intended red state for this step. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/BatchQuestionForm.tsx`, add `|| event.repeat` to the early-return line in `onStepKeyDown`, so it returns when the event is an Enter that is not enabled or is repeated. Add one line at the top of `onFormKeyDown`, after the `onKeyDown?.(event)` forward and before the Tab branch, that calls `event.preventDefault()` when `event.key === 'Enter' && event.repeat`. Leave the composition line, the button exclusion, the advance and submit branches, the `onSubmit` handler, and the Tab wrap unchanged. The file stays under 200 non-blank, non-comment lines. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, add one sentence to the batch focus paragraph after the sentence beginning "Enter presses **Next**", saying that an Enter from a held key's auto-repeat does not press **Next** or **Submit**, so holding Enter moves the batch forward at most once per press and never submits it. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. A batch step's layout, focus, controls, and footer are unchanged.
2. Holding Enter on an enabled batch step advances at most once, on the first press, and does not walk through later steps.
3. Holding Enter on the last batch step with **Submit** enabled does not submit the batch.
4. Pressing Enter once on an enabled step still advances, and on the last step still submits, as before.
5. Holding Enter on a focused **Next** or **Submit** button does nothing beyond the first press, and one press still activates the button.

## Tests

In `web/src/shared/questions/BatchQuestionForm.test.tsx`, inside `describe('BatchQuestionForm keyboard and focus')`, using `fireEvent.keyDown` with `repeat: true` where noted:

- Requirement 1, single repeat: a three-step batch of `ask` steps. Fire `keyDown` with `key: 'Enter', repeat: true` on the **Answer** field and expect `send` not to have been called and **Question 1 of 3** still shown. Before the change this fails because the step advances.
- Requirement 1, held after a first press: the same batch. Fire a first-press `keyDown` with `key: 'Enter'` on the **Answer** field, then a repeated one on the field of step 2, and expect `send` to have been called exactly once and **Question 2 of 3** still shown. Before the change this fails because the repeat advances a second time.
- Requirement 2, last step: a one-step batch of an `ask` step. Fire a repeated Enter on the **Answer** field and expect `answerCalls(send)` to equal an empty array. Before the change this fails because the batch submits.
- Requirement 3, Next and Submit: an `it.each` over two rows, a two-step `ask` batch with a repeated Enter on **Next**, and a one-step `ask` batch with a repeated Enter on **Submit**. For each, expect the `fireEvent.keyDown` return value to be `false`, which means the default was prevented, and expect `send` not to have been called. Before the change the return value is `true`, so these fail.
- Requirement 4, first press on Next: on an enabled two-step `ask` batch, fire a first-press Enter on **Next** and expect the return value to be `true`, so the default is not prevented. jsdom does not synthesize the native click from a keydown, so the test asserts only the return value. This passes before and after the change and pins the first-press path.

The preserved tests named under Preserved behavior must keep passing unchanged.

## Out of scope

- The single-question forms `web/src/shared/questions/ChoiceQuestionForm.tsx` and `web/src/shared/questions/PickQuestionForm.tsx`, whose Enter paths may have the same auto-repeat exposure. The backlog entry names only the batch form, so they are not changed here.
- The composition guard, the Escape handler in `QuestionPanel.tsx`, the Tab-wrap logic, and the focus effect in `BatchQuestionForm.tsx`.
- The batch form's `onSubmit` handler, which is left as it is.
- Any change to `help/` (no command, flag, or key binding changes that `help/` already describes), `product/backlog/issues.md`, the server, or the protocol.
- User and developer documentation under `documentation/`, which `update-documentation.md` owns.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; it must pass with no lint, typecheck, or test failures, and the repeat cases must have failed before the handler change.
2. Reading-based check: open `web/src/shared/questions/BatchQuestionForm.tsx` and confirm that the `onStepKeyDown` early-return line tests `event.repeat` alongside `!enabled`, that the composition line is unchanged after it, and that `onFormKeyDown` calls `event.preventDefault()` for an Enter with `event.repeat` after the `onKeyDown?.(event)` call. A failure is a repeat check placed after `advance` or `submit`, a prevention placed before `onKeyDown`, or a prevention that is not gated on `repeat`.
3. Manual check in the running app: open a pending batch of three `ask` steps with text in the first two, hold Enter on the first step's **Answer** field, and release it. Expected: the step advances once to **Question 2 of 3** and no further. Failure: the step moves to **Question 3 of 3** or beyond while Enter is held, or the batch is submitted.

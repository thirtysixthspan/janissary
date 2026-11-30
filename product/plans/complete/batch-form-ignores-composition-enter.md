# Ignore Enter keydown events that belong to an input-method composition in the batch step handler

**Complexity: 2/10** — ~1 added production line, 1 file, 2 requirements, 6 scenarios (p=3.52)

## Goal

Pressing Enter to commit an input-method candidate in a batch step's text field currently advances the step, or submits the batch on the last step, while the composed text is still uncommitted. The user's answer is then recorded partial or the step changes unexpectedly. The panel's Escape handler already skips composition events, so the batch step handler should skip composing Enter the same way. This plan adds that one guard and pins it with tests.

## Requirements

1. An Enter keydown that reports an active composition, by `isComposing` or keyCode 229, on a batch step whose **Next** button is enabled does not advance the step and sends no draft ("an Enter keydown with composition active on the ask answer field ... sends no draft and no answer and leaves the step unchanged", the backlog entry on this branch).
2. An Enter keydown that reports an active composition on the last batch step does not submit the batch and sends no answer ("sends no draft and no answer", the backlog entry on this branch).

## Design decisions

- The guard goes in `onStepKeyDown` in `web/src/shared/questions/BatchQuestionForm.tsx`, after the existing Enter and enabled check and before `preventDefault`, so a composing Enter is neither acted on nor prevented and the browser keeps its composition default (Assumption 1).
- The check is the same inline expression the panel's Escape handler uses, `event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229`, so the two composition rules match (Assumption 2). No new shared helper is added for one condition.
- The single-question forms keep their Enter handling unchanged, because the backlog entry says to make no change to them and their own Enter paths are outside this batch fix (Assumption 3).
- The spec `product/specs/agent-questions.md` gets one sentence in its batch focus paragraph saying that a composing Enter does not press Next or Submit, because the spec is silent on it today (Assumption 4).
- The `onSubmit` guard on the batch form is unchanged. The step handler is the only place a composing Enter can advance or submit the batch, because it is the keydown path that calls `advance` and `submit` (Assumption 5).

## Preserved behavior

1. Enter advances an enabled non-last batch step. Negative assertion: an Enter while **Next** is disabled must not send a draft or move the step. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "advances on Enter only while Next is enabled".
2. Enter submits the batch on the last step once **Submit** is enabled. Negative assertion: an Enter while **Submit** is disabled must not send an answer. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "submits on Enter on the last step only while Submit is enabled".
3. A composing Escape on a batch does not cancel it. Negative assertion: an Escape flagged as composing, by `isComposing` or keyCode 229, must send nothing and must still reach the document-level listeners. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "a composing Escape on a batch does not cancel (isComposing)".
4. Tab and Shift+Tab wrap through the current step's controls and the enabled footer controls. Negative assertion: a Tab on the last control must not leave the form, and a Shift+Tab on the first control must not leave the form. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "wraps Tab and Shift+Tab through the step and the enabled footer controls".

## Assumptions

1. `web/src/shared/questions/BatchQuestionForm.tsx:121` defines `onStepKeyDown`, and its line `if (event.key !== 'Enter' || !enabled) return;` at line 122 has no composition check, so a composing Enter reaches `advance` or `submit` today.
2. `web/src/shared/questions/QuestionPanel.tsx:68` holds `if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;` in `onContentKeyDown`, the composition check the Escape path uses.
3. `web/src/shared/questions/ChoiceQuestionForm.tsx:35` (`} else if (event.key === 'Enter') {`) and `web/src/shared/questions/PickQuestionForm.tsx:60` (`if (event.key === 'Enter' && submitEnabled) {`) also have no composition guard, so the single forms share the hazard, which this backlog entry does not cover.
4. `product/specs/agent-questions.md:76` states that "Enter presses **Next**, or **Submit** on the last step, only while that button is enabled" and says nothing about composition.
5. `web/src/shared/questions/BatchQuestionForm.tsx:155` is the form's `onSubmit` handler, reached only by implicit submission, and the browser does not perform implicit submission for a composing Enter, so the step handler is the path to guard.

## Existing functionality

1. The composition check `event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229` in `web/src/shared/questions/QuestionPanel.tsx:68`, which the new guard repeats.
2. The `it.each` composition table with `isComposing` and keyCode 229 entries in `web/src/shared/questions/PickQuestionForm.test.tsx:205`, the existing test pattern to mirror.
3. `renderForm`, `makeStep`, `makeBatch`, and `answerCalls` in `web/src/shared/questions/BatchQuestionForm.test.tsx` lines 10 to 33, which the new tests use.
4. `CUSTOM_ANSWER_LABEL` imported at `web/src/shared/questions/BatchQuestionForm.test.tsx:6`, which the typed-answer test uses to reach the custom field.

## Implementation steps

1. Add the six tests listed under Tests to `web/src/shared/questions/BatchQuestionForm.test.tsx`, inside the existing `describe('BatchQuestionForm keyboard and focus')` block. Run `$janissary/scripts/run.mjs check-diff` before the guard exists and confirm the new composition cases fail while the preserved tests pass. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/BatchQuestionForm.tsx`, add the composition condition to `onStepKeyDown` as one added line after the existing `Enter` and enabled check, returning early when `event.nativeEvent.isComposing` or `event.nativeEvent.keyCode === 229`. Leave the button exclusion, `preventDefault`, and the submit and advance branches unchanged. The file stays under 200 non-blank, non-comment lines. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, add one sentence to the batch focus paragraph after the sentence beginning "Enter presses **Next**", saying that an Enter belonging to an input-method composition does not press **Next** or **Submit**, so committing a candidate leaves the step and the typed text in place. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. A batch step's layout, focus, controls, and footer are unchanged.
2. Pressing Enter with an input method's candidate in a batch text field commits the candidate and leaves the step and the field's text in place.
3. Plain Enter on an enabled step still advances, and on the last step still submits, as before.
4. Enter pressed on a focused footer button is still handled by that button, as before.

## Tests

In `web/src/shared/questions/BatchQuestionForm.test.tsx`, inside `describe('BatchQuestionForm keyboard and focus')`, using an `it.each` over `{ composition: 'isComposing', init: { isComposing: true } }` and `{ composition: 'keyCode 229', init: { keyCode: 229 } }`:

- Requirement 1, ask field: a two-step batch whose first step is an `ask`. Type text into the **Answer** field, fire `keyDown` with `key: 'Enter'` and the composition init, and expect `send` not to have been called and the text **Question 1 of 2** still shown. Before the guard this fails because the step advances.
- Requirement 1, typed-answer field: a two-step batch whose first step is a `choose` with one choice. Click the **Type your own answer** radio, type text into its textbox, fire the composing Enter on that textbox, and expect `send` not to have been called and **Question 1 of 2** still shown. Before the guard this fails.
- Requirement 2, last step: a one-step batch with an `ask`. Type text into the **Answer** field, fire the composing Enter, and expect `answerCalls(send)` to equal an empty array. Before the guard this fails because the batch submits.

The existing tests named under Preserved behavior must keep passing unchanged, and a plain Enter with no composition is already covered by "advances on Enter only while Next is enabled" and "submits on Enter on the last step only while Submit is enabled".

## Out of scope

- The single-question forms in `web/src/shared/questions/ChoiceQuestionForm.tsx` and `web/src/shared/questions/PickQuestionForm.tsx`, which the backlog entry says to leave unchanged. Their Enter paths have the same gap and are a candidate for a later entry.
- The Escape handler in `QuestionPanel.tsx`, the Tab-wrap logic, and the focus effect in `BatchQuestionForm.tsx`.
- The batch form's `onSubmit` handler.
- Any change to `help/` (no command, flag, or key binding changes), `product/backlog/issues.md`, the server, or the protocol.
- User and developer documentation, which `update-documentation.md` owns.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; it must pass with no lint, typecheck, or test failures, and the six new composition cases must have failed before the guard was added.
2. Reading-based check: open `web/src/shared/questions/BatchQuestionForm.tsx` and confirm that `onStepKeyDown` checks `event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229` before `event.preventDefault()`, and that the Escape path in `web/src/shared/questions/QuestionPanel.tsx` uses the same condition. A failure is a guard placed after `preventDefault` or `advance`, or a different condition.
3. Manual check in the running app: open a pending batch whose first step is an `ask`, switch the system input method to one that composes text (for example a Japanese IME), type a romanized word, and press Enter to pick a candidate. Expected: the candidate is committed into the **Answer** field and the step still reads **Question 1 of N**. Failure: the step advances or the batch submits on that Enter, or the composed text is lost.

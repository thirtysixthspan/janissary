# Give the batch question form the Escape handler the way the choice and pick forms take theirs

**Complexity: 2/10** — ~11 added lines, 2 files, 2 requirements, 6 scenarios (p=4.08)

## Goal

The batch branch of the shared question panel wraps `BatchQuestionForm` in a second `question-panel-content` element only so that the wrapper can receive the panel's Escape handler. `ChoiceQuestionForm` and `PickQuestionForm` instead accept an `onKeyDown` prop and are themselves the single content element. Because the shared layout rule for that class applies twice to the batch's content, a later change to the rule can break the batch's sizing or scrolling while no batch test fails, and the wrapper pattern is likely to be copied into the next form. This plan gives the batch form the same `onKeyDown` prop and removes the wrapper, so the three forms share one shape.

## Requirements

1. `BatchQuestionForm` calls an optional `onKeyDown` handler for every keydown inside its form, including Escape pressed on a step control or a footer button, the same way `ChoiceQuestionForm` and `PickQuestionForm` call their `onKeyDown` prop ("give the batch form the same onKeyDown prop as the choice and pick forms", backlog entry on this branch).
2. The batch branch of `QuestionPanel` renders the batch form as the only `question-panel-content` element, with no wrapper element around it ("so the shared content layout class applies twice to the batch's content" is the defect; the backlog entry on this branch).

## Design decisions

- The batch form takes an optional `onKeyDown?: React.KeyboardEventHandler<HTMLElement>` prop, as the backlog proposal states, and calls it at the top of its existing `onFormKeyDown` handler, before the Tab-wrap logic. Optional, not required, because `BatchQuestionForm` is rendered without a panel in its own tests, and making the prop required would change those tests for no behavior gain (Assumption 3).
- `QuestionPanel` passes its existing `onContentKeyDown` as that prop, so the Escape logic lives in one place for all four question kinds and the composition guard and `onCancel` routing (`cancelBatch`) are unchanged (Assumption 4).
- The fix changes no `onKeyDown` in the choice, pick, ask, or approve branches, and does not touch `useQuestionPanelFit`, the fit key, or the `onStepChange` hook added by the most recent batch fix. Those changes stay intact (Assumption 5).
- The spec `product/specs/agent-questions.md` already states the Escape rule for batches ("Escape from inside the panel cancels ... the whole batch"), so no spec change is needed (Assumption 6).

## Preserved behavior

1. Escape on a batch sends exactly one cancel answer addressed to the batch's tab and id. Negative assertion: Escape must not send a second answer, must not send an answer addressed to another tab or id, and must not reach the document-level keydown listeners. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "Escape sends one cancel answer addressed to the batch tab and id".
2. A composing Escape on a batch does not cancel it. Negative assertion: an Escape flagged as composing, by `isComposing` or keyCode 229, must send nothing and must still reach the document-level listeners. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "a composing Escape on a batch does not cancel (isComposing)".
3. Tab and Shift+Tab wrap through the current step's controls and the enabled footer controls. Negative assertion: a Tab on the last control must not leave the form, and a Shift+Tab on the first control must not leave the form. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "wraps Tab and Shift+Tab through the step and the enabled footer controls".
4. A remounted batch panel seeds its step and answers from the saved draft. Negative assertion: a remount with a saved step must not start on the first step. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "seeds the saved step and answers when a remounted panel reads a batch snapshot".

## Assumptions

1. `web/src/shared/questions/QuestionPanel.tsx:84` wraps the batch form in `<div className="question-panel-content" onKeyDown={onContentKeyDown}>`, and `web/src/shared/questions/BatchQuestionForm.tsx:152` renders its own `<form className="question-panel-content">` with `onKeyDown={onFormKeyDown}`, so the class appears twice in the batch branch.
2. `web/src/shared/questions/ChoiceQuestionForm.tsx:10` declares `onKeyDown: React.KeyboardEventHandler<HTMLElement>;` and `web/src/shared/questions/ChoiceQuestionForm.tsx:54` sets `onKeyDown={onKeyDown}` on its root form, which is the pattern to match.
3. `web/src/shared/questions/QuestionPanel.test.tsx` renders `BatchQuestionForm` only through the panel, and `web/src/shared/questions/BatchQuestionForm.test.tsx:24` (`renderForm`) renders it without any `onKeyDown`, so an optional prop keeps every existing form test unchanged.
4. `web/src/shared/questions/QuestionPanel.tsx:67` defines `onContentKeyDown` with a composition guard (`event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229`), and `onCancel` routes a batch to `cancelBatch` (`web/src/shared/questions/QuestionPanel.tsx:57`), so passing `onContentKeyDown` to the batch form reuses both.
5. `web/src/shared/questions/QuestionPanel.tsx:24` holds the `reportedStep` and `setReportedStep` state added by the previous batch fix, and `web/src/shared/questions/BatchQuestionForm.tsx:18` holds its `onStepChange` prop; neither is touched by this change.
6. `product/specs/agent-questions.md` contains "Escape from inside the panel cancels a free-text, approval, or choice question, or the whole batch", so the user-visible rule is already specified.

## Existing functionality

1. The `onKeyDown` prop pattern in `web/src/shared/questions/ChoiceQuestionForm.tsx:10` and `web/src/shared/questions/PickQuestionForm.tsx:23`, which the batch form copies.
2. `onContentKeyDown` in `web/src/shared/questions/QuestionPanel.tsx`, the single Escape handler the batch form will receive.
3. `onFormKeyDown` in `web/src/shared/questions/BatchQuestionForm.tsx:128`, the existing form keydown handler that already runs the Tab-wrap logic and will also call the new prop.
4. `renderForm` in `web/src/shared/questions/BatchQuestionForm.test.tsx:24` and `batchView` in `web/src/shared/questions/QuestionPanel.test.tsx` build the forms and the fake client the new tests use.
5. The `fireEvent.keyDown` plus `vi.fn` pattern used by "Escape sends one cancel answer addressed to the batch tab and id" in `web/src/shared/questions/QuestionPanel.test.tsx` is the existing way to observe the Escape path.

## Implementation steps

1. In `web/src/shared/questions/BatchQuestionForm.tsx`, add `onKeyDown?: React.KeyboardEventHandler<HTMLElement>;` to `Properties` beside `onStepChange`, destructure it in the component signature, and call `onKeyDown?.(event);` as the first statement of `onFormKeyDown`, before the `Tab` check. The file stays under 200 non-blank, non-comment lines. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.tsx`, replace the batch branch's `<div className="question-panel-content" onKeyDown={onContentKeyDown}>` wrapper with a direct `<BatchQuestionForm>` element that keeps `key={question.id}`, `batch`, `client`, `onCancel={cancelBatch}`, and `onStepChange` as they are, and adds `onKeyDown={onContentKeyDown}`. Remove the wrapper's closing `</div>`. The non-batch branches keep their wrappers unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the tests listed under Tests, first confirming that they fail on the unchanged code, then implement steps 1 and 2. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. A batch question shows the same panel as before: the same header, step progress, controls, and footer, with the same sizes.
2. Pressing Escape while focus is on any control inside a batch step cancels the whole batch and shows the same `Question cancelled.` result as before.
3. Pressing Escape during an input-method composition in a batch text field does nothing, as before.
4. No control, label, focus rule, or key binding changes.

## Tests

In `web/src/shared/questions/BatchQuestionForm.test.tsx`, under the existing `describe('BatchQuestionForm keyboard and focus')` block:

- Requirement 1: render an `approve` batch with `onKeyDown` set to a `vi.fn`, fire `keyDown` with `key: 'Escape'` on the **Yes** radio, and expect the spy to have been called exactly once with an event whose `key` is `Escape`. Before the change the prop does not exist, so the spy is never called and the test fails.

In `web/src/shared/questions/QuestionPanel.test.tsx`, beside "renders a batch under the title built from the batch tab":

- Requirement 2: render `batchView()` and expect `container.querySelectorAll('.question-panel-content')` to have length 1, and its element to be a `FORM`. Before the change there are two elements, so the test fails.
- Requirement 1, through the panel: press Escape on the batch's **Cancel** button and expect `send` to have been called exactly once with `{ method: 'answerQuestion', params: { tab: 'release', id: 'batch-1', answer: null } }`. This passes before and after and guards the wiring from `onContentKeyDown` into the form.

The existing tests named under Preserved behavior must keep passing unchanged.

## Out of scope

- Changes to the choice, pick, ask, or approve branches, including their wrappers and `onKeyDown` handling.
- Changes to `useQuestionPanelFit`, `panel-fit.ts`, the fit key, `onStepChange`, or the CSS in `web/src/theme.css`.
- Changes to the server, `src/questions.ts`, or the protocol.
- Any spec or help change, because the spec already states the batch Escape rule and no command, flag, or key binding changes.
- User and developer documentation, which `update-documentation.md` owns.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; it must pass with no lint, typecheck, or test failures.
2. Manual check: start the app, issue `question batch --id a --header Ship approve "Ship it?" --option Yes --option No --id b --header Notes ask "Anything else?"` on a tab, and with focus on the **Yes** radio press Escape. Expected: the batch closes at once and the issuing terminal shows `Question cancelled.`. Then issue the same batch, click into the **Notes** text field, type a character, and press Escape while the field has an active IME composition (or send a keydown with `isComposing` from the browser console on that field). Expected: the batch stays open with the typed text kept. Failure: the batch closes on the first Escape without a cancel result, stays open after a non-composing Escape, or the panel layout shifts compared with the previous build.

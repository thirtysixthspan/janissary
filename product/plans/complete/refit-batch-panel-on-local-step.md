# Refit the batch question panel on the step it shows

**Complexity: 3/10** — ~14 added lines, 2 files, 6 requirements, 6 scenarios (p=4.77)

## Goal

The batch question panel measures its size from the draft step the server last echoed, not from the step the human is looking at. When **Next** or **Back** shows a step with different controls, the panel keeps the size it fitted for the previous step until the echo returns, and it never refits if the echo is lost. The batch plan requires a refit on each step change (`product/plans/complete/let-one-question-call-ask-several-questions-at-once.md:164`: "`useQuestionPanelFit` refits the panel on every step change"). This plan keys the fit on the step the form shows, so a step with more controls is measured as soon as it appears and a dropped connection cannot leave the panel sized for the wrong step. It matters because a step with more controls than the previous one otherwise sits in a panel with a scroll bar or dead space.

## Requirements

1. When **Next** shows the following step of a batch, the panel refits to that step's content without waiting for a new batch snapshot ("so a step with different controls is measured as soon as it is shown", backlog entry on this branch).
2. When **Back** shows the previous step of a batch, the panel refits to that step's content without waiting for a new batch snapshot (the batch plan's "refits the panel on every step change", `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md:164`).
3. The refit does not depend on the server echoing the draft: a batch whose `updateQuestionDraft` echo never arrives still refits on each step change.
4. Typing on a step does not refit the panel; only **Next** and **Back** change the step the fit follows.
5. A batch shown again after the panel showed a single question fits its saved draft step on mount, not a step the panel held before the single question appeared.
6. The batch form still seeds its step and answers from the saved draft on mount and ignores later snapshots, as it does today.

## Design decisions

- The step the panel fits is held by `QuestionPanel` and keyed by batch id, and `BatchQuestionForm` reports each step it moves to through a new optional `onStepChange` callback. The report happens in the same `advance` call that sets the form's local step and sends `updateQuestionDraft`, so the panel and the form update in one React batch and the fit's layout effect measures the new step in the same commit, before paint (Assumptions 2, 5, and 6).
- On mount, before any **Next** or **Back**, the panel has no reported step for the batch and falls back to the draft step, which is the same value the form seeds from (Assumption 1). This keeps the form's mount path unchanged, so `onStepChange` is not called on mount.
- The reported step is dropped whenever the panel shows something other than a batch. Without this, a batch that was hidden and shown again would fit the step reported before it was hidden even when its saved draft says otherwise (Requirement 5).
- `useQuestionPanelFit` is unchanged. Only the key it receives changes (Assumption 3).
- The spec gains one sentence stating the refit on each shown step, because the batch paragraph describes the fit only for a whole panel.

## Preserved behavior

1. A remounted batch panel seeds its step and answers from the saved draft, not from step one. Negative assertion: a remount with a saved step must not start on the first step. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "seeds the saved step and answers when a remounted panel reads a batch snapshot".
2. A repeated batch snapshot does not discard typing on the current step, and a remount does. Negative assertion: a repeated snapshot must not reset the typed text on the current step. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "keeps current-step typing on a repeated snapshot but discards it on remount".
3. A single question's panel keeps equal width and height percentages and hidden overflow when its content fits, with no key from any batch step. Negative assertion: a single question's fit must not change when a batch's step changes elsewhere. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "keeps equal width and height percentages when the content fits".
4. **Next** and **Back** send one `updateQuestionDraft` each and typing sends nothing. Negative assertion: typing on a step must not send a draft or report a step. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` "sends one draft on Next and one on Back, none while typing".

## Assumptions

1. `web/src/shared/questions/QuestionPanel.tsx:24` builds the batch fit key from the echoed draft: it reads `` `${question.id}:${question.draft?.step ?? 0}` ``, so the key changes only when a new snapshot arrives.
2. `web/src/shared/questions/BatchQuestionForm.tsx:95-105` is the only place the form's step changes after mount: `advance` computes `state.step + direction` and calls `setState({ ...state, step: state.step + direction, answers })`. The batch-id reseed effect in the same file runs only when the id differs from the mounted one, which the form's `key={question.id}` prevents.
3. `web/src/shared/questions/useQuestionPanelFit.ts:57` re-runs the fit when `questionId` changes: its layout effect depends on `[layerRef, panelRef, questionId]`.
4. The server validates a draft step before storing it: `src/questions.ts:98` reads `if (!validateBatchDraft(entry.questions, step, answers)) return false;`, so an echoed step is always in range and the draft fallback needs no clamping.
5. React 19 (`package.json` pins `"react": "^19.2.0"`) batches state updates made in one event handler into one render, so the parent's new step and the form's new step commit together.
6. `useQuestionPanelFit` runs in `useLayoutEffect` (`web/src/shared/questions/useQuestionPanelFit.ts:20`), so a key that changes in a commit is measured before the browser paints.

## Existing functionality

1. `useQuestionPanelFit` in `web/src/shared/questions/useQuestionPanelFit.ts` already refits whenever its `questionId` argument changes, so the fix only changes the value passed in.
2. The `advance` function in `web/src/shared/questions/BatchQuestionForm.tsx:95` already sends `updateQuestionDraft` and sets the step, so the callback is one more call beside them.
3. `BatchQuestionForm`'s `Properties` type in `web/src/shared/questions/BatchQuestionForm.tsx:14` already holds optional-style props like `onCancel`, so `onStepChange` follows the same shape.
4. `batchView` in `web/src/shared/questions/QuestionPanel.test.tsx:45` and `client` in the same file build a batch and a fake client for panel tests.
5. `renderForm`, `makeStep`, `makeBatch`, and `answerCalls` in `web/src/shared/questions/BatchQuestionForm.test.tsx` build the form and read its requests.
6. The `vi.fn` mock pattern in the test files (for example `const send = vi.fn()` in `client()` in `web/src/shared/questions/QuestionPanel.test.tsx`) is the existing way to observe calls.

## Implementation steps

1. In `web/src/shared/questions/BatchQuestionForm.tsx`, add an optional `onStepChange?: (step: number) => void` to `Properties`, destructure it, and call it with `state.step + direction` in `advance` beside the existing `setState`. Do not call it from the seeding path or on mount. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.tsx`, add a state value holding `{ batchId, step }` or `null`, placed with the other hooks above the early `return null`. Compute the shown step as the held step when its `batchId` equals the batch's id, and as `question.draft?.step ?? 0` otherwise. Build `fitKey` from the batch id and that shown step in place of the echoed draft step. Pass `onStepChange` to `BatchQuestionForm` in the batch branch so it stores `{ batchId: question.id, step }`. Add an effect that clears the held step when `question?.kind` is not `'batch'`, placed with the existing effects. Keep the `question-panel-content` wrapper and the `key={question.id}` on the form as they are, since the wrapper's removal is a separate backlog entry. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/shared/questions/QuestionPanel.test.tsx`, add the `vi.mock` of `./useQuestionPanelFit` described under Tests, so the fit hook is a pass-through spy, and add the cases listed under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `web/src/shared/questions/BatchQuestionForm.test.tsx`, add the case listed under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.
5. In `product/specs/agent-questions.md`, add one sentence to the batch paragraph that starts "A batch is presented one question at a time", stating that the panel is sized for each step as soon as that step is shown, including after **Next** or **Back** and without waiting for the server to echo the saved step. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. Pressing **Next** on a batch step with fewer controls than the next step moves the panel to the new step's size at once, so the new step shows without a scroll bar or dead space that is left over from the previous step's size.
2. Pressing **Back** does the same in the other direction.
3. Typing in a step's text field does not change the panel's size.
4. No control, label, focus rule, or key binding changes.

## Tests

In `web/src/shared/questions/QuestionPanel.test.tsx`, mock the fit hook as a pass-through spy so existing tests are unaffected:

- Mock `./useQuestionPanelFit` with `importOriginal`, returning the original module with `useQuestionPanelFit` wrapped in `vi.fn` of the original.
- Requirements 1, 2, and 3: render `batchView()` with no snapshot change, check the last `questionId` the hook received is `batch-1:0`, press the **stable** radio and **Next**, and expect the last `questionId` to be `batch-1:1`; press **Back** and expect `batch-1:0`. This fails before the fix because the key stays on the draft step, which is `0` throughout.
- Requirement 5: render a batch, press **stable** and **Next** so the key is `batch-1:1`, rerender with a single `ask` question, then rerender with the same batch whose `draft` has step `0`; expect the last `questionId` to be `batch-1:0`. This fails before the fix at its step-one assertion, and its final assertion guards the clearing effect once the fix is in place.
- Requirement 6: the existing remount and repeated-snapshot tests in the same file must keep passing unchanged.

In `web/src/shared/questions/BatchQuestionForm.test.tsx`:

- Requirement 4 and the reporting rule: render a batch of an `ask` step "a" and a `choose` step "b", pass a `vi.fn` as `onStepChange`, type into the `ask` field and expect no calls; press **Next** after answering "a" and expect exactly one call with `1`; press **Back** and expect a second call with `0`. This fails before the fix because the prop is never called.
- The existing "sends one draft on Next and one on Back, none while typing" test must keep passing unchanged.

## Out of scope

- Removing the batch branch's extra `question-panel-content` wrapper and adding an `onKeyDown` prop to the batch form; that is the separate backlog entry on this branch.
- Changes to `useQuestionPanelFit`, `panel-fit.ts`, or the CSS.
- Changes to the server's draft handling, `src/questions.ts`, or the draft seeding on mount.
- Measuring the fit before the echo for any reason other than the local step change, and any change to the single-question panels.
- Help pages: the fix changes no command, flag, or key binding.
- User and developer documentation, which `update-documentation.md` owns.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; it must pass with no lint, typecheck, or test failures.
2. Manual check: start the app, open a docked or narrow tab where the question panel is small, and run `question batch` with two steps: step 1 an `approve` with options Yes and No, and step 2 a `pick` with about fifteen options. Choose **Yes** and press **Next**. Expected: the panel grows to fit the fifteen-option pick at once, with no scroll bar at a fitted size, before any server update arrives. Press **Back**: the panel shrinks back to the size of step 1 at once. Failure: the panel keeps step 1's size after **Next** until the tab is switched and back, or a scroll bar appears at a fitted size.

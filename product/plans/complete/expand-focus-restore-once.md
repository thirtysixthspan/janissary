# Pin expand focus restoration to once

**Complexity: 1/10** — 0 production lines or files, 2 requirements, 4 scenarios (p=2.95)

## Goal

No case checks that expanding the question panel restores focus only once, so deleting the consumption of the armed restore ref would let a later snapshot or batch step change steal focus back. Add regression cases that fail under that wrong implementation, at both the helper seam and the mounted panel seam, without changing production behavior.

## Requirements

1. Expanding a collapsed panel restores focus exactly once per expand, to the recorded control when it is still usable. Source: the backlog entry, "No case checks that expand focus restoration happens only once", and `product/specs/agent-questions.md` on expanding returning focus to the control in use before collapsing.
2. After that one restoration, a later effect rerun — a repeated snapshot with a new question object for the same id, or a batch step change — does not move focus again to the recorded control or to the starting-focus fallback, even after the user has moved focus elsewhere. Source: the same backlog entry; its evidence names the layout effect dependencies on the question and the reported batch step.

## Design decisions

- Pin the behavior at the `restoreQuestionFocusAfterExpand` helper seam by calling it twice with the same armed-then-consumed ref: the first call restores, focus then moves to another control, and the second call must leave focus where it moved. Deleting the line that clears the ref fails these cases.
- Cover both restore branches separately: the recorded-control branch and the starting-focus fallback branch, because consumption happens before the branch and a wrong implementation could consume on only one of them.
- Cover the batch step trigger at the helper seam by making the second call report a different batch step, rather than driving a real step change in the mounted panel, where the batch form's own step-focus effect would mask what the restore effect did.
- Cover the snapshot trigger in the mounted panel: expand through the real button, move focus to a control outside the form wrapper, then rerender with a fresh question object for the same id and assert focus stays put. Moving focus outside the wrapper matters because the wrapper records the last focused control inside it, so moving to another in-panel control would update the recorded target and hide a repeated restore.
- Change no production code. The behavior already exists; this repair only adds the missing cases and states the once-only promise in the spec.

## Preserved behavior

1. Expanding still returns focus to the control in use before collapsing. Pinned by `moves focus to the tab behind on collapse and back to the control in use on expand` in `web/src/shared/questions/QuestionPanel.test.tsx`.
2. A repeated snapshot preserves the current draft and focus. Pinned by `preserves the ask draft and focus when a snapshot repeats the same question` in `web/src/shared/questions/QuestionPanel.test.tsx`.
3. When the recorded control can no longer take focus, expanding applies the question kind's starting focus. Pinned by `restores the starting focus on expand when the recorded approve control is disabled` in `web/src/shared/questions/QuestionPanel.test.tsx`.

## Assumptions

1. The restore is consumed by clearing the armed ref before either branch runs, at `web/src/shared/questions/focus-question-tab.ts:90`, `expandRestoreFor.current = null;`.
2. Expanding arms the ref with the question id, at `web/src/shared/questions/QuestionPanel.tsx:98`, `expandRestoreForRef.current = question.id;`.
3. The restore runs from a layout effect whose dependencies include the question object and the reported batch step, at `web/src/shared/questions/QuestionPanel.tsx:64`, `}, [collapsed, question, reportedBatchStep]);`.
4. Only focus inside the form wrapper updates the recorded control, at `web/src/shared/questions/QuestionPanel.tsx:128`, `recordFocusedQuestionControl(event.target, lastFocusedRef)`, on the wrapper element, so the header button is outside it.

## Existing functionality

1. The restore helper and its matching question id guard, at `web/src/shared/questions/focus-question-tab.ts:79`, `export function restoreQuestionFocusAfterExpand`.
2. The snapshot-repeat panel case to mirror for rerendering with a fresh question object, at `web/src/shared/questions/QuestionPanel.test.tsx:137`, `preserves the ask draft and focus when a snapshot repeats the same question`.
3. The collapse-and-expand panel case to mirror for expand wiring and starting focus, at `web/src/shared/questions/QuestionPanel.test.tsx:1512`, `moves focus to the tab behind on collapse and back to the control in use on expand`.
4. The helper test fixtures for building a wrapper and reading the active element, at `web/src/shared/questions/focus-question-tab.test.ts:16`, `function wrapperWith`.

## Implementation steps

1. Add helper cases in `web/src/shared/questions/focus-question-tab.test.ts`: a recorded-control case whose second call changes nothing after focus moves elsewhere, a recorded-control case whose second call reports a different batch step, and a fallback case (recorded control disabled) whose second call does not re-apply the starting focus after focus moves elsewhere. Each case asserts the first restore landed on the promised control and that the second leaves the moved focus in place. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Add one mounted-panel case in `web/src/shared/questions/QuestionPanel.test.tsx`: collapse and re-expand a choice panel so focus returns to the recorded radio, move focus to the Roll up button outside the form wrapper, rerender with a fresh question object for the same id, and assert focus stays on that button. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Confirm the new cases reject the wrong implementation by temporarily deleting the consumption line in `restoreQuestionFocusAfterExpand`, observing the new cases fail, and restoring the line unchanged. Verify with `$janissary/scripts/run.mjs check-diff`.
4. State the once-only promise in the expanding-focus paragraph of `product/specs/agent-questions.md`. No help page changes, because no command, flag, or key binding changes. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/shared/questions/focus-question-tab.test.ts`: second call after a recorded-control restore does not refocus it (Requirement 1 and 2, recorded branch); second call reporting a different batch step does not refocus it (Requirement 2, step trigger); second call after a starting-focus fallback restore does not re-apply the fallback (Requirements 1 and 2, fallback branch).
- `web/src/shared/questions/QuestionPanel.test.tsx`: after expanding through the button and moving focus to the Roll up button, a rerender with a fresh snapshot object for the same question leaves focus on that button (Requirement 2, snapshot trigger through the mounted panel).

## Out of scope

- Any production behavior change to focus restoration.
- A mounted-panel batch step-change case, for the masking reason in the design decisions.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm by mutation: delete the consumption line in `restoreQuestionFocusAfterExpand`, rerun the two touched test files, and observe the new cases fail with focus stolen back; restore the line and observe them pass. The change has failed if the new cases pass while the consumption line is deleted.

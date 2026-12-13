# Return focus to a pending pick, choose, or batch question after a focused nested-strip child close

**Complexity: 4/10** — ~22 added lines, 5 production files, 4 requirements, 11 scenarios (p=5.08)

## Goal

When a keyboard user closes a child from the nested harness strip while the displayed tab is awaiting a pick, choose, or batch answer, keyboard focus returns to that still-open question panel's Cancel button instead of falling to the document body, matching the existing approve and ask behaviour.

## Requirements

1. After a focused nested-strip child close button is removed and the displayed tab has a pending pick, choose, or batch question, focus lands on the question panel's Cancel button and not on the displayed harness terminal.
2. The question panel's `focusCancel` handle moves focus to a real Cancel button for the choose, pick, and batch kinds, not only for ask and approve.
3. Switching tabs to a tab with a pending choose, pick, or batch question does not force focus to Cancel; the form's own mount focus rule still applies on a switch.
4. Each affected form used without the panel's shared ref keeps working through its own Cancel ref, including its internal Shift+Tab-to-Cancel behaviour.

## Design decisions

- Remove the kind exclusion only in the nested-close focus-return effect in `MountedViewLayers`; every pending kind there goes through `questionPanelRef.focusCancel()`.
- Leave the identical kind exclusion in `useFocusOnTabSwitch` untouched, because on a tab switch the choose, pick, and batch forms mount or remount and autofocus themselves.
- Pass the panel's existing `cancelRef` into the choice, pick, and batch forms exactly as it is already passed to the free-text form, and have each form accept that optional external ref falling back to its own ref on its Cancel button.
- Preserve each form's internal focus movement by focusing through the effective ref, so standalone use and panel use share the same Cancel element.

## Preserved behavior

1. Switching to a tab with a pending choose, pick, or batch question forces no focus to Cancel and no terminal focus. Keep `web/src/useFocusOnTabSwitch.test.ts` → "focuses nothing for a pending choose question so its own form sets focus" and its pick and batch counterparts passing.
2. A focused nested-strip child close with no pending question on the displayed tab returns focus to the displayed terminal. Keep `web/src/App.test.tsx` → "returns focus to the displayed terminal after a focused child close is removed" passing.
3. An unfocused nested-strip child close steals no focus when the child is removed. Keep `web/src/App.test.tsx` → "does not steal focus after an unfocused child close is removed" passing.
4. A focused nested-strip child close with a pending approve question returns focus to Cancel. Keep `web/src/App.test.tsx` → "returns focus to the pending question Cancel after a focused child close" passing.
5. Inside a choice form, Shift+Tab from the radio group returns to Cancel. Keep `web/src/shared/questions/QuestionPanel.test.tsx` → "wraps Tab from Cancel into the radio group and Shift+Tab back to Cancel" passing.

## Assumptions

1. `web/src/MountedViewLayers.tsx:96` — `pendingQuestion.kind !== 'choose' && pendingQuestion.kind !== 'pick' && pendingQuestion.kind !== 'batch'` is the nested-close exclusion to remove.
2. `web/src/useFocusOnTabSwitch.ts:36` — `pending.kind !== 'choose' && pending.kind !== 'pick' && pending.kind !== 'batch'` is the tab-switch exclusion that stays.
3. `web/src/shared/questions/QuestionPanel.tsx:21` — `const cancelRef = useRef<HTMLButtonElement>(null)` already owns the panel-shared Cancel ref, exposed at `:36` as `focusCancel: () => cancelRef.current?.focus()`.
4. `web/src/shared/questions/QuestionPanel.tsx:122` — `cancelRef={cancelRef}` already passes that ref to `FreeTextQuestionForm`, the pattern the other forms follow.
5. `web/src/shared/questions/ChoiceQuestionForm.tsx:18` — `const cancelRef = useRef<HTMLButtonElement>(null)` is the form's own Cancel ref, focused at `:34` for Shift+Tab.
6. `web/src/shared/questions/PickQuestionForm.tsx:41` — `const cancelRef = useRef<HTMLButtonElement>(null)` is the form's own Cancel ref, focused at `:58` for Shift+Tab.
7. `web/src/shared/questions/BatchQuestionForm.tsx:145` — the Cancel button `<button className="modal-button" type="button" onClick={onCancel}>Cancel</button>` has no ref today, while its form-level Tab wrapping focuses the last stop at `:103`.

## Existing functionality

1. `web/src/MountedViewLayers.tsx:86` — the `nestedCloseFocus` effect already records a focused close, waits for the closed label to leave the tab list, and returns focus only when the active element fell back to the body.
2. `web/src/shared/questions/QuestionPanel.tsx:36` — the imperative `focusCancel` handle already exists; only the choose, pick, and batch forms do not write into its ref.
3. `web/src/shared/questions/FreeTextQuestionForm.tsx:5` — `cancelRef: React.RefObject<HTMLButtonElement | null>` is the existing external-ref prop shape to mirror.
4. `web/src/useFocusOnTabSwitch.ts:23` — `useFocusOnTabSwitch` already implements the switch-time exception for choose, pick, and batch.

## Implementation steps

1. In `web/src/MountedViewLayers.tsx`, drop the kind check in the `nestedCloseFocus` effect so a pending question of any kind calls `questionPanelRef.current.focusCancel()` and returns, leaving the terminal fallback for tabs with no pending question. Verify with `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.tsx`, pass `cancelRef={cancelRef}` to `BatchQuestionForm`, `ChoiceQuestionForm`, and `PickQuestionForm`. In each of those three forms, add an optional `cancelRef` property, keep a form-owned ref as the fallback, focus and attach the effective ref to the Cancel button, and for the batch form add the form-owned ref where none existed while leaving its `formTabStops` wrapping unchanged. Verify with `$janissary/scripts/run.mjs check-diff` after each form.

## UI design

1. No new surface, label, or styling: the only visible change is where keyboard focus lands after a focused nested-strip child close. The displayed tab, its pending question, and its Cancel button do not move or change.
2. Focus on the panel Cancel button is the same landing spot an approve or ask tab already gets after the same close, and the same button the panel's Shift+Tab wrapping already reaches inside each form.

## Tests

- `web/src/App.test.tsx`: a nested-strip case mirroring the existing approve case but with a pick pending question on the displayed root — focus the child close button, close, remove the child, assert the panel Cancel button holds focus and the terminal focus mock was not called.
- `web/src/shared/questions/QuestionPanel.test.tsx`: focusCancel cases proving the handle lands on a real Cancel button for a choose question, a pick question, and a batch question, each starting from the form's own autofocused control.
- The preserved-behavior tests named above keep passing unchanged: the tab-switch focus cases, the focused terminal return, the unfocused close case, the approve pending-question return, and the choice form's Shift+Tab wrap.

## Out of scope

- Any change to tab-switch autofocus for choose, pick, or batch questions.
- Any change to the nested strip's rendering, close routing, or guarded close path.
- Pages under `documentation/user-documentation/` or `documentation/developer-documentation/`, which the documentation workflow owns.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually, in a scratch app, display a root harness awaiting a pick question with a child in its nested strip, focus the child's close button, and close it: the child disappears and focus rests on the question panel's Cancel button, with Tab and Shift+Tab continuing to wrap inside the panel. The fix is incomplete if focus lands on the document body or the terminal instead, or if switching back to that tab forces focus to Cancel.

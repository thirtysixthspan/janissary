# Return focus to the secondary pane terminal after a focused nested-strip child close

**Complexity: 2/10** — 1 added production line in 1 file, 4 requirements, 5 scenarios, 0 new units (p=3.82)

## Goal

When a keyboard user closes a nested child from the secondary split-pane tab while that secondary tab has a pending question, focus must stay in the secondary pane at its terminal instead of jumping to the current tab's question panel Cancel button. The panel that owns the shared question panel ref belongs to the current tab, so sending the secondary pane's focus return there can put focus on the wrong tab's Cancel control, where a following Space or Enter would cancel the wrong question.

## Requirements

1. A focused nested-strip child close on the current tab, whose displayed tab has a pending question of any kind, returns focus to that panel's Cancel button.
2. A focused nested-strip child close on the secondary displayed tab, which has a pending question, returns focus to the secondary tab's harness terminal and does not focus the current tab's Cancel button, even though the current tab also has a pending question whose panel is rendered.
3. A focused nested-strip child close on a displayed tab with no pending question continues to return focus to that tab's harness terminal.
4. An unfocused nested-strip child close does not steal focus when the child is removed.

## Design decisions

- Guard the question panel focus call in the nested-close focus effect to the displayed tab being the current tab from the visible tabs, compared by label, while keeping the call kind-agnostic for the current tab.
- Fall through to the existing harness terminal focus for the displayed tab when the guard fails, so a secondary displayed tab with a pending question focuses its own terminal.
- Leave the tab-switch focus hook untouched: its choose, pick, and batch exception is a separate path and is not part of this repair.
- State the corrected focus return in the agent questions spec as current-tab-only for Cancel, with a secondary displayed tab returning to its terminal.
- Cover the repair with a split-pane case in the existing App nested harness strip tests, reusing the existing harness tab maker and emit helpers, rather than a new test harness.

## Preserved behavior

1. A focused child close on a current tab with a pending approval question returns focus to Cancel; the representative existing test is `returns focus to the pending question Cancel after a focused child close` in `web/src/App.test.tsx`, and the regression it must never allow is the current-tab pending case falling through to the terminal.
2. A focused child close on a current tab with a pending pick question returns focus to Cancel; the representative existing test is `returns focus to the pending pick question Cancel after a focused child close` in `web/src/App.test.tsx`, and the regression it must never allow is a kind-based exception leaking into the nested-close path for the current tab.
3. A focused child close on a displayed tab with no pending question returns focus to the displayed terminal; the representative existing test is `returns focus to the displayed terminal after a focused child close is removed` in `web/src/App.test.tsx`, and the regression it must never allow is losing the terminal focus return.
4. An unfocused child close leaves focus where it was; the representative existing test is `does not steal focus after an unfocused child close is removed` in `web/src/App.test.tsx`, and the regression it must never allow is focus stealing on a close the user did not drive from the close control.

## Assumptions

1. The single centre question panel is rendered only for the current tab at `web/src/MountedViewLayers.tsx:178` (`current?.pendingQuestion`), so the shared panel ref can only focus the current tab's panel.
2. The nested-close focus effect currently calls the panel for any displayed tab with a pending question at `web/src/MountedViewLayers.tsx:94` (`displayed.pendingQuestion`), which is the defect to guard.
3. The current tab is already derived in the same component from the visible tabs at `web/src/MountedViewLayers.tsx:64` (`visibleTabs`), so comparing the displayed label to the current label needs no new state.
4. The existing fallback for a displayed harness tab focuses its terminal at `web/src/MountedViewLayers.tsx:98` (`harnessHandles.current.get(displayed.harness.ptyId)?.focus()`), so falling through reaches the secondary terminal without new code.
5. The tab-switch focus hook keeps its own kind exception at `web/src/useFocusOnTabSwitch.ts:36` (`pending.kind !== 'choose'`) and stays untouched by this repair.

## Existing functionality

1. The nested-close focus effect and its pending-close ref at `web/src/MountedViewLayers.tsx:85` (`nestedCloseFocus`) already track a focused close by displayed and closed labels and run it once the closed label is gone.
2. The split-pane test pattern with a secondary index at `web/src/App.test.tsx:1088` (`emit([rootA(), childB(), rightRoot, rightChild], 1, 3)`) shows how to render primary and secondary pane bodies in one emit.
3. The harness tab maker and emit helper at `web/src/App.test.tsx:1072` (`makeHarnessTab`) and `web/src/App.test.tsx:1081` (`emit`) are reused for the new case without new helpers.
4. The nested-close sentence in the spec at `product/specs/agent-questions.md:90` states the current kind-agnostic Cancel return and is the sentence to correct.

## Implementation steps

First, change the nested-close focus effect in `web/src/MountedViewLayers.tsx` so the panel focus call runs only when the displayed tab is the current tab and has a pending question, and otherwise falls through to the existing harness terminal focus for the displayed tab. Build command for this step: `$janissary/scripts/run.mjs check-diff`.

Next, add the split-pane case in `web/src/App.test.tsx`: the current tab and the secondary displayed tab both carry a pending pick question, the secondary tab has a nested child, focus that child's Close button in the secondary body, close it, then emit the tabs without the child and assert the current panel's Cancel button does not hold focus and the terminal focus mock was called. Build command for this step: `$janissary/scripts/run.mjs check-diff`.

Last, update the nested-close sentence in `product/specs/agent-questions.md` so the Cancel return is stated for the current tab's panel and a secondary displayed tab returns focus to its terminal. Build command for this step: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Focus after a focused nested-strip child close: on the current tab with a pending question, focus goes to the rendered panel's Cancel button as today. On the secondary split-pane tab, focus goes to that pane's harness terminal, inside the pane the user was working in, and never to the other pane's panel.
2. No layout, controls, key bindings, or empty, loading, busy, failed, disabled, or overflow states change; only the focus destination of the existing nested-close return changes.

## Tests

1. New split-pane case in `web/src/App.test.tsx` covering requirements 2 and 4's boundary: both pane tabs carry a pending pick question, the focused Close button is in the secondary body, and after the child is removed the Cancel button does not hold focus while the terminal focus mock was called. This is the regression test for the defect: against the old code the current panel's Cancel button takes focus.
2. Existing `returns focus to the pending question Cancel after a focused child close` covering requirement 1 for a pending approval question on the current tab.
3. Existing `returns focus to the pending pick question Cancel after a focused child close` covering requirement 1 for a pending pick question on the current tab.
4. Existing `returns focus to the displayed terminal after a focused child close is removed` covering requirement 3.
5. Existing `does not steal focus after an unfocused child close is removed` covering requirement 4.

## Out of scope

- No change to `web/src/useFocusOnTabSwitch.ts` or its tab-switch kind exception.
- No rendering of a question panel for the secondary pane tab, and no change to which tab owns answers or cancellation.
- No help or user or developer documentation changes, because no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each step. Then verify manually in a split pane: open a primary harness tab with a pending pick question and a secondary pane tab with its own pending pick question and a nested child, focus the child's Close button in the secondary pane, close it, and confirm focus lands in the secondary pane's terminal while the primary pane's Cancel button does not hold focus. The visible failure to watch for is focus jumping to the primary pane's Cancel button.

# Pin collapsed bar Tab no-intercept

**Complexity: 1/10** — 0 production lines or files, 3 requirements, 4 scenarios (p=3.15)

## Goal

No case presses Tab or Shift+Tab on the collapsed bar button, so the collapsed bar's no-intercept behavior is unpinned: deleting the collapsed check in the header button handler, or claiming Shift+Tab unconditionally, would pass every existing case while swallowing Tab or standing section navigation down for a keyboard user on the bar. Add regression cases that fail under both wrong implementations, without changing production behavior.

## Requirements

1. Forward Tab on the collapsed bar button is not intercepted by the panel: focus follows normal traversal to the next control outside the panel, never to a hidden form stop, and the panel stays collapsed. Source: the backlog entry, "No case presses Tab or Shift+Tab on the collapsed bar button, so the collapsed bar's no-intercept behavior is unpinned", and `product/specs/agent-questions.md`, "the bar button intercepts no Tab chord, so Shift+Tab is left to section navigation and forward Tab follows normal traversal off the bar".
2. Shift+Tab on the collapsed bar button is not intercepted by the panel in a standalone panel: focus follows normal backward traversal to the previous control outside the panel, never to the hidden Cancel, and the panel stays collapsed. Source: the same backlog entry and the same spec sentence.
3. Shift+Tab on the collapsed bar button with section navigation mounted cycles to the next section instead of standing down: the section focus callback runs once and focus does not land on a hidden panel control. Source: the same backlog entry, whose evidence names the header row spreading `data-claims-shift-tab` only while not collapsed, and `product/specs/keyboard-navigation.md`, "the collapsed bar makes no such claim and intercepts no Tab chord".

## Design decisions

- Pin forward Tab and standalone Shift+Tab in `QuestionPanel.test.tsx` by mounting the panel between two outside controls and driving real `userEvent` keyboard chords from the focused collapsed button. Deleting the collapsed check makes the header handler prevent the default and focus a hidden form stop (forward Tab) or the hidden Cancel (Shift+Tab), so focus never reaches the outside control.
- Pin the section-navigation seam in `useSectionNav.question.test.tsx`, the file that mounts both the panel and the app-wide Shift+Tab listener the way the app does. Rendering the claims mark unconditionally makes that listener stand down, so the promised section cycle never runs; asserting the callback (not the attribute) keeps the case on observable behavior.
- Also press forward Tab on the collapsed button in the section-navigation harness and assert focus leaves the panel controls and the panel stays collapsed, so the no-intercept chord is pinned where the app-wide listener also lives, not only in the standalone panel.
- Change no production code. The collapsed check and the conditional claims mark already exist; this repair only adds the missing cases. The specs already state this behavior, so no spec sentence changes.

## Preserved behavior

1. While expanded, Tab and Shift+Tab still loop through the Roll up button between Cancel and the first control, and section navigation still stands down inside the panel. Pinned by `wraps from the first option through the collapse button back to Cancel` in `web/src/useSectionNav.question.test.tsx`.
2. Escape on the collapsed bar button still cancels the question. Pinned by `Escape on the collapsed bar button cancels a single question exactly once` in `web/src/shared/questions/QuestionPanel.test.tsx`.
3. Collapsing still moves focus to the tab behind and expanding returns it to the control in use. Pinned by `moves focus to the tab behind on collapse and back to the control in use on expand` in `web/src/shared/questions/QuestionPanel.test.tsx`.

## Assumptions

1. The header button handler returns early while collapsed before any Tab handling, at `web/src/shared/questions/QuestionPanelHeader.tsx:28`, `if (collapsed || event.key !== 'Tab') return;`.
2. The header row spreads the claims mark only while expanded, at `web/src/shared/questions/QuestionPanelHeader.tsx:39`, `...(collapsed ? {} : { 'data-claims-shift-tab': true })`.
3. Section navigation stands down when the Shift+Tab target is inside a claims-marked element, at `web/src/useSectionNav.ts:43`, `target.closest('[data-claims-shift-tab]')`.
4. The collapsed form wrapper is hidden with inline `display: none`, at `web/src/shared/questions/QuestionPanel.tsx:130`, `style={{ display: collapsed ? 'none' : 'contents' }}`, so its controls are not normal traversal stops.

## Existing functionality

1. The collapsed-button handler and its early return, at `web/src/shared/questions/QuestionPanelHeader.tsx:26`, `const onButtonKeyDown`.
2. The claims-mark seam in section navigation, at `web/src/useSectionNav.ts:42`, `function claimsShiftTab`.
3. The expanded-panel Tab loop cases to mirror for driving chords with `userEvent`, at `web/src/shared/questions/QuestionPanel.test.tsx:883`, `wraps Tab from Cancel through the collapse button into the radio group`.
4. The section-navigation harness that mounts the panel beside the command line under the app-wide listener, at `web/src/useSectionNav.question.test.tsx:22`, `function Harness`.

## Implementation steps

1. Add a collapsed-button Tab case in `web/src/shared/questions/QuestionPanel.test.tsx`: mount the panel between outside controls, collapse it, focus the Roll down button, press Tab and assert the following outside control has focus and the panel is still collapsed, then refocus the button, press Shift+Tab, and assert the preceding outside control has focus and the panel is still collapsed. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Add collapsed-button cases in `web/src/useSectionNav.question.test.tsx`: collapse the pending panel, focus the Roll down button, press Shift+Tab and assert the section focus callback ran once; press Tab from the refocused collapsed button and assert focus is not on a hidden panel control and the panel stays collapsed. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Confirm the new cases reject both wrong implementations by temporarily deleting the collapsed check in `QuestionPanelHeader.tsx` and, separately, rendering the claims mark unconditionally, observing the new cases fail under each mutation, and restoring both lines unchanged. Verify with `$janissary/scripts/run.mjs check-diff`.
4. No spec or help change: `product/specs/agent-questions.md` and `product/specs/keyboard-navigation.md` already state that the collapsed bar claims nothing and intercepts no Tab chord, and no command, flag, or key binding changes. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`: forward Tab from the focused collapsed button reaches the next outside control with the panel still collapsed (Requirement 1); Shift+Tab from the refocused collapsed button reaches the previous outside control with the panel still collapsed (Requirement 2).
- `web/src/useSectionNav.question.test.tsx`: Shift+Tab from the focused collapsed button runs the section focus callback once (Requirement 3); forward Tab from the collapsed button leaves the hidden panel controls unfocused with the panel still collapsed (Requirement 1, app-wide listener present).

## Out of scope

- Any production behavior change to Tab handling, the claims mark, or section navigation.
- Rewording the specs, which already promise this behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm by mutation: delete the collapsed check and rerun the two touched test files, observing the new forward-Tab cases fail with focus taken by a hidden stop; render the claims mark unconditionally and rerun, observing the new Shift+Tab section-cycle case fail with the callback never called; restore both lines and observe them pass. The change has failed if the new cases pass under either mutation.

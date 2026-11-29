# Keep a question panel fitted when its content fits at that size

**Complexity: 2/10** — 1 added line, 1 production file, 6 requirements, 5 scenarios (p=4.06)

## Goal

A pending question panel sometimes grows to fill the whole tab body even though its content fits comfortably at a much smaller, fitted size. The pull request backlog entry reads: "The current logic that causes the panel to take over the whole panel is triggered for certain panel sizes well below the tab size." The overflow decision reconstructs the panel's natural height from its chrome, title, footer, and body content and compares that sum with the fitted height. A panel chosen by `fitPanelPercent` always has content just barely fitting at that size, so the reconstructed sum reaches the fitted height and trips the full-layer fallback. The fix decides the fallback from the measurement the fit search already made: a panel falls back only when its content cannot fit at the chosen percentage, not merely because its body would scroll.

## Requirements

1. A panel whose content fits at the percentage chosen by `fitPanelPercent` keeps that fitted width and height, with `overflow-y: hidden` and no `question-panel--overflow` class ("a panel whose parts fit keeps its fitted size").
2. This holds when the fitted percentage is well below 100 and the question text scrolls in the panel body ("triggered for certain panel sizes well below the tab size").
3. A long question with few choices that fits at its fitted percentage stays fitted instead of expanding to fill the tab body.
4. A panel whose content does not fit at the largest fitted percentage still fills the tab body in both directions, sets `overflow-y: auto`, and carries `question-panel--overflow` so its text and controls stay reachable.
5. The fitted search itself keeps returning the smallest equal percentage from 1 through 90 and still caps at 90 when nothing fits.
6. A resize that makes the content fit again restores fitted sizing, and a resize that removes the room re-enters the fallback.

## Design decisions

- Measure the panel's full natural height once at the chosen width and compare it with the fitted height. `contentHeightAtWidth` sets the panel height to `auto` before reading `scrollHeight`, so that value already includes the title, controls, body content, padding, and border. Reconstructing the same total from separate `offsetHeight` and `scrollHeight` reads is unnecessary and is what trips the fallback at a size where the content fits (Assumptions 1 and 3).
- Drop the DOM reads for `.modal-title`, `.question-panel-content`, `.question-panel-footer`, `.question-panel-body`, and their derived `chrome`, `fixedHeight`, and `bodyHeight`. No other part of the hook uses them once the overflow decision changes (Assumption 1).
- Keep `fitPanelPercent` and its callback unchanged. The search guarantees the chosen percentage has `contentHeightAtWidth(width) <= fittedHeight` unless it exhausted the range and fell back to 90, so `contentHeight > fittedHeight` is exactly the "content does not fit" case (Assumptions 2 and 5).
- Keep the applied size, overflow style, and class toggle as they are. Only the decision of when to switch changes; a fallback still uses one percentage for both dimensions (Assumption 4).
- No CSS change. `.question-panel--overflow` already relaxes the flex constraints that let a full-size panel keep its natural height (Assumption 6).

## Preserved behavior

1. A tall footer that leaves the body with no room still puts the panel into the full-layer fallback with whole-panel scrolling. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "keeps the question text visible and scrollable when a tall footer fills a short layer".
2. A twenty-option approval panel in a short docked layer still falls back and keeps its text and controls reachable. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "scrolls the whole panel when the footer leaves too little room for the question text".
3. In the fallback the choice form keeps its options and typed-answer field in the body with only Submit and Cancel in the footer. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "scrolls the choice controls in the body and pins only the submit controls in the footer".
4. A panel whose parts fit still uses the smallest fitted percentage for both dimensions, with hidden panel overflow and no fallback class. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "keeps equal width and height percentages when the content fits".
5. The pure fit search still returns the smallest fitting percentage and caps at 90 when nothing fits. Pinned by `web/src/shared/questions/panel-fit.test.ts` "returns the smallest percentage whose height fits the content" and "caps at 90 when no percentage fits".

## Assumptions

1. `web/src/shared/questions/useQuestionPanelFit.ts:39-46` reads title, content, footer, and body metrics solely to build the `chrome + fixedHeight + bodyHeight >= fittedHeight` overflow comparison; nothing else in the hook consumes them.
2. `web/src/shared/questions/useQuestionPanelFit.ts:34` calls `fitPanelPercent`, and `web/src/shared/questions/panel-fit.ts:9-14` returns the first percentage whose measured content height fits, or 90 when none does.
3. `web/src/shared/questions/useQuestionPanelFit.ts:29-33` sets `panel.style.height = 'auto'` before reading `panel.scrollHeight`, so the measured value is the panel's full natural height at that width rather than the height of an already constrained box.
4. `web/src/shared/questions/useQuestionPanelFit.ts:48-52` applies one percentage to both inline dimensions and toggles `overflowY` and `question-panel--overflow` from the same decision.
5. `web/src/shared/questions/panel-fit.ts:1-3` states the search reads layout at candidate widths and stays free of DOM reads, so its contract is unchanged by this fix.
6. `web/src/theme.css:696-707` sizes the panel from inline styles and relaxes content and body flex constraints only when `question-panel--overflow` is present.
7. `web/src/shared/questions/QuestionPanel.test.tsx:159-394` stubs `ResizeObserver` and drives `measure` through the captured callback after redefining layout metrics, so a regression case can pin the fitted and fallback branches without a real browser.

## Existing functionality

1. `web/src/shared/questions/useQuestionPanelFit.ts:34` calls `fitPanelPercent` with a callback that measures panel `scrollHeight` at candidate widths.
2. `web/src/shared/questions/useQuestionPanelFit.ts:37` re-measures the content height at the chosen width, giving the same value the search used for that percentage.
3. `web/src/shared/questions/useQuestionPanelFit.ts:48-52` applies one percentage to both dimensions and owns the overflow style and class.
4. `web/src/theme.css:706-707` supplies the natural-height relaxation used only in fallback mode.
5. `web/src/shared/questions/QuestionPanel.test.tsx:159-394` already stubs layout metrics and asserts both the fallback branches and a fitted case, so the regression case follows an existing pattern.

## Implementation steps

1. In `web/src/shared/questions/useQuestionPanelFit.ts`, replace the `contentHeight > layerHeight || chrome + fixedHeight + bodyHeight >= fittedHeight` decision with a comparison of the content height measured at the chosen width against `fittedHeight`. Because the fitted height never exceeds the layer height, that single comparison covers both the "content taller than the layer" case and the "no room in the fitted height" case. Remove the now-unused title, content, footer, and body queries and the `chrome`, `fixedHeight`, and `bodyHeight` locals. Leave the measurement callback, `appliedPercent`, the two inline dimensions, `overflowY`, and the class toggle unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.test.tsx`, change the long-question choice case so its mocked metrics represent content that fits at 70% of a 296x491 layer, and assert it stays at that fitted size with hidden overflow and no fallback class. Add a regression case with a large layer whose content fits at 40%, mock the title, footer, content, panel, and body metrics so the old reconstructed-height comparison would have expanded the panel, and assert the fitted size, hidden overflow, and absence of the fallback class. Keep the existing fallback cases unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, state that the full-layer fallback applies when the content does not fit at the chosen fitted size, and that a panel whose content fits keeps that size even when the question text scrolls in its body. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A panel whose content fits at its chosen percentage stays centered at that percentage of both the tab body's width and height, up to 90%.
2. The question text may scroll in the panel body while the title and controls stay fixed; that normal scrolling is not a reason to expand the panel.
3. A panel whose content cannot fit at the largest fitted percentage still fills the tab body in both directions and scrolls as a whole, with the question text and controls reachable.
4. The panel stays non-modal and its layer stays pointer-transparent at either size.

## Tests

In `web/src/shared/questions/QuestionPanel.test.tsx`:

1. Requirement 3: the long-question choice case at a 296x491 layer with content fitting at 70% asserts `width: 207.2px`, `height: 343.7px`, `overflowY: hidden`, and no `question-panel--overflow` class, while keeping its assertions that the question text, choices, typed-answer field, Submit, and Cancel are present.
2. Requirements 1 and 2: a new case at a 1000x600 layer with content fitting at 40% and mocked chrome, title, footer, and body metrics that would satisfy the old reconstructed-height comparison asserts `width: 400px`, `height: 240px`, `overflowY: hidden`, and no fallback class.
3. Requirements 4 and 6: the tall-footer, crowded-body, choice-controls, and fitted-baseline cases keep their current assertions and pass unchanged.
4. Requirement 5: `web/src/shared/questions/panel-fit.test.ts` keeps its smallest-fit and 90%-cap cases unchanged.

## Out of scope

- Any change to `fitPanelPercent` or its tests.
- Any change to `web/src/theme.css`, including the `.modal` minimum width, the body and footer split, and the overflow-mode flex rules.
- Changing the applied percentage, the full-size fallback's equal width and height, or the scroll containers in either mode.
- Help pages, user and developer documentation, and the already-complete feature and fix plans.
- Command parsing, validation, and answer handling for `question ask`, `question approve`, and `question choose`.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. In the running app at an 820x520 viewport, run `question choose "Pick the release channel that should receive the next build" stable beta --description "Stable release"`. Confirm the panel takes a modest centered size with equal proportions of the tab body and that a long question scrolls inside its body while the title and footer stay put. Then dock the tab into a short sidebar and run the same question with about thirty options: confirm the panel fills the docked body, carries `question-panel--overflow`, and scrolls as a whole with the text and controls reachable. Widen or undock the tab again and confirm both dimensions return to the fitted size with hidden panel overflow. A panel that jumps to the full tab while its content fits at a smaller size is a failure.

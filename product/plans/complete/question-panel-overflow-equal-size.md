# Keep equal width and height when the question panel falls back to full size

**Complexity: 2/10** — ~4 added lines in 1 production file, 4 requirements, 4 test scenarios (p=3.95).

## Goal

At some tab sizes a pending question panel grows to the full height of its tab body while its width stays at the smaller fitted percentage. The backlog entry reads: "At certain tab sizes, the panel takes up the entire vertical height of the tab while the horizontal size does not. The width and height of the panel should always be the same." Apply one percentage to both dimensions so the panel keeps the same proportion of the tab in the fitted and fallback states alike.

## Requirements

1. "The width and height of the panel should always be the same." In the full-size fallback both dimensions are 100% of the layer, so the panel fills the tab body horizontally as well as vertically.
2. "The width and height of the panel should always be the same." In the fitted case the panel still uses the smallest equal percentage of layer width and height that `fitPanelPercent` finds, up to 90%.
3. The fallback still sets `overflow-y: auto` and the `question-panel--overflow` class, so the question text and controls stay reachable by scrolling when the panel fills the layer.
4. A resize that leaves no room again enters the fallback, and a resize back to a size where the parts fit restores the fitted percentage with hidden panel overflow, both dimensions still using the same percentage.

## Design decisions

- Apply a single percentage to both inline dimensions at the point the hook writes them, rather than giving the fallback its own width rule. The overflow decision keeps using the content height measured at the fitted width, so only the applied size changes (Assumption 1).
- The fallback percentage is 100, the height the fallback already applies. The existing height assertions for the fallback therefore keep their values and only the width changes (Assumption 1).
- Leave `fitPanelPercent` alone. It already returns one percentage meant for both dimensions, so the search stays pure and unchanged (Assumption 5).
- No CSS change. `.question-panel` takes its size from the hook's inline styles, and `.question-panel--overflow` already relaxes the flex constraints for a full-size panel (Assumptions 2 and 4).

## Preserved behavior

1. The full-size fallback keeps the layer's height with `overflow-y: auto` and the `question-panel--overflow` class, and must not drop the whole-panel scrolling that keeps the question text reachable. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "keeps the question text visible and scrollable when a tall footer fills a short layer".
2. The fallback keeps the body and footer split with the controls in the DOM, and must not move controls into the scrolling body or hide them. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "scrolls the choice controls in the body and pins only the submit controls in the footer".
3. The panel keeps its pointer-transparent layer and pointer-active panel, and must not become modal as it grows. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "keeps the controls reachable through a pointer-transparent layer".
4. The pure fit search keeps returning the smallest fitting percentage and the 90% cap, and must not start capping earlier. Pinned by `web/src/shared/questions/panel-fit.test.ts` "returns the smallest percentage whose height fits the content" and "caps at 90 when no percentage fits".

## Assumptions

1. `web/src/shared/questions/useQuestionPanelFit.ts:48-49` currently applies `panel.style.width = \`${width}px\`` and `panel.style.height = \`${overflow ? layerHeight : fittedHeight}px\``, so only the fallback height uses the full layer.
2. `web/src/theme.css:696-701` gives `.question-panel` flex layout, `min-width: 0`, `min-height: 0`, and `overflow: hidden`, with no `aspect-ratio`, `max-width`, or `max-height`; width and height come from the inline styles.
3. `web/src/theme.css:677` sets `min-width: 280px` on `.modal`. That floor still applies to a panel in a narrower layer; this fix changes the inline width, not the floor.
4. `web/src/theme.css:706-707` relaxes `.question-panel--overflow .question-panel-content` and `.question-panel-body` to `flex: none`, letting a full-size panel's content keep its natural height.
5. `web/src/shared/questions/panel-fit.ts:4-15` returns one percentage for both dimensions and searches 1 through 90, returning 90 when nothing fits.
6. `web/src/shared/questions/QuestionPanel.test.tsx:160-165` stubs `ResizeObserver` because jsdom has none, and drives `measure` through the captured callback, so layout tests can redefine `clientWidth`, `clientHeight`, and `offsetHeight`.

## Existing functionality

1. `web/src/shared/questions/useQuestionPanelFit.ts:34` calls `fitPanelPercent` with a callback that measures panel `scrollHeight` at a candidate width.
2. `web/src/shared/questions/useQuestionPanelFit.ts:46` decides the fallback from the content height against the layer and from chrome, controls, title, and body height against the fitted height.
3. `web/src/theme.css:706-707` owns the natural-height relaxation in fallback mode, so no new CSS rule is needed.
4. `web/src/shared/questions/QuestionPanel.test.tsx:159-356` already stubs layout metrics for four fallback cases and asserts the applied height and overflow state; extending those cases with a width assertion is additive.
5. `web/src/shared/questions/panel-fit.test.ts:4-16` pins the pure search that supplies the fitted percentage.

## Implementation steps

1. In `web/src/shared/questions/useQuestionPanelFit.ts`, keep the existing measurement and overflow decision. After computing `overflow`, derive one applied percentage: 100 in the fallback, otherwise the fitted `percent`. Write both `panel.style.width` and `panel.style.height` from the layer dimensions using that percentage, so the two dimensions always carry the same percentage of the layer. Keep `overflowY` and the `question-panel--overflow` class toggle as they are. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.test.tsx`, extend the four fallback cases that already assert a full-layer height with a width assertion matching their layer width, and add a fitted case at a 400x200 layer with a constant content height that fits at 50%, asserting a 200px width, a 100px height, hidden overflow, and no fallback class. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, state in the Question panel section that the fallback fills the tab body in both directions so the panel keeps the same percentage of width and height. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. In the fallback the panel fills the tab body horizontally and vertically, no longer standing narrower than it is tall.
2. A panel whose parts fit stays centered at the smallest fitted percentage of both dimensions, up to 90%, as it does today.
3. The fallback still scrolls the whole panel with the title and footer available, so the question text and controls remain reachable.
4. The panel stays non-modal and pointer-transparent in its layer at either size.

## Tests

In `web/src/shared/questions/QuestionPanel.test.tsx`:

1. Requirements 1 and 3: the tall-footer case at a 400x200 layer asserts `width: 400px` beside the existing 200px height, auto overflow, and the fallback class.
2. Requirements 1 and 3: the crowded-body case at a 296x491 layer asserts `width: 296px` beside the existing 491px height.
3. Requirements 1 and 3: the long-question choice case at a 296x491 layer asserts `width: 296px` beside the existing 491px height.
4. Requirements 1 and 3: the choice-controls case at a 400x200 layer asserts `width: 400px` beside the existing 200px height.
5. Requirements 2 and 4: a new fitted case at a 400x200 layer with a mocked constant content height of 100 asserts `width: 200px`, `height: 100px`, `overflowY: hidden`, and no `question-panel--overflow` class.
6. The existing `web/src/shared/questions/panel-fit.test.ts` cases and the preservation tests named above keep passing unchanged.

## Out of scope

- Any change to `fitPanelPercent` or its tests.
- Any change to `web/src/theme.css`, including the `.modal` minimum width and the overflow-mode flex rules.
- Sizing of panels other than the question panel, and of the layer that contains it.
- User and developer documentation, help pages, and the already-complete feature plan for the choice question.
- Changing when the fallback triggers or what scrolls inside the panel.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. In the running app, open a tab, issue `question choose "Pick one" --description "A short question" alpha beta`, and confirm the panel stays centered at a modest size with equal proportions of the tab body. Then issue the same question with about thirty options and shrink the tab until the panel visibly fills the tab body: its left and right edges should reach the tab body edges just as its top and bottom do, with the question text and all controls reachable by scrolling. Widen the tab again and confirm both dimensions shrink together back to the fitted size. A panel that is full height but leaves empty space on either side, or that stays full width after the content fits again, is a failure.

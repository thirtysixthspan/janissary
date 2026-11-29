# Add spacing to fitted question panels and disable their scroll bars

**Complexity: 3/10** — ~6 added lines in 1 production file, 6 requirements, 6 scenarios (p=4.39)

## Goal

A question panel fitted to the tab body still shows a vertical scroll bar in its question text even though the panel is well below the tab body's size. The pull request backlog entry reads: "the vertical scroll bars are still showing up when the window is fitted. don't overfit the window to the content. provide some extra spacing to prevent the scroll bars from triggering. disable scroll bars when the panel size is not the tab size." The fit search currently accepts the first percentage where the measured content height merely equals the fitted height, so subpixel rounding at that exact size leaves a one-pixel body overflow, and `.question-panel-body` keeps `overflow-y: auto` at every size. The fix adds a fixed spacing allowance to the measurement the search and the overflow decision share, and turns the body's scroll bar off whenever the panel is smaller than its layer.

## Requirements

1. "the vertical scroll bars are still showing up when the window is fitted" — a panel smaller than its tab body shows no vertical scroll bar in its question body.
2. "don't overfit the window to the content" — the chosen percentage leaves room beyond the panel's measured content height instead of sizing the panel exactly to that measurement.
3. "provide some extra spacing to prevent the scroll bars from triggering" — both the fit search and the final overflow decision measure content height with a fixed spacing allowance added, so the panel takes only a percentage whose fitted height covers content plus that allowance.
4. "disable scroll bars when the panel size is not the tab size" — a fitted panel sets its body's inline `overflow-y` to `hidden`, while a panel filling the tab body sets it to `auto`.
5. "A resize that makes the content fit again restores fitted sizing, and a resize that removes the room re-enters the fallback." — after a resize the spacing allowance and the body's overflow state follow the new measurement.
6. "The rule applies to ask, approve, and choose questions alike." — the same spacing and body-overflow behavior holds for all three question kinds.

## Design decisions

- Add the spacing allowance inside `contentHeightAtWidth` in `useQuestionPanelFit.ts`, not inside `fitPanelPercent`. The search calls that callback at every candidate width and the hook calls it again for the final overflow decision, so one edit keeps search and decision consistent while the pure search stays untouched (Assumptions 1 and 4).
- Pick a small fixed allowance in pixels rather than a fraction of the layer, because the overflow it prevents comes from subpixel rounding at the applied size rather than from the layer's dimensions (Assumption 2).
- Hoist the `.question-panel-body` query out of `contentHeightAtWidth` so the same element feeds both the measurement and the inline overflow toggle, avoiding a second query (Assumption 3).
- Derive the body's inline `overflow-y` from the same `overflow` boolean that already drives the panel's own `overflowY`, the applied percentage, and the fallback class. The panel fills the layer exactly when that boolean is true, so it is the "panel size is the tab size" case (Assumption 5).
- Leave `fitPanelPercent`, the applied equal percentages, the panel's own `overflowY`, the fallback class, and `web/src/theme.css` unchanged. The CSS body rule stays in place as the default for the full-layer fallback (Assumptions 4 and 7).

## Preserved behavior

1. A tall footer in a short layer still puts the panel into the full-layer fallback with whole-panel scrolling, and the question text and Cancel stay reachable. It must not stay fitted with a hidden body. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "keeps the question text visible and scrollable when a tall footer fills a short layer".
2. A twenty-option approval panel whose body is squeezed still falls back and keeps its text and controls reachable. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "scrolls the whole panel when the footer leaves too little room for the question text".
3. In the fallback the choice form keeps its options and typed-answer field in the body with only Submit and Cancel in the footer. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "scrolls the choice controls in the body and pins only the submit controls in the footer".
4. A panel whose parts fit still uses the smallest fitted percentage for both dimensions, with hidden panel overflow and no fallback class. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "keeps equal width and height percentages when the content fits".
5. The pure fit search still returns the smallest fitting percentage and caps at 90 when nothing fits. Pinned by `web/src/shared/questions/panel-fit.test.ts` "returns the smallest percentage whose height fits the content" and "caps at 90 when no percentage fits".

## Assumptions

1. `web/src/shared/questions/useQuestionPanelFit.ts:29-35` — `contentHeightAtWidth` returns `panel.scrollHeight + bodyOverflow`; that return value feeds `fitPanelPercent` at line 36 and the `overflow` comparison at line 39, so an allowance added there applies to both.
2. `web/src/shared/questions/useQuestionPanelFit.ts:36-40` — `fitPanelPercent` compares the measured height with `layerHeight * percent / 100`, so a fixed pixel allowance advances the chosen percentage only enough to cover that many pixels and does not resize the layer.
3. `web/src/shared/questions/useQuestionPanelFit.ts:32` — `panel.querySelector<HTMLElement>('.question-panel-body')` resolves the element that `web/src/theme.css:704` gives `overflow-y: auto`, so an inline `overflow-y` on it overrides that rule.
4. `web/src/shared/questions/panel-fit.ts:9-14` — `fitPanelPercent` is pure, searches percentages 1 through 90, and returns 90 when none fits; adding spacing to the callback leaves this contract intact.
5. `web/src/shared/questions/useQuestionPanelFit.ts:42-46` — `appliedPercent` is 100 exactly when `overflow` is true and the fitted percentage otherwise, so that boolean identifies the case where the panel is the same size as its tab body.
6. `web/src/shared/questions/QuestionPanel.test.tsx:159-440` — the layout-mocked cases capture the `ResizeObserver` callback and redefine `scrollHeight` and `clientHeight` with `Object.defineProperties`, so the spacing allowance and the body's inline overflow can be asserted without a real browser.
7. `web/src/theme.css:696-707` — the panel takes its size from inline styles and `.question-panel--overflow` relaxes the flex constraints; no CSS change is needed for this fix.

## Existing functionality

1. `web/src/shared/questions/useQuestionPanelFit.ts:24-53` — `measure` runs on mount and on every `ResizeObserver` callback, so a new allowance and overflow toggle are re-evaluated on resize.
2. `web/src/shared/questions/panel-fit.ts:4` — `fitPanelPercent` already performs the smallest-fit search that the hook uses for both dimensions.
3. `web/src/shared/questions/useQuestionPanelFit.ts:29-35` — `contentHeightAtWidth` already folds the body's own overflow into the measured height, which is the value the spacing allowance extends.
4. `web/src/shared/questions/useQuestionPanelFit.ts:42-46` — one `appliedPercent` already drives both inline dimensions, the panel's `overflowY`, and the fallback class toggle.
5. `web/src/theme.css:704` — `.question-panel-body` is the scroll container whose overflow the hook can override inline.
6. `web/src/shared/questions/QuestionPanel.test.tsx:159-440` — the layout-mocked test pattern already asserts applied sizes, `overflowY`, and the fallback class, so it can carry the new body-overflow assertions.

## Implementation steps

1. In `web/src/shared/questions/useQuestionPanelFit.ts`, declare a small pixel spacing constant near the top and update the leading comment to say the fit includes that spacing so a fitted panel shows no scroll bar. Inside `measure`, hoist the `.question-panel-body` query above `contentHeightAtWidth`, add the constant to that callback's returned height, and after computing `overflow` set the body's inline `overflow-y` to `auto` when `overflow` is true and `hidden` otherwise. Leave `fitPanelPercent`, the two applied inline dimensions, the panel's own `overflowY`, the class toggle, and the observer unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.test.tsx`, update the three fitted cases ("grows a long question panel until its body no longer scrolls", "keeps equal width and height percentages when the content fits", "grows a small fitted panel until its body no longer scrolls") to the equal percentages that include the spacing allowance, and assert their bodies carry `overflow-y: hidden`. Add a fitted case whose content height exactly matches a candidate fitted height and assert it grows to the next percentage because of the allowance, with its body hidden rather than scrollable. Extend one full-layer fallback case to assert its body carries `overflow-y: auto`. Keep all fallback expectations and the pure fit-search tests unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, state that the fitted size includes a small spacing allowance so the panel body never shows a scroll bar while the panel is smaller than the tab body, and that scrolling stays confined to the full-body fallback. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A question panel smaller than its tab body keeps one equal percentage of the layer's width and height, up to 90%, chosen so its content plus a small spacing allowance fits without any scroll bar.
2. The question body never shows a vertical scroll bar at a fitted size; its text and controls are fully visible, and the title and footer stay fixed.
3. When the content cannot fit with that allowance at the largest fitted percentage, the panel fills the tab body in both directions, its body scrolls along with the whole panel, and the question text and controls remain reachable.
4. Centering, the pointer-transparent layer, focus rules, and keyboard navigation stay exactly as they are.

## Tests

In `web/src/shared/questions/QuestionPanel.test.tsx`:

1. Requirements 1 and 4: the three fitted layout-mocked cases assert the spacing-inclusive fitted dimensions and that `.question-panel-body` has `overflow-y: hidden`, while keeping their hidden panel overflow and no fallback class assertions.
2. Requirements 2 and 3: a new fitted case at a 1000x600 layer with a content height that exactly equals 40% of the layer height asserts the panel grows to 42% (`width: 420px`, `height: 252px`) and its body is hidden, pinning the allowance rather than an exact-content fit.
3. Requirement 4: an existing full-layer fallback case asserts `.question-panel-body` has `overflow-y: auto`.
4. Requirements 5 and 6: the tall-footer, crowded-body, and choice-controls fallback cases keep their current full-layer assertions, and the choice-controls case confirms the same body-overflow behavior on a choose question.
5. `web/src/shared/questions/panel-fit.test.ts` keeps its smallest-fit and 90%-cap cases unchanged.

## Out of scope

- Any change to `fitPanelPercent` or `web/src/shared/questions/panel-fit.test.ts`.
- Any change to `web/src/theme.css`, including the `.modal` minimum width, the body and footer split, and the overflow-mode flex rules.
- Changes to the panel DOM, focus handling, keyboard navigation, or command parsing and answer validation for `question ask`, `question approve`, and `question choose`.
- Help pages, user documentation, developer documentation, and the already-complete feature and fix plans.
- A pull request description correction; the backlog entry does not ask for one.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. In the running app at an 820x520 viewport, create a shell tab `release` and run `question choose "Pick the release channel that should receive the next build" stable beta --description "Stable release"`. Confirm the panel is centered at a modest size with visible space around its content and no vertical scroll bar in the question text, with the title and footer fixed. Resize the viewport down and up and confirm the panel grows and shrinks without ever showing a body scroll bar at a fitted size. Then dock the tab into a short sidebar and issue the same question with about thirty options: confirm the panel fills the docked layer, carries `question-panel--overflow`, and scrolls as a whole with the text and controls reachable. A fitted panel that still shows a scroll bar, or a fallback panel whose text cannot be reached, is a failure.

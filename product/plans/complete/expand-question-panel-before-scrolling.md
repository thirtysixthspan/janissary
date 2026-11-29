# Expand a question panel before showing a scroll bar

**Complexity: 3/10** — ~6 added lines in 1 production file, 7 requirements, 7 scenarios (p=4.53)

## Goal

A pending question panel sometimes stays at a small fitted size while its question text scrolls in the body, so a person sees a scroll bar even though the panel is well below the tab body's size. The pull request backlog entry reads: "scroll bars appear at some sizes even when the panel size is well below the tab size. The panel should expand, preventing seeing scroll bars. Scroll bars should only happen when panel is maximally expanded." The fit search measures the panel's natural height but misses that the body can be squeezed by flex layout, so it accepts a percentage whose body still overflows. The fix folds the body's own overflow into the measured height, making the panel grow to the smallest fitted size that shows all its content without scrolling and reserving scrolling for the full-layer fallback.

## Requirements

1. "scroll bars appear at some sizes even when the panel size is well below the tab size" — a panel at a fitted percentage never leaves a scroll bar in its question body.
2. "The panel should expand, preventing seeing scroll bars" — when the content needs more height than the chosen fitted size, the panel takes the smallest larger fitted percentage at which the body no longer overflows.
3. "Scroll bars should only happen when panel is maximally expanded" — whole-panel scrolling remains confined to the full-layer fallback used only when the content cannot fit at the largest fitted percentage.
4. A fitted panel keeps one equal percentage of the layer's width and height, with panel overflow hidden and no `question-panel--overflow` class.
5. A resize that removes the body overflow returns the panel to a smaller fitted size, and a resize that introduces it grows the panel again.
6. The rule applies to ask, approve, and choose questions alike.
7. The pure fit search still steps through 1 to 90 percent and caps at 90 when nothing fits.

## Design decisions

- Add the body's own overflow to the height measured by `contentHeightAtWidth`. `panel.scrollHeight` is the natural full height of the panel, but `.question-panel-body` is a flex item with `min-height: 0`, so it can be shorter than its content; `body.scrollHeight - body.clientHeight`, clamped at zero, is exactly the amount a scroll bar hides (Assumptions 1 and 2).
- Use the same callback for the fit search and the final `overflow` decision. The chosen percentage then always has enough height for the body not to scroll, and the fallback triggers only when the 90 percent cap is exhausted (Assumptions 3 and 4).
- Leave `fitPanelPercent` pure and unchanged; only the definition of the callback it receives changes (Assumption 5).
- Keep the applied dimensions, `overflowY`, class toggle, resize observer, and CSS as they are. No new sizing mode is introduced (Assumption 6).
- Update the layout-mocked tests with consistent body scroll metrics so they assert the grown fitted size rather than the scrollbar-bearing one (Assumption 7).

## Preserved behavior

1. A tall footer in a short layer still puts the panel into the full-layer fallback with whole-panel scrolling, and the question text and Cancel stay reachable. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "keeps the question text visible and scrollable when a tall footer fills a short layer"; the fix must not turn it into a fitted, `overflow-y: hidden` panel.
2. A twenty-option approval panel whose body is squeezed still falls back and keeps its text and controls reachable. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "scrolls the whole panel when the footer leaves too little room for the question text".
3. Choice controls stay in the scrolling body while Submit and Cancel stay in the footer. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "scrolls the choice controls in the body and pins only the submit controls in the footer".
4. A panel whose content fits keeps the smallest equal width and height percentages with hidden panel overflow and no fallback class. Pinned by `web/src/shared/questions/QuestionPanel.test.tsx` "keeps equal width and height percentages when the content fits".
5. The pure search still returns the smallest fitting percentage and caps at 90 when nothing fits. Pinned by `web/src/shared/questions/panel-fit.test.ts` "returns the smallest percentage whose height fits the content" and "caps at 90 when no percentage fits".

## Assumptions

1. `web/src/shared/questions/useQuestionPanelFit.ts:29-33` — `contentHeightAtWidth` sets `panel.style.height = 'auto'` and reads `panel.scrollHeight`; that is the panel's natural height and does not account for a body compressed by the flex layout after the size is applied.
2. `web/src/theme.css:704` — `.question-panel-body { flex: 1; min-height: 0; overflow-y: auto; }` makes `scrollHeight` exceed `clientHeight` precisely when a body scroll bar appears.
3. `web/src/shared/questions/useQuestionPanelFit.ts:34` — `fitPanelPercent(layerWidth, layerHeight, contentHeightAtWidth)` uses that callback at every candidate width, so changing the callback changes every candidate the search tests.
4. `web/src/shared/questions/useQuestionPanelFit.ts:37-38` — the callback is called again at the chosen width and its result feeds `overflow = contentHeight > fittedHeight`, so search and decision stay consistent.
5. `web/src/shared/questions/panel-fit.ts:1-14` — `fitPanelPercent` is pure, reads layout only through its callback, and returns 90 when no percentage fits; its contract is unchanged by this fix.
6. `web/src/shared/questions/useQuestionPanelFit.ts:40-44` — one percentage drives both inline dimensions, `overflowY`, and the class toggle, and `web/src/theme.css:706-707` relaxes the flex constraints only in fallback mode.
7. `web/src/shared/questions/QuestionPanel.test.tsx:159-437` — the layout-mocked cases stub `ResizeObserver` and define scroll metrics with `Object.defineProperties`, so the grown size can be asserted without a real browser.

## Existing functionality

1. `web/src/shared/questions/useQuestionPanelFit.ts:9-14` — the hook already sizes the panel to a percentage of its layer and re-measures on resize.
2. `web/src/shared/questions/panel-fit.ts:4` — `fitPanelPercent` already performs the smallest-fit search and 90 percent cap.
3. `web/src/shared/questions/QuestionPanel.tsx:24` — the panel already calls `useQuestionPanelFit` with its layer and dialog refs.
4. `web/src/theme.css:704-707` — the body scroll container and the fallback flex relaxation already exist.
5. `web/src/shared/questions/QuestionPanel.test.tsx:249-301,396-437` — two fitted cases already model a body whose content exceeds its available height and can be turned into growth cases.

## Implementation steps

1. In `web/src/shared/questions/useQuestionPanelFit.ts`, inside `contentHeightAtWidth`, after setting the panel's auto height and candidate width, query `.question-panel-body` from the panel and add `Math.max(0, body.scrollHeight - body.clientHeight)` to the value returned from `panel.scrollHeight`. Update the leading comment to say the fit includes the body's own scroll overflow so a fitted panel shows all its content. Leave `fitPanelPercent`, the `overflow` comparison, the applied dimensions, the overflow style, the class toggle, and the observer untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.test.tsx`, rename the "keeps a long question fitted when its body has room to scroll" and "keeps the panel fitted when its content fits well below the layer size" cases to name the growth they now assert, give them consistent `body.clientHeight` metrics, and change their expected dimensions to the smallest equal percentage where the measured height fits; keep their hidden-overflow and no-fallback-class assertions. Add `clientHeight` metrics to the fallback cases only where needed to keep their measured height larger than the 90 percent fitted height, and leave their full-layer expectations unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, state that the panel grows to avoid a body scroll bar and that scrolling happens only in the full-body fallback. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A question panel starts at the smallest equal percentage of the tab body that holds its content and grows through larger equal percentages until its question text and controls fit with no scroll bar.
2. At every fitted size, the title and footer stay fixed, panel overflow is hidden, and no fallback class is set.
3. Only when the content cannot fit at the largest fitted percentage does the panel fill the tab body and scroll as a whole, keeping the question text and controls reachable.
4. Centering, the pointer-transparent layer, focus rules, and keyboard navigation stay exactly as they are.

## Tests

1. Requirement 2: the "grows a small fitted panel until its body no longer scrolls" case at 1000x600 with a panel height of 240 and a body whose content exceeds its client height by 20 asserts the grown fitted size and hidden overflow instead of the smaller scrollbar-bearing size.
2. Requirement 2: the "grows a long question panel until its body no longer scrolls" case at 296x491 asserts the percentage that fits once the body's one-pixel overflow is counted, with no fallback class.
3. Requirements 1 and 3: the tall-footer and crowded-body fallback cases keep their full-layer `overflow-y: auto` and `question-panel--overflow` expectations with consistent body metrics.
4. Requirements 4, 5, and 6: the equal-percentage case, the choice-controls case, and the pure fit search cases keep passing unchanged.

## Out of scope

- Any change to `fitPanelPercent` or `web/src/shared/questions/panel-fit.test.ts`.
- Any change to `web/src/theme.css`, including the body scroll container and fallback flex rules.
- Changes to the panel DOM, focus handling, keyboard navigation, or command parsing and answer validation.
- Help pages, user documentation, and developer documentation.
- A pull request description correction; the backlog entry does not ask for one.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. In the running app at an 820x520 viewport, create a shell tab `release` and run `question choose "Pick the release channel that should receive the next build" stable beta`. Confirm the panel grows until its question text and radios show without a scroll bar while still smaller than the tab body, with the title and footer fixed and panel overflow hidden. Then dock the tab into a short sidebar and run the same question with about thirty options: confirm the panel takes the full docked layer with `question-panel--overflow` and scrolls as a whole. Resize the viewport and confirm the panel grows and shrinks without body scroll bars until the fallback is actually needed. A panel that shows a body scroll bar while content could fit at a larger fitted size is a failure.

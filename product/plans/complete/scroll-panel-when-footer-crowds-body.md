# Scroll the whole question panel when a tall footer leaves no room for the question text

**Complexity: 3/10** — ~4 added production lines, 1 file, 7 requirements, 5 scenarios (p=4.35).

## Goal

A human answering an approval question in a short docked layer must be able to read the question they are approving even when many option buttons wrap into a footer that nearly fills the panel's fitted height. Today the panel stays at 90% with `overflow-y: hidden` and clips the text, because the fit hook compares only the title and footer heights against the fitted height. The hook must also notice that the space left for the body cannot hold the body's content and switch to the existing full-layer scrolling fallback.

## Requirements

1. "compare the remaining body height with the question text's needed height (or the body's `scrollHeight`) when deciding `overflow`, rather than only comparing fixed controls against `fittedHeight`" — the body's needed height participates in the overflow decision.
2. "When the measured content is taller than the tab body ... the panel instead fills the tab body and scrolls as a whole" — the content-versus-layer comparison is unchanged.
3. "or the title and controls fill the fitted height" — a footer that alone reaches the fitted height still triggers the fallback.
4. "the panel instead fills the tab body and scrolls as a whole, so the question text stays visible and reachable alongside the controls" — the fallback takes the full layer height with panel scrolling.
5. "its content keeps its natural height so the question text is not clipped" — `question-panel--overflow` and its CSS relaxation are unchanged.
6. "A regression test should extend the layout-mocked case ... with title and footer heights just below the fitted height plus a tall question text, and assert `question-panel--overflow`, full layer height, and reachable question text and buttons" — a 20-option approval question in a 520px layer with a 465px fixed height and 40px of body content takes full-layer scrolling with text, all options, and Cancel reachable.
7. A fitted panel whose title, footer, and body content fit inside the fitted height keeps the fitted height, hidden panel overflow, and no overflow class.

## Design decisions

- Decide overflow inside `useQuestionPanelFit.ts` from measurements at the chosen final width; leave the 1–90% sizing search in `fitPanelPercent` untouched.
- Read the body's `scrollHeight` as its needed height: it still reports the question text and choice content when the flex body has been squeezed to a few pixels.
- Add the body's needed height to the fixed controls when comparing against `fittedHeight`, keeping the existing `contentHeight > layerHeight` comparison unchanged.
- Reuse the existing fallback application: full layer height, `overflow-y: auto`, and the `question-panel--overflow` class. No CSS changes.
- Measure while the panel is in the auto-height state left by `contentHeightAtWidth`, inside the existing layout effect; no new effects, observers, or state.

## Preserved behavior

1. The fallback takes the full layer height with auto panel overflow and the natural-height class. `keeps the question text visible and scrollable when a tall footer fills a short layer` must keep passing; it must not become a fitted-height, `overflow-y: hidden` panel.
2. Choice controls stay in the scrolling body while Submit and Cancel stay in the footer. `scrolls the choice controls in the body and pins only the submit controls in the footer` must keep passing; no control moves between regions.
3. Focus and keyboard navigation are untouched. `cycles Tab and ArrowLeft/ArrowRight between the answer buttons, wrapping around` must keep passing; no focus or key handler changes.
4. The equal-percentage sizing search stays intact. `returns 90 when the content is taller than the layer` in `panel-fit.test.ts` must keep passing; `fitPanelPercent` is not edited.
5. The pointer-transparent layer and auto pointer events stay intact. `keeps the controls reachable through a pointer-transparent layer` must keep passing; no layer or pointer-events change.

## Assumptions

1. `web/src/shared/questions/useQuestionPanelFit.ts:41-42` — `fixedHeight = (title?.offsetHeight ?? 0) + (footer?.offsetHeight ?? 0)` and `overflow = contentHeight > layerHeight || fixedHeight >= fittedHeight` are the decision being corrected.
2. `web/src/theme.css:704` — `.question-panel-body { flex: 1; min-height: 0; overflow-y: auto; }` lets the body be squeezed while `scrollHeight` still reports the needed content height.
3. `web/src/theme.css:706-707` — `.question-panel--overflow .question-panel-content` and `.question-panel--overflow .question-panel-body` already relax the flex constraints; toggling the class is enough for natural-height scrolling.
4. `web/src/shared/questions/QuestionPanel.tsx:71,74` — `.question-panel-body` and `.question-panel-footer` exist for ask and approve questions, so the query finds them.
5. `web/src/shared/questions/ChoiceQuestionForm.tsx:59` — the choice form also renders `.question-panel-body`, so the same measurement applies to it.
6. `web/src/shared/questions/QuestionPanel.test.tsx:159-198` — the existing layout-mocked case stubs `ResizeObserver` and sets metrics with `Object.defineProperties`; the regression follows that pattern.

## Existing functionality

1. `web/src/shared/questions/panel-fit.ts:4` — `fitPanelPercent` performs the 1–90% search; the fix consumes its result without editing it.
2. `web/src/shared/questions/useQuestionPanelFit.ts:44-47` — the fallback already applies full layer height, `overflowY = 'auto'`, and toggles `question-panel--overflow`; the fix reuses this path.
3. `web/src/theme.css:706-707` — the natural-height overflow rules already exist; no style edit is needed.
4. `web/src/shared/questions/QuestionPanel.test.tsx:159-198` — the layout-mocked `ResizeObserver` pattern supplies the assertion model for the new case.

## Implementation steps

1. In `web/src/shared/questions/useQuestionPanelFit.ts`, in `measure` after `fixedHeight` is computed, query `.question-panel-body` from the panel and read its `scrollHeight` as the body's needed height, defaulting to 0 when the element is absent. Include that height with `fixedHeight` in the comparison against `fittedHeight`, replacing the fixed-controls-only comparison, and keep the `contentHeight > layerHeight` comparison as it is. Do not touch `fitPanelPercent`, the CSS, or the fallback application. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.test.tsx`, add a layout-mocked case beside the existing tall-footer case following its `ResizeObserver` stub pattern: an 820×520 layer, title 20px, footer 445px, panel `scrollHeight` 465px, body `scrollHeight` 40px, and twenty approval options. Assert the panel takes the full 520px layer height with `overflow-y: auto`, carries `question-panel--overflow`, and still contains the question text, all twenty options, and Cancel. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Run `$janissary/scripts/run.mjs check-diff` and fix every failure before promoting the plan.

## UI design

1. In the fitted size, when the title, footer, and body content fit, the panel keeps its chosen percentage height, hidden panel overflow, and no overflow class.
2. When the fixed controls plus the body's needed height reach the fitted size, or the content is taller than the layer, the panel fills the tab body with `overflow-y: auto` and `question-panel--overflow`; its content keeps its natural height so the question text and controls stay reachable by scrolling.
3. The fallback applies to ask, approve, and choose questions alike, including a docked sidebar showing an approval question with twenty wrapped options.
4. No new controls, visual treatment, key bindings, or focus behavior are introduced.

## Tests

1. New layout-mocked case in `web/src/shared/questions/QuestionPanel.test.tsx`: a footer just below the fitted height plus tall body content triggers full-layer overflow with reachable text and buttons (requirements 1, 4, 6).
2. Existing tall-footer case keeps its full-layer height, auto-overflow, class, and CSS assertions (requirements 2, 3, 5).
3. Existing choice-form layout case keeps its body controls, footer controls, and overflow assertions (preserved behavior 2).
4. Existing `panel-fit.test.ts` cases keep the percentage search; focus, keyboard, and choice-form tests in `QuestionPanel.test.tsx` keep passing (preserved behaviors 3 and 4).

## Out of scope

- No changes to `fitPanelPercent`, `theme.css`, or the DOM structure of `QuestionPanel`.
- No new controls, focus rules, key bindings, or help pages.
- No edits to the documentation trees, no PR-description correction for this entry, and no change to the second backlog entry.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual check: start the app, create a shell tab `release`, resize the browser viewport to 820×520, run `tab dock release left`, then run `send release question approve "Pick?" option-1 option-2 … option-20`. The panel should fill the docked layer's body and scroll as a whole, with `question-panel--overflow`: the question text `Pick?` stays visible at the top and all twenty options plus Cancel are reachable by scrolling. A failure looks like a 90%-height panel with clipped question text, `overflow-y: hidden`, and no whole-panel scrolling.

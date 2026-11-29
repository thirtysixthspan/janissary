# Include panel chrome in the question panel overflow decision

**Complexity: 3/10** — ~6 added production lines in 1 file, 8 requirements, 5 scenarios (p=4.51).

## Goal

A person answering a question in a short docked layer must be able to read the question they are approving or choosing. When a tall wrapped footer or a long question leaves the body squeezed to a few pixels, the panel must switch from its fitted size to the existing full-layer scrolling fallback. The current overflow decision compares only the title, footer, and body against the fitted height and omits the panel's own padding, border, and title margin, so the numbers still fit while the visible text is clipped.

## Requirements

1. "the measurement omits the panel's own padding, border, and title margin, so `title + footer + body` still fits numerically while the real body collapses to ~4px" — the panel's own chrome is included in the overflow comparison.
2. "derive that chrome from the panel box at the final measured width" — chrome is measured from the panel at the chosen width while it is at auto height, not read from hard-coded CSS numbers.
3. "include it with the title, footer and body needed height before comparing against `fittedHeight`" — the comparison becomes chrome plus fixed controls plus body needed height against the fitted height.
4. "the existing full-layer fallback path toggles the class and `overflow-y: auto` in time" — the existing fallback still applies full layer height, auto panel overflow, and `question-panel--overflow`.
5. "The pure search in `web/src/shared/questions/panel-fit.ts` is behaving as designed" — `fitPanelPercent` is untouched and the `contentHeight > layerHeight` branch of the decision is unchanged.
6. "the panel is 266x442 inside a 296x491 layer (90% fitted), has no `question-panel--overflow`, computes `overflow-y: hidden`, and its footer is 375px with a 15px title; `.question-panel-body` is 4px tall with `scrollHeight` 29" — the twenty-option docked approval case now takes the full-layer fallback with the question text and Cancel reachable.
7. "panel 207x344 inside 296x491, no overflow class, `overflow-y: hidden`, title 30px, footer 25px, body `scrollHeight` 242 against `clientHeight` 241" — the long-question choice case in the same short docked layer takes the full-layer fallback.
8. "fitted panels keep their current sizing" — a panel whose chrome, controls, and body fit inside the fitted height keeps that height with hidden panel overflow and no overflow class.

## Design decisions

- Measure the missing chrome as the panel's border-box `offsetHeight` minus the title's `offsetHeight` and the content element's `offsetHeight` while the panel is at auto height at the final width; that difference is the vertical padding, borders, and title margin the current comparison drops.
- Keep the body's `scrollHeight` as its needed height, since it still reports the question text when flex has squeezed the body.
- Add the chrome to the existing `fixedHeight + bodyHeight >= fittedHeight` comparison rather than introducing a new threshold or a new fallback path.
- Leave `fitPanelPercent`, `theme.css`, and the panel DOM untouched: the overflow class already relaxes the flex constraints and switches on whole-panel scrolling.
- Strengthen the existing layout-mocked crowded-body case with the reproduced docked metrics and add the long-question choice case, following the same `ResizeObserver` stub pattern.

## Preserved behavior

1. A footer that alone fills the fitted height still triggers the full-layer fallback. `keeps the question text visible and scrollable when a tall footer fills a short layer` must keep passing; it must not become a fitted-height, `overflow-y: hidden` panel.
2. Choice controls stay in the scrolling body while Submit and Cancel stay in the footer. `scrolls the choice controls in the body and pins only the submit controls in the footer` must keep passing; no control moves between regions.
3. Content taller than the layer still triggers the fallback through the original comparison. `returns 90 when the content is taller than the layer` in `panel-fit.test.ts` must keep passing; `fitPanelPercent` is not edited.
4. Focus and keyboard navigation are untouched. `cycles Tab and ArrowLeft/ArrowRight between the answer buttons, wrapping around` must keep passing; no focus or key handler changes.
5. The pointer-transparent layer and auto pointer events stay intact. `keeps the controls reachable through a pointer-transparent layer` must keep passing; no layer or pointer-events change.

## Assumptions

1. `web/src/shared/questions/useQuestionPanelFit.ts:37-44` — `contentHeightAtWidth(width)` leaves the panel at auto height at the final width, so `panel.offsetHeight` there is the natural border-box height that includes the missing chrome.
2. `web/src/theme.css:166` — `* { box-sizing: border-box; }` makes `panel.offsetHeight` include the panel's padding and border.
3. `web/src/theme.css:675-680` — `.modal` contributes 32px of vertical padding and a 2px border, and `.modal-title` contributes a 14px bottom margin; these are the roughly 48px omitted by the current comparison.
4. `web/src/shared/ModalDialog.tsx:20-21` — `.modal-title` and the single content child are the panel's direct children at auto height, so subtracting their `offsetHeight` values from the panel's leaves exactly the chrome.
5. `web/src/shared/questions/ChoiceQuestionForm.tsx:51` — the choice form also renders `.question-panel-content`, so the same chrome measurement applies to ask, approve, and choose questions.
6. `web/src/theme.css:706-707` — the `question-panel--overflow` rules already relax the flex constraints; toggling the class is enough to expose the full-height scroll.
7. `web/src/shared/questions/QuestionPanel.test.tsx:200-239` — the layout-mocked case stubs `ResizeObserver` and sets metrics with `Object.defineProperties`; the strengthened cases follow that pattern.

## Existing functionality

1. `web/src/shared/questions/panel-fit.ts:4` — `fitPanelPercent` performs the 1–90% search; the fix consumes its result without editing it.
2. `web/src/shared/questions/useQuestionPanelFit.ts:44-49` — the fallback already applies full layer height, `overflowY = 'auto'`, and toggles `question-panel--overflow`; the fix reuses this path.
3. `web/src/theme.css:704-707` — the body scroll and overflow-class rules already exist; no style edit is needed.
4. `web/src/shared/questions/QuestionPanel.test.tsx:200-239` — the layout-mocked crowded-body case supplies the assertion model for the strengthened case and the new choice case.

## Implementation steps

1. In `web/src/shared/questions/useQuestionPanelFit.ts`, inside `measure` after `bodyHeight` is computed, query `.question-panel-content` from the panel and derive the chrome as `panel.offsetHeight` minus the title's and content's `offsetHeight` values, defaulting missing measurements to 0. Add the chrome to `fixedHeight + bodyHeight` in the comparison against `fittedHeight` and leave the `contentHeight > layerHeight` comparison and the fallback application unchanged. Update the leading comment to say the title, controls, body, and panel spacing fill that size. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.test.tsx`, replace the crowded-body case's synthetic metrics with the reproduced docked approval metrics: a 296×491 layer, 15px title, 375px footer, 467px panel `offsetHeight` and 465px `scrollHeight`, 404px content `offsetHeight`, and a 29px body `scrollHeight` for a twenty-option approval question; assert full 491px layer height, `overflow-y: auto`, `question-panel--overflow`, and reachable text, options, and Cancel. Add a second layout-mocked case for the long-question choice with a 296×491 layer, 30px title, 25px footer, 345px panel `offsetHeight` and 343px `scrollHeight`, 267px content `offsetHeight`, and body `scrollHeight` 242 against `clientHeight` 241; assert the same fallback and reachable radios, field, and Cancel. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, extend the sentence describing the full-layer fallback so the no-room condition names the panel's own spacing alongside the title, controls, and question text. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Run `$janissary/scripts/run.mjs check-diff` and fix every failure before promoting the plan.

## UI design

1. In a short docked layer, a panel whose title, controls, body, and own spacing all fit keeps its chosen percentage height with hidden panel overflow and no overflow class.
2. When any of those measurements reaches the fitted height, or the content is taller than the layer, the panel fills the tab body with `overflow-y: auto` and `question-panel--overflow`; its content keeps its natural height so the question text and controls stay reachable by scrolling.
3. The fallback applies to ask, approve, and choose questions alike, including a twenty-option approval panel and a long question with only two options in the same docked sidebar.
4. No new controls, visual treatment, key bindings, or focus behavior are introduced.

## Tests

1. Strengthened layout-mocked case in `web/src/shared/questions/QuestionPanel.test.tsx`: reproduced twenty-option docked approval with 48px of panel chrome now triggers full-layer overflow with reachable text, all twenty options, and Cancel (requirements 1, 3, 6).
2. New layout-mocked case in `web/src/shared/questions/QuestionPanel.test.tsx`: a long question with two choices in the same docked layer triggers the fallback with reachable radios, typed-answer field, and Cancel (requirement 7).
3. Existing tall-footer, choice-controls, focus, keyboard, and `panel-fit.test.ts` cases keep passing (requirements 4, 5, 8 and preserved behaviors 1–5).

## Out of scope

- No changes to `fitPanelPercent`, `theme.css`, or the DOM structure of `QuestionPanel`.
- No new controls, focus rules, key bindings, help pages, or documentation-tree edits.
- No PR-description correction for this entry.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual check: start the app, create a shell tab `release`, set the browser viewport to 820×520, run `tab dock release left`, then run `send release question approve "Pick?" option-1 option-2 … option-20`. The panel should fill the docked layer's body and scroll as a whole with `question-panel--overflow`: `Pick?` stays visible and all twenty options plus Cancel are reachable by scrolling. Repeat with `send release question choose "Pick the release channel that should receive the next build when the pipeline completes and notify the owners again and again and again and again and again" stable beta`; the long question text must stay visible in the same full-layer scrolling panel. A failure looks like a fitted panel with `overflow-y: hidden`, no overflow class, and clipped question text.

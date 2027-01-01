# Assert the expanded question panel's top offset in the same-top collapse test

**Complexity: 1/10** — 0 production lines, 0 production files, 3 requirements (p=2.96)

## Goal

The same-top collapse test in `web/src/shared/questions/QuestionPanel.test.tsx` proves the collapsed bar sits at the same width and top as the fitted panel only from the collapsed side: it asserts the expanded width and height and the collapsed top percentage, but never the expanded panel's pixel top offset. So the expanded offset that `measure` in `web/src/shared/questions/useQuestionPanelFit.ts` writes could be deleted or computed from the wrong height and every case would still pass, leaving the full panel to stick to the layer's top edge and then jump down when collapsed. This fix strengthens that one test so a wrong expanded top fails it, with no production behavior change.

## Requirements

1. In the case "collapses a fitted panel to a bar at the same width and top, then expands at a resized layer", the expanded panel's top offset in pixels is asserted before collapsing. For its 296 by 491 layer and fitted height of 358.43px the offset is 66.285px, half the unused layer height and the same edge the collapsed bar's 13.5% top names. Source: "The same-top collapse test never asserts the expanded panel's top offset, so a wrong expanded offset would pass."
2. The same case asserts the expanded panel's top offset in pixels again after re-expanding at the resized 592 by 982 layer. For its fitted height of 363.34px the offset is 309.33px. Source: the same backlog entry, which notes the case asserts width and height while expanded at both layer sizes but never the expanded top.
3. The strengthened case fails if the expanded top assignment in `measure` is deleted or computed from the wrong height, while every existing assertion in the case keeps passing unchanged. Source: "Deleting that line, or computing it from the wrong height, passes every new case".

## Design decisions

- Add the top assertions inside the existing same-top case only, beside its existing expanded width and height assertions, leaving its fixture, thresholds, collapse step, and re-expand step untouched. This keeps the change to the one named test and preserves the behaviors it already pins.
- Derive both expected offsets by hand from the requirement that the panel is centred, so the top is half the unused layer height, which is also the edge the collapsed percentage top names. Do not reuse the production formula or a shared helper for the expected values.
- Assert the first expanded offset, 66.285px, exactly, matching its clean decimal string. For the resized layer the production arithmetic renders 309.33000000000004 in binary floating point, so assert the parsed pixel value is close to the hand-worked 309.33 at two-decimal precision instead of pinning that long representation; a deleted assignment leaves the collapsed percentage top in place, and a top computed from the wrong height differs by far more than that tolerance, so both still fail.
- Change no production code, styles, specs, or help pages. The centered expanded top, and collapsing at the same top edge, are already the behavior `product/specs/agent-questions.md` states, so this is a test-strength repair only.

## Preserved behavior

1. Collapsing a fitted panel keeps its width and puts the bar at its previous top edge, and re-expanding at a resized layer refits without scrolling. This must keep passing, and the bar must never jump to the layer's top edge on collapse or on re-expand. Pinned by `collapses a fitted panel to a bar at the same width and top, then expands at a resized layer` in `web/src/shared/questions/QuestionPanel.test.tsx`.
2. A fitted panel grows to the smallest equal percentage that holds its content without a scroll bar. A scroll bar must never appear at a fitted size sharing this case's fixture. Pinned by `grows a long question panel until its body no longer scrolls` in `web/src/shared/questions/QuestionPanel.test.tsx`.
3. The full-body fallback panel collapses to a full-width bar and clears its overflow. It must never keep the overflow class or a scrollable body while collapsed. Pinned by `collapses the full-body fallback panel to a full-width bar and clears its overflow` in `web/src/shared/questions/QuestionPanel.test.tsx`.

## Assumptions

1. The expanded measure writes the pixel top offset, at `web/src/shared/questions/useQuestionPanelFit.ts:66`, `panel.style.top = `${(layerHeight - appliedHeight) / 2}px``.
2. The collapsed branch writes its percentage top independently from the recorded applied percent, at `web/src/shared/questions/useQuestionPanelFit.ts:38`, `panel.style.top = `${(100 - appliedPercent) / 2}%``.
3. The same-top case's first expanded rest asserts width and height without top, at `web/src/shared/questions/QuestionPanel.test.tsx:1285`, `width: '216.08px', height: '358.43px'`.
4. The same-top case's resized expanded rest asserts width and height without top, at `web/src/shared/questions/QuestionPanel.test.tsx:1310`, `width: '219.04px', height: '363.34px'`.
5. The spec already requires the same top edge on collapse, at `product/specs/agent-questions.md:60`, `Collapsing shrinks the panel in place to a single bar at the same top edge and width`.

## Existing functionality

1. The fitted-panel measure that sizes and centres the panel, at `web/src/shared/questions/useQuestionPanelFit.ts:43`, `const measure = () => {`, which the strengthened assertions observe through the panel's inline style.
2. The same-top case's layer, panel, content, footer, and body measurements and its ResizeObserver stub, at `web/src/shared/questions/QuestionPanel.test.tsx:1246`, `collapses a fitted panel to a bar at the same width and top, then expands at a resized layer`, reused unchanged so only the missing assertions are added.
3. The inline-style assertion style already used for the collapsed rests in the same case, checking `panel.style.width`, `panel.style.top`, and `panel.style.height` directly, which the new expanded-top assertions follow.

## Implementation steps

1. Strengthen the same-top case in `web/src/shared/questions/QuestionPanel.test.tsx`: assert the expanded top offset of 66.285px with the first expanded width and height assertions, keep the collapsed width, top, and height assertions unchanged, and assert the expanded top offset of 309.33px after re-expanding at the resized layer beside its width and height assertions. No production file changes. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`, case "collapses a fitted panel to a bar at the same width and top, then expands at a resized layer": the new first expanded top assertion covers Requirement 1, the new resized expanded top assertion covers Requirement 2, and the case as strengthened covers Requirement 3 because deleting the expanded top assignment leaves the collapsed percentage top (or no pixel top) in its place and fails the pixel assertions. This is a test-only change to an existing case, so no new test file or case is added and existing cases in the file pin the preserved behavior named above.

## Out of scope

- Any production change to the fit measure, the collapse styling, or the panel layout.
- Adding top assertions to the older fit cases or to the overflow fallback case in the same file; the named entry is the same-top collapse test, and those rests stay as they are.
- The remaining pull-request backlog entry about the collapsed batch bar text after advancing a step, which stays in `product/backlog/pull-request.md` untouched.
- Spec and help edits, since the behavior is unchanged and already specified.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm fault detection by hand: temporarily delete the expanded top assignment in `measure` in `web/src/shared/questions/useQuestionPanelFit.ts`, rerun `$janissary/scripts/run.mjs check-diff`, and confirm the same-top case now fails on its expanded pixel top assertions; restore the line and confirm the check passes again. The repair has failed if the case still passes with that assignment deleted, if either hand-worked offset is wrong, or if any other case in the file changes its result.

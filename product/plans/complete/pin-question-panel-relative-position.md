# Pin the question panel's relative positioning

**Complexity: 1/10** — 0 production lines, 0 production files, 2 requirements (p=2.76)

## Goal

Deleting `position: relative` from `.question-panel` in `web/src/theme.css` would pass every new test while the panel's inline `top` offset stops working in the browser. The goal is a test that rejects that wrong implementation, so the expanded panel stays centered and the collapsed bar keeps the expanded panel's top edge.

## Requirements

1. A test fails when `.question-panel` in `web/src/theme.css` no longer carries `position: relative`. Source: "Deleting the question panel's relative positioning would pass every new test while its top offset stops working in the browser."
2. The existing fitted and overflow collapse cases keep asserting the panel's inline `top` values, and the theme case keeps pinning the layer's flex-start alignment. Source: the same entry's evidence.

## Design decisions

- Pin the stylesheet rule by reading `web/src/theme.css` in the test, as neighboring cases in the same file already do for other theme rules. jsdom does not apply the stylesheet, so a computed-style check cannot see the declaration; the text assertion is the established pattern here.
- Add the assertion to the existing theme case in `web/src/shared/questions/QuestionPanel.test.tsx` and name that case for the positioning, rather than adding a separate case, so theme pins on the panel stay together.
- Change no production code: the declaration already exists and the inline `top` writes in `useQuestionPanelFit` already rely on it. This repair is test-only apart from the plan and backlog bookkeeping.

## Preserved behavior

1. Collapsing a fitted panel puts the bar at the same top percentage, and the expanded panel keeps centering. The regression that must never occur is the bar jumping to the layer's top. Pinned by `collapses a fitted panel to a bar at the same width and top, then expands at a resized layer` in `web/src/shared/questions/QuestionPanel.test.tsx`.
2. The full-body fallback collapses to a full-width bar at a zero top percentage. The regression that must never occur is that bar moving off the layer's top edge. Pinned by `collapses the full-body fallback panel to a full-width bar and clears its overflow` in `web/src/shared/questions/QuestionPanel.test.tsx`.

## Assumptions

1. The panel rule carries the relative positioning, at `web/src/theme.css:719`, `position: relative;`.
2. While collapsed the fit writes the top as a percentage, at `web/src/shared/questions/useQuestionPanelFit.ts:38`, `panel.style.top = `${(100 - appliedPercent) / 2}%``.
3. While expanded the fit writes the top in pixels, at `web/src/shared/questions/useQuestionPanelFit.ts:66`, `panel.style.top = `${(layerHeight - appliedHeight) / 2}px``.
4. The test file already reads the theme stylesheet, at `web/src/shared/questions/QuestionPanel.test.tsx:1383`, `readFileSync('web/src/theme.css', 'utf8')`.

## Existing functionality

1. Theme text assertions in the same test file, at `web/src/shared/questions/QuestionPanel.test.tsx:1385`, `expect(theme).toContain('.question-panel-layer {\n  display: flex; align-items: flex-start; justify-content: center;')`, which the new assertion extends.
2. Theme text assertions inside a fit case, at `web/src/shared/questions/QuestionPanel.test.tsx:273`, `expect(theme).toContain('.question-panel--overflow .question-panel-content { flex: none; }')`, showing the file's pattern for rules jsdom cannot apply.

## Implementation steps

1. In `web/src/shared/questions/QuestionPanel.test.tsx`, extend the theme case that already pins the layer alignment, bar text, collapse button, and overflow rules with an assertion that the `.question-panel` rule carries `position: relative;`, and update that case's title to name the relative positioning it now pins. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Confirm the new assertion rejects the wrong implementation: temporarily remove the `position: relative;` line from `web/src/theme.css`, run `$janissary/scripts/run.mjs check-diff` and observe the failure, then restore the line unchanged and rerun to green. No production file is committed differently.
3. Remove only the first entry from `product/backlog/pull-request.md`, leaving the expanded-top-offset and advanced-batch entries byte-for-byte, and promote this plan to complete. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`: the theme case asserts `.question-panel` carries `position: relative;` (Requirement 1), so deleting that line from `web/src/theme.css` fails the case while every inline-`top` assertion still passes.
- Preserved: the fitted-collapse and full-body-fallback cases named under Preserved behavior keep passing unchanged (Requirement 2).

## Out of scope

- The expanded panel's own pixel `top` offset assertion, which is the next backlog entry and not this one.
- The advanced-batch collapsed-bar text case, which is the entry after that.
- Any production CSS or fit-hook change; the relative positioning already exists.
- Declined Tab and Escape findings from the earlier review subplan, which stay out of the backlog.
- Edits under `documentation/user-documentation/` or `documentation/developer-documentation/`; the spec already states the panel keeps its top edge, so no spec or help change is needed for this test-only repair.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after the test change. Then temporarily delete the `position: relative;` line from `web/src/theme.css` and rerun `$janissary/scripts/run.mjs check-diff`: the theme case must fail on the new assertion. Restore the line and rerun to green; the visible failure that shows the edit is incomplete is that same test passing with the line deleted.

# Animate the question panel roll-up and respect reduced motion

**Complexity: 3/10** — ~90 added lines, 2 files, 2 requirements (p=4.49)

## Goal

Source plan: `./product/plans/complete/collapse-question-panel.md`. This subplan animates collapsing and expanding over about 150 ms and makes both instant when the system asks for reduced motion. It depends on `collapse-question-panel-2-fit-collapsed-bar.md` (the fit hook that measures and observes, and attaches no observer while collapsed), `collapse-question-panel-4-focus-collapse-expand.md` (focus returning on expand), and `collapse-question-panel-6-section-nav-bar-stop.md` (the complete keyboard story the final manual verification exercises).

## Requirements

1. Collapsing and expanding animate the panel's height for about 150 ms. Source: settled answer, "The frame glides and resizes, about 150 ms".
2. When the system asks for reduced motion, collapsing and expanding happen at once. Source: settled answer, "turned off when the system asks for reduced motion".

## Design decisions

- Animate with the browser's `Element.animate`, not a CSS transition, because the size fit sets `height` to `auto` and back many times while it measures and a transition on `height` would disturb those measurements (Assumptions 1 and 4). The fit's layout effect has already written the final fitted height inline before the animation starts; the animation's height keyframes replace that inline value visually while it plays, no fill is kept afterwards, and the inline height is never rewritten with animated values, so finishing or cancelling lands exactly on the fitted size and the fit never measures an animated height. The animation targets the panel element itself and animates its height only, leaving the width and top edge the fit from `collapse-question-panel-2-fit-collapsed-bar.md` sets.
- Add `web/src/shared/questions/roll-animation.ts`, a function that animates the panel's height from one pixel height to another over 150 ms and, on expand, hides the form's content until the animation finishes, without making it unfocusable. The hiding is by opacity on the elements that render the title and form inside the form wrapper (not on the wrapper itself, which is `display: contents` while expanded and so ignores opacity, and not by `visibility` or `display`, either of which would refuse the programmatic focus `collapse-question-panel-4-focus-collapse-expand.md` applies on expand). The module tracks the one animation it started, exports its cancellation as `cancelRollAnimation(panel)`, and restores the hidden content and the panel's previous inline overflow on finish and on cancel alike, and keeps panel scrolling off while an expand plays. It does nothing, hiding nothing, when the panel has no `animate` function, when `window.matchMedia` is missing, or when the browser reports `prefers-reduced-motion: reduce`, with both guards checked at call time; jsdom provides neither `animate` nor `matchMedia`, so the `typeof` guard follows the fit hook's own missing-`ResizeObserver` guard (Assumptions 6 and 7). This carries both requirements above.
- A toggle records the panel's rendered height on screen before the state changes, captured in the shared collapse/expand path in `QuestionPanel.tsx` that every entry point uses (the header button, the double-click from `collapse-question-panel-3-double-click-bar.md`, and Enter or Space activating the button), never from the inline height alone, so a second toggle mid-animation starts from the height actually on screen. The panel's layout effect, declared after the fit hook call so it runs after the fit's (Assumption 5), then animates from that recorded height to the fitted height the fit just set. The recording is consumed by that effect and cleared, so initial mount, a new or replacement question, and a batch-step refit never animate; a toggle arriving while an animation plays is covered by the cancellation below. On collapse the form's controls disappear at once and the empty frame shrinks into the bar (per `collapse-question-panel-1-toggle-and-state.md`); on expand the frame grows first and the controls appear at the end, which is what the hide-until-finished behavior gives.
- The fit cancels a running roll animation, through the module's `cancelRollAnimation`, before it measures, on both its proactive layout-effect measure and its observer measure, which covers both a second toggle and a tab resized mid-animation; cancelling also restores the hidden content and overflow, as above. The fit's observer callback is a wrapper around the measure that returns early when the layer still has the width and height the measure last fitted in that effect run, because the observer always fires once when attached (on expand, right after the fit re-runs) and would otherwise cancel the animation the following layout effect just started; a real resize differs in size, proceeds to measure, and so still cancels a running animation. While collapsed no observer is attached at all (`collapse-question-panel-2-fit-collapsed-bar.md`), so the skip only guards the expanded state.

## Preserved behavior

None found.

## Assumptions

1. The fit sets the panel's height to `auto` while measuring, at `web/src/shared/questions/useQuestionPanelFit.ts:33`, `panel.style.height = 'auto';`.
2. The fit's observer watches the layer and not the panel, at `web/src/shared/questions/useQuestionPanelFit.ts:55`, `observer.observe(layer)`.
3. The fit runs in a layout effect before paint, at `web/src/shared/questions/useQuestionPanelFit.ts:20`, `useLayoutEffect(() => {`.
4. The fit finally writes the fitted height inline, at `web/src/shared/questions/useQuestionPanelFit.ts:46`, `panel.style.height`.
5. The panel calls the fit hook before its own layout effect, so a layout effect declared after that call runs after the fit's, at `web/src/shared/questions/QuestionPanel.tsx:34`, `useQuestionPanelFit({ layerRef, panelRef: dialogRef, questionId: fitKey });`.
6. jsdom provides neither `Element.animate` nor `window.matchMedia`, and the client test setup stubs neither (it stubs only the canvas and media gaps), at `web/src/test/setup.ts:12`, `HTMLCanvasElement.prototype.getContext = () => null;`.
7. The fit hook already guards a missing browser API with a `typeof` check, at `web/src/shared/questions/useQuestionPanelFit.ts:53`, `if (typeof ResizeObserver === 'undefined') return;`.

## Existing functionality

1. The size fit hook that measures the panel and observes the layer, at `web/src/shared/questions/useQuestionPanelFit.ts:11`, `export function useQuestionPanelFit({`.
2. The collapsed-state hook and toggle callbacks, at `web/src/shared/questions/useCollapsedQuestion.ts`, `useCollapsedQuestion`, delivered by `collapse-question-panel-1-toggle-and-state.md`.
3. The repo's only reduced-motion check, in the documentation video component and not imported by the web app, at `documentation/.vitepress/theme/DocVideo.vue:52`, `matchMedia("(prefers-reduced-motion: reduce)")`.
4. Stubbing a missing jsdom global in tests, relied on for `matchMedia` at `scripts/docs-video-component.test.mjs:53`, `vi.stubGlobal('matchMedia', (query) => ({`, and for `ResizeObserver` in the panel's own tests at `web/src/shared/questions/QuestionPanel.test.tsx:243`, `vi.stubGlobal('ResizeObserver', class {`.

## Implementation steps

1. Add `web/src/shared/questions/roll-animation.ts` with the height animation, the call-time guards for a missing `animate`, a missing `matchMedia`, and reduced motion, and the expand hiding by opacity, scrolling-off, and finish-and-cancel restoration, all as decided above, tracking its running animation and exporting `cancelRollAnimation(panel)` for the fit. In `web/src/shared/questions/QuestionPanel.tsx`, capture the panel's rendered height in the shared toggle path before a toggle changes state (covering the button, the double-click, and Enter or Space on the button alike), store it against the shown question for the next effect only, and in a layout effect declared after the fit hook call animate from that recorded height to the fitted height the fit just set, discarding a recording stored for another question and clearing the recording in the same effect so mount, a new question, and a batch-step refit never animate; keep this glue to the recorded-height ref, its capture, and the effect call so `QuestionPanel.tsx` stays under the 200-line limit. In `useQuestionPanelFit.ts`, call `cancelRollAnimation(panel)` at the start of the measure, before any height is set to `auto`, and wrap the observer callback so it returns early when the layer still has the size the measure last fitted in that effect run. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Collapsing and expanding glide the panel frame's height over about 150 ms at its unchanged top edge and width. On collapse the controls disappear at once and the frame shrinks into the bar; on expand the frame grows first and the controls appear at the end, hidden by opacity only, so they stay focusable throughout and the focus return from `collapse-question-panel-4-focus-collapse-expand.md` lands on the recorded control during the glide and keeps it when the content appears. Toggling again mid-glide continues from the height on screen, and cancelling the glide (a resize, or a new question replacing this one) lands instantly at the fitted size with the content restored. With reduced motion requested, or where `Element.animate` or `matchMedia` is unavailable, the change is instant with no intermediate frame and nothing hidden.

## Tests

- `web/src/shared/questions/roll-animation.test.ts`, with `animate` stubbed on the panel element and `matchMedia` stubbed globally as in Existing functionality 4: collapse and expand each pass their from-and-to pixel heights and the 150 ms duration to the stubbed `animate` (requirement 1); an expand hides the content by opacity and keeps panel scrolling off while it plays, restores both when the animation finishes, and restores both when it is cancelled through `cancelRollAnimation` (requirement 1); under reduced motion `animate` is never called and nothing is hidden (requirement 2); and with neither `animate` nor `matchMedia` present, the bare jsdom defaults, the function is a no-op that does not throw (requirements 1 and 2).

## Out of scope

- The toggle, fit, bar text, double-click, focus, Tab loops, Escape, and section navigation stops: `collapse-question-panel-1-toggle-and-state.md` through `collapse-question-panel-6-section-nav-bar-stop.md`.
- A CSS transition on height (rejected in the source plan because the fit's measuring would disturb it), a collapse keyboard shortcut, and remembering state across tab switches or reloads.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch instance, run `question choose "Which release channel should this build use?" stable beta` in a shell tab, select `beta`, and click the chevron: the panel should glide to a bar in the same place showing the question, the terminal output below it readable, and typing going to the command bar, with no scroll bar flashing during the motion. Press Shift+Tab, then Enter: the full panel returns with `beta` still selected. Click the chevron twice quickly, once mid-glide, and confirm the panel lands correctly with no jump and no content left hidden; resize the tab mid-glide and confirm it lands at the new fitted size. Repeat with reduced motion requested and confirm the change is instant. The change has failed if the bar jumps to another position, the selection is lost, an empty full-size box stays over the terminal, the content stays hidden after an expand or a cancellation, or motion still plays under reduced motion. Update the "Question panel" section of `product/specs/agent-questions.md` for the animation and reduced-motion behavior in the same change.

# Pin roll-animation height recording on toggle

**Complexity: 2/10** — test-only: 0 production lines or files, 6 requirements, 7 scenarios (p=3.72)

## Goal

Pin the roll-animation hook's record-on-toggle and consume-for-the-matching-question behavior with mounted cases, so deleting the recording calls, the consume-once clearing, or the question-id guard fails a test. This is a test-only repair on pull request #2895 for the branch backlog entry stating that no case mounts the roll-animation hook.

## Requirements

1. Collapsing a question glides from the panel height recorded at toggle time to the fitted collapsed height over 150 ms, without hiding the form content.
2. Expanding a question glides from the panel height recorded at toggle time to the fitted expanded height over 150 ms, hiding the form-wrapper content by opacity until the glide finishes.
3. A recording is consumed once: a later render with no new toggle never replays the glide from the stale recorded height.
4. A recording stored for one question id never animates a different question, and that mismatched recording is discarded rather than replayed when the first question is shown again.
5. Initial mount, a replacement question shown without a toggle, and a rerender or refit without a toggle never animate.
6. The question panel's collapse and expand toggle paths each record the height before toggling, so the panel-level roll-up and roll-down actions glide from the on-screen height.

## Design decisions

- Mount `useRollAnimation` directly with `renderHook` in the existing roll-animation test file, passing a plain ref object holding the fixture panel, instead of mocking the hook; the real hook, its layout effect, and the real `animateRollHeight` run, with only the browser seams stubbed: `panel.animate`, global `matchMedia`, and `panel.getBoundingClientRect` returning a height the test changes between recording and the consuming render.
- Add question-panel cases that stub `panel.animate` and `matchMedia` on the rendered panel and stub its bounding rect from the collapsed state the toggle produces — expanded height while the form wrapper is shown, bar height while it is hidden — then click the roll-up and roll-down buttons; this pins the recording calls in the panel's toggle callbacks, which hook-only cases cannot reach.
- Assert the exact keyframes and duration passed to the stubbed `animate` and the opacity state, following the neighbouring cases' literal expectations, so a wrong from-height, to-height, direction, or replay fails.

## Preserved behavior

1. Collapsing and expanding pass the from-and-to pixel heights and the 150 ms duration to `animate`, restoring overflow and content opacity on finish and cancel; the existing `animateRollHeight` cases in `web/src/shared/questions/roll-animation.test.ts` must keep passing, guarding against the animation primitive itself changing while the hook cases are added.
2. The panel toggles between the full form and the collapsed bar by its roll-up and roll-down buttons while keeping entered content mounted; the existing panel toggle cases in `web/src/shared/questions/QuestionPanel.test.tsx` must keep passing.

## Assumptions

1. The hook records `{ questionId, height }` from `getBoundingClientRect()` only when a panel and question id are present, at `web/src/shared/questions/roll-animation.ts:72`, `if (panel && questionId) recordedRef.current`.
2. The hook's layout effect clears the recording before the question-id guard and animates to the panel's current bounding height with `!collapsed` as the expanding flag, at `web/src/shared/questions/roll-animation.ts:65`, `recordedRef.current = null;`.
3. The panel records in both toggle callbacks before changing collapsed state, at `web/src/shared/questions/QuestionPanel.tsx:95`, `const collapsePanel = () => {` and `recordRollHeight();` in each callback.
4. The hook is called after the fit hook in the panel, so its layout effect runs after the fit has written the fitted height, at `web/src/shared/questions/QuestionPanel.tsx:47`, `const recordRollHeight = useRollAnimation(dialogRef, question?.id, collapsed);`.
5. jsdom provides neither `animate` nor `matchMedia`, so both must be stubbed for the animation call to be observable, at `web/src/shared/questions/roll-animation.ts:27`, `if (typeof panel.animate !== 'function') return;`.

## Existing functionality

1. The `animateRollHeight` and `cancelRollAnimation` cases and their `stubAnimate` helper, at `web/src/shared/questions/roll-animation.test.ts:30`, `function stubAnimate(reducedMotion = false) {`, reusable for the hook cases' browser seams.
2. The mounted-hook pattern with `renderHook` from `@testing-library/react`, as in `web/src/shared/questions/useAnswerButtons.test.ts:17`, `const { result } = renderHook(() => useAnswerButtons(count, options));`.
3. The panel cases that render `QuestionPanel`, stub globals in a try/finally with `vi.unstubAllGlobals()`, and click the `Roll up question` button, as in `web/src/shared/questions/QuestionPanel.test.tsx:303`, `vi.stubGlobal('ResizeObserver', class {`.
4. The shared `useRollAnimation` hook itself, at `web/src/shared/questions/roll-animation.ts:59`, `export function useRollAnimation(`, whose recorder the panel toggle callbacks already call.

## Implementation steps

1. In `web/src/shared/questions/roll-animation.test.ts`, import `renderHook` and `useRollAnimation`, add a controlled-height rect stub for the fixture panel, and add a `useRollAnimation` describe block: mount without recording never animates across a rerender; recording at one height then rerendering collapsed animates from that height to the new height without hiding content; recording then rerendering expanded animates upward and hides the form-wrapper content until finish; a second rerender after consumption does not replay; recording for one question id then rerendering with another id never animates and a return to the first id still does not replay. Run `$janissary/scripts/run.mjs check-diff` (the project's `npm --silent run check:diff -- --quiet`) after this step.
2. In `web/src/shared/questions/QuestionPanel.test.tsx`, add panel cases stubbing `animate` on the rendered dialog panel, `matchMedia` globally, and the panel rect from the form wrapper's shown-or-hidden state: mounting makes no `animate` call; clicking `Roll up question` animates from the expanded height to the bar height; clicking `Roll down question` afterwards animates from the bar height to the expanded height and hides the form-wrapper content while it plays. Run `$janissary/scripts/run.mjs check-diff` (the project's `npm --silent run check:diff -- --quiet`) after this step.
3. Add one sentence to the Question panel section of `product/specs/agent-questions.md` stating that a panel first appearing, a replacement question, and a batch step change appear without a glide. Run `$janissary/scripts/run.mjs check-diff` (the project's `npm --silent run check:diff -- --quiet`) after this step.

## Tests

- `web/src/shared/questions/roll-animation.test.ts` (`useRollAnimation`): mount and rerender without recording never call `animate` (requirement 5); record-then-collapse animates 200px to 60px over 150 ms with content left visible (requirement 1); record-then-expand animates 60px to 200px over 150 ms and hides title and form by opacity until finish (requirement 2); rerendering again after consumption makes no second `animate` call (requirement 3); recording for `question-1` then rendering `question-2` makes no call, and rendering `question-1` again still makes none (requirement 4).
- `web/src/shared/questions/QuestionPanel.test.tsx`: mount makes no `animate` call (requirement 5); clicking `Roll up question` animates the panel from 200px to 60px (requirements 1 and 6); clicking `Roll down question` animates from 60px to 200px and hides the form-wrapper content while playing (requirements 2 and 6).

## Out of scope

- Any production change to `useRollAnimation`, `animateRollHeight`, the fit hook, or the panel toggle callbacks; the cases pin behavior as implemented by the completed roll-animation subplan.
- Reduced-motion and missing-`animate` behaviour at the hook level, already pinned by the existing `animateRollHeight` cases.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`, owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (the project's `npm --silent run check:diff -- --quiet`). Then confirm fault detection by temporarily removing each of the recording calls, the consume-once clearing, and the question-id guard in turn: the new hook and panel cases must fail for each removal, and the restored code must pass. The change has failed if any of those removals still passes, if mount, replacement, or a no-toggle rerender animates, or if a mismatched or stale recording replays.

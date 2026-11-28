# Split the choice form between the scrolling body and the fixed footer

**Complexity: 5/10** — ~30 added lines across 3 production files, 9 requirements and 12 scenarios (p=5.49)

## Goal

A pending choice question currently renders its whole form — fieldset, radios, custom field, and actions — inside the panel's fixed footer, so a long option list cannot scroll on its own and the question text is drawn twice: once in the body and again as the fieldset legend. Deliver the layout the feature plan settled on: the choice controls scroll in the panel body, only Submit and Cancel stay pinned in the footer, and the question is still announced once.

## Requirements

1. “place the choice form's fieldset, listed radios, custom radio and custom field inside the .question-panel-body scrolling container” — every choice control is a descendant of the scrolling body.
2. “keep only the Submit and Cancel action row in .question-panel-footer” — the footer holds the action row and nothing else.
3. “keep key={question.id} on the form and its data-claims-shift-tab attribute” — a changed question id still remounts the form with a fresh selection, and section navigation still stands down inside it.
4. “a single native form still owns Enter submission” — Enter in the custom field and Enter on a radio submit through one form, not through two competing handlers.
5. “preserve the view-local selection and custom-text state and the mount focus rule” — selection and typed text stay view-local, focus still starts on Submit with a default and on the first radio without one, and remounting still clears text.
6. “hide the fieldset legend visually ... so the fieldset keeps its accessible name without showing the question twice” — the group is still named by the question, but the legend is not painted a second time.
7. “its fixed-height calculation reads the .question-panel-footer height, which after the split is only the action row, so the fitted size and the full-height overflow fallback still trigger for tall content” — the fit measurement and whole-panel overflow fallback behave as before.
8. “add assertions there that the body contains the radios and custom field while the footer contains only the submit controls” — the layout-mocked test checks the new DOM split.
9. “The existing focus, trimming, wrapping and Enter-submission tests must keep passing unchanged.” — no existing assertion is rewritten or removed.

## Design decisions

- The panel content wrapper itself is the single native `<form>` for the `choose` kind, owned by `ChoiceQuestionForm`, with `.question-panel-body` and `.question-panel-footer` as its children. Keeping radios and the submit button in one form preserves native implicit submission and the radios' `requestSubmit()` path without relying on a `form` attribute pointing outside the form (assumption 5).
- `QuestionPanel` delegates the whole content wrapper to `ChoiceQuestionForm` for `choose` and keeps its existing wrapper for `ask` and `approve`; the Escape handler is shared between them so behavior does not fork.
- The fieldset legend stays in the DOM with a visually hidden class. Nothing adds `hidden`, `display: none`, or `aria-hidden`, so its text still names the radio group.
- `useQuestionPanelFit` is left unchanged. It already measures `.question-panel-footer`, which after the split is exactly the fixed action row — the measurement the plan described.
- No pull request description correction is part of this work item; the description stays byte-for-byte as its author wrote it (orchestrator override).

## Preserved behavior

1. A choice panel with a default focuses Submit on open and does not focus the first radio; `focuses Submit on open when a default is selected` must keep passing.
2. A choice panel without a default focuses the first radio on open and does not focus Submit; `focuses the first choice on open when no default is selected` must keep passing.
3. Typed custom text is trimmed before it is sent, and listed labels are sent verbatim; `submits the typed alternative trimmed` must keep passing.
4. Tab and Shift+Tab still wrap between Cancel and the checked-or-first radio; `wraps Tab from Cancel into the radio group and Shift+Tab back to Cancel` must keep passing.
5. Enter on a radio and Enter in the custom field still submit only a valid answer; `submits the selected choice on Enter over a radio` must keep passing.
6. Escape inside the choice panel still cancels and stops propagation; `Escape on a $kind question sends answer: null and stops propagation` must keep passing.
7. A tall question in a short layer still fills the layer and scrolls as a whole; `keeps the question text visible and scrollable when a tall footer fills a short layer` must keep passing.

## Assumptions

1. `web/src/shared/questions/QuestionPanel.tsx:63` — `className="question-panel-body"` is the existing scroll container for question text.
2. `web/src/shared/questions/ChoiceQuestionForm.tsx:48` — the current root `<form>` with `data-claims-shift-tab` owns `onSubmit` and the selection state.
3. `web/src/shared/questions/useQuestionPanelFit.ts:40` — `panel.querySelector<HTMLElement>('.question-panel-footer')` supplies the fixed part of the height calculation.
4. `web/src/theme.css:704` — `.question-panel-body { flex: 1; min-height: 0; overflow-y: auto; }` makes the body the scrolling region.
5. `node_modules/@testing-library/user-event/dist/cjs/event/behavior/keypress.js:17` — `form.querySelector('input[type="submit"], button:not([type]), button[type="submit"]')` requires the submit button to be a descendant of the form for Enter-to-submit in tests, so the action row must live inside the content-wrapper form.

## Existing functionality

1. `web/src/shared/questions/useQuestionPanelFit.ts:24` — the `measure` routine that compares content height with the layer and toggles `question-panel--overflow`.
2. `web/src/theme.css:703` — `.question-panel-content` as the flex column that holds body and footer.
3. `web/src/shared/questions/ChoiceQuestionForm.tsx:20` — the derived `answer` that trims custom text and disables Submit while absent.
4. `web/src/shared/questions/ChoiceQuestionForm.tsx:22` — the mount-only focus effect keyed by `question.id`.
5. `web/src/shared/questions/QuestionPanel.test.tsx:159` — the layout-mocked ResizeObserver test that already reads `.question-panel-body` and `.question-panel-footer`.

## Implementation steps

1. In `web/src/shared/questions/ChoiceQuestionForm.tsx`, accept an `onKeyDown` prop and make the root element the panel content form (`question-panel-content` alongside `choice-question-form`) with `data-claims-shift-tab` and the existing `onSubmit`. Render a `.question-panel-body` containing the verbatim question text and the fieldset (legend, listed radios with descriptions, custom radio, custom field), then a `.question-panel-footer` containing only the existing `.modal-actions` row. Keep the selection and custom-text state, all refs, the mount focus effect, and the keyboard handlers exactly as they are. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.tsx`, pull the Escape handler out of the JSX into a shared handler used by both wrappers. For `question.kind === 'choose'`, render `ChoiceQuestionForm` directly in place of the content wrapper, preserving `key={question.id}`. For the remaining kinds, keep the existing wrapper, body text, and ask/approve footer unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/theme.css`, stop treating `.choice-question-form` as the flex column (the content wrapper already is) and add a screen-reader-only rule for the choice legend plus a rule keeping the action row from shrinking in the footer. Confirm `.question-panel-body` and `.question-panel-footer` still provide the scroll/fixed split and the overflow overrides still apply. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `web/src/shared/questions/QuestionPanel.test.tsx`, extend the existing layout-mocked test with assertions that the body contains the listed radios and custom field and the footer contains the submit controls and no choice controls. Add a reading-based assertion that the theme stylesheet carries the visually hidden legend rule. Leave every other test untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
5. In `product/specs/agent-questions.md`, state in the question-panel paragraph that choice options scroll in the body while only the action row is fixed, and that the question is shown once. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The question text and every choice control (listed radios, descriptions, custom radio and custom field) live in the scrolling body.
2. Only the Submit and Cancel buttons are pinned in the footer, including when the option list is long.
3. The question appears once: the body renders it as text and the fieldset legend is visually hidden while still naming the radio group.
4. Focus on open, wrapping, arrow selection, trimming, and Enter submission behave exactly as before the split.
5. In the whole-panel overflow fallback, both body and controls remain reachable.

## Tests

1. The layout-mocked test in `web/src/shared/questions/QuestionPanel.test.tsx` asserts body/footer membership for a choice question (requirement 8), while the existing approve overflow assertions stay (requirement 7).
2. A theme-reading assertion confirms the visually hidden legend rule (requirement 6).
3. The unchanged focus, trimming, wrapping, Escape, and Enter tests pin requirements 3, 4, 5, and 9.

## Out of scope

- Rewriting `useQuestionPanelFit` or the pure `fitPanelPercent` search.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`, adding help pages, or touching help/ at all.
- Correcting the pull request description or editing the two other backlog entries.
- Merging, closing, or force-pushing the pull request.

## Verification

`$janissary/scripts/run.mjs check-diff` must be green after each step.

Manual check: start the app, open a docked sidebar tab, and issue a `question choose` with the question text “Pick one” and a dozen options. The option list and custom field scroll inside the panel while **Submit** and **Cancel** stay visible at the bottom; “Pick one” appears exactly once; and a screen reader announces the radio group as “Pick one” without reading a duplicate legend. A failure is any second copy of the question above the radios, options that scroll the whole panel instead of just the body, or a group with no accessible name.

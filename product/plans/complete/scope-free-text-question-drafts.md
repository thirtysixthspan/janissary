# Give each free-text question its own draft and initial focus
**Complexity: 2/10** — About 44 added lines, one existing production file, and four behavior requirements (p=4.27).

## Goal

Keep a draft attached to its free-text question so that a follow-up question starts with an empty, focused field even when it takes over the same panel.

## Requirements

1. When one free-text question replaces another, “the answer clears.”
2. After a direct replacement on the same tab, “focus starts on the new field.”
3. After a replacement, “the next submission uses the new id” on the owning tab.
4. A state refresh for the same question preserves its draft, as implied by “each free-text question [has] its own answer draft.”

## Design decisions

- Key the free-text form by question ID, matching the choice form. The form owns the draft and focuses its input when it mounts.
- Keep the outer panel, its focus handle, and its removal callback in place across question replacements. The app and docked plugin body already share this panel.

## Preserved behavior

1. A new free-text panel focuses its Answer field immediately and leaves Cancel unfocused. Covered by “focuses the text input on render for an ask question.”
2. Cancel sends a null answer for the current question and sends no typed text. Covered by “sends the cancel marker.”
3. Keyboard movement on the free-text form wraps between Submit and Cancel without leaving the row. Covered by “moves from Submit to Cancel with one Tab after tabbing out of the answer field, then wraps.”
4. The panel exposes Cancel focus through its handle so a tab switch can choose that control without focusing the field instead. Covered by “exposes focusCancel via the imperative handle, regardless of question kind.”
5. When the focused panel closes, focus returns to the same harness terminal and does not stay on the page body. Covered by “focuses the same harness terminal when its focused question panel goes away.”

## Assumptions

1. The question ID identifies the question across snapshots, as used in `web/src/shared/questions/QuestionPanel.tsx:63` by `key={question.id}`.
2. The main and docked panels share the same form lifecycle. `web/src/MountedViewLayers.tsx:155` and `web/src/plugins/PluginBody.tsx:173` both render `QuestionPanel`.

## Existing functionality

1. `web/src/shared/questions/QuestionPanel.tsx:26` defines the panel's `focusCancel` handle and its shared Cancel button reference.
2. `web/src/shared/questions/QuestionPanel.tsx:41` dispatches `answerQuestion` with the owning tab and question ID.
3. `web/src/shared/questions/QuestionPanel.tsx:89` already uses `autoFocus` for first-open focus.
4. `web/src/shared/questions/useAnswerButtons.ts:35` provides `onFieldKeyDown` for Shift+Tab from the answer field.

## Implementation steps

1. Extract the existing free-text form into `web/src/shared/questions/FreeTextQuestionForm.tsx`. Keep the input, navigation, and autofocus with the draft. Pass answer and cancellation callbacks plus the shared Cancel button reference into the child. Render it from `QuestionPanel` with the question ID as its key. Preserve panel sizing, Escape handling, and outer layout cleanup. Run `$janissary/scripts/run.mjs check-diff`.
2. Cover replacement and snapshot refresh in `web/src/shared/questions/QuestionPanel.test.tsx`. Run `$janissary/scripts/run.mjs check-diff`.
3. Record the draft and initial-focus rule in `product/specs/agent-questions.md` and update the existing focus explanation in `documentation/user-documentation/advanced-agents/agent-questions.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. When one free-text question gives way to another on the same visible tab, the existing panel displays the new question and places the cursor in its empty Answer field.

## Tests

1. In `web/src/shared/questions/QuestionPanel.test.tsx`, type into a free-text question, focus Cancel, and replace the question. Check the empty field, initial focus, stable panel removal callback, and answer dispatch on the new ID (requirements 1–3).
2. In the same suite, deliver another snapshot for the same question after typing. Check that the draft remains and that focus stays on Cancel (requirement 4).

## Out of scope

Question queue ordering, answer validation, command arguments, panel sizing, and keyboard bindings.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. On a running app, queue two `question ask` commands on the same tab. Type an answer to the first, move focus to Submit, and press Enter. The next question should show an empty, focused Answer field. A stale value or focus on the page body indicates a failure. Type a different answer and submit it to confirm that it reaches the second question.

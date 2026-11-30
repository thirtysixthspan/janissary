# Extract question fieldsets and build the batch step fields

**Complexity: 3/10** — ~180 added lines across 3 new components, 2 forms rewired, 7 test scenarios (p=4.75)

## Goal

A batch step renders the same controls a single question renders, except an `approve` step uses radios without a typed-answer row. This subplan extracts the existing option fieldsets into reusable components and builds the presentational step component that composes them. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md` for the `PendingBatchView` and `PendingBatchQuestionView` types and on `let-one-question-call-ask-several-questions-at-once-7-batch-step-logic.md` for the pure `batch-steps.ts` decisions; land it after both. The extracted fieldsets and `BatchStepFields` have no production consumer until `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`, so this commit stays green on its own.

## Requirements

19. Each step shows one question with **Back** and **Next** controls (user answer: "Back/Next, Submit last"). The step component renders the current question's text and its kind's controls; the surrounding form owns the footer controls.
23. Inside a batch an `approve` question renders as a radio group of its option labels with no typed-answer row, and its value is the chosen label (user answer: "All four … renders as a radio group of its option labels with no typed-answer row").

## Design decisions

- Extract the radio fieldset from `ChoiceQuestionForm` into a reusable choice fieldset component in `web/src/shared/questions/` that can omit the `Type your own answer` row, and the checkbox fieldset from `PickQuestionForm` into a reusable pick fieldset component that keeps the cap hint, **Select all**, and **Clear all**. Each fieldset renders its `<legend>` from a prop: the single forms pass the question text with the existing `choice-question-legend--sr-only` modifier (`web/src/theme.css:716`), and `BatchStepFields` passes the step header as a visible legend with `Question <n> of <total>` in the `pick-question-hint` style; no new theme class or colour is added, and the base `choice-question-legend` class already appears in both forms' markup. The single forms keep ownership of state, refs, focus effects, and key handlers, passing them to the fieldsets as props/callbacks; the pick hint's id stays form-owned (`web/src/shared/questions/PickQuestionForm.tsx:42` `const hintId = React.useId();`) and is passed through. With the same props and markup the single forms' tests pass unchanged.
- A new `web/src/shared/questions/BatchStepFields.tsx` is presentational: it takes the current step view (`PendingBatchQuestionView` from `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md`), that step's current input and change callbacks from the parent form, and the verdicts from the pure `web/src/shared/questions/batch-steps.ts` module from `let-one-question-call-ask-several-questions-at-once-7-batch-step-logic.md` (`isStepSubmitEnabled`, `stepAnswer`, `assembleBatchAnswer`, `seedStepFromDraft`). It renders the step's header as a visible legend with `Question <n> of <total>` in the `pick-question-hint` style, the question text, and the kind's controls. It holds no protocol calls, validation rules, or component state, and computes no rule itself per `ai/guidelines/react-code-organization.md:53` "Components render; they do not decide".
- The `approve` branch renders one radio per option label and no custom-answer field; its chosen value is the label. `ask` renders a text field named `Answer` prefilled from the step's seed; `choose` renders the extracted choice fieldset with descriptions and the typed row; `pick` renders the extracted pick fieldset with its cap hint, **Select all**, and **Clear all**. The typed row's label comes from `src/shared/question-choice.ts:5` `export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`, never a hard-coded literal.
- Keep one component per file and keep each under the 200-line limit by extracting the fieldsets rather than compacting markup, per `ai/guidelines/code-guidelines.md` and `ai/guidelines/react-code-organization.md` §5. Batch view types are imported through `@shared/protocol`; relative imports inside `web/src/` stay extensionless (`eslint.config.mjs:170` `'import-x/extensions': ['error', 'never', { css: 'always' }]`).

## Preserved behavior

1. The single choice form keeps its radio rows, descriptions, sr-only legend, typed-answer row, and key handlers after the fieldset extraction. Negative assertion: the extraction must not omit the typed row, expose the legend visibly in the single form, or move the key handlers out of the form's ownership. Test that pins it: `web/src/shared/questions/QuestionPanel.test.tsx` "names the radio group after the question and the custom field after its label".
2. The single pick form keeps its checkbox rows, cap hint, **Select all**, **Clear all**, typed row, and footer after the extraction. Negative assertion: the extraction must not drop the hint or either button, duplicate the footer, or change the cap behaviour. Test that pins it: `web/src/shared/questions/PickQuestionForm.test.tsx` "renders one checkbox per declared label plus the custom alternative".

## Assumptions

1. The single choice form currently owns its own radio fieldset and typed row: `web/src/shared/questions/ChoiceQuestionForm.tsx:61` `<fieldset className="choice-question-fieldset">`.
2. The single pick form currently owns its own checkbox fieldset and typed row: `web/src/shared/questions/PickQuestionForm.tsx:85` `<fieldset`.
3. The reserved typed-answer label is shared, not hard-coded in either form: `src/shared/question-choice.ts:5` `export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`.
4. A `pick` step delegates to the existing pure helpers rather than restating their rules: `web/src/shared/questions/pick-selection.ts:16` `initialPickSelection` and `web/src/shared/questions/pick-selection.ts:59` `pickAnswer`, as `batch-steps.ts` from `let-one-question-call-ask-several-questions-at-once-7-batch-step-logic.md` does.
5. The four question kinds are one union: `src/protocol/tab.ts:65` `export type QuestionKind = 'ask' | 'approve' | 'choose' | 'pick';`.
6. The current single pending view has no `header` field — `src/protocol/tab.ts:74` `export type PendingQuestionView = {` — so a batch step's `header` arrives on `PendingBatchQuestionView`, introduced by `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md`. Neither it nor `PendingBatchView` exists in `src/protocol/tab.ts` until that subplan lands.

## Existing functionality

1. The single choice form whose fieldset is extracted: `web/src/shared/questions/ChoiceQuestionForm.tsx:12` `export function ChoiceQuestionForm({ question, onSubmit, onCancel, onKeyDown }: Properties)`.
2. The single pick form whose fieldset is extracted: `web/src/shared/questions/PickQuestionForm.tsx:26` `export function PickQuestionForm({`.
3. The pure pick helper module reused by the extracted fieldset: `web/src/shared/questions/pick-selection.ts` exporting `PickSelectionState` (`:4`), `initialPickSelection` (`:16`), `togglePickLabel` (`:25`), `setPickCustomText` (`:32`), `setPickCustomChecked` (`:36`), `selectAllPickLabels` (`:41`), `clearAllPickLabels` (`:45`), `isPickSubmitEnabled` (`:49`), `isPickSelectAllVisible` (`:54`), and `pickAnswer` (`:59`).
4. The shared typed-answer label: `src/shared/question-choice.ts:5` `export const CUSTOM_ANSWER_LABEL`.
5. The shared question feature directory that owns these files: `web/src/shared/questions/`.
6. The pure step decisions supplied by the preceding subplan: `web/src/shared/questions/batch-steps.ts` with `isStepSubmitEnabled`, `stepAnswer`, `assembleBatchAnswer`, and `seedStepFromDraft`, per `let-one-question-call-ask-several-questions-at-once-7-batch-step-logic.md`.

## Implementation steps

1. Extract the radio fieldset from `ChoiceQuestionForm.tsx` and the checkbox fieldset from `PickQuestionForm.tsx` into two new presentational components in `web/src/shared/questions/`, named for what they render (a choice fieldset and a pick fieldset). The choice fieldset takes a flag that omits the typed-answer row and a legend mode; the single forms pass the flag and sr-only legend that keep their markup, and forward their refs, key handlers, hint id, and change callbacks as props so the fieldsets stay presentational. Rewire both single forms to render the extracted components with identical markup and behavior, leaving state and focus effects in the forms. Build command and green check: `$janissary/scripts/run.mjs check-diff`; the tests named in Preserved behavior must pass unchanged, and the tree stays green.
2. Add `web/src/shared/questions/BatchStepFields.tsx`, composing the extracted fieldsets for all four kinds, including the `approve` radio-only branch and the visible header legend with `Question <n> of <total>`. It consumes the input and change callbacks passed by the parent form and the verdicts from `batch-steps.ts` from `let-one-question-call-ask-several-questions-at-once-7-batch-step-logic.md`; it adds no rules, state, or protocol calls. Keep it under 200 lines by composition, not compaction, and import the batch view types from `@shared/protocol` with extensionless relative imports inside `web/src/`. Build command and green check: `$janissary/scripts/run.mjs check-diff`; the tree stays green because no production parent renders the component until `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`.
3. Add colocated `web/src/**/*.test.tsx` component tests next to the new files, covering the scenarios in Tests. Build command and green check: `$janissary/scripts/run.mjs check-diff`; all existing question tests stay green.

## UI design

1. Surface: a batch step's body inside the existing shared question panel, using the panel's `question-panel-content` and `question-panel-body` classes.
2. Layout: the current step's header is a visible legend; `Question <n> of <total>` sits beside it in the `pick-question-hint` style, followed by the question text and that kind's controls.
3. Controls: `ask` shows a text field named `Answer` prefilled from its seed; `choose` shows radio rows with optional descriptions and the typed-answer row; `pick` shows checkbox rows, the typed-answer row, the cap hint, **Select all**, and **Clear all**; `approve` shows one radio per option and no typed-answer row.
4. Accessibility: each step is one fieldset whose legend is the header; no live region or step-change announcement is added.

## Tests

- The existing `web/src/shared/questions/QuestionPanel.test.tsx` choice cases (e.g. "names the radio group after the question and the custom field after its label") and `web/src/shared/questions/PickQuestionForm.test.tsx` cases (e.g. "renders one checkbox per declared label plus the custom alternative") keep passing unchanged after the extraction, pinning Preserved behavior 1 and 2. There is no `ChoiceQuestionForm.test.tsx` in the repo; choice rendering is covered by `QuestionPanel.test.tsx`.
- New `web/src/shared/questions/BatchStepFields.test.tsx` (colocated `web/src/**/*.test.tsx`): an `approve` step renders one radio per option and no `Type your own answer` row (Requirement 23); each kind renders its own controls, with an `ask` text field taking its initial value from the seed the parent passes in; a step shows its header and `Question <n> of <total>` (Requirement 19).
- The extracted fieldsets are exercised through both the single-form tests and the new batch step tests, so the shared change is pinned from both consumers.

## Out of scope

1. The footer controls **Back**, **Next**, **Submit**, and **Cancel**, and their enabled states; that is `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`.
2. Draft and answer RPCs, focus, Enter, and Tab wrap.
3. Any change to how a single question is validated or answered.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. Reading-based check (this subplan wires no UI into the panel until `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`, so there is no running-app surface to exercise yet): read the two extracted fieldset components, `ChoiceQuestionForm.tsx`, `PickQuestionForm.tsx`, and `BatchStepFields.tsx`. Confirm the single forms pass the typed row and sr-only legend through unchanged, that each form still owns its state, refs, key handlers, and hint id while the fieldsets stay presentational, that the batch `approve` branch omits the typed-answer row, that the legend text is the step header with progress in `pick-question-hint` style, and that no fieldset markup is duplicated. A reader should find the tests named in Preserved behavior green and a rendered `approve` step with one radio per option and no typed-answer input. A failure looks like a hard-coded `Type your own answer` literal, a duplicated fieldset, a visible legend in a single form, or a `BatchStepFields` that computes a rule or calls a protocol.

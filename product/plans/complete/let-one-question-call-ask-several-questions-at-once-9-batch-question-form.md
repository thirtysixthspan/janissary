# Build the batch form container

**Complexity: 5/10** — ~140 added lines in one new component, 10 requirements, 13 scenarios (p=5.63)

## Goal

The batch form owns navigation and intents while the step component owns markup. This subplan adds the container that steps through questions, saves a draft only when the human leaves a step with **Next** or **Back**, sends the whole record on **Submit**, and handles Enter, focus, and Tab wrap within the step. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on `let-one-question-call-ask-several-questions-at-once-6-question-rpc-contracts.md` for the widened `answerQuestion` and the `updateQuestionDraft` intent, `let-one-question-call-ask-several-questions-at-once-5-batch-view-projection.md` for the draft carried on the batch view, `let-one-question-call-ask-several-questions-at-once-7-batch-step-logic.md` for the pure decisions, and `let-one-question-call-ask-several-questions-at-once-8-reusable-fieldsets-and-batch-step-fields.md` for the step markup. It builds the form in isolation; `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md` renders it in the panel and applies the tab-switch focus rule, so this subplan leaves the running panel unchanged.

## Requirements

18. The panel presents a batch's questions one at a time, as steps, not all at once (user answer: "each question is presented one at a time, not all at once").
18a. Enter advances only while **Next** — or **Submit** on the last step — is enabled (source plan UI design 5; user answer: "Enter advances").
18b. Tab and Shift+Tab wrap through the current step's controls and the footer, staying ahead of section navigation through `data-claims-shift-tab` (source plan UI design 6; user answer: "Wrap in step").
18c. Focus follows the step's kind on mount and on step change (source plan UI design 4; user answer: "Per-kind rule").
19. Each step shows one question with **Back** and **Next** controls (user answer: "Back/Next, Submit last").
19a. **Back** is disabled on the first step (source plan UI design 7; user answer: "Back is disabled on the first step").
20. **Next** is enabled only once the current step has a valid answer (user answer: "Next is enabled once that step has a valid answer").
21. Answers already given are kept when the human goes **Back** (user answer: "answers are kept when going Back").
22. The last step's **Submit** sends the whole batch as one answer (user answer: "the last step's Submit sends the whole batch"). It sends one `answerQuestion` intent with the id-keyed record from the step module.
30. Input on the current step that the human has not yet left with **Next** or **Back** is not kept across a tab switch or page reload (user answer: "Next/Back only … text typed in the current step but not yet advanced is lost on a tab switch").

## Design decisions

- `BatchQuestionForm.tsx` is the thin feature/container component: it takes the batch view, a `JanusClient`, and a cancel callback; it holds the current step and the answers of steps already left in its own state and never clears them on a step change. The footer controls belong to it, not to `BatchStepFields.tsx`. It reads the step module's validity decision for both **Next** and **Submit**; all decisions come from `batch-steps.ts` and all markup from `BatchStepFields.tsx`.
- **Next** and **Back** send the current step's answer in the draft only when it is valid for that step's kind; an invalid step or one with no value at all (nothing chosen for an `approve` or `choose` step) is left out, while a blank `ask` `""` and an empty `pick` list are values and are kept, per `let-one-question-call-ask-several-questions-at-once-7-batch-step-logic.md`. A draft therefore never carries a value the server would refuse. Each such press costs one state broadcast per step change.
- **Next** is labelled **Submit** on the last step. Enter presses the enabled control only; Escape is handled by the panel's existing content key handler and cancels the whole batch, so the form adds no second Escape binding.
- Focus follows the step's kind on mount and on step change: `ask` focuses its text field; `choose` and `pick` focus **Next** or **Submit** when a default or answer is selected and the first option otherwise; `approve` focuses its first radio. This form applies only the mount and step-change half; the tab-switch half (leaving focus to the form rather than forcing **Cancel**) is applied by `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`, which changes `useFocusOnTabSwitch.ts`.
- The step-level Tab wrap uses `tabbable` as a direct dependency. Before editing `package.json`, gate the version with `$janissary/scripts/run.mjs check-malicious-package tabbable@6.5.0`; add `tabbable` at `6.5.0` only if the gate is clean. Use `displayCheck: 'none'` under jsdom, matching the source plan's decision. Single-question forms keep their hand-written wrap handlers in `useAnswerButtons.ts`.
- The component stays under the 200-line `max-lines` at `eslint.config.mjs:62`; if the focus and footer logic pushes it over, extract the focus logic into a colocated `useBatchQuestionFocus` hook in `web/src/shared/questions/` rather than compacting code or stripping comments.
- Every new module goes in `web/src/shared/questions/`; batch view types are imported from `@shared/protocol`, and relative imports inside `web/src/` stay extensionless per `eslint.config.mjs:170` `'import-x/extensions': ['error', 'never', { css: 'always' }]`.

## Preserved behavior

1. Single-question forms keep their hand-written Tab/Shift+Tab wrap in `useAnswerButtons.ts` after `tabbable` is added. Negative assertion: adding the dependency must not make a single form adopt `tabbable` or change its wrap handlers. Test that pins it: `web/src/shared/questions/PickQuestionForm.test.tsx` "walks every control with Tab and wraps from Cancel to the first checkbox" (representative of the single-form wrap tests).
2. Escape still cancels through the panel's composition-aware handler, and a composing Escape does not answer. Negative assertion: the form must not add a second Escape binding, and a composing Escape must not send an answer or cancel the batch. Test that pins it: `web/src/shared/questions/QuestionPanel.test.tsx` "Escape during IME composition ($composition) on the ask textbox does not answer".

## Assumptions

1. `src/protocol/core-rpc.ts:34` declares the `answerQuestion` intent (`| { method: 'answerQuestion'; params: { tab: string; id: string; answer: string | string[] | null } }`); `let-one-question-call-ask-several-questions-at-once-6-question-rpc-contracts.md` widens its `answer` to the id-keyed record and adds `updateQuestionDraft` to the same union before this form lands.
2. `src/client-message.ts:9` acknowledges `answerQuestion: 'ack',`; that same subplan adds `updateQuestionDraft: 'ack'` to the table, so both intents this form sends receive the normal ack.
3. The pure step module lands with `let-one-question-call-ask-several-questions-at-once-7-batch-step-logic.md:20` "A new `web/src/shared/questions/batch-steps.ts` holds only pure functions", exporting `isStepSubmitEnabled`, `stepAnswer`, `assembleBatchAnswer`, and `seedStepFromDraft`; the form calls those decisions and holds no validation rule of its own.
4. The step markup lands with `let-one-question-call-ask-several-questions-at-once-8-reusable-fieldsets-and-batch-step-fields.md:17` "A new `web/src/shared/questions/BatchStepFields.tsx` is presentational": it takes the step view, its input and change callbacks, and the step module's verdicts, and owns no protocol call, state, or rule.
5. The `pick` rules are implemented once: `web/src/shared/questions/pick-selection.ts:16` `initialPickSelection`, `web/src/shared/questions/pick-selection.ts:49` `isPickSubmitEnabled`, and `web/src/shared/questions/pick-selection.ts:59` `pickAnswer`; the step module delegates to them rather than restating them.
6. Tab order for a single question already stays ahead of section navigation through `data-claims-shift-tab`: `web/src/shared/questions/FreeTextQuestionForm.tsx:17` `data-claims-shift-tab`; the batch footer claims the same attribute.
7. The panel's Escape handler skips input-method composition, so the form must not add its own Escape handling: `web/src/shared/questions/QuestionPanel.tsx:46` `const onContentKeyDown`, whose guard at `:47` is `if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;`.

## Existing functionality

1. The client RPC sender used by every question form: `web/src/shared/ws/ws.ts:27` `export class JanusClient`, used at `web/src/shared/questions/QuestionPanel.tsx:40` `client.send(`.
2. The panel's step-fitting hook, which the form's parent drives: `web/src/shared/questions/useQuestionPanelFit.ts:11` `export function useQuestionPanelFit({`.
3. The existing focus rule for `choose` and `pick` questions, which the batch kind rule mirrors: `web/src/useFocusOnTabSwitch.ts:36` `if (pending.kind !== 'choose' && pending.kind !== 'pick')`.
4. The pure pick selection helpers the step module delegates to: `web/src/shared/questions/pick-selection.ts:16` `initialPickSelection`, `:49` `isPickSubmitEnabled`, and `:59` `pickAnswer`.
5. The shared answer button wrap helper for single forms: `web/src/shared/questions/useAnswerButtons.ts:11` `export function useAnswerButtons(count: number)`.

## Implementation steps

Every step's build command is `$janissary/scripts/run.mjs check-diff`, and that same command is the check that proves the step green; each checkpoint leaves the tree green.

1. Confirm the supply-chain gate for `tabbable@6.5.0` with `$janissary/scripts/run.mjs check-malicious-package tabbable@6.5.0`, then add `tabbable` at `6.5.0` to `package.json` dependencies. Also update `package-lock.json` in the same step: `node_modules/tabbable` is currently a dev-only transitive entry, so drop its `dev` flag and add `tabbable: 6.5.0` to the root package's dependencies, keeping `npm ci` in sync with the new direct production dependency. Build command and green check: `$janissary/scripts/run.mjs check-diff`; no source file imports it at this commit.
2. Create `web/src/shared/questions/BatchQuestionForm.tsx`. In prose terms: it takes the batch view, a `JanusClient`, and a cancel callback; on mount for that batch id it calls `seedStepFromDraft` to set its step and answer state, and does not seed again on a later snapshot; **Next** and **Back** read `isStepSubmitEnabled` and `stepAnswer`, advance or retreat one step, send one `updateQuestionDraft` with the current valid answer, and preserve prior answers; **Submit** on the last step sends one `answerQuestion` with the record from `assembleBatchAnswer`; **Cancel** calls the parent's cancel callback; Enter triggers the enabled advance control; per-kind focus runs on mount and step change; Tab and Shift+Tab wrap through the current step's controls and the footer with `tabbable` and `displayCheck: 'none'`. Build command and green check: `$janissary/scripts/run.mjs check-diff`; the tree stays green because no parent renders the form until `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`.
3. Add the colocated `web/src/shared/questions/BatchQuestionForm.test.tsx` covering the scenarios in Tests. Build command and green check: `$janissary/scripts/run.mjs check-diff`; every existing question test stays green.

## UI design

1. Surface: the batch form inside the shared question panel, below the panel title and above the shared footer.
2. Layout: the step component renders the header, progress, question, and controls; the form footer holds **Back**, **Next** (labelled **Submit** on the last step), and **Cancel**, in that order.
3. States: **Back** is disabled on the first step; **Next** and **Submit** are disabled while the current step has no valid answer; a batch has no loading or busy state.
4. Keys: Enter presses **Next** or **Submit** only while enabled; Escape stays with the panel's composition-aware handler; Tab and Shift+Tab wrap within the step, then the enabled footer controls, staying ahead of section navigation through `data-claims-shift-tab`.
5. Focus: per-kind rule on mount and step change, never forced to **Cancel** for a batch.
6. Visual consistency: reuse `question-panel-content`, `question-panel-body`, `question-panel-footer`, `modal-actions`, and `modal-button` classes; add no new theme colours.

## Tests

- New `web/src/shared/questions/BatchQuestionForm.test.tsx`: a batch renders one step at a time with header and progress (Requirement 18); **Back** is disabled on step one and **Next** stays disabled until the step is valid (Requirements 19, 19a, and 20); **Back** keeps earlier answers (Requirement 21); **Next** and **Back** each send one `updateQuestionDraft` while typing sends none (Requirement 30); **Submit** sends one `answerQuestion` with the full id-keyed record (Requirement 22).
- Same file, tied to Requirements 18a, 18b, and 18c: Enter advances only while enabled, Tab and Shift+Tab wrap within the step and footer, and per-kind focus applies on mount and on step change.
- The existing tests named under Preserved behavior keep passing unchanged: `web/src/shared/questions/PickQuestionForm.test.tsx` "walks every control with Tab and wraps from Cancel to the first checkbox" and `web/src/shared/questions/QuestionPanel.test.tsx` "Escape during IME composition ($composition) on the ask textbox does not answer".

## Out of scope

1. Rendering the form inside the panel; that is `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`.
2. The final `pendingQuestion` union migration; that is `let-one-question-call-ask-several-questions-at-once-11-unify-pending-question-union.md`.
3. Adding a review step, header chips, or any extra key binding.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. Reading-based check plus a focused test run (the form is not rendered in the panel until `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`, so there is no running-app surface to exercise at this commit): read `web/src/shared/questions/BatchQuestionForm.tsx` and confirm it sends `updateQuestionDraft` only from **Next** and **Back**, sends one `answerQuestion` from **Submit**, calls the four `batch-steps.ts` exports instead of restating a rule, and contains no validation rule of its own. Run `$janissary/scripts/run.mjs check-diff` and confirm the named `BatchQuestionForm.test.tsx` cases pass. A reader should find the dependency gate recorded, `tabbable` used with `displayCheck: 'none'`, and no second Escape binding; a failure looks like a draft sent per keystroke, a record keyed by step index, an in-form validation rule, a hard-coded `Type your own answer` literal, or a second Escape handler.

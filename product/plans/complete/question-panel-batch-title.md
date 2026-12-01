# Move batch step numbering into the question panel title and drop the tab title

**Complexity: 5/10** — ~15 added lines, 5 files, 9 requirements, 10 test scenarios (p=5.48)

## Goal

The question panel's title reads `Question from <tab>` for every question kind. That line repeats information the notifications feed and tab strip already carry, and on a batch it sits above a second `Question <n> of <total>` line inside the step legend. This plan removes the tab title from single-question panels, makes a batch panel's title its own step counter `Question <n> of <total>`, and removes the duplicate counter from the step legend, so a batch step reads as title, step header, then question text.

## Requirements

1. A single question panel of kind `ask`, `approve`, `choose`, or `pick` renders no title line. Feature text: "Remove the 'Question from <agent>' header on all question types".
2. A batch panel's title line reads `Question <n> of <total>`, where `<n>` is the 1-based step currently shown and `<total>` is the number of questions in the batch. Feature text: "replace it with Question <number> of <total> on batched questions".
3. The batch title shows `Question 1 of <total>` when the batch opens with no saved draft.
4. Pressing **Next** or **Back** changes the title to the step now shown, on the same render cycle the step changes.
5. A batch remounted from a saved draft shows the title for the draft step, clamped to the batch's range, exactly as the form seeds its step.
6. A batch step's legend shows only that step's header, with no `Question <n> of <total>` text inside it.
7. A batch step's header stays visible above that step's question text.
8. The notification text `Question from <tab>` is unchanged (it is recorded by the notifications feed, not the panel).
9. The panel's question id is not rendered as visible text. Feature text: "Remove the question ID line." See Assumptions 3 for why this requirement records no visible removal.

## Design decisions

- The panel title is computed in `QuestionPanel` and passed to `ModalDialog`. Single-question panels pass no title, so `ModalDialog` renders no title element for them. Assumption 2.
- The batch step number used for the title is the step the form reports through `onStepChange`, falling back to the clamped saved draft step before any Next or Back. The fallback reuses the seeding rule rather than duplicating it. Assumption 4.
- The step counter leaves the legend entirely; the legend keeps the step header because the spec requires it. Assumptions 1 and 5.
- No visible question id is added or removed. Assumption 3.
- The tab identity is no longer shown inside the panel. The tab is still named by the notification and by the tab strip. The spec says the panel "identifies the tab" (Assumption 6), so the spec sentence is rewritten.

## Preserved behavior

1. The notification text for a question is `Question from <tab>`. Negative: the notification text must not lose the tab name or change its prefix. Test: `src/notifications/format.test.ts` (`notificationText('question', 'build')` is `Question from build`) must keep passing.
2. Escape inside a batch sends one cancel answer addressed to the batch's tab and id. Negative: Escape must not submit a partial batch or send a per-question answer. Test: `web/src/shared/questions/QuestionPanel.test.tsx` (`Escape sends one cancel answer addressed to the batch tab and id`) must keep passing.
3. A batch's saved step and answers survive a remount, with no lost draft. Negative: a remount must not reset the step to the first question when a later step was saved. Test: `web/src/shared/questions/QuestionPanel.test.tsx` (`seeds the saved step and answers when a remounted panel reads a batch snapshot`) must keep passing.
4. A batch's Next and Back save the step and report it. Negative: moving between steps must not send an answer. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx` (`reports each step it moves to through onStepChange on Next and Back, not while typing`) must keep passing.

## Assumptions

1. The batch step counter is rendered only in `web/src/shared/questions/BatchStepFields.tsx` through `<span className="pick-question-hint">Question {index + 1} of {total}</span>`, and the step being shown is `state.step` in `web/src/shared/questions/BatchQuestionForm.tsx` (`const question = batch.questions[state.step];`).
2. The panel's only tab-identifying text is the dialog title in `web/src/shared/questions/QuestionPanel.tsx`: `title={`Question from ${question.tab}`}`. `web/src/shared/ModalDialog.tsx` renders it as `<div className="modal-title">{title}</div>`, and that element is the only `.modal-title` a question panel shows.
3. No question id is rendered as visible text. `question.id` is used only as a React key (`key={question.id}` in `QuestionPanel.tsx`), in a radio `name` attribute (`name={step.id}` in `BatchStepFields.tsx`), and in the fit key (`fitKey` in `QuestionPanel.tsx`). The sample in the work item therefore has no id line to remove; the nearest visible line is the step header, which Assumption 5 keeps. Reading the work item as "remove the header line" would contradict Requirement 7, so the plan does not take that reading.
4. The step a batch seeds on mount is `Math.min(Math.max(draft?.step ?? 0, 0), Math.max(batch.questions.length - 1, 0))` in `web/src/shared/questions/batch-steps.ts` (`const step = Math.min(...)` inside `seedFormState`).
5. The step header is shown above a batch step's question text, and the spec requires it: `product/specs/agent-questions.md` says "Each step shows its header and `Question <n> of <total>` above the question text".
6. The spec sentence "The panel identifies the tab" in `product/specs/agent-questions.md` (the Question panel section) describes the dialog title that this plan removes.

## Existing functionality

1. The `reportedStep` state and `onStepChange` callback in `web/src/shared/questions/QuestionPanel.tsx` (`onStepChange={(step) => setReportedStep({ batchId: question.id, step })}`) already track the current batch step per batch id. Reuse them for the title.
2. `seedFormState` in `web/src/shared/questions/batch-steps.ts` (`export function seedFormState(batch: PendingBatchView)`) already owns the clamped draft step. Extract its step computation so the panel fallback and the form share one rule.
3. `ModalDialog` in `web/src/shared/ModalDialog.tsx` (`export function ModalDialog({ dialogRef, title, children, modal = true, className }: Properties)`) already renders the title element that the panel now sets only for batches.

## Implementation steps

Each step below leaves `$janissary/scripts/run.mjs check-diff` green on its own commit.

1. In `web/src/shared/questions/batch-steps.ts`, extract the clamped seed step into an exported pure function `seedStepIndex(batch)`, and have `seedFormState` call it so its `step` value is unchanged. Add its test in `web/src/shared/questions/batch-steps.test.ts`.
2. In `web/src/shared/ModalDialog.tsx`, make `title` optional. Render the `modal-title` element only when a title is given. Modal callers that always pass a title keep the same markup.
3. In `web/src/shared/questions/QuestionPanel.tsx`, compute the batch step as `reportedBatchStep ?? seedStepIndex(question)` for batch questions. Pass `title={`Question ${step + 1} of ${question.questions.length}`}` for batches and no title for other kinds, replacing the `Question from ${question.tab}` string. Keep `fitKey` as it is.
4. In `web/src/shared/questions/BatchStepFields.tsx`, remove the `pick-question-hint` span from the legend and remove the `index` and `total` props, which then have no use. The legend is `step.header` alone.
5. In `web/src/shared/questions/BatchQuestionForm.tsx`, stop passing `index` and `total` to `BatchStepFields`.
6. Update `product/specs/agent-questions.md`: in the Question panel section, replace "The panel identifies the tab" with the panel's title rule (no title for single questions; `Question <n> of <total>` for a batch). In the batch paragraph, change "Each step shows its header and `Question <n> of <total>` above the question text" to say the step shows its header above the question text and the panel title shows the step number.
7. Update the tests listed under Tests, then run `$janissary/scripts/run.mjs check-diff`.

No file under `help/` describes the panel title, so Step 6 of the task adds no help edit.

## User interface

1. A single question panel opens with the question text as its first visible line, with no title above it. Its controls, footer, and focus rules do not change.
2. A batch panel shows `Question <n> of <total>` as its title line, where the title is the same `.modal-title` element other panels use, styled as today.
3. The batch step legend shows only the step header, in the same position and style as today, directly above the question text.
4. Focus, Next, Back, Submit, Cancel, Escape, and the fit rules are unchanged. The fit measurement counts the title element only when one renders, so single-question panels measure without it.
5. The dialog keeps `role="dialog"` and remains non-modal. It is not given a new accessible name in this change (see Out of scope).

## Tests

Mirror the existing styles in `web/src/shared/questions/*.test.tsx` and `web/src/shared/questions/batch-steps.test.ts`.

1. `seedStepIndex` returns the draft step, clamps a too-large or negative draft step, and returns 0 with no draft. Covers Requirement 5. File: `web/src/shared/questions/batch-steps.test.ts`.
2. `ModalDialog` renders no `.modal-title` element when no title is given and renders it with the given text when one is. Covers Requirement 1. File: `web/src/shared/ModalDialog.test.tsx` (new, colocated).
3. In `web/src/shared/questions/QuestionPanel.test.tsx`, a single `ask`, `approve`, `choose`, and `pick` question renders no `Question from` text and no `.modal-title` element. Covers Requirement 1.
4. The test `renders a batch under the title built from the batch tab` becomes a test that a batch of two questions titles itself `Question 1 of 2` and does not contain `Question from release`. Covers Requirements 2, 3, 8.
5. A new test: after clicking Next in a batch, the title reads `Question 2 of 2`, and after Back it reads `Question 1 of 2`. Covers Requirement 4.
6. A new test: a batch remounted with a saved draft step of 1 shows `Question 2 of 2` in its title, and one with an out-of-range draft step shows the clamped step. Covers Requirement 5.
7. The fit tests that query `.modal-title` (`QuestionPanel.test.tsx`, the `question-fit-overflow`, `question-fit-crowded-body`, and the other fit tests that read `title`) stop reading a title element for single questions. Each one's expected numbers are recomputed from the panel's measured content without the title's offset height. Covers Requirement 1.
8. `web/src/shared/questions/BatchStepFields.test.tsx`: `shows the step header and progress in a visible legend followed by the question` becomes a test that the legend shows only the header and contains no `Question 2 of 3` text. Covers Requirements 6 and 7.
9. `web/src/shared/questions/BatchQuestionForm.test.tsx`: each `Question <n> of <total>` assertion is replaced with an assertion on the visible step's question text, since the counter no longer renders inside the form. Covers Requirement 6.
10. `web/src/plugins/PluginBody.test.tsx` (`routes free text, approval and Cancel to the %s dock owner`): the `Question from owner-…` assertion becomes an assertion that the dialog contains the question text `Which port?`. Covers Requirement 1.
11. `web/src/shared/questions/QuestionPanel.test.tsx` (`renders a batch and a single question together without changing the single answer path`): drop the `Question from release` and `Question from build` assertions; keep the `Deploy?` assertion. Covers Requirement 1.

## Out of scope

- The notification text `Question from <tab>` and the notifications feed are unchanged.
- `documentation/user-documentation/advanced-agents/agent-questions.md` (line 51) describes the removed `Question from bilal` title. User and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan, so this plan does not edit it.
- A visible or accessible name for single-question dialogs. Without the title, a single question's dialog has no accessible name. Giving it one (for example, naming it by the question text) is a follow-up.
- Rendering the question id anywhere. Assumption 3 records that none is shown today.
- Changing how a batch title behaves when the batch has a single question (it still reads `Question 1 of 1`).

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes with no lint, typecheck, or test failures.

Then check the change in the running app:

1. Start Janissary and open a tab. On its command line, type `question ask "Which port?"`. The panel must show `Which port?` as its first visible line, with no `Question from <tab>` line above it. A failure is any title line above the question text.
2. On the same tab, issue a two-question batch using the grammar in `product/specs/agent-questions.md`, for example `question batch --id release --header Release approve "Ship?" --option stable --option beta --id notes --header Notes ask "Notes?"`. The panel's title must read `Question 1 of 2`, and the legend must read `Release` alone above `Ship?`. A failure is a title of `Question from <tab>`, or `Question 1 of 2` still appearing inside the legend.
3. Choose `stable` and press **Next**. The title must change to `Question 2 of 2` and the legend to `Notes`. Press **Back**; the title must return to `Question 1 of 2`.
4. Reload the page while the batch is pending on step 2. The title must read `Question 2 of 2` again.

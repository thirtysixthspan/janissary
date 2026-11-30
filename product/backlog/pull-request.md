<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Render the batch step header and progress above the question text as the spec states.

Existing Issue: The spec added for the batch form says each step shows its header and `Question <n> of <total>` above the question text, but the step-fields component renders the question text before the legend that carries them. Severity: 3/10

Existing Risk: 3/10 - The step's position is read only after the prompt, which is mildly disorienting in a multi-step flow and contradicts the documented layout.

Proposal Risk: 1/10 - Reordering two children of the panel body changes only visual and document order; the legend text, progress count, and answer controls stay the same and the existing rendering assertions cover them.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "render the batch step header and progress above the question text". In `web/src/shared/questions/BatchStepFields.tsx`, render the legend carrying `step.header` and `Question {index + 1} of {total}` before the `.question-panel-text` element inside `.question-panel-body`, keeping it visible (no `--sr-only` class) and leaving each kind's fieldset unchanged. Update `web/src/shared/questions/BatchStepFields.test.tsx` to assert the legend precedes the question text in document order, and keep `web/src/shared/questions/BatchQuestionForm.test.tsx` rendering assertions passing. This is a DOM-order change only; no answer or draft behaviour moves.

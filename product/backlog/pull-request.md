<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Give batch choose and pick steps the same custom-answer focus handoff as the single-question forms.

Existing Issue: In a batch choose or pick step, selecting or Space-toggling `Type your own answer` leaves focus on the control instead of moving it to the typed-answer field, although the spec says that action focuses the field and the single-question forms do. Severity: 4/10

Existing Risk: 4/10 - A keyboard user picks the custom answer and is left on the radio or checkbox, so they must discover that Tab reaches the text field before they can type, and the behaviour differs from the standalone choice and pick forms.

Proposal Risk: 1/10 - Passing the existing custom-field ref and click/key-up handlers through the step fields into the already-tested fieldsets only changes where focus lands; answer assembly and draft saving stay untouched.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "hand focus to the typed-answer field when a batch step's custom answer is chosen". Extend `web/src/shared/questions/BatchStepFields.tsx` with optional props for a custom-field ref and the label click and key-up handlers that `web/src/shared/questions/ChoiceFieldset.tsx` and `web/src/shared/questions/PickFieldset.tsx` already accept, and forward them for both `choose` and `pick` steps. In `web/src/shared/questions/BatchQuestionForm.tsx`, create the ref and pass handlers that call `focus()` on it when the pointer click has `detail > 0` or the key is Space, matching `web/src/shared/questions/ChoiceQuestionForm.tsx` and `web/src/shared/questions/PickQuestionForm.tsx`. Add cases to `web/src/shared/questions/BatchQuestionForm.test.tsx` asserting that pointer-clicking and pressing Space on `Type your own answer` in a batch step leaves the typed-answer field focused. The existing draft and submit tests must keep passing; these handlers only move focus and leave answer values unchanged.


* Render the batch step header and progress above the question text as the spec states.

Existing Issue: The spec added for the batch form says each step shows its header and `Question <n> of <total>` above the question text, but the step-fields component renders the question text before the legend that carries them. Severity: 3/10

Existing Risk: 3/10 - The step's position is read only after the prompt, which is mildly disorienting in a multi-step flow and contradicts the documented layout.

Proposal Risk: 1/10 - Reordering two children of the panel body changes only visual and document order; the legend text, progress count, and answer controls stay the same and the existing rendering assertions cover them.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "render the batch step header and progress above the question text". In `web/src/shared/questions/BatchStepFields.tsx`, render the legend carrying `step.header` and `Question {index + 1} of {total}` before the `.question-panel-text` element inside `.question-panel-body`, keeping it visible (no `--sr-only` class) and leaving each kind's fieldset unchanged. Update `web/src/shared/questions/BatchStepFields.test.tsx` to assert the legend precedes the question text in document order, and keep `web/src/shared/questions/BatchQuestionForm.test.tsx` rendering assertions passing. This is a DOM-order change only; no answer or draft behaviour moves.

<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make typing a custom answer select the custom radio in batch choose steps.

Existing Issue: In a batch choose step, typing into the "Type your own answer" field updates only customText and leaves selection on its previous value, so the typed answer is ignored when the step is submitted. Severity: 7/10

Existing Risk: 6/10 - A user who types a custom answer over a preselected default silently submits the default instead, or sees Next and Submit stay disabled when no radio was selected, losing the typed text.

Proposal Risk: 2/10 - The field handler selects the custom radio as the single-question form already does, and a colocated test pins the resulting input and answer, leaving no ambiguity about which value is submitted.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "make typing a custom answer select the custom radio in batch choose steps". In the choose case of web/src/shared/questions/BatchStepFields.tsx, change the onCustomTextChange callback passed to ChoiceFieldset so it sets both selection: CUSTOM_ANSWER_LABEL (imported from @shared/shared/question-choice, as web/src/shared/questions/ChoiceQuestionForm.tsx already does) and the new customText, instead of spreading only customText. In web/src/shared/questions/BatchStepFields.test.tsx add a test that renders a choose step, fires a change on the textbox labelled by CUSTOM_ANSWER_LABEL, and asserts the callback receives a selection of CUSTOM_ANSWER_LABEL together with the typed text; extend it to assert that stepAnswer from web/src/shared/questions/batch-steps.ts returns the typed text for that input. Keep web/src/shared/questions/ChoiceFieldset.tsx presentational, and leave web/src/shared/questions/PickQuestionForm.test.tsx and web/src/shared/questions/batch-steps.test.ts passing unchanged. No later commit on the branch already makes this change.


* Share one step-input type between the batch component and the pure batch module.

Existing Issue: The commit adds BatchStepInput and a local ChooseInput to web/src/shared/questions/BatchStepFields.tsx while web/src/shared/questions/batch-steps.ts already defines the identical StepInput union, leaving two definitions of the same per-step input contract. Severity: 4/10

Existing Risk: 4/10 - The parent batch form must thread a value that satisfies both copies, so a field later added to one union drifts from the answer-assembly path and surfaces as a narrowing mismatch or a silently unhandled input shape at the component boundary.

Proposal Risk: 2/10 - A single exported domain type from the pure module becomes the one contract both the component and the answer helpers use, so a change reaches both paths together and the only remaining work is keeping the parent form on that type.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "share one step-input type between the batch component and the pure batch module". Export the existing StepInput union (and the ChooseInput member it needs) from web/src/shared/questions/batch-steps.ts, import it as a type in web/src/shared/questions/BatchStepFields.tsx, and use it for the input prop and onInputChange callback in place of the locally declared ChooseInput and BatchStepInput; if callers need the old name, re-export an alias from batch-steps.ts rather than redefining the union in the component. Keep web/src/shared/questions/BatchStepFields.tsx presentational and leave its rendered markup and callbacks unchanged, so web/src/shared/questions/BatchStepFields.test.tsx, web/src/shared/questions/batch-steps.test.ts and web/src/shared/questions/PickQuestionForm.test.tsx continue to pass untouched. Verify by reading both modules and confirming no second definition of the union remains. No later commit on the branch already makes this change.

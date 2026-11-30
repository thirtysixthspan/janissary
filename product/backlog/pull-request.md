<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deliver the plan's rule that an emptied batch step leaves no answer in the saved draft, so a cleared custom answer does not come back after a tab switch.

Existing Issue: In web/src/shared/questions/BatchQuestionForm.tsx, advance() keeps the step's earlier draft answer whenever stepAnswer returns undefined for an emptied choose step, so a cleared custom answer stays in the draft and reappears when the tab is re-entered, contrary to the plan's rule that an empty step is left out of the draft, and no form-level test checks that an emptied choose or approve step is absent from the draft. Severity: 3/10

Existing Risk: 3/10 - The human sees a value they cleared return after a tab switch and may take it for their own current input, so a wrong answer can be submitted from a field that looked correct.

Proposal Risk: 1/10 - An emptied step drops out of the saved draft, so the draft holds only values the step's current input would produce.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "drop an emptied batch step from the saved draft instead of keeping its earlier answer". In web/src/shared/questions/BatchQuestionForm.tsx, advance() should build the answers it sends and stores from state.answers without the current step's id when stepAnswer returns undefined, using Object.fromEntries over the entries whose key differs from that id so a __proto__ key stays an own property; the non-empty branch keeps its computed-key assignment. Leave web/src/shared/questions/batch-steps.ts unchanged. In web/src/shared/questions/BatchQuestionForm.test.tsx, rename the test "leaves a step with no value out of the draft" to say a blank ask is saved as an empty string, because its assertion saves a blank ask as '' and so contradicts its current name; then add a case that seeds a draft with a saved custom answer on a choose step, clears the custom field, presses Back, and expects the draft to omit that id, and a case that presses Next on an unanswered approve step and expects its id to be absent from the draft. The existing draft tests must keep passing unchanged.


* Refit the batch panel on the local step change rather than on the server's echoed draft step, so a step with different controls is measured as soon as it is shown.

Existing Issue: The batch branch's fit key in web/src/shared/questions/QuestionPanel.tsx is built from the draft step the server last echoed, so the panel keeps sizing for the previous step until the echo returns and never refits if the echo is lost, although the plan requires a refit on each step change. Severity: 2/10

Existing Risk: 2/10 - A step with more controls than the one before shows inside a panel sized for the previous step, with a scroll bar or dead space, until the next server update, and on a dropped connection it stays that way.

Proposal Risk: 1/10 - The key follows the step the form is actually showing, so the panel is measured for the content it holds whatever the server has echoed.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "refit the batch panel on the local step change rather than the echoed draft step". Have BatchQuestionForm in web/src/shared/questions/BatchQuestionForm.tsx report its current step index through an optional onStepChange prop, hold that index in web/src/shared/questions/QuestionPanel.tsx keyed by the batch id, and build fitKey from it in place of question.draft?.step. Keep the draft-seeding path in BatchQuestionForm unchanged. Add a test to web/src/shared/questions/QuestionPanel.test.tsx that presses Next on a batch without delivering a new snapshot and asserts the fit hook receives the new step key, with a vi.mock of useQuestionPanelFit if the hook is not otherwise observable. The existing draft and snapshot tests must keep passing unchanged.


* Remove the batch branch's extra question-panel-content wrapper so the batch form takes its Escape handler the way the choice and pick forms do.

Existing Issue: The batch branch of web/src/shared/questions/QuestionPanel.tsx wraps BatchQuestionForm in a second question-panel-content div only to receive the Escape handler, while ChoiceQuestionForm and PickQuestionForm accept an onKeyDown prop, so the shared content layout class applies twice to the batch's content. Severity: 2/10

Existing Risk: 2/10 - A later change to the shared content layout rule applies twice to the batch and can break its sizing or scrolling without any batch test failing, and the wrapper pattern is likely to be copied into the next form.

Proposal Risk: 1/10 - The batch form takes its Escape handler as a prop and renders one content container, the same shape as the other two forms.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "give the batch form the same onKeyDown prop as the choice and pick forms". Add an optional onKeyDown prop of type React.KeyboardEventHandler<HTMLElement> to BatchQuestionForm in web/src/shared/questions/BatchQuestionForm.tsx and call it from the root form's existing onKeyDown handler alongside the Tab-wrap logic. In web/src/shared/questions/QuestionPanel.tsx, render BatchQuestionForm directly in the batch branch with onKeyDown set to onContentKeyDown and remove the wrapper div. Keep the Escape tests in web/src/shared/questions/QuestionPanel.test.tsx, including the cancel test and the composing-Escape cases for batches, passing unchanged.

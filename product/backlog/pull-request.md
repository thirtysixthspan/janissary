<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Deliver the plan's scrolling choice-form layout so the options scroll in the body and only the submit controls stay fixed, without repeating the question.

Existing Issue: The plan puts the radio group and custom field in the scrolling body with only Submit and Cancel in the fixed footer, but the whole choice form is rendered inside the fixed footer, so those controls never scroll independently and the question text is shown twice, once in the body and again as the fieldset legend. Severity: 5/10

Existing Risk: 4/10 - A long option list forces the whole-panel overflow fallback instead of body-only scrolling, and every person answering a choice question sees the question repeated above the radios.

Proposal Risk: 2/10 - The fit measurement and overflow fallback still guard the layout, so the residual risk is a browser-only flexbox regression that jsdom cannot measure.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2257 "deliver the plan's body/footer split for the choice form without duplicating the question". In web/src/shared/questions/QuestionPanel.tsx, place the choice form's fieldset, listed radios, custom radio and custom field inside the .question-panel-body scrolling container, and keep only the Submit and Cancel action row in .question-panel-footer; keep key={question.id} on the form and its data-claims-shift-tab attribute. In web/src/shared/questions/ChoiceQuestionForm.tsx, structure the component so the fieldset and action row can be placed in those two containers while a single native form still owns Enter submission, for example by making the panel content wrapper the form for the choose kind or associating the action row with the form through its form attribute, and preserve the view-local selection and custom-text state and the mount focus rule. Because the body already renders question.question, hide the fieldset legend visually in web/src/theme.css with a screen-reader-only rule so the fieldset keeps its accessible name without showing the question twice. Re-check web/src/shared/questions/useQuestionPanelFit.ts: its fixed-height calculation reads the .question-panel-footer height, which after the split is only the action row, so the fitted size and the full-height overflow fallback still trigger for tall content; keep the layout-mocked fallback test in web/src/shared/questions/QuestionPanel.test.tsx and add assertions there that the body contains the radios and custom field while the footer contains only the submit controls. The existing focus, trimming, wrapping and Enter-submission tests must keep passing unchanged.


* Correct the verification step's anchor that cites the parser instead of the parser test for the description-attachment claim.

Existing Issue: A how-to-verify step quotes the test that attaches a description to the preceding option but cites the parser source file, where no such test exists, so following that anchor lands on unrelated parser code. Severity: 2/10

Existing Risk: 3/10 - A reader checking the defaulted-choice example follows an anchor that does not prove the claim, which weakens confidence in an otherwise exact set of anchors.

Proposal Risk: 1/10 - Only the citation string changes; the behavior, the named test, and the correct anchor in the Behavior examples stay as they are.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2257 "correct the How to verify anchor for the description-attachment test". In the pull request body, How to verify, step 1, change the anchor that cites src/question-command.ts for the quoted "attaches a description to the option immediately before it" test to the parser test file where that test actually lives. Leave the quoted test name, the behavior claim, the other anchor in that step, and every other section untouched. Verify by opening the corrected reference and confirming the named test is present there.


* Pin the new choice help row in the command-table test's fixed-form list.

Existing Issue: The command-table test still lists only question ask and question approve in its fixed subcommand forms, so the new question choose row is not checked for having its own help-table row while the parent row omits it. Severity: 2/10

Existing Risk: 3/10 - A later change could drop the question choose help row without this test noticing, leaving the published command inventory and the help page out of step.

Proposal Risk: 1/10 - Adding one entry to an existing fixture cannot change runtime behavior and only widens what the test checks.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2257 "pin the question choose help row in the command-table test". In src/commands.test.ts, add question choose to the question entry of the fixed-subcommand-forms map used by the commands-table test, leaving every other parent's list unchanged. Confirm the assertion still passes against the help table in help/commands.md and that the parent question row still does not enumerate the new form. No other test or source file needs to change.

<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the agent-questions spec so its tab-switch focus rule and panel description cover the newly dispatched pick question.

Existing Issue: The spec names only `choose` as the exception to the tab-switch Cancel-focus rule and lists no checkbox panel, while this dispatch renders the pick checkbox form for `pick` and exempts it from that rule. Severity: 4/10

Existing Risk: 4/10 - A reader implementing tab-switch focus from the spec would force focus onto Cancel for a pending pick question, overriding the form's own focus rule and leaving the keyboard on the wrong control.

Proposal Risk: 1/10 - The edit touches only spec prose; no source or test changes, so runtime behavior cannot regress.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2273 "update the agent-questions spec for pick questions and the tab-switch focus exception". In product/specs/agent-questions.md, change the "Keyboard focus and navigation" sentence that calls `choose` the exception to the tab-switch Cancel-focus rule so it names `pick` as the second exception and states the pick form's own rule: focus starts on Submit when at least one label is checked and on the first checkbox otherwise. In the "Question panel" section, add the pick checkbox form to the list of panel shapes beside the text field, approval buttons, and choice radios. Cross-check each edited sentence against web/src/shared/questions/QuestionPanel.tsx, web/src/shared/questions/PickQuestionForm.tsx, and web/src/useFocusOnTabSwitch.ts so the spec matches the dispatch and focus code. Make no source changes; keep the existing tests in web/src/shared/questions/QuestionPanel.test.tsx and web/src/useFocusOnTabSwitch.test.ts passing unchanged.

<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle a batch question text spelled like a value flag so the segment after it still splits, as the single question form accepts it.

Existing Issue: The batch splitter in src/question-batch-command.ts arms its value-flag escape on any token that spells --option, --description, --default, or --max, including a question text, so a segment whose question is quoted as --option swallows the following --id marker and the whole batch is refused, although the same question is accepted by question ask. Severity: 2/10

Existing Risk: 2/10 - An agent asking a legitimate question whose text is a flag-shaped word gets an opaque usage refusal for the batch form and cannot ask that question in a batch without rewording it, with no data lost.

Proposal Risk: 1/10 - Only a token in a position where a per-kind value flag can occur arms the escape, so question text no longer changes segmentation and the batch grammar matches the single-question grammar.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "let a batch question text spelled like a value flag still split into the following segment". In src/question-batch-command.ts, parseQuestionBatchCommand should arm its isFlagValue state only for a value-taking flag at or after the sixth token of its segment, that is after the id, --header, header, kind, and question tokens, so a question text never arms the escape; every other --id keeps its current boundary behaviour. Leave parseSegment, validateBatchShape, and the shared QUESTION_VALUE_FLAGS set in src/shared/question-single.ts unchanged. Add to src/question-batch-command.test.ts two cases: a batch whose first segment is ask "--option" followed by a second ask segment parses as two questions, and the same with ask "--max" as the first question. Every existing case in that file, including the it.each malformed list and the escape cases for --option --id, --description --id, and --default --id, must keep passing unchanged, and src/question-command.test.ts must stay untouched.


* Correct the pull request description's claim that the caret stays in a batch choose step's typed-answer field after Next, which the form does not do.

Existing Issue: The description's choose example says that after typing hotfix into Type your own answer and pressing Next the caret sits in that step's typed-answer field, but Next saves the draft and moves to the following step, whose focus rule takes focus away from the field. Severity: 3/10

Existing Risk: 3/10 - A reader trusting the example expects focus and the save point to stay on the step just left, which misleads anyone checking the interaction by hand, though it causes no data loss.

Proposal Risk: 1/10 - The example then describes the form's real behaviour, that Next saves the draft and moves focus to the next step's first control, and the claim can be checked against an existing test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "correct the description's focus claim after Next in the batch choose example". Rewrite the Behavior examples block of the pull request description that ends with the saved draft carries hotfix line, so pressing Next saves the draft and moves focus to the next step's first control, citing the focus effect in web/src/shared/questions/BatchQuestionForm.tsx and the test "follows the next step kind on Next and Back but not while typing" in web/src/shared/questions/BatchQuestionForm.test.tsx. The form's behaviour does not change; only the description's claim does.


* Correct the MCP server spec's statement that kind and question are the four-value enum and a string outside a batch, which the schema no longer enforces.

Existing Issue: The schema paragraph in product/specs/mcp-server.md says kind and question are optional only when questions is supplied and are otherwise the four-value enum and a string, but src/mcp/tools.ts makes both optional for every call, so a single call missing kind reaches the shared validator rather than an MCP-layer input error. Severity: 2/10

Existing Risk: 2/10 - A maintainer relying on the spec would expect an input-validation error for a missing kind and could misdiagnose the shared validator's refusal text as a schema failure, a support cost with no data risk.

Proposal Risk: 1/10 - The spec would describe the two layers as built, so a reader can predict which layer refuses each malformed call.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "state in the MCP spec that kind and question are optional in the schema for every call". In product/specs/mcp-server.md, rewrite the schema-validation sentence so the MCP layer leaves kind and question optional for every call and still refuses wrong types and out-of-enum kind values, while a single call missing kind or question is refused by the shared validator with kind must be "ask", "approve", "choose", or "pick". or question must not be empty. and opens no panel. No production code or tool-description text changes; src/mcp/tools.test.ts already pins the advertised schema.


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

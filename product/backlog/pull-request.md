<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deliver the plan's exact refusal for malformed batch calls, which the MCP question tool's input schema currently pre-empts with the SDK's own input validation error.

Existing Issue: A batch-shaped MCP call whose top-level fields fail the advertised zod schema, such as kind set to batch or questions given as a string, is rejected by the SDK before the handler runs, so the agent receives the SDK's input validation error instead of the exact Invalid question batch. text that Requirement 14 of the plan requires. Severity: 5/10

Existing Risk: 4/10 - An agent that receives an SDK schema error instead of the batch refusal may misread the failure as a transport problem and retry the same malformed call, so the refusal contract the plan pins for MCP is not what agents see.

Proposal Risk: 2/10 - Once malformed batch calls reach the validator, the refusal text is exact, but loosening the advertised top-level types changes the schema contract that the tools tests pin, so that contract must be re-pinned in the same change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "return the exact batch refusal for malformed batch-shaped MCP calls instead of the SDK input error". Decide the boundary between the zod schema in src/mcp/tools.ts and validateQuestionArgs in src/mcp/question-tool.ts so that a batch-shaped call with a wrong kind, a non-string question, or a non-array questions value reaches validateQuestionArgs and receives the exact Invalid question batch. text, while the advertised questions array type that src/mcp/tools.test.ts pins stays concrete. Update the handler-level assertions in src/mcp/handler.test.ts that pin zod rejection of a non-string kind or question so they pin the new exact texts, and keep every single-call refusal text that src/mcp/question-tool.test.ts pins unchanged except where the plan already changes a missing kind or question. Add a test that drives the real McpServer schema path in src/mcp/handler.ts with a batch-shaped mistake and asserts the exact Invalid question batch. text, since the existing handler tests bypass the schema by calling the callback directly.


* Correct the completed plan's claim that the batch Tab wrap uses the tabbable dependency, which the shipped form does not use.

Existing Issue: The plan filed under product/plans/complete/ says the batch form's step-level Tab wrap uses a new tabbable@6.5.0 direct dependency, while the shipped BatchQuestionForm hand-writes the wrap through form-tab-stops and package.json adds no such dependency. Severity: 3/10

Existing Risk: 3/10 - A future reader who trusts the completed plan may add tabbable back as a direct dependency, duplicating the focus logic the code already owns in form-tab-stops.

Proposal Risk: 1/10 - With the plan record matching the code, the hand-written wrap is the recorded design, and no dependency is expected in package.json.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "bring the completed plan's Tab-wrap decision into line with the shipped form-tab-stops implementation". Rewrite the plan product/plans/complete/let-one-question-call-ask-several-questions-at-once.md so that its Design decision about the batch form's step-level Tab wrap and its implementation step that adds tabbable state the hand-written wrap in web/src/shared/questions/BatchQuestionForm.tsx and the form-tab-stops module in web/src/shared/questions/form-tab-stops.ts, and say that no new dependency was added. Do not add tabbable to package.json, and leave the existing Tab-wrap tests in web/src/shared/questions/BatchQuestionForm.test.tsx and the form-tab-stops tests in web/src/shared/questions/form-tab-stops.test.ts unchanged, since they cover the behavior.


* Deliver the plan's promise of public aliases on the question command module, so existing importers and the two command test files keep their import paths.

Existing Issue: src/question-command.ts exports none of QUESTION_USAGE, dispatchQuestionTokens, or ParsedSingleQuestion, so src/question-command.test.ts and web/src/shared/transcript/markdown.test.ts were rewritten to import from src/shared/question-single.ts, against the plan's Out of scope item 9 and its design decision that the command entry keeps those symbols as named aliases. Severity: 3/10

Existing Risk: 3/10 - Any caller that still imports those symbols from the command module fails to compile, and every later change to the command module must re-check import paths the plan promised to leave alone.

Proposal Risk: 1/10 - With the named aliases restored, every existing import path works while the neutral module still owns the definitions, so the one-direction import guarantee holds and the old path cannot break.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "restore the question command module's public aliases for the usage text, token dispatcher, and parsed single-question type". In src/question-command.ts, re-export QUESTION_USAGE, dispatchQuestionTokens, and ParsedSingleQuestion from src/shared/question-single.ts as named aliases while the command module continues to import them from that neutral module, so the import direction stays one way. Restore the import path of the command module in src/question-command.test.ts and web/src/shared/transcript/markdown.test.ts, keeping the new batch test cases in src/question-command.test.ts, and confirm that src/shared/question-single.test.ts still asserts that the usage equals the one exported from the command module, as the plan's test list requires. Correct the pull request description's paragraph on structural choices to match the restored aliases.


* Reduce the batch command parser's cognitive complexity by extracting its token splitting, which currently puts parseQuestionBatchCommand over the lint warning limit.

Existing Issue: parseQuestionBatchCommand in src/question-batch-command.ts combines the header guard, the token loop with its flag-value state, the segment loop, and the final ternary in one function, which a manual count places near 19 against the sonarjs cognitive-complexity warning limit of about 15. Severity: 2/10

Existing Risk: 3/10 - Further batch syntax changes will land in this one function, and the complexity warning will either be ignored or be suppressed in a way that hides the next real defect in the parser.

Proposal Risk: 1/10 - With the splitting loop in its own function, parseQuestionBatchCommand is a short composition of splitting, segment parsing, and shape validation, so later syntax changes touch one small function.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "extract the batch token splitting in question-batch-command into its own function to bring the parser under the complexity limit". Move the token loop that builds the segments in src/question-batch-command.ts, including its isFlagValue state and its calls to armsValueEscape, into a helper in the same file that returns the segments or an undefined result for a leading flag, and keep parseSegment, validateBatchShape, and the QUESTION_USAGE returns unchanged in behavior. Keep the helper in that file unless the file grows past 200 non-blank non-comment lines, in which case extract it into its own module. The existing batch command tests in src/question-batch-command.test.ts cover the ids, headers, ask defaults, and escaped option, description, default, and max values on every branch, so they must pass without edits.


* Correct the pull request description's line-number anchors into the batch form and panel, which no longer point at the code they cite.

Existing Issue: The pull request description's line-number anchors into web/src/shared/questions/BatchQuestionForm.tsx and web/src/shared/questions/QuestionPanel.tsx point at unrelated markup, so the Submit and Cancel controls, the custom-answer focus handoff, and the panel title cannot be located from the anchors the description gives. Severity: 3/10

Existing Risk: 3/10 - A reviewer who verifies the description by opening the cited lines lands on unrelated markup and either gives up or approves a behavior claim without evidence.

Proposal Risk: 1/10 - Each claim would name a symbol or test title a reader can search for, so the anchors survive later edits, while the line numbers in the completed fix plans remain historical records.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "rewrite the description's line-number anchors into the batch form and panel as symbol anchors". Edit only the pull request description through the work task's own rules, replacing each stale line-number reference in the Behavior examples and How to verify sections with the named symbol or test title: the custom-answer focus handoff in the batch form's step controls, the Submit and Cancel buttons in the batch footer, and the panel title in the question panel. Confirm each replacement symbol exists at HEAD with a plain git grep before writing it, and leave the test titles and the example transcripts unchanged. Do not touch the historical anchors in the completed fix plans.


* Document the batch question panel in the key help and the question help, which still describe only the single question panels.

Existing Issue: The Escape and Shift+Tab rows in help/keys.md name only the free-text, approval, and choice panels, and the opening summary in help/question.md omits the batch panel, so a user reading either page would not learn that Escape cancels a whole batch or that Shift+Tab and Tab move through a batch step's controls. Severity: 3/10

Existing Risk: 3/10 - A user who expects Escape to dismiss only the current step, or who does not know Tab moves through a batch step, cancels a multi-question answer they meant to finish.

Proposal Risk: 1/10 - With the key and question help naming the batch panel beside the existing panels, the behavior is documented where users look for it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "document the batch question panel in the key and question help pages". In help/keys.md, extend the Escape row so it names batch panels alongside free-text, approval, and choice panels and states that Escape cancels the whole batch, and extend the Shift+Tab row so its panel clause also covers a batch step's controls, Back, Next or Submit, and Cancel. In help/question.md, add batch to the opening summary sentence. Keep the rows' other wording unchanged, and leave product/specs and documentation/ alone for this change.

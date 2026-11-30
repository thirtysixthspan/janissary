<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the batch call that gives top-level option fields, which the MCP question tool currently drops without any refusal.

Existing Issue: A batch call that carries top-level options, defaultOption, defaultOptions, or max passes validation and registers the batch without those fields, so the human sees a free-text panel the agent did not ask for. Severity: 3/10

Existing Risk: 4/10 - An agent that sends a choice-style batch with top-level options gets free-text answers and proceeds on them, a silent mismatch between what was asked and what the human was shown.

Proposal Risk: 2/10 - Stray top-level fields would be refused with the exact invalid-batch text, so the mismatch becomes visible, though whether unknown top-level keys should be refused or tolerated remains a design choice for the plan.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "refuse a batch that gives top-level option fields rather than dropping them". In the batch branch of the MCP question tool validator in src/mcp/question-tool.ts, extend the refusal that already rejects a top-level kind or question so that it also rejects top-level options, defaultOption, defaultOptions, and max whenever questions is present, returning the existing invalidBatch refusal text. Add cases to the existing refusal table in src/mcp/question-tool.test.ts, using the mixed top-level call case as the pattern. The schema in src/mcp/tools.ts keeps accepting those keys, because the refusal belongs in the validator. Update the batch refusal sentence in product/specs/mcp-server.md to list the new case. The existing batch acceptance tests in src/mcp/question-tool.test.ts and src/mcp/handler-schema.test.ts must keep passing unchanged.


* Correct the pull request description's parser anchor so it names the typed-command entry point rather than the token splitter.

Existing Issue: The description's What section cites src/question-batch-command.ts:33 as the module that parses a typed command, but that line is the splitBatchSegments helper, and the exported entry point parseQuestionBatchCommand is declared further down the same file. Severity: 2/10

Existing Risk: 3/10 - A reviewer who follows the anchor lands on a token-splitting helper and may doubt that batch validation happens where the description says it does.

Proposal Risk: 1/10 - The anchor names the entry point by symbol and path, so the remaining risk is only a future line shift, and no other sentence of the description changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "re-point the description's parser anchor to parseQuestionBatchCommand". Edit only the sentence in the description's What section that cites src/question-batch-command.ts, so it names parseQuestionBatchCommand by path and symbol, and leave every other sentence and citation as written. Verify the change by reading src/question-batch-command.ts to confirm that parseQuestionBatchCommand is the exported entry point and that splitBatchSegments is its helper. Do not change any code or test.


* Correct the pull request description's test-name citation for the advertised questions schema so it names a test that exists.

Existing Issue: The What section cites a test titled "advertises a concrete type and description for questions" in src/mcp/tools.test.ts, but no test has that title, and the nearest test, titled "advertises an array branch and description for questions", is the one that pins the schema. Severity: 3/10

Existing Risk: 3/10 - A reviewer who searches for the cited test finds nothing and cannot confirm the advertised schema contract that the description relies on.

Proposal Risk: 1/10 - Once the citation names the real test, the contract can be checked directly, and the test's own assertions do not change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "correct the description's test-name citation for the advertised questions schema". In the description's What section, replace the cited title with the actual title of the test in src/mcp/tools.test.ts that asserts the questions array branch and its description, leaving the rest of that sentence and every other citation unchanged. Verify the title by reading the test file. Do not edit the test or the schema.


* Correct the description's How to verify citation for the pick-value array shape so it names a test that pins that shape.

Existing Issue: The Happy paths step 3 Expect line says a pick value comes back as a JSON array and cites the batch executor test "registers a batch on the resolved tab and returns compact JSON object text", whose batch holds only a choose item and an ask item, so the cited test does not show the pick shape. Severity: 3/10

Existing Risk: 3/10 - A reviewer who runs the cited check sees only choose and ask values and cannot confirm the array shape the description promises for pick answers.

Proposal Risk: 1/10 - The array shape is pinned by a formatting test in src/shared/question-choice.test.ts, so citing that test closes the gap and no behavior changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "re-point the How to verify pick-array citation to the test that pins the array shape". In the description's How to verify Happy paths step 3, keep the expectation and replace the executor-test citation with the question-choice formatting test in src/shared/question-choice.test.ts that asserts pick arrays stay intact in a compact JSON record, verifying that test's title by reading the file. Keep the executor test only for the choose and ask values it actually covers. Do not change any code or test.


* Deliver the plan's advertised-schema promise by pinning the batch-use description sentence, which the MCP schema test currently checks only for being non-empty.

Existing Issue: The advertised questions description is asserted only to be truthy in src/mcp/tools.test.ts, and the batch-use sentence that Requirement 44 of the plan names is pinned by no test, so the tool description could be reduced to any text and the suite would still pass. Severity: 3/10

Existing Risk: 3/10 - An edit that drops or garbles the batch-use sentence would reach agents unnoticed, and agents would stop using the array form or send it wrongly.

Proposal Risk: 1/10 - A test that pins the sentence turns such an edit into a failing test, and the wording itself stays exactly as written.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "pin the batch-use sentence of the question tool description in the advertised schema test". In src/mcp/tools.test.ts, replace the truthy-only check on the questions description with an assertion that the advertised tool description contains the Requirement 44 batch-use sentence as it is written in src/mcp/tools.ts. Leave the array-type assertion and every other advertised-schema assertion unchanged. Do not change the tool description text.

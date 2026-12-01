<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deliver the plan's advertised-schema promise by pinning the batch-use description sentence, which the MCP schema test currently checks only for being non-empty.

Existing Issue: The advertised questions description is asserted only to be truthy in src/mcp/tools.test.ts, and the batch-use sentence that Requirement 44 of the plan names is pinned by no test, so the tool description could be reduced to any text and the suite would still pass. Severity: 3/10

Existing Risk: 3/10 - An edit that drops or garbles the batch-use sentence would reach agents unnoticed, and agents would stop using the array form or send it wrongly.

Proposal Risk: 1/10 - A test that pins the sentence turns such an edit into a failing test, and the wording itself stays exactly as written.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "pin the batch-use sentence of the question tool description in the advertised schema test". In src/mcp/tools.test.ts, replace the truthy-only check on the questions description with an assertion that the advertised tool description contains the Requirement 44 batch-use sentence as it is written in src/mcp/tools.ts. Leave the array-type assertion and every other advertised-schema assertion unchanged. Do not change the tool description text.

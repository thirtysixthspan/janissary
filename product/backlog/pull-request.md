<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Reword the two MCP flag test titles that still say the flag turns green when the harness calls or uses the server, so they match the question-only rule the commit wrote into the spec and code comments.

Existing Issue: The commit moved the MCP flag trigger wording in the MCP server spec and in the two code comments to "first asks a question", but the MCP flag tests in the view test file still title themselves "once the harness first calls the MCP server" and "even once its harness uses the server", which a memory call does not do, so the executable description of the trigger contradicts the documented one. Severity: 2/10

Existing Risk: 2/10 - A maintainer reading the test titles as the contract concludes a memory call lights the MCP flag, and a later change that makes it do so looks like it matches the tests' stated intent.

Proposal Risk: 1/10 - Only test titles change and the assertions stay as they are, so the remaining exposure is a missed title that keeps the old phrasing.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "reword the MCP flag test titles to the question-only trigger". In the `MCP flag` describe block of `src/tab/view.test.ts`, change the title of the test that reports `mcpInUse` in place of `mcp` so it says once the harness first asks a question rather than first calls the MCP server, and change the title of the test that reports neither flag for a tab not launched with MCP config so it says even once its harness has asked a question rather than uses the server. Titles only: leave every assertion and the `mcpUsed` setup untouched, since `src/mcp/executor.ts` sets `mcpUsed` only in the question handler and `src/mcp/executor.test.ts` already pins that a memory call leaves it unset. Run `src/tab/view.test.ts` to confirm it still passes unchanged, and search `src/` and `web/src/` once more for any other test title or comment that ties the green MCP flag to the harness calling or using the server instead of asking a question.

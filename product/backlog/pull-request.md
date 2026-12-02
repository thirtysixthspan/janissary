<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Align the remaining statements of when the MCP server flag turns green with the question-only rule the flag display commit wrote into the tabs spec.

Existing Issue: The commit rewrote the tabs spec to say the MCP flag turns green once the harness first asks a question, but the MCP server spec's launch paragraph and the code comments on the flag's trigger still say it turns green once the harness first calls the server, which now reads as including a memory call that never lights it. Severity: 3/10

Existing Risk: 3/10 - A reader of the MCP server spec or of the flag's code comments concludes that a memory call lights the MCP flag, and a later change that makes it do so passes review as matching the documented intent.

Proposal Risk: 1/10 - The wording only moves to match behavior that the executor and its tests already pin, so the remaining exposure is a missed occurrence that keeps the old phrasing.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "align the remaining MCP flag trigger wording with the question-only rule". The MCP server spec `product/specs/mcp-server.md` says in its launch paragraph that the server flag is plain until the harness first calls the server, while the same file already states that only a question call turns the flag green; reword that sentence to say the flag turns green once the harness first asks a question, and keep the tooltip text "MCP server in use" unchanged. Make the same correction in the comment above `mcpFlag` in `src/tab/view.ts` and in the comment on `mcpUsed` in the harness view type in `src/tab/types.ts`, which both say the harness first calls the MCP server; `src/mcp/executor.ts` sets `mcpUsed` only in the question handler, so that is the behavior to describe. Comment and spec wording changes only, with no behavior change: the existing `src/mcp/executor.test.ts` assertions on `mcpUsed` and the `mcpInUse` cases in `src/tab/view.test.ts` already cover the behavior and must keep passing untouched. Search `product/specs/` and `help/` once more for any other sentence that ties the green MCP flag to the harness calling the server rather than asking a question before finishing.

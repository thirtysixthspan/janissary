<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Bring the harness tool section of the MCP server spec in line with the tool's actual acknowledgements and schema text, so the spec the plan promised to update describes what the tool returns.

Existing Issue: The MCP server spec says a `progress` acknowledgement carries nothing beyond the run ID while the tool echoes `message`, says the `tools/list` entry describes each action in one line while `cancel` has no line, and says every other action reads `runId` while `list` reads none. Severity: 3/10

Existing Risk: 3/10 - A harness author or a later change working from the spec expects a bare run ID from `progress` and per-action descriptions that do not exist, which causes confusion or a regression to match the wrong text but no runtime harm today.

Proposal Risk: 1/10 - A text-only spec correction checked against an existing assertion, so the only risk is a wording slip a reader would notice against the cited test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "align the mcp-server spec's harness tool section with the tool's acknowledgement and schema text". In `product/specs/mcp-server.md`, section on the `harness` tool, rewrite the acknowledgement sentence so `send` and `progress` both echo `message`, `answer` echoes `questionId` and `answer`, and every acknowledgement names `runId`, matching `projectHarnessAcknowledgement` and its callers in `src/harness/delegation/run-action.ts`. Replace "describes each action in one line" with what `HARNESS_DESCRIPTION` in `src/harness/delegation/tool.ts` actually holds (the action enum, a launch line, a list and runId line, a combined read, send, answer, and complete line, the waitMs line, and two worked calls), and exclude `list` from the actions that read `runId`. Confirm against the `lets the child report progress and complete its own run` test in `src/mcp/handler.test.ts`, which asserts `{ runId, message }` for `progress`. No code or test changes.


* Qualify the question-routing and memory-minting sentences this pull request left stale in the MCP server and remote server specs, so they no longer state as absolute rules what caller-routed questions and supplied memory IDs now contradict.

Existing Issue: Untouched spec paragraphs still say a question is never answered on the remote host, that every question travels back to the local Janissary to be put to the human, and that the far host mints the store's identity at launch, while this pull request answers `audience: "caller"` questions on the run's host and passes a caller-supplied `memoryId` to the far-side child. Severity: 3/10

Existing Risk: 3/10 - The remote server spec now contradicts its own delegated-runs section, so a later change made from the stale paragraph could reintroduce relaying of caller-routed questions or minting over a supplied store id.

Proposal Risk: 1/10 - A text-only qualification with links to the sections that already describe the new behavior, so the only risk is a missed sentence, which a grep for the quoted phrases would reveal.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "qualify stale question-routing and memory-minting sentences in the mcp-server and remote-server specs". In `product/specs/remote-server.md`, section on MCP on the far side, qualify "Each question call is passed back to the local Janissary" and "A question is never answered on the remote host" so they apply to a question without `audience`, and say an `audience: "caller"` question is answered on the run's host with a link to the delegated-runs-on-the-far-side section; in the remote memory SQL section, change "That host mints the store's identity at launch" to say it uses the caller-supplied id for a delegated child and otherwise mints one. In `product/specs/mcp-server.md`, add the optional `audience` field to the `question` tool section with a link to `product/specs/agent-questions.md`, and qualify "The `question` call travels back to the local Janissary" in the far-side endpoint paragraph the same way. The behavior is already pinned by `src/remote/serve-mcp.test.ts` and `src/mcp/executor.test.ts`; confirm against `askCaller` in `src/remote/serve-delegation.ts` and the `memoryId` handoff in `src/remote/serve-delegation-launch.ts`. No code or test changes.

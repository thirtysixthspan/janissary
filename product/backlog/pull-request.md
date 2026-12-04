<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the agent-memory spec's stale unknown-action refusal, which still names five actions and omits export.

Existing Issue: The request-checks paragraph and the tool-errors list in product/specs/agent-memory.md still quote the unknown-action refusal as `action must be "record", "search", "get", "update", or "remove".` while src/memory/validate.ts now returns `action must be "record", "search", "get", "update", "remove", or "export".`, so the spec documents a refusal that no longer exists. Severity: 4/10

Existing Risk: 3/10 - A reader treating the spec as the contract for memory checks expects the wrong refusal and a five-action set, so the validator's real behavior and its documented guarantee diverge until someone hits the error directly.

Proposal Risk: 1/10 - The work is a prose-only edit to two statements in one spec file; no source, test, schema, or dispatch behavior changes, and the only hazard is mistyping the quoted string.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2311 "update the agent-memory spec's unknown-action refusal to the six-action text". In product/specs/agent-memory.md, replace both occurrences of `action must be "record", "search", "get", "update", or "remove".` — the one in the Request checks subsection and the one in the Tool errors list — with `action must be "record", "search", "get", "update", "remove", or "export".`, matching the ACTION_ERROR literal in src/memory/validate.ts byte for byte and leaving the surrounding sentences otherwise unchanged. In the Tool overview and the Tool subsection that say the tool exposes five actions, check the wording against the six actions that validateMemoryArgs accepts and runMemoryAction dispatches, and adjust the count and list there if export is already callable over MCP; leave the Command section's five command forms alone because export is not a command form on this branch. Do not change src/memory/validate.ts, src/memory/validate.test.ts, src/mcp/handler-schema.test.ts, src/memory/tool.ts, or any MCP schema enum. Verify by reading the edited spec next to ACTION_ERROR and confirming the quoted refusal is identical, and by confirming the two already-corrected tests still assert that same string; the spec edit needs no new test, and no source behavior moves.

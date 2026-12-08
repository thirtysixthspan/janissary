<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close a plan-fidelity gap: the harness spec promises `invalid_request` for every malformed call, while calls the advertised schema rejects carry none of the stable codes.

Existing Issue: product/specs/harness.md § Delegated run refusals states "A malformed call is an `invalid_request`", but the advertised `harnessInputSchema` rejects an unknown action (and a non-numeric `waitMs`) before `validateHarnessArgs` runs, answering `Input validation error: Invalid arguments for tool harness: …` with none of the four stable codes, as src/mcp/manager-http.test.ts pins. Severity: 2/10

Existing Risk: 2/10 - A client or test that keys on the documented refusal envelope for every malformed call mishandles the schema-level error, though the call is still refused and nothing runs.

Proposal Risk: 1/10 - The spec matches the code after the edit, but callers still meet two error shapes, the framework's and the tool's, now documented.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "scope the harness refusal spec's malformed-call claim to the tool's own validation". In product/specs/harness.md § Delegated run refusals and product/specs/mcp-server.md § The `harness` tool, qualify the sentence that a malformed call is an `invalid_request`: a call the harness tool's own argument validation (`validateHarnessArgs` in src/harness/delegation/tool.ts) rejects is an `invalid_request` carrying the fixed message, while a call the advertised `harnessInputSchema` in src/mcp/tools.ts rejects before the tool runs keeps the MCP framework's `Input validation error: Invalid arguments for tool harness: …` text and carries none of the four codes. Leave the schema, executor, and tests unchanged: schema-first rejection is shared by every MCP tool and src/mcp/manager-http.test.ts already pins it. Verify by reading both edited sections beside that test and the refusal paths in src/harness/delegation/tool.ts.

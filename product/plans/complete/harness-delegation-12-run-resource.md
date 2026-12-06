# Harness delegation 12: serve `harness://runs/{runId}` on the existing MCP listener

**Complexity: 3/10** — ~50 added lines, 4 requirements, 5 scenarios (p=4.71).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-11-run-ownership.md`.

## Goal

A terminal result carries a `harness://runs/<runId>` link. The original caller can read that link through MCP and get the same snapshot `result` returns, for as long as its session lives, including after the child tab has closed. This subplan registers the resource template on the existing listener and routes its read through the same ownership and projection as the result action.

## Requirements

1. A terminal result includes a `harness://runs/<runId>` MCP resource link. (Source requirement 39; the link is projected in subplan `harness-delegation-1-run-record-settlement.md`.)
2. The original caller can read the same snapshot as `result` through that link for the lifetime of its session. (Source requirement 39.)
3. The resource is served through the installed SDK's resource-template API on the existing listener. (Source implementation step 3.)
4. A link for a missing run or one owned by another session returns the same `run_not_found` refusal as the tool.

## Design decisions

- **One listener, one template.** The resource is registered on the same `McpServer` the tools are registered on. No second HTTP server or port is created. The template is `harness://runs/{runId}`, with the run ID as its only parameter.

- **Same projection as `result`.** The resource read calls the same pure projection and the same ownership predicate as the `result` action, with `waitMs` zero. The two surfaces cannot disagree.

- **Read-only.** The resource exposes no mutation. It returns the snapshot and nothing else, and it never provisions, waits, or resumes anything.

- **Session lifetime.** The read succeeds while the caller's session incarnation is live, including after the child tab closed. Once the caller session ends and the record is discarded, the link returns `run_not_found`.

## Preserved behavior

None found. This subplan adds a new resource and changes no existing behavior.

## Assumptions

None found beyond the ownership assumption in subplan `harness-delegation-11-run-ownership.md`.

## Existing functionality

1. `package.json:120` pins `@modelcontextprotocol/server` 2.4.0. Use its resource-template registration on the existing listener, the same SDK `src/mcp/handler.ts:21` already uses for tools. (Source existing functionality 12.)

## Implementation steps

1. Register the `harness://runs/{runId}` template in `src/mcp/handler.ts`, where the handler builds the `McpServer`, with a description that names the snapshot it returns.
2. Implement the read callback: resolve the caller identity, look up the record, check ownership, and return the result projection as JSON text.
3. Reuse the refusal factory for a missing or inaccessible run and for a discarded record. The read entry point lives in `src/harness/delegation/run-action.ts` so the resource and the `result` action share the ownership lookup and the projection: it applies `owned(runId, caller, 'result')` and `projectRunResult` with no wait, and it returns the shared `run_not_found` refusal when there is no caller or no owned record.
4. Wire the reader through `src/mcp/executor.ts` and `src/mcp/manager.ts`: the executor builds it from the same per-`Managers` `RunService` and caller resolver the harness tool uses, and the manager passes it to `createHandler` on the existing local listener. Neither file gains a second server, port, or service.
5. Extend `src/mcp/manager-http.test.ts` with the cases below.
6. Update `product/specs/harness.md` with the resource contract, since every feature must be reflected in the functional specs and the delegated-run sections there already own the run link and refusals.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/mcp/manager-http.test.ts`:

- Reading the link for a settled run returns exactly the same JSON as the `result` action.
- Reading the link after the child tab closed still succeeds while the caller session lives.
- Reading the link after the caller session ended returns `run_not_found`.
- Reading another session's link returns the same `run_not_found` text as a missing one.
- The resource is served on the existing MCP URL with the same bearer rules; a missing or invalid bearer is refused as for the tools.

## Out of scope

- The tool action that returns the link (subplan `harness-delegation-8-harness-tool.md`).
- Ownership rules themselves (subplan `harness-delegation-11-run-ownership.md`).
- Remote resource reads (subplan `harness-delegation-22-remote-child-projection.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then settle a delegated run in a scratch instance, read its `harness://runs/<runId>` link through an MCP client, and diff the JSON against the `result` action. Close the child tab and repeat; end the caller session and confirm the link now refuses.

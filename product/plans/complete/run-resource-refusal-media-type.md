# Declare the run resource's refusal as plain text

**Complexity: 2/10** — ~8 added lines, 1 file, 5 requirements, 3 test scenarios (p=4.13)

## Goal

The delegated-run MCP resource is registered as JSON and every content entry repeats `application/json`, but a read that refuses returns the plain-text `run_not_found` message. A client that trusts the declared media type parses the refusal as JSON and throws on exactly the error path, turning an expected refusal into a client-side failure. This change declares each read's actual media type: JSON for a snapshot, plain text for a refusal.

## Requirements

1. A run-resource read that returns the `run_not_found` refusal declares its content `mimeType` as `text/plain`.
2. A run-resource read that returns a run snapshot keeps `application/json` as its content `mimeType`.
3. The refusal text stays exactly `REFUSAL_MESSAGES.run_not_found` (`Harness run not found.`).
4. The resource registration's declared `mimeType` stays `application/json`, describing the snapshot.
5. The resource keeps its existing bearer, origin, ownership, and lifetime behavior.

## Design decisions

- Read the `ToolResult` from `readRun` exactly once in the resource callback and derive the content media type from its `isError` flag, because `isError` is already the single signal that separates a refusal from a projection (`src/mcp/tools.ts` `ToolResult`).
- Leave the resource-level `mimeType` at `application/json`: it describes the resource's normal snapshot representation, while the per-content type now tells the truth for each read.
- Change nothing in `runResourceResult` or the reader; the refusal-versus-projection distinction already exists in the returned `ToolResult`.

## Preserved behavior

1. A settled run's resource read returns exactly the `result` action's JSON text with `application/json`; pinned by `serves the run resource with exactly the result action JSON for a settled run` in `src/mcp/manager-http.test.ts`.
2. A read after the caller session ends still returns `run_not_found`; pinned by `refuses the run resource after the caller session ends`.
3. A foreign run and a missing run return the same refusal text; pinned by `returns the same run_not_found text for another session as for a missing run`.
4. Bearer and origin rules still gate the resource; pinned by `applies the existing bearer and origin rules to the run resource`.

## Assumptions

1. `src/mcp/tools.ts:25` defines `ToolResult = { text: string; isError: boolean; structuredContent?: Record<string, unknown> }`, so the refusal flag is available where the resource callback already receives the result.
2. `src/harness/delegation/run-action.ts:101` `runResourceResult` returns `refusalResult(refusal('run_not_found'))` for every missing, foreign, or discarded case and a `projection(...)` otherwise; `src/harness/delegation/tool-result.ts:4` sets `isError: true` in `refusalResult` and `isError: false` in `projection`.
3. `src/mcp/handler.ts:46` is the only place the resource content `mimeType` is set.

## Existing functionality

1. `src/mcp/handler.ts:35` `registerRunResource` already calls `readRun(runId, identity)` in its read callback; the callback can keep the returned result instead of discarding everything but `.text`.
2. `src/harness/delegation/tool-result.ts` `refusalResult` and `projection` already build the two `ToolResult` shapes with the correct `isError`.

## Implementation steps

1. In `registerRunResource`'s read callback (`src/mcp/handler.ts`), bind `const result = readRun(runId, identity)`, return `text: result.text`, and set the content `mimeType` to `result.isError ? 'text/plain' : 'application/json'`. Leave the registration options' `mimeType` unchanged. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/manager-http.test.ts`, assert the refused reads' content `mimeType` is `text/plain` in the existing refusal resource cases (session ended, and foreign versus missing), keeping the snapshot case's `application/json` assertion. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/harness.md` §Delegated run resource to state that the snapshot is served as JSON and the refusal as plain text. Checkpoint: re-read the section.

## Tests

- `src/mcp/manager-http.test.ts` `serves the run resource with exactly the result action JSON for a settled run`: keeps asserting `mimeType: 'application/json'` (preserved behavior 1).
- `src/mcp/manager-http.test.ts` `refuses the run resource after the caller session ends`: asserts the refused content is `text/plain` with the exact `run_not_found` text (requirements 1 and 3).
- `src/mcp/manager-http.test.ts` `returns the same run_not_found text for another session as for a missing run`: asserts both refused contents are `text/plain` (requirements 1 and 3).

## Out of scope

- Changing the refusal text or adding structured content to refusals.
- Any change to `runResourceResult`, ownership, lifetime, bearer, or origin behavior.
- User and developer documentation under `documentation/`.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes.
- Manual: read `src/mcp/handler.ts` and confirm the registration-level `mimeType` is still `application/json` while the content type is `result.isError ? 'text/plain' : 'application/json'`; read the spec section and confirm it names both media types.

# Validate waitMs only for the harness result action

**Complexity: 2/10** — ~8 added lines across 2 files, 4 requirements, 4 scenarios (p=4.25)

## Goal

`validateHarnessArgs` checks `args.waitMs` before it branches on the action, so a `list`, `status`, `cancel`, or any other non-result `harness` call that carries an out-of-range `waitMs` is refused `invalid_request`, although the MCP server spec says `list` reads no field and only `result` reads the optional `waitMs`. This change moves the check onto the `result` path so every other action ignores the field, matching the spec.

## Requirements

1. A `list` call carrying an out-of-range `waitMs` is accepted and returns the caller's runs. From the backlog entry: "`list` or `status` with an out-of-range `waitMs` is refused `invalid_request` although the spec says `list` reads no field".
2. A `status` call carrying an out-of-range `waitMs` is accepted and returns the run's status. From the backlog entry: "Non-result actions ignore the field".
3. A non-result run action's validated request carries no `waitMs`. From the backlog entry: "copy `waitMs` into the request only for `result`".
4. A `result` call with a fractional `waitMs` is still refused with `Invalid harness request.` followed by `HARNESS_ERROR.waitMs`. From the backlog entry: "`result` still refuses a fractional one".

## Design decisions

- Remove the `isResultWaitMs` check from `validateHarnessArgs` and apply it in `readRun` only when the action is `result`, as the backlog proposal says.
- Split the `status | result | cancel` member of `HarnessRequest` (and the matching `RunRequest` member in `run-action.ts`) so only `result` carries `waitMs`; the type then states what the validator produces (Assumption 3).
- Keep the refusal text `HARNESS_ERROR.waitMs` unchanged so existing callers and tests see the same message.

## Preserved behavior

1. An out-of-range `waitMs` on `result` is refused with `invalid_request` and the `waitMs` reason; regression: the check dropped instead of moved. Pinned by `src/mcp/handler.test.ts` "reports a malformed call as invalid_request with the field reason".
2. Over real MCP, a `result` with a string `waitMs` is still an `invalid_request`; regression: a mistyped wait reaching the service. Pinned by `src/mcp/manager-http.test.ts` "refuses %s as invalid_request through the advertised schema" (case "a result with a string waitMs").
3. A valid `result` wait still waits; regression: `waitMs` not copied for `result`. Pinned by `src/mcp/handler.test.ts` "accepts waitMs %i".

## Assumptions

1. `src/harness/delegation/tool.ts:108` — `if (args.waitMs !== undefined && !isResultWaitMs(args.waitMs as number)) return invalidArgs(HARNESS_ERROR.waitMs);` runs for every action.
2. `src/harness/delegation/tool.ts:99` — `...(args.waitMs !== undefined && { waitMs: args.waitMs as number })` copies the field for `status`, `result`, and `cancel`.
3. `src/harness/delegation/run-action.ts:11` — `Readonly<{ action: 'status' | 'result' | 'cancel'; runId: string; waitMs?: number }>`; only the `result` case reads `request.waitMs`.
4. `product/specs/mcp-server.md:65` — "`list` reads no field; … `result` reads the optional `waitMs`".

## Existing functionality

1. `src/harness/delegation/run-wait.ts:7` — `isResultWaitMs` is the range check reused on the `result` path.
2. `src/mcp/handler.test.ts:488` — the `definition.validate` cases are the pattern for the new validation tests.

## Implementation steps

1. In `src/harness/delegation/tool.ts`, delete the `waitMs` check from `validateHarnessArgs`; in `readRun`, for `result` check `isResultWaitMs` and copy `waitMs`, and for `status` and `cancel` return only `action` and `runId`. Split the `HarnessRequest` member so `waitMs` belongs to `result` only, and do the same in `RunRequest` in `src/harness/delegation/run-action.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. In the `harness` tool section of `product/specs/mcp-server.md`, say that a `waitMs` on any action other than `result` is ignored. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

1. `src/mcp/handler.test.ts`: `definition.validate` accepts `list` and `status` with `waitMs: 30_001` and the validated `status` request has no `waitMs` (Requirements 1–3).
2. `src/mcp/handler.test.ts`: through the executor, `list` and `status` with `waitMs: 30_001` return their projections rather than a refusal (Requirements 1–2).
3. `src/mcp/handler.test.ts`: `result` with `waitMs: 1.5` returns exactly `Invalid harness request.` plus `HARNESS_ERROR.waitMs` (Requirement 4).

## Out of scope

- Reporting a stray `waitMs` on a non-result action; the backlog accepts that it is silently ignored.
- The service-level `waitMs` check in `RunService.result`, which stays as defense in depth.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: temporarily restore the `waitMs` check in `validateHarnessArgs` and confirm the new `list`/`status` tests in `src/mcp/handler.test.ts` fail with an `invalid_request` error; remove it again and confirm they pass.

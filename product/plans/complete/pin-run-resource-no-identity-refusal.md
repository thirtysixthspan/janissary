# Pin the run resource's refusal when no caller identity resolves

**Complexity: 2/10** — test-only, no production lines or files edited, 5 requirements and 6 test scenarios (p=3.56)

## Goal

The run resource refuses before any lookup when no caller identity resolves, but no test pins that branch. Every existing resource case either authenticates with a live tab incarnation or reads a missing run, so a regression that dropped the guard or fell back to the label would go unnoticed. This change adds tests that read an existing run with no resolved caller, at the unit and HTTP layers, and keeps the owner read as the control.

## Requirements

1. `runResourceResult` refuses with exactly `REFUSAL_MESSAGES.run_not_found` and `isError: true` when the caller is undefined, even for a run that exists and is readable by its owner.
2. The same refusal text and error flag come back from an HTTP resource read of an existing run made with the server-wide launch token.
3. The same refusal text and error flag come back from an HTTP resource read of an existing run made with a scoped bearer registered for a label that has no live tab.
4. The run's owner still reads the same run as a JSON projection with `isError: false`.
5. The existing run-resource cases keep their current assertions.

## Design decisions

- Pin the guard at the unit layer (`runResourceResult`) because it is the single place the no-caller branch lives. Reading an existing run makes the refusal distinguishable from a lookup miss, which answers the proposal's stated risk.
- Also pin the two ingress paths the issue names at the HTTP layer, because `callerFor` is what maps both the server-wide token and a scoped bearer with no live tab to no identity.
- Register the tab-less bearer with `manager.registerScope('ghost', token)`: the scope authenticates, but `incarnationOf` resolves no incarnation for a label with no live tab, which is exactly the path under test.
- Assert the exact `REFUSAL_MESSAGES.run_not_found` text and the error flag (or `text/plain` content type), so a thrown ownership error or a leaked projection fails the test rather than matching loosely.

## Preserved behavior

1. A settled run's resource read returns exactly the result action's JSON text with `application/json`; pinned by `serves the run resource with exactly the result action JSON for a settled run` in `src/mcp/manager-http.test.ts`.
2. A read after the caller session ends still returns `run_not_found` as plain text; pinned by `refuses the run resource after the caller session ends`.
3. A foreign run and a missing run return the same refusal text; pinned by `returns the same run_not_found text for another session as for a missing run`.
4. Bearer and origin rules still gate the resource; pinned by `applies the existing bearer and origin rules to the run resource`.

## Assumptions

1. `src/harness/delegation/run-action.ts:101` `runResourceResult(service: RunService, caller: RunCaller | undefined, runId: string): ToolResult` computes `const record = caller === undefined ? undefined : service.owned(runId, caller, 'result')` and refuses when `record === undefined`.
2. `src/harness/delegation/run-service.ts:66` `ownsRun(record, identity, action)` reads `identity.incarnation`, so a dropped guard throws on an undefined caller instead of refusing.
3. `src/mcp/executor.ts:47` `callerFor(identity?: ToolIdentity)` returns `undefined` when `identity?.incarnation === undefined`.
4. `src/mcp/guard.ts:33` sets `request.auth` only for a matching scoped bearer, so a server-wide-token read carries no identity; `src/mcp/handler.ts:23` `identityOf` omits the incarnation when `incarnationOf(label)` returns undefined.
5. `src/harness/delegation/tool-result.ts:4` `refusalResult` returns `{ text: refusalText(value), isError: true }`.

## Existing functionality

1. `RunService.launch` publishes a run owned by the launching caller (`src/harness/delegation/run-service.ts:120`), and `RunService.owned` (`:163`) resolves it for that caller.
2. `launchService()` (`src/harness/delegation/run.test.ts:289`) builds a deterministic `RunService` with `newRunId: idSequence()`.
3. `readResource()` (`src/mcp/manager-http.test.ts:146`) sends `resources/read` with a launch's bearer.
4. `McpManager.registerScope` (`src/mcp/manager.ts:143`) registers a scoped bearer under any label.

## Implementation steps

1. In `src/harness/delegation/run.test.ts`, import `runResourceResult` from `./run-action.js` and add a `run resource` describe after the result-wait suite: launch a run through `launchService()`, assert the owner read is a projection (`isError: false` with `structuredContent.runId`), then assert an undefined caller and a foreign caller both get `{ text: REFUSAL_MESSAGES.run_not_found, isError: true }`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/manager-http.test.ts`, add one resource case after the existing refusal cases: launch a run with TAB's scoped bearer, assert the owner read is `application/json`, then assert a server-wide-token read and a read through a scope registered for a tab-less label both return `{ text: REFUSAL_MESSAGES.run_not_found, mimeType: 'text/plain' }`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/harness.md` §Delegated run resource with one sentence stating that a read with no resolved caller identity returns the same `run_not_found` refusal as an unknown or foreign run. Checkpoint: re-read the section.

## Tests

- `src/harness/delegation/run.test.ts` `refuses an existing run when no caller identity resolves`: requirements 1 and 4; dropping the caller guard makes `ownsRun` throw instead of refusing.
- `src/mcp/manager-http.test.ts` `refuses an existing run resource when no caller identity resolves`: requirements 2, 3, and 4; a server-wide token and a scoped bearer for a tab-less label both refuse while the owner still reads JSON.

## Out of scope

- Changing `runResourceResult`, `callerFor`, or any production behavior.
- Documentation under `documentation/` and `help/`.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes.
- Manual: read the new unit case and confirm that removing `caller === undefined ? undefined :` from `runResourceResult` would make it throw in `ownsRun` rather than return the refusal; read the new HTTP case and confirm both no-identity reads use an existing run whose owner read succeeds.

# fix(delegation): dispose the local run service on app shutdown

**Complexity: 4/10** — ~46 added production lines across 2 existing files plus one new module, 6 requirements, 4 test scenarios (p=4.89).

## Goal

The host-independent `RunService` is shared by every local MCP surface through a `WeakMap` keyed by `Managers`, but nothing ever disposes it. On the remote host the same service is disposed from `ServeProcesses.killAll()`, so a remote run still provisioning or paused at shutdown is settled and cancelled through its record. Locally, shutdown relies on PTY and workspace teardown alone, so waiters and pending resumes are dropped without the lifecycle the design specifies. This change gives the local service an explicit owner on the existing manager shutdown chain and disposes it there.

## Requirements

1. The local delegation composition keeps exactly one `RunService` per `Managers` instance, shared by the MCP listener, the MCP relay, and the run resource reader.
2. Application shutdown disposes that shared service exactly once, and no later caller reaches the disposed instance.
3. Disposal cancels every outstanding local run through its record: a run still provisioning settles `cancelled` with the reason `Server shutdown.`, its abort token fires, and its pending workspace request is cancelled.
4. Disposal stops each child through the ordinary tab-close path, then discards the run records, retry entries, and caller write queues.
5. A lookup after disposal starts a fresh service instead of returning the disposed one, and a second disposal is a no-op.
6. Disposing the service must not change any live-run behavior: launches, cancellation, per-caller discard, and caller-routed questions keep their current results.

## Design decisions

- The per-`Managers` singleton moves from `src/mcp/executor.ts` into a new `src/harness/delegation/local-service.ts`. The delegation feature then owns its own lifetime, and `HarnessManager` can register the disposal without the harness layer importing the MCP adapter.
- `HarnessManager.dispose()` registers the disposal because `MANAGER_DISPOSE_ORDER` puts `harness` before `pty`, `workspace`, `remote`, and `tab`. Runs are therefore cancelled through their records while child tabs, workspaces, and terminals can still be torn down, mirroring the remote path that disposes delegation before killing processes.
- `disposeLocalDelegation` deletes the singleton from the `WeakMap` before calling `RunService.dispose()`. A child-tab close during cancellation re-enters `McpManager.closeTab` and its `discardDelegationCaller`; with the entry already gone that lookup is a no-op instead of mutating the service mid-disposal.
- The disposal reuses the existing `RunService.dispose()` (cancel all with `SERVER_SHUTDOWN_REASON`, then drop records and caller writes) rather than adding a second cancellation path. `RunService` itself does not change.

## Preserved behavior

1. Closing a caller tab still cancels that caller's runs and discards its retry entries and records. The regression to guard is a close that stops discarding per-caller state now that a whole-service disposal also exists. Representative test: `src/mcp/manager-close.integration.test.ts`.
2. Remote delegation still disposes its link window, launch state, and run service when the far-side process table shuts down, and a local fix must not reach into that path. Representative test: the existing far-side killAll coverage in `src/remote/serve-mcp.test.ts`.
3. The MCP executor still uses one service for its harness tool and run resource, so a resource read sees the same records the tool does. Representative test: `src/mcp/executor.test.ts`.

## Assumptions

1. `Managers` is the app-wide identity of the shared service: `src/mcp/executor.ts:28` `const delegationServices = new WeakMap<Managers, RunService>();`.
2. `harness` is disposed before the process owners it starts children into: `src/managers.ts:97` `export const MANAGER_DISPOSE_ORDER = [` with `'harness',` ahead of `'pty'`, `'workspace'`, and `'tab'`.
3. Disposal already implements the intended lifecycle: `src/harness/delegation/run-service.ts:260` `dispose(): void { this.lifecycle.cancelAll(SERVER_SHUTDOWN_REASON); this.runs.dispose(); this.callerWrites.dispose(); }`.
4. The remote counterpart to mirror is `src/remote/serve-delegation.ts:119` `dispose(): void { this.link.dispose(); this.launch.dispose(); this.service.dispose(); }`, called from `src/remote/serve-processes.ts:152` `this.delegation?.dispose();`.

## Existing functionality

1. `HarnessManager.dispose()` already releases harness-scoped singleton state from the shutdown chain through `disposeHarnessIdleEscalations(this.managers)`; the delegation disposal joins it as one more release.
2. `RunService.dispose()` already cancels every run with `SERVER_SHUTDOWN_REASON` and drops records, retry entries, and write queues, so only the owner registration is missing.
3. `McpManager.closeTab` already reaches the same service for per-caller discard through `discardDelegationCaller`, which keeps working through a lookup that tolerates a missing service.

## Implementation steps

1. Add `src/harness/delegation/local-service.ts`. Move the `WeakMap<Managers, RunService>` and the service factory out of `src/mcp/executor.ts` unchanged, and export `localDelegationService(managers)` for creation, `delegationServiceFor(managers)` for an existing instance or undefined, and `disposeLocalDelegation(managers)` which removes the entry and then calls `service.dispose()`. Build with `$janissary/scripts/run.mjs check-diff`.
2. Point `src/mcp/executor.ts` at the new module: `createRunResourceReader` and `createLocalExecutor` call `localDelegationService`, and `discardDelegationCaller` uses `delegationServiceFor`. Remove the now-unused `RunService`, `CallerWrites`, and `LocalLaunch` imports. Build with `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/manager.ts`, import `disposeLocalDelegation` and call it first in `HarnessManager.dispose()`, ahead of the idle-escalation release and the background-launch clear. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/local-service.test.ts`
  - returns one shared service for repeated lookups on the same managers (Requirement 1).
  - disposes a launched provisioning run: status `cancelled`, reason `Server shutdown.`, abort signal aborted, record no longer readable, and the singleton gone (Requirements 2, 3, 4).
  - creates a fresh service after disposal and tolerates a second disposal (Requirement 5).
- `src/harness/manager.test.ts`
  - `harness.dispose()` cancels a provisioning run started through the local service and cancels its pending workspace clone, with the singleton gone afterwards (Requirements 2, 3, 6).
- Existing `src/mcp/executor.test.ts` and `src/mcp/manager-close.integration.test.ts` keep passing (Requirements 1, 6).

## Out of scope

- Changing `RunService.dispose()` or its cancellation semantics.
- Disposing the far-side delegation anywhere other than the existing `ServeProcesses.killAll()`.
- Delivering queued terminal events to caller terminals during shutdown; the write queues are disposed with the service.
- Removing the per-`Managers` cache entirely or changing per-caller discard.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run the two focused files with `npx vitest run src/harness/delegation/local-service.test.ts src/harness/manager.test.ts` and confirm the new disposal cases pass. A failing check would show the singleton still present after `harness.dispose()` or a provisioning record left `provisioning` rather than `cancelled`.

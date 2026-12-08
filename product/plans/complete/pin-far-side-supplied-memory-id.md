# test(remote): pin the far-side supplied memoryId handoff to a delegated child

**Complexity: 1/10** — test-only: 0 production lines or files, 2 requirements, 1 scenario (p=2.61)

## Goal

The remote and MCP specs promise that a delegated child launched on the far host shares the memory store the caller names in `memoryId`, and that the far host mints a fresh store id only when none was supplied. No remote test passes a `memoryId` to a far-side launch, so a regression that minted a new store over the supplied one would split the caller's and child's memory with every test green. This change adds one test that pins the handoff end to end on the far host. No production code changes.

## Requirements

1. A far-side `harness` `launch` carrying a lowercase UUID `memoryId` starts its child with that exact id as `JANISSARY_MEMORY` in the child's spawn environment. From the backlog entry: "assert the child's spawn environment carries it as `JANISSARY_MEMORY`".
2. The far host's process table reports that same supplied id as the child's store. From the backlog entry: "the process table's store lookup returns it".

## Design decisions

- Test through the far-side executor's `harness` `launch` call, the same entry point the existing delegation tests use, so the id travels the real path through `RemoteDelegation`, `RemoteRunLaunch.spawnChild`, `RemoteProcesses.spawnWithMcp`, and `FarSideMcp.launch` (see Assumptions 1–3).
- Use a fixed lowercase UUID so the assertion is exact and admission accepts it (Assumption 4).
- Place the case beside "launches a child here in a fresh run clone with this host's memory id" in the `delegation on the far host` block, reusing its `fixture`, `spawnCaller`, and `farSideExecutor` helpers.

## Preserved behavior

1. A far-side delegated child launched without `memoryId` still gets a freshly minted UUID store that the process table reports; the regression to avoid is losing the minted id or reporting a different store. Pinned by "launches a child here in a fresh run clone with this host's memory id" in `src/remote/serve-mcp.test.ts`.
2. Each memory-requesting endpoint launch with no supplied id still mints a distinct id. Pinned by "mints a fresh store id for each launch that asks for memory" in `src/remote/serve-mcp.test.ts`.

## Assumptions

1. `src/remote/serve-delegation-launch.ts:134` passes the admitted id to the spawn: "`...(launch.memoryId !== undefined && { memoryId: launch.memoryId })`".
2. `src/remote/serve-processes.ts:82` hands it to the endpoint: "`endpoint.launch(frame.id, frame.memory === true, frame.mcpScope, options.memoryId)`", and stores the returned `mcp.memory` as the entry's `store`.
3. `src/remote/serve-mcp.ts:98` uses it when given: "`memory: memoryId ?? randomUUID()`".
4. `src/harness/delegation/admission.ts:78` admits only lowercase UUIDs: "`checkMemoryId`" refuses with "memoryId must be a lowercase UUID.".

## Existing functionality

1. The `fixture`, `spawnCaller`, and `farSideExecutor` helpers in the `delegation on the far host` block of `src/remote/serve-mcp.test.ts:1192` build a real `RemoteProcesses` and `RemoteDelegation` with fake run clones.
2. `RemoteProcesses.storeFor` at `src/remote/serve-processes.ts:102` returns a process's recorded store id.

## Implementation steps

1. Add one `it` case to the `delegation on the far host` block in `src/remote/serve-mcp.test.ts`: spawn the caller, call the far-side executor's `harness` `launch` with `{ harness: 'claude', command: 'fix it', memoryId: <fixed lowercase UUID> }` as the caller, advance timers, find the `claude` spawn, and assert its environment's `JANISSARY_MEMORY` and `f.processes.storeFor('run-1')` both equal the supplied id. Kill all processes at the end. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/serve-mcp.test.ts`: "uses the caller-supplied memory id for a child it launches here" covers Requirements 1 and 2.

## Out of scope

- Spec wording that still says the far host always mints the store id; that is a separate backlog entry.
- Any production change to the memory id path.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm the new case passes alongside the existing delegation cases. Manually confirm the assertion is load-bearing by reading `FarSideMcp.launch`: replacing `memoryId ?? randomUUID()` with `randomUUID()` would make the new case's `JANISSARY_MEMORY` equality fail.

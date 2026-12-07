# Harness delegation 20: run the delegation service on the remote host

**Complexity: 5/10** — ~120 added lines across 4 remote files, 5 requirements, 6 scenarios (p=5.33).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-5-local-launch.md`, `harness-delegation-8-harness-tool.md`, `harness-delegation-10-caller-identity.md`, `harness-delegation-13-caller-question-routing.md`, `harness-delegation-15-delivery.md`, `harness-delegation-19-remote-frames.md`.

## Goal

A harness attached to a remote host must be able to delegate on that host: the child launches there, gets a workspace there, uses that host's memory store, and keeps its run state there while the caller's tab is a projection. This subplan attaches the same run service to `RemoteProcesses` and the far-side executor, leases each child's workspace from `RemoteRunClones`, and tears both down together.

## Requirements

1. The same run service is attached to `RemoteProcesses` and the far-side executor in `src/remote/serve-mcp-executor.ts`, so an attached remote harness can be a caller or a child and a delegated child can launch its own children, with the same ownership and lifetime rules at every level. (Source implementation step 5; source requirements 8 and 24.)
2. `RemoteRunClones` provides each delegated remote workspace lease. An unfinished reservation is cancelled on teardown, and a ready lease is released after the child is stopped. (Source implementation step 5.)
3. The caller session owns its run state on the host running its PTY. A remote launch is owned by the remote process owner, and the existing remote channel carries child tab projections back to Janissary. (Source design decision “Share a run service across both execution hosts.”)
4. A remote caller starts its child on the remote machine, and the child uses that host's memory store. (Source requirement 9, remote case.)
5. The child's progress, questions, and run result state stay on the execution host. (Source implementation step 5.)

## Design decisions

- **One service type, two hosts.** The run service is host-independent; the remote host constructs the same service with its own `RemoteProcesses`, workspace owner, memory, and frame sender. No second record model is introduced.

- **The workspace lease is owned by the run.** A remote run reserves a `RemoteRunClones` label when it starts, releases it only after the child stops, and cancels a reservation that never became ready during teardown. A ready lease is never removed under a live child.

- **State follows the PTY.** The host that runs the child's PTY owns the record, the answer, and the pending question. The near side holds a projection keyed by the stable process and run IDs, not a second authoritative copy.

- **Memory is answered on the host.** The child's `memory` calls use the remote project's store, exactly as an ordinary remote harness's do, and are never relayed to the near side.

- **Keep `RemoteProcesses` under the file-size limit.** `src/remote/serve-processes.ts` is already a large owner, so the delegation wiring is extracted into its own module under `src/remote/` and `RemoteProcesses` keeps only the construction, the entry points, and the disposal call. The extraction lands in the same step as the wiring, not as a later cleanup.

## Preserved behavior

None found. This subplan extends new modules and changes no existing remote behavior.

## Assumptions

1. A tab incarnation is the never-reused identity described at `src/tab/types.ts:308`; the near-side projection keys on it rather than on a label. (Source assumption 5.)

## Existing functionality

1. `src/remote/serve-provision.ts:101` creates `RemoteRunClones` on the execution host. Reuse it rather than creating a second workspace owner.
2. `src/remote/serve-run-clones.ts:57` defines `create` and `src/remote/serve-run-clones.ts:68` defines `release`. These are the only lease entry points for a delegated remote workspace.
3. `src/remote/serve-processes.ts:237` defines `finish`, which releases a remote process and revokes its MCP scope. Child teardown goes through it.
4. `src/remote/serve-mcp-executor.ts:9` defines `createFarSideExecutor`, the far-side composition of memory, web, question, and file dispatch. The harness handler joins this composition.
5. `product/specs/remote-server.md:1030` describes run clones and `product/specs/remote-server.md:967` the far-side MCP endpoint; follow both.

## Implementation steps

1. Construct the run service in the provisioned-workspace path beside `RemoteProcesses`, with the far-side frame sender and the `RemoteRunClones` lease owner.
2. Route the `harness` tool through `createFarSideExecutor` and add the run-resource and caller-question handlers on the same host.
3. On launch, reserve a run-clone label; on readiness, hand the directory to the child launch; on settlement, stop the child through `finish` and then release the lease. On teardown, cancel an unfinished reservation.
4. Keep the memory decision on the far host using its existing launch environment.
5. Extend `src/remote/serve-mcp.test.ts` and `src/remote/serve-processes.test.ts` with the cases below.

Scope additions found while implementing:

- `src/remote/serve-mcp.ts` is where `FarSideMcp` builds the far-side handler, so it must receive the run host's `harness` and caller-question executors, its incarnation resolver, and its run-resource reader and pass them to `createFarSideExecutor` and `createHandler`.
- `src/remote/serve-processes-types.ts` holds the process table's types; the run host's wiring contract and the extra spawn options (workspace directory, harness label, memory id) live there so `serve-processes.ts` and the new delegation module share types without a runtime import cycle.
- `src/remote/serve-delegation-launch.ts` and `src/remote/serve-delegation-terminal.ts` hold the launch/lease orchestration and the terminal adapters. They are split from `src/remote/serve-delegation.ts` to keep every new module under the 200-line limit, since together the wiring, delivery, question routing and teardown exceed one focused file.
- `src/remote/serve-processes-dispose.ts` takes the close-once browser handle that `serve-processes.ts` used to inline, because the delegation wiring pushed the process table over its 200-line limit and browser lifecycle already belongs with that module's disposal.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/remote/serve-mcp.test.ts` and `src/remote/serve-processes.test.ts`:

- A remote `harness launch` creates a child on the far host with a fresh run clone and a far-host memory ID.
- A `status` and `result` for that run are answered from the far-side record.
- A caller-targeted question is answered on the far side, while an ordinary question still relays to the near side.
- Stopping the child releases its ready lease exactly once; a cancelled provisioning run releases nothing that was never created.
- Tearing down the session cancels an unfinished reservation and leaves no clone tracked by the far side.
- Progress and result text survive a lost link because they are stored on the far host.

## Out of scope

- Frame definitions and child tab projection (subplans `harness-delegation-19-remote-frames.md` and `harness-delegation-22-remote-child-projection.md`).
- The reconnect window and refusal while disconnected (subplan `harness-delegation-23-remote-reconnect.md`).
- The local launch path (subplan `harness-delegation-5-local-launch.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then launch a child from an attached remote caller, read its status and result from the near side, and confirm on the remote host that one run clone appeared and was removed after the child stopped, while the near side never held a second record.

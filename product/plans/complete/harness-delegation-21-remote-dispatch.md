# Harness delegation 21: dispatch harness actions and resource reads on the owning host

**Complexity: 4/10** — ~80 added lines across 3 remote files, 4 requirements, 6 scenarios (p=5.01).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-20-remote-run-host.md`.

## Goal

With a run service on both hosts, every call must reach the host that owns the run. This subplan routes the `harness` tool's actions, the `harness://runs/{runId}` resource read, and caller-targeted questions to the remote owner when the run lives there, leaves ordinary question relay untouched, and keeps the near side from answering as if it held the state.

## Requirements

1. Ordinary MCP actions and resource reads are routed to the same host-owned state. (Source design decision “Keep one run service and defer the adapter.”)
2. `harness`, run-resource reads, and caller-targeted questions dispatch on the remote owner. Ordinary questions still use the existing relay. (Source implementation step 5.)
3. The near side never answers a remote run's progress or completion.
4. A run ID, a label, and the shared server token confer no delegation access on either host.

## Design decisions

- **The owning host is decided by the run record's home.** A run created by a remote process owner is answered by the far-side handler. A local run is answered locally. The near-side dispatcher forwards rather than fabricating a record for an ID it does not own.

- **One dispatch table per host.** `createToolDispatch` gains the `harness` handler on each host, and the far-side composition passes the remote service. The tool name and argument validation are shared, so a call is parsed once and executed where it belongs.

- **Resource reads follow the same route as `result`.** The template handler resolves on the owner, so a near-side read of a remote run forwards to the far side and returns the same snapshot.

- **The ordinary question relay is not widened.** Only a question explicitly addressed to the caller is dispatched with the harness route; a question without `audience` keeps its existing relay behavior.

- **Authorization is unchanged by location.** The far side performs the same incarnation ownership check as the near side; forwarding carries the authenticated identity, never a trusted claim from the other side.

## Preserved behavior

None found. This subplan adds routing to new modules and changes no existing tool.

## Assumptions

1. `src/tab/types.ts:308` `incarnation` is the identity that travels with a forwarded call. (Source assumption 5.)

## Existing functionality

1. `src/remote/serve-mcp.ts:38` defines `FarSideMcp`, which owns the far-side MCP endpoint and relays calls over the session. It is where a remote harness call is authenticated and dispatched.
2. `src/remote/mcp-relay.ts:10` defines `createMcpRelay`, which answers near-side calls from the far side. It stays the ordinary question path.
3. `src/mcp/dispatch.ts:9` `createToolDispatch` is the one handler table. Extend it per host rather than branching in the HTTP handler.

## Implementation steps

1. Give the far-side executor the remote run service and register the `harness` handler and resource template there.
2. In the near-side dispatcher, detect a run ID owned by a remote host and forward the call with the authenticated identity instead of answering it.
3. Route caller-targeted questions through the same harness route; leave the ordinary question relay exactly as it is.
4. Apply the ownership predicate on the far side to every forwarded action.
5. Extend `src/remote/serve-mcp.test.ts` with the cases below.

Scope additions found while implementing:

- `src/remote/serve-delegation.ts` is where the far-side endpoint resolves a scoped bearer into a run caller, so the requirement that a label alone confers no delegation access is enforced there: the caller resolver requires the authenticated incarnation and refuses an identity that carries only a label.
- `product/specs/remote-server.md` is updated because the build task requires every delivered behavior in the functional specs, and its delegated-runs section is the one that already owns far-side run ownership.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/remote/serve-mcp.test.ts`:

- A remote run's `status`, `result`, `send`, `answer`, and `cancel` are answered by the far side.
- A near-side resource read of a remote run returns the far-side snapshot.
- An ordinary question still travels through the existing relay and opens one panel.
- A caller-targeted question from a remote child reaches its caller without a panel.
- A call naming a remote run with a foreign identity is refused.
- A completed remote run's terminal event is not re-answered by the near side.

## Out of scope

- Constructing the remote service and leasing its workspace (subplan `harness-delegation-20-remote-run-host.md`).
- Wire frames and tab projection (subplans `harness-delegation-19-remote-frames.md` and `harness-delegation-22-remote-child-projection.md`).
- The reconnect window (subplan `harness-delegation-23-remote-reconnect.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then from an attached remote caller, run `status` and read the run link for a remote child, and confirm both answers come from the far host: a second call made while the near side has no run record still succeeds, and a call with the wrong caller identity fails.

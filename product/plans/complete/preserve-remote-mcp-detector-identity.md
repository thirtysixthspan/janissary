# Preserve detector identity in remote MCP readiness tests
**Complexity: 1/10** — One fixture requirement and one new regression scenario with no production edits (p=2.32).

## Goal

Exercise the real delegation recheck in far-host MCP fixtures that control terminal readiness. The fixture currently returns a fresh detector copy on every lookup, so the queued recheck discards the signal.

## Requirements

1. “Preserve detector identity” by returning the live detector on every lookup, so a delegation signal reaches that detector's `recheck` with its readiness override installed.

## Design decisions

- Install the `currentBusy` spy once per detector object. Each read still calls the per-process readiness callback, and a replacement detector receives its own override.

## Preserved behavior

1. Ignore signals for removed or replaced detectors so a stale signal cannot affect a new process. The existing `ignores a wake-up for a %s detection` cases cover both edges.
2. Keep delivery readiness dynamic for the addressed process so changing the child's readiness leaves the caller's readiness independent. `parks the same far child on a limit after a busy tick commits it with no progress report` exercises that child-only toggle.

## Assumptions

1. `src/remote/serve-processes.ts:147` returns `this.entries.get(id)?.detection`, so the process table owns the live detector object.

## Existing functionality

1. `src/remote/serve-processes-delegating.ts:25` checks `detectionFor(id) === detection` before running the queued recheck.
2. `src/remote/serve-mcp.test.ts:1342` provides `mockTerminalBusy` for delivery and caller-question scenarios.

## Implementation steps

1. In `src/remote/serve-mcp.test.ts`, add a regression case that emits a delegation signal and checks that the already-spawned caller's detector receives the recheck while the readiness override is active. Run `$janissary/scripts/run.mjs check-diff` to confirm the current fixture drops the recheck.
2. Update `mockTerminalBusy` to spy on the live detector's `currentBusy` and return the detector itself. Run `$janissary/scripts/run.mjs check-diff` to confirm the regression case and existing delivery cases pass.
3. Clarify in `product/specs/harness.md` that a new remote harness with a reused process ID ignores queued rechecks for the old harness. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Add one `src/remote/serve-mcp.test.ts` case with a real caller detector, mocked readiness, and an `outstanding-changed` signal with `delivered: true`. Assert that the original detector receives exactly one recheck with `true` and reports the overridden readiness. Run the existing lifecycle and readiness cases in `src/remote/serve-processes.test.ts` and `src/remote/serve-mcp.test.ts`.

## Out of scope

Production detector and subscription changes, new commands or flags, and changes to the PR description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Inspect `mockTerminalBusy` against the subscription's identity check and confirm the override is keyed by detector object and still evaluates readiness for its own process ID on each read. Read the harness spec alongside the removed and replaced detector tests to confirm the documented lifecycle behavior.

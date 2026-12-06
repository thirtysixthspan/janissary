# Harness delegation 3: cancel runs with their caller and cascade through nested children

**Complexity: 4/10** — ~85 added lines, 7 requirements, 10 scenarios, 1 existing file (p=5.23).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-1-run-record-settlement.md`, `harness-delegation-2-admission-retries.md`.

## Goal

A delegated run can be cancelled by its caller, by the caller's tab closing, by the caller process exiting, or by server shutdown, and it can be outstanding while it is still provisioning or paused on a usage limit. This subplan wires those cancellation sources into the run service, makes cancellation stop the child through the existing tab-close and remote-process-disposal paths, and lets a closing parent cascade to its descendants through their direct caller relationships. It also pins that nested children keep the same ownership and lifetime rules at every level.

## Requirements

1. The caller can cancel its run. Cancellation settles the run `cancelled` and stops the child, including one that is provisioning or waiting on input or a usage limit. (Source requirements 6, 12, 16.)
2. Explicit caller close, caller process exit, and server shutdown cancel outstanding children, including children that are provisioning or paused. (Source requirement 12.)
3. Closing a parent cascades cancellation to its descendants through their direct caller relationships. (Source requirement 28.)
4. A delegated child can launch its own children, and the same ownership and lifetime rules apply at every level. (Source requirement 24.)
5. Repeated cancellation returns the record's existing terminal status without changing its result. (Source requirement 35.)
6. Cancellation is installed before the workspace request, and a workspace that becomes ready after settlement is discarded rather than spawning a child. (Source implementation step 1.)
7. Cancellation stops the child through the existing tab close and remote process disposal paths rather than a second teardown mechanism. (Source implementation step 1; existing functionality 9.)

## Design decisions

- **One cancellation token per run.** Each record owns an `AbortController`. Every source (caller `cancel` action, caller tab close, caller session end, server shutdown, parent settlement) aborts the same token, and every consumer observes that token rather than a per-source flag. The token is installed before the workspace request.

- **Cascade follows direct caller links, not a tree walk.** Each record names its direct caller's run ID. Settling a parent enumerates the records whose direct caller is that run and cancels each, which recursively covers descendants. No record keeps a full ancestor list, and a detached grandchild is reached through its own parent.

- **Cancellation is idempotent.** A second cancel finds the latched terminal status and returns it unchanged. This is the same rule as a repeated MCP `cancel` call, so the service and the tool share one answer.

- **Caller session end cancels before discarding.** Ending a caller session first cancels every run it owns, then drops the records. A run whose child is still provisioning is cancelled through the same path, so no orphan clone or PTY survives a closed caller.

- **Late readiness is discarded.** The workspace readiness callback checks the token and the terminal latch before touching a tab. A ready clone for a settled run is released, not spawned.

## Preserved behavior

1. ACP subagent runs retain their independent lifecycles. An invoking ACP turn's abort must never terminate its subagent. Keep `leaves the run live when the invoking prompt aborts before or after launch` in `src/subagent/launch.test.ts` passing. (Source preserved behavior 13.)

## Assumptions

1. A tab incarnation is the host-owned identity that survives renames and is never reused, described by `incarnation?: string` in `TabRuntime` at `src/tab/types.ts:308` (comment: “Host-owned id for this open tab incarnation. Unlike its label, it is never reused”). Caller ownership captures the incarnation, never only the label. (Source assumption 5.)

## Existing functionality

1. `src/tab/cleanup.ts:14` defines `closeTabResources`, the per-tab release walk that cancels a pending workspace clone and releases the clone in the background. Use it as the child teardown path instead of releasing a workspace from the run service directly. (Source existing functionality 9.)
2. `src/remote/serve-processes.ts:237` defines `finish`, which releases a remote process and revokes its MCP scope. A remote child is stopped through it, not by a second kill path. (Source existing functionality 9.)
3. `src/subagent/launch.ts:89` `launchSubagent` shows the existing independence rule: aborting the invoking prompt never terminates the subagent, and only terminate, caller-tab close, caller-session close, or shutdown do. Match that boundary for delegated runs. (Source existing functionality 4; `product/specs/subagent.md:91`.)

## Implementation steps

1. Create `src/harness/delegation/run-lifecycle.ts` with the cancellation entry points: cancel one run, cancel every run owned by a caller incarnation, cancel every descendant of a run, and cancel all on shutdown. Each resolves to the record's status after the attempt.

2. Extend the record in `src/harness/delegation/run-record.ts` from subplan `harness-delegation-1-run-record-settlement.md` with the abort controller, the direct caller run ID, and the cancellation handle for an in-flight workspace request. Keep the handle in the record so a settle after readiness can still release it. A per-record child-stop handle is part of the same runtime state: the launch path supplies it, and cancellation invokes it instead of opening a second teardown path.

3. Install the cancellation token before the workspace request in the launch orchestration, and have the readiness continuation check the token and the terminal latch before creating the tab. A settled run releases the ready workspace through the ordinary workspace release path.

4. Wire the three caller-side sources: the MCP `cancel` action (subplan `harness-delegation-8-harness-tool.md`), tab close through the harness manager's close path, and caller session end or server shutdown through the run registry's dispose. Reuse `closeTabResources` for local child tabs and `RemoteProcesses.finish` for remote ones. The service-side entry points live in `src/harness/delegation/run-service.ts` (cancel one run, cancel by caller, cancel before session discard, shutdown dispose) and `src/harness/delegation/run-registry.ts` (owned-record, direct-child, and dispose lookups); the MCP action, harness-manager close, and remote process disposal wiring stay with the subplans that own those sources.

5. Extend `src/harness/delegation/run.test.ts` with the cancellation cases below, using the fake child and a fake workspace that can be held pending or resolved late.

6. Update `product/specs/harness.md` beside the delegated run sections with the cancellation behavior: cancelling stops a provisioning or paused run, caller tab close and session end cancel outstanding children, a closing parent cascades to its descendants, shutdown cancels everything, and a repeated cancel returns the existing terminal status unchanged.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/delegation/run.test.ts`:

- Cancelling a provisioning run settles `cancelled` and cancels the pending workspace request; the child never spawns.
- A workspace that resolves after the cancellation is released and creates no tab.
- Cancelling a paused run settles `cancelled` and clears its pending resume.
- Closing the caller tab cancels its outstanding children, including one that is provisioning.
- Ending the caller session cancels and then discards its records.
- Server shutdown cancels every outstanding run.
- Closing a parent cancels its child and its grandchild through the direct caller links.
- A repeated cancel returns the same terminal status and leaves the result unchanged.
- A run whose caller aborted an unrelated ACP prompt stays live, matching the preserved subagent behavior.

## Out of scope

- Deadline expiry, which is a separate settlement source (subplan `harness-delegation-4-deadline-result-wait.md`).
- The remote reconnect grace window, which delays rather than replaces cancellation (subplan `harness-delegation-23-remote-reconnect.md`).
- Prompt delivery after a run is settled (subplan `harness-delegation-15-delivery.md`).
- The MCP action schema for `cancel` (subplan `harness-delegation-8-harness-tool.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the new test file and confirm by inspection that every cancellation case ends with exactly one terminal status, that the fake workspace is released at most once, and that no case leaves a pending promise or timer behind.

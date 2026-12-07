# Harness delegation 23: keep remote runs through the reconnect window or cancel them

**Complexity: 5/10** — ~110 added lines across 4 remote files, 5 requirements, 7 scenarios (p=5.36).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-22-remote-child-projection.md`.

## Goal

A remote caller can lose its link or detach while its children are still running. The existing remote MCP reconnect window already defines how long a call may wait: 60 seconds. This subplan applies the same window to outstanding delegated runs, refuses new launches while the link is down, keeps existing runs usable on their host, and reconciles the child set when the caller comes back.

## Requirements

1. A lost remote link or Detach gives outstanding runs the existing 60-second remote MCP reconnect window. They keep running if the original caller reconnects inside the window and are cancelled if it expires. (Source requirement 13.)
2. During the window, a new launch is refused with `invalid_state` and `Remote caller is disconnected.` Existing runs remain readable, answerable, and cancellable on the same host. (Source requirement 40.)
3. Explicit caller close, caller process exit, or server shutdown cancels outstanding children, including children that are provisioning or paused. (Source requirement 12, remote case. The local sources are in subplan `harness-delegation-3-cancellation-lifecycle.md`.)
4. Closing a parent cascades cancellation to its descendants through their direct caller relationships. (Source requirement 28, remote case.)
5. The authoritative set of children is reconciled on Attach. (Source design decision “Ordered updates on the caller's existing SSH channel.”; projection is in subplan `harness-delegation-22-remote-child-projection.md`.)

## Design decisions

- **Reuse the existing window, not a new timer.** `FarSideMcp` already holds `GRACE_MS = 60_000`, starts the window when the link drops even with no call pending, and replays waiting calls on reconnect (`src/remote/serve-mcp.ts:17`). The run service observes the same link state through `RemoteProcesses.linkChanged`, so one outage has one deadline.
- **The window delays cancellation; it does not suspend the run.** A run keeps executing on its host while the link is down. Reconnect restores visibility. Expiry cancels the run through the ordinary cancellation path.
- **Detach is an outage.** A deliberate Detach starts the same window as a lost transport, per the source.
- **Admission reads the link state.** The launch check is the same admission hook as the local one, with the disconnected reason substituted. It refuses before a record is created.
- **Existing runs stay usable on the host.** Read, answer, and cancel are dispatched by the far-side owner from subplan `harness-delegation-21-remote-dispatch.md`, so a near-side link loss does not disable them.

## Preserved behavior

None found. The existing remote MCP grace behavior for calls is unchanged and is reused.

## Assumptions

None found beyond the source's own wording.

## Existing functionality

1. `src/remote/serve-processes.ts:136` defines `linkChanged`, which already carries the loss timestamp from `RemoteServer` to `FarSideMcp`. Observe the same signal for runs.
2. `src/remote/serve-detach.ts:113` `detach` and its attach path drive the same link change for a parked session. Detach follows the ordinary outage rule.
3. `src/remote/serve-mcp.ts:121` `linkChanged` starts and stops the 60-second grace and `expirePending` fails waiting calls at its end. Mirror its deadline rather than duplicating the constant.

## Implementation steps

1. Record the link loss timestamp on the run service when `linkChanged` reports an outage, and clear it on reconnect.
2. On reconnect inside the window, resume event delivery and the Attach reconciliation. On expiry, cancel every run whose caller is the disconnected session.
3. Add the disconnected refusal to the launch admission path with the exact message.
4. Cancel runs on explicit caller close, process exit, and shutdown, and cascade from a closing parent.
5. Extend `src/remote/serve-processes.test.ts`, `src/remote/serve-mcp.test.ts`, and `src/remote/attach.test.ts` with the cases below.

Scope additions found while implementing:

- `src/harness/delegation/run-link.ts` (new) owns the remote caller's link window: it records the outage timestamp shared with the far-side MCP endpoint, reports whether a launch is refused, and cancels the outstanding runs when the window expires. It is a module of its own so the host-independent run service stays under the 200-line production limit.
- `src/harness/delegation/run-service.ts` carries the link state that admission reads and exposes the all-runs cancellation the window's expiry uses.
- `src/harness/delegation/run-record.ts` receives `recordedChild`, the recorded child-identity helper extracted from the run service so the added link state keeps the service under the 200-line production limit.
- `src/harness/delegation/admission.ts` is the admission hook: while the link is down it refuses a launch with `invalid_state` and the disconnected reason before any record exists.
- `src/harness/delegation/caller-writes.ts` holds and resumes the caller terminal's queued writes with the link, so event delivery resumes on reconnect rather than being lost during the window.
- `src/remote/serve-delegation.ts` owns the link window on the far host, forwards the process table's link changes to it, and disposes it with the run host.
- `src/remote/serve-processes-types.ts` carries the link-change entry point on the run host contract.
- `src/remote/serve-processes.ts` forwards its link changes to the run host beside the MCP endpoint.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/remote/serve-processes.test.ts`, `src/remote/serve-mcp.test.ts`, and `src/remote/attach.test.ts`:

- A launch attempted while the link is down is refused with `invalid_state` and `Remote caller is disconnected.`
- A run keeps running through a link loss and a reconnect inside 60 seconds.
- An expiry after 60 seconds cancels the outstanding run and releases its workspace.
- A Detach behaves like a lost link.
- Existing runs can be read, answered, and cancelled on the host while the link is down.
- Attaching after reconnect reconciles the child set with no duplicate.
- Closing the caller cancels its children; closing a parent cancels its grandchild.

## Out of scope

- The frame and projection definitions (subplans `harness-delegation-19-remote-frames.md` and `harness-delegation-22-remote-child-projection.md`).
- The ordinary MCP call grace behavior (existing, unchanged).
- The local cancellation sources (subplan `harness-delegation-3-cancellation-lifecycle.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the source plan's end-to-end check in a scratch project. Start an MCP-enabled Codex tab and call `harness` with `action` `launch`, `harness` `claude`, and `command` `Use question with audience caller to ask me which greeting to use. Return my answer through harness complete.` Delay the scratch clone and confirm the receipt arrives while the child is provisioning and focus stays in the original tab. Read `list` and `status`, answer the child's question with `hello`, and confirm the child completes, its tab and workspace close, the caller receives one terminal event, and `result` and `harness://runs/<runId>` return `hello` after close. A duplicate child, changed focus, repeated terminal event, or unreadable retained result fails the check.

Repeat with an attached remote caller. Drop the SSH channel before completion and reconnect within 60 seconds to verify the same run resumes visibility. Drop the link again for longer than 60 seconds with another child still outstanding to verify cancellation and workspace release. Run the basic scenario from each caller type against each child type. Use observer fixtures for long usage-limit waits and verify that each provider actually selects the requested model and effort before its first child prompt.

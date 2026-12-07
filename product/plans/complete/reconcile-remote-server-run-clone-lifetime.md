# Reconcile the remote server spec's run-clone lifetime statements with the reconnect-window cancellation

**Complexity: 1/10** — spec-only reconciliation: no production lines or files, 4 documentation requirements (p=2.71)

## Goal

`product/specs/remote-server.md` now documents that a lost link or an intentional Detach starts a shared 60-second reconnect window, after which every outstanding delegated run is cancelled and its run clone released. Two older paragraphs still state the opposite for run clones: the channel-lifetime paragraph says additional run clones are "never released when a channel ends", and the Run clones section concludes that a far side outliving a lost channel keeps its run clones on disk until it shuts down. This plan reconciles both paragraphs with the delegated-run behavior the spec already documents and the code implements, while keeping the statements that remain true: the far-side workspace and clone service keep running while the session is parked, and whatever is still owned at shutdown is drained there.

## Requirements

1. The channel-lifetime paragraph no longer claims additional run clones are never released when a channel ends. It says a delegated run's leased clone is released when the reconnect window expires and the run is cancelled, while clones not held by a delegated run stay owned through a detach and drain at shutdown.
2. The Run clones paragraph keeps the true statement that a detached far side does not stop the clone service, cancel its pending clones, or release its ready ones on its own account, but no longer concludes that every run clone stays on disk until shutdown. It names the delegated run host's separate 60-second window, which cancels outstanding runs and releases their clones.
3. Both paragraphs agree with the existing "Delegated runs on the far side" paragraph and with the code: a lost link or Detach starts the shared 60-second window; expiry cancels every outstanding run; a clone still provisioning is cancelled through its workspace request, and a ready one is released after its child stops.
4. The spec stays behavior prose: no code identifiers, file paths, or implementation details are added.

## Design decisions

- Reconcile in place instead of adding a section. Both statements live in paragraphs that already own their topic (channel lifetime, run-clone service), and "Delegated runs on the far side" already owns the reconnect-window contract, so each paragraph gets a short qualification and a cross-reference rather than a duplicate explanation.
- Attribute the release to the delegated run host, not to the clone service. The clone service itself keeps running while parked; the release happens because the run host cancels the run, which cancels a pending workspace request or releases a ready lease once the child stops.
- Keep "drained at shutdown" for whatever is still owned. Shutdown still stops admission, drains, and removes everything the workspace owner holds; only delegated-run leases are released earlier.
- Avoid the seven-day detached-peer wait in the rewritten sentences. That wait governs the parked workspace and session, not the delegated run's reconnect window, and mixing them is what produced the contradiction.

## Preserved behavior

1. The far-side workspace and clone service keep running while the session is parked, and a detached far side does not stop the service or cancel pending clones on its own account. Stated at `product/specs/remote-server.md:1084`; implemented by the shutdown-only drain in `src/remote/serve-run-clones.ts`. No test pins the parked-service behavior directly, so the spec statement itself must remain.
2. A ready delegated child's clone is never removed under a live child: the lease is released only after the child has stopped. Pinned by `src/remote/serve-processes.test.ts` "releases a ready lease exactly once after its child stops".
3. A provisioning run whose reconnect window expires is cancelled and its clone released, even when the clone becomes ready afterwards. Pinned by `src/remote/serve-processes.test.ts` "cancels a provisioning run and releases its clone when the reconnect window expires".
4. A cancelled run whose clone never started releases and removes nothing. Pinned by `src/remote/serve-processes.test.ts` "releases nothing for a cancelled run whose clone never started".
5. Teardown cancels an unfinished reservation and leaves no clone tracked. Pinned by `src/remote/serve-processes.test.ts` "cancels an unfinished reservation on teardown and leaves no clone tracked".

## Assumptions

1. `src/harness/delegation/run-link.ts:3` defines `REMOTE_RECONNECT_WINDOW_MS = 60_000`, and `RunLink.changed` (lines 26-42) starts the timer on a disconnect and expires it at the deadline.
2. `src/remote/serve-delegation.ts:89` wires expiry to `this.service.cancelAll(REMOTE_CALLER_DISCONNECTED_REASON)`, and `linkChanged` at line 115 forwards both a lost transport and a Detach.
3. `src/harness/delegation/run-lifecycle.ts:150-154` cancels a pending workspace request on settlement, and `src/remote/serve-delegation-launch.ts:79` maps that cancel to `runClones.release(label)`.
4. `src/remote/serve-delegation-launch.ts:144-153` releases a ready lease after the child stops, called from `processFinished` at line 61.
5. `product/specs/remote-server.md:1101` already documents expiry cancellation and clone release for delegated runs, so the fix only needs to bring the other two paragraphs into agreement with it.

## Existing functionality

1. `product/specs/remote-server.md` "Delegated runs on the far side" already documents the shared 60-second window, the held caller writes, and expiry cancellation; reuse its wording and link to it.
2. `product/specs/remote-server.md` "Run clones" already documents release semantics: release hides the clone and cancels startup before waiting, a ready clone is removed once, and repeated releases share that removal. Reuse its terms (release, provisioning, ready clone) instead of introducing new ones.
3. `RunLink` in `src/harness/delegation/run-link.ts` is the single shared window definition for the far-side MCP endpoint and the run host, so no new behavior or mechanism is introduced by this fix.

## Implementation steps

1. Edit the channel-lifetime paragraph at `product/specs/remote-server.md:566`. Replace "never released when a channel ends" with a statement that clones not held by a delegated run stay owned through a detach and drain at shutdown, while a delegated run's leased clone is released when the shared 60-second reconnect window expires and the run is cancelled, cross-referencing "Delegated runs on the far side".
2. Edit the Run clones paragraph at `product/specs/remote-server.md:1084-1086`. Keep the clone service's parked behavior, then replace the unconditional "keeps its run clones on disk until it shuts down" conclusion with the delegated run host's separate window: a lost link or Detach starts it, expiry cancels the outstanding runs, a clone still provisioning is cancelled, and a ready one is released once its child stops.
3. Run `$janissary/scripts/run.mjs check-diff`. This is a documentation-only change, so the gate should report nothing to lint or test; investigate anything it does report.
4. Read the two edited paragraphs together with "Delegated runs on the far side" and confirm no sentence contradicts another or claims a detached far side keeps delegated run clones until shutdown.

## Tests

Documentation-only plan with no code changes, so no new tests. Verify by reading `product/specs/remote-server.md`: no remaining statement says run clones are never released without the delegated-run qualification, both edited paragraphs agree with "Delegated runs on the far side", and every preserved-behavior statement above is still present and true. The existing `src/remote/serve-processes.test.ts` run-host lease tests stay green under `check-diff`.

## Out of scope

- Any change to `src/` behavior or tests; the code already implements the documented lifetime.
- The seven-day detached-peer wait in "Lifecycle and cleanup": it governs the parked workspace and session, not the delegated run's reconnect window.
- User and developer documentation under `documentation/`, which is owned by `update-documentation.md`.
- Other specs, such as `product/specs/harness.md`, that describe the run host from the caller's side.

## Verification

Run `$janissary/scripts/run.mjs check-diff`: with no code changes it should report nothing to lint or test. Then read `product/specs/remote-server.md` sections "Lifecycle and cleanup", "Run clones", and "Delegated runs on the far side" and confirm all three describe one run-clone lifetime. The edit is incomplete if any of the three still contradicts another, or if a paragraph still claims a detached far side keeps delegated run clones until shutdown.

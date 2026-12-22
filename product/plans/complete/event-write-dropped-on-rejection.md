# Treat a rejected event paste or Enter as a dropped write

**Complexity: 2/10** — ~1 added line in 1 file, 3 requirements, 5 test scenarios (p=3.67)

## Goal

The idle-badge suppression plan says a dropped write rechecks the caller without restarting the debounce, and that only a successful Enter marks a delivery. Caller-queue event writes broke that rule: they called `typeIntoHarness` without rejection detection, so when a live PTY writer reported a failed paste or Enter by returning `false`, the event counted as delivered. The caller then waited for two fresh ready captures instead of badging its standing prompt. The tests for the rule only simulated a throw, which production writers never raise. This fix gives event writes the same rejection rule question writes already have, and pins it with tests that use the production return-value contract.

## Requirements

1. An event write whose paste the caller's PTY rejects by returning `false` is dropped. It sends no Enter, and its `outstanding-changed` event carries no `delivered` ("a rejected PTY write" must not count "as a successful delivery").
2. An event write whose Enter the caller's PTY rejects by returning `false` is dropped, and its `outstanding-changed` event carries no `delivered`.
3. After a dropped event write, a hidden caller already standing at a ready prompt is badged without fresh captures, locally and on a far host ("a dropped write rechecks without restarting the debounce").

## Design decisions

- `CallerWriteQueue.tick` passes rejection detection to `typeIntoHarness` for every queued write, rather than only for entries with an `onFailure` callback. Grounded in Assumption 1 and the entry's proposal.
- `onFailure` stays the per-question release hook only. Event writes keep passing none.
- A throwing writer stays handled by the existing `catch` in `tick` and in `typeIntoHarness`'s delayed Enter, and one throwing variant stays in each changed suite.

## Preserved behavior

1. A rejected caller-question paste or Enter still releases the question before notifying. Regression to prevent: the question staying pending after a failed write. Pinned by "releases an events-off question before notifying on local %s failure" in `src/harness/delegation/delivery.test.ts`.
2. A successful event write still publishes `delivered: true` and waits for fresh ready captures. Regression to prevent: the badge firing on the prompt that preceded the event. Pinned by "holds a terminal event through delivery or a failed paste (failure: none)" in `src/harness/busy-status.test.ts`.
3. A failed run-outstanding write still clears the write slot. Pinned by "reports a failed $failure after clearing the write slot" in `src/harness/delegation/run-outstanding.test.ts`.
4. Writers without a rejection result (`void`) still submit. Pinned by `src/harness/input.test.ts`.

## Assumptions

1. `src/harness/input.ts:46` already skips the delayed Enter and finishes unsubmitted on a rejected paste when detection is on: "`if (pty.input(ptyId, payload) === false && detectRejection)`".
2. `src/harness/input.ts:54` treats a rejected Enter as unsubmitted only with detection on: "`submitted = pty.input(ptyId, '\r') !== false || !detectRejection;`".
3. `src/pseudoterminal-manager.ts:130` `input` returns the session write's result, so a real writer's `false` reaches `typeIntoHarness`.

## Existing functionality

1. `CallerWriteQueue.finish` in `src/harness/delegation/caller-writes.ts` already publishes `outstanding-changed` without `delivered` for an unsubmitted write. It needs no change.
2. The local question-failure test in `src/harness/delegation/delivery.test.ts` already drives a real `PseudoterminalManager` over a mocked `spawnPty`. The new event test reuses that setup.

## Implementation steps

1. In `src/harness/delegation/caller-writes.ts`, pass `true` as `typeIntoHarness`'s `detectRejection` argument in `CallerWriteQueue.tick`. Build with `$janissary/scripts/run.mjs check-diff`.
2. Update the tests listed below. Build with `$janissary/scripts/run.mjs check-diff`.
3. State in `product/specs/harness.md` that a rejected paste or Enter drops the terminal write.

## Tests

- `src/remote/serve-processes.test.ts`: "rechecks an idle caller when its last event write fails" runs for a thrown paste, a rejected paste and a rejected Enter, and checks that the standing ready prompt is badged.
- `src/harness/busy-status.test.ts`: "holds a terminal event through delivery or a failed paste" adds a rejected-paste variant that is badged without fresh captures, and keeps the thrown variant.
- `src/harness/delegation/delivery.test.ts`: "publishes no delivery when a local event Enter is rejected" drives a real `PseudoterminalManager` and checks that no `outstanding-changed` event carries `delivered: true`.

## Out of scope

Writers that neither throw nor return `false` on failure. Other `typeIntoHarness` callers, such as scheduled commands and `send`.

## Verification

Run `npm --silent run check:diff -- --quiet`. The new rejected-write cases fail without step 1 and pass with it.

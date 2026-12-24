# Restart a paused keep-alive countdown after a real turn too quick to be seen busy

**Complexity: 2/10** — ~25 added production lines, 1 production file edited, 4 requirements, 4 scenarios (p=4.31)

## Goal

Make a paused keep-alive countdown restart when the harness's next real turn ends even when that turn finishes before any capture is classified busy, so submitting a held draft and letting its quick reply finish returns the icon to green instead of leaving keep-alive paused indefinitely. This removes the recorded pull-request backlog entry on PR #2725 and makes the harness spec's existing promise true for the common quick-reply case.

## Requirements

1. After a ping is dropped to `paused`, a counted real submission followed by a turn that ends with no busy-classified capture reactivates keep-alive to `active` and restarts the countdown from that turn's committed ready point, matching "Keep-alive then stays paused until the harness's next real turn ends, which restarts the countdown" in `product/specs/harness.md`.
2. The unobserved turn counts as ended only on committed ready evidence: repeated not-busy feeds after the submission reach the same two-capture readiness the busy tracker commits, so a single ready-classified capture between submission and any working screen does not by itself reactivate or re-arm.
3. Gate, parked, and usage-limit capture facts do not count toward that committed ready evidence, so a submission that stops at one of those screens does not restart a paused countdown from those facts alone.
4. A busy-classified stretch still classifies and ends exactly as today: the pending unobserved record is discarded when a busy feed arrives, keep-alive turns remain quiet, and the limit still ends keep-alive permanently.

## Design decisions

- Track the unobserved turn inside `createKeepAlive` in `src/harness/keep-alive.ts`, the one module both the local busy handler and the far-side remote detection already feed, rather than adding a submission feed to either caller.
- Record the pending unobserved turn in `recordCountedSubmission` only while the harness is not committed busy and only for a submission with content or from an automated writer, because a submission during a committed busy stretch is already classified by the busy flip that opened that stretch and a bare Enter with no content starts no turn to end.
- End the unobserved real turn through the existing `endTurn('real')` path after two repeated not-busy feeds with clean capture facts, mirroring `BusyTracker`'s two-consecutive-ready debounce without changing busy, unread, or badge decisions.
- Discard the pending record on any actual busy flip, including a busy-to-ready flip that `endTurn` already handles, and reset its ready count to zero when gate, parked, or usage-limit facts are the latest capture facts, so those screens neither count toward the end nor leave a stale count behind.

## Preserved behavior

1. A sent ping with no following busy stretch still drops to `paused`, clears its pending classification, and a later busy-classified real turn restarts the countdown. Pinned by `src/harness/keep-alive.test.ts` "drops a sent prompt with no busy stretch, clears its pending classification, and a late real turn restarts a paused countdown".
2. Gate and usage-limit facts while paused still restart nothing on their own. Pinned by `src/harness/keep-alive.test.ts` "restarts nothing from gate or usage-limit facts while paused".
3. An observed busy-to-ready real turn still restarts the countdown before the due tick. Pinned by `src/harness/keep-alive.test.ts` "restarts the countdown when a real turn ends before the due tick".
4. Keep-alive turn classification, the quiet finish, and the badge baseline are unchanged for busy-classified stretches. Pinned by `src/harness/busy-status.test.ts` "leaves a badged tab badged from the first busy capture of a real module keep-alive turn".

## Assumptions

1. A counted submission is exactly what `recordCountedSubmission` already records for the user's counted Enter and for automated `prompt-submitted` events not consumed as the ping's own: `src/harness/keep-alive.ts:103` `function recordCountedSubmission(): void {`.
2. Reactivation from `paused` today happens only in `endTurn` on a busy-to-ready edge: `src/harness/keep-alive.ts:211` `if (kind === 'real') {` under the `paused` branch.
3. Both callers feed committed busy after every capture, including repeats: `src/harness/busy-status.ts:263` `keepAlive?.onCommittedBusy(tracker.current());` and `src/remote/serve-processes-detect.ts:113` `keepAliveHandle?.onCommittedBusy(tracker.current());`.
4. Ready commits require two consecutive ready captures in `BusyTracker.observe`: `src/harness/busy-status.ts:95` `} else if (this.pendingReady) {`.
5. The busy feed is ignored when it repeats the current committed value today: `src/harness/keep-alive.ts:275` `if (busy === committedBusy) return;`.

## Existing functionality

1. `createKeepAlive` in `src/harness/keep-alive.ts` already owns submission counting, committed-busy turns, capture facts, and the `paused` to `active` transition in `endTurn`; the fix extends that module only.
2. `busyStatusHandler` in `src/harness/busy-status.ts` and `buildHarnessDetection` in `src/remote/serve-processes-detect.ts` already feed every capture's committed busy value to the module, so the repeated not-busy feeds the fix counts already arrive locally and remotely with no caller change.
3. `BusyTracker` in `src/harness/busy-status.ts` already defines committed ready as two consecutive ready captures; the fix mirrors that count inside the keep-alive module instead of changing the tracker.

## Implementation steps

1. In `src/harness/keep-alive.ts`, add the pending-unobserved-turn record, set it from `recordCountedSubmission` for a content or automated submission while not committed busy, count repeated clean not-busy feeds in `onCommittedBusy`, discard the record on a busy flip, reset its count on gate, parked, or usage-limit facts, and call `endTurn('real')` when the count commits, extracting the counter into `src/harness/keep-alive-unobserved.ts` because `keep-alive.ts` is at the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the regression cases named under Tests to `src/harness/keep-alive.test.ts` and `src/harness/busy-status.test.ts`, simulating a real turn with no busy-classified capture through the real module and handler. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Clarify the Keep-alive section of `product/specs/harness.md` so the paused-restart sentence names a real turn that finishes too quickly to be seen working. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No new surface: the existing keep-alive metadata flag is plain while `paused` and green while `active`, so the fix changes only when that existing flag returns to green after a quick real turn ends and the countdown restarts.

## Tests

1. `src/harness/keep-alive.test.ts`: after a draft-held drop to `paused`, submit the held draft, feed no busy value, feed one not-busy value and assert still `paused`, feed a second and assert `active` and that the next ping comes one interval after that commit rather than before it. Requirement 1 and 2.
2. `src/harness/keep-alive.test.ts`: a depended case where gate facts arrive instead of clean ready feeds after the submission and assert `paused` is unchanged. Requirement 3.
3. `src/harness/busy-status.test.ts`: drive the real `createKeepAlive` through `busyStatusHandler` with a held draft dropping to `paused`, then the submitted draft's turn represented only by ready captures with no busy-classified capture, and assert the module reports `active`. Requirements 1 and 2 through the local handler. The far-side counterpart in `src/remote/serve-processes.test.ts` drives the same held-draft drop and ready-only turn through `RemoteProcesses` and asserts the `active` state frame.
4. Preserved behavior named above keeps passing through the existing cases, including the busy-classified late real turn and the quiet keep-alive turn. Requirement 4.

## Out of scope

- Any change to `BusyTracker` busy, ready, unread, recap, delegation, or badge decisions, to the capture cadence, or to either caller's feed sites.
- Reactivating from `ended`, sending a catch-up ping, or changing the one-minute drop windows and the limit.
- The other entries in `product/backlog/pull-request.md`, the pull request title and description, and merging or closing the pull request.
- User and developer documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`; help pages change only if they describe the changed behavior inaccurately.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after the implementation, after the tests, and after the spec change. Then confirm the new cases fail without the `keep-alive.ts` change by the paused assertion they make, and read the Keep-alive section of `product/specs/harness.md` to confirm it promises that a real turn ending restarts a paused countdown including a turn too quick to be seen working, with the pull request still open on `feat/harness-keep-alive` after publication.

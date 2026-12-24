# Exercise the pre-observe busy feed's gate and parked exclusions with a keep-alive module attached

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 4 requirements, 4 scenarios (p=3.31)

## Goal

Close the test gap named in the pull-request backlog entry: the local busy handler's pre-observe feed fires only on a busy-classified capture that is neither a permission gate nor parked, but no existing case drives a busy-classified gate or parked capture through `busyStatusHandler` with a keep-alive module attached, so either exclusion could be dropped without a failure. This is a test-only repair; no production behavior changes.

## Requirements

1. With a keep-alive handle attached, a busy-classified gate capture reaches the module only through the existing after-report feed: `onCommittedBusy` is called exactly once, with `false`, and never before observing with `true`. Dropping the gate exclusion from the pre-observe condition fails this case.
2. With a keep-alive handle attached, a busy-classified parked capture likewise reaches the module only through the after-report feed: exactly one call, with `false`, and no pre-observe `true` feed. Dropping the parked exclusion fails this case.
3. With a real keep-alive module whose ping is awaiting classification, an intervening busy-classified gate capture does not consume that classification: the following busy stretch classifies keep-alive from its first capture, the raised badge survives, and the plain finish raises no second badge.
4. With a real keep-alive module whose ping is awaiting classification, an intervening busy-classified parked capture likewise does not consume that classification, and the following busy stretch shows the same keep-alive badge behavior.

## Design decisions

- Extend the stub-handle helper in `src/harness/busy-status.test.ts` so a case can pass an explicit `CaptureObservation` to the handler instead of always deriving one through `detectCapture`; production detection has no resumer in that helper, so `parked` cannot be produced there, while the gate case keeps using the real `detectCapture` reading of the gate frame.
- Add one parameterized stub case over the gate and parked variants, asserting the exact feed count, argument, and tab-busy state at feed time, mirroring the existing positive busy case's assertions so each exclusion is pinned by the same tight matcher that pins the classify-busy half.
- Add one parameterized real-module case over the same two variants, reusing the existing real-module setup (counted real turn badges the tab, countdown arms, ping lands) and injecting the variant capture between the ping landing and its busy stretch; a wrong pre-feed would consume the pending classification and flip the module busy-to-ready within that one capture, so the stretch would classify real and clear the badge. Each variant runs on a fresh module and tab, disposed and timer-restored in a finally block like the existing real-module case.
- Change no production code, spec, or help page: `product/specs/harness.md` already states that a keep-alive turn's marked busy transition leaves the badge in place, and no command, flag, or key binding changes.

## Preserved behavior

1. A plain busy capture still feeds committed busy before observing and again after reporting, and a ready capture with an undefined transition still feeds after reporting. Pinned by `src/harness/busy-status.test.ts` "classifies a keep-alive turn from its first busy capture and feeds committed busy around reporting, including an undefined transition", which must keep passing.
2. A badged tab stays badged from the first busy capture of a real module keep-alive turn. Pinned by `src/harness/busy-status.test.ts` "leaves a badged tab badged from the first busy capture of a real module keep-alive turn", which must keep passing.
3. A stretch classifies keep-alive only from its busy flip until its ready edge, consuming the pending ping classification at that flip. Pinned by `src/harness/keep-alive.test.ts` "classifies stretches: false before and between, true through a keep-alive stretch, false for the next unsent stretch", which must keep passing unchanged.

## Assumptions

1. The pre-observe feed condition is `keepAlive !== undefined && !parked && !gate && classifyBusy(capture, name) === 'busy'`, feeding `onCommittedBusy(true)` before the ask and before `tracker.observe`: `src/harness/busy-status.ts:250` `if (keepAlive !== undefined && !parked && !gate && classifyBusy(capture, name) === 'busy') {`.
2. The after-report feed of the tracker's committed busy state runs on every reached capture: `src/harness/busy-status.ts:263` `keepAlive?.onCommittedBusy(tracker.current());`.
3. The module consumes the pending classification only at a ready-to-busy flip and clears it there: `src/harness/keep-alive.ts:279` `turnKind = awaitingSentAt !== undefined && !otherSubmissionSinceOwn ? 'keepAlive' : 'real';` followed by clearing `awaitingSentAt`, inside `onCommittedBusy`.
4. The module is edge-triggered, so a wrong pre-feed on a gate or parked capture would be followed by the after-report `false` feed ending that stretch within the same capture: `src/harness/keep-alive.ts:275` `if (busy === committedBusy) return;`.
5. The gate frame classifies busy for claude: `src/harness/busy-status.test.ts:109` "does not read the gate's highlighted `❯ 1. Yes` option as a prompt box" expects `classifyBusy` to return `'busy'` for that frame.
6. The handler's observation always carries boolean gate and parked facts: `src/harness/capture/detect.ts:12` `export type CaptureObservation = { gate: boolean; stuck: boolean; parked: boolean; usageLimit: boolean }`.

## Existing functionality

1. `busyStatusHandler` in `src/harness/busy-status.ts:199` is the one local caller that feeds committed busy before and after observing, so the exclusions are pinned there with a stub handle and a real module, mirroring the existing cases in the same describe block.
2. `makeWithKeepAlive` in `src/harness/busy-status.test.ts:751` already records every `onCommittedBusy` argument and the tab's busy state at feed time; extending its handler to accept an explicit observation reuses those assertions for the parked variant.
3. `createKeepAlive` in `src/harness/keep-alive.ts:53` already arms `awaitingSentAt` when a ping lands and classifies at the next busy flip; the real-module cases reuse the existing landed-ping setup rather than new module machinery.

## Implementation steps

1. In `src/harness/busy-status.test.ts`, extend the `makeWithKeepAlive` handler to accept an optional explicit `CaptureObservation`, add the parameterized gate/parked stub case, and add the parameterized real-module case that injects each variant between a landed ping and its busy stretch. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`).
2. Confirm no production file, spec, or help page changes: the spec at `product/specs/harness.md` already states the preserved badge behavior, and this repair changes no behavior those pages describe. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`).

## Tests

- `src/harness/busy-status.test.ts`, stub handle: a busy-classified gate capture and a busy-classified parked capture each produce exactly one `onCommittedBusy` call, with `false`, at a feed time when the tab is not busy (requirements 1 and 2). Removing `!gate` fails only the gate variant; removing `!parked` fails only the parked variant.
- `src/harness/busy-status.test.ts`, real `createKeepAlive` module (requirements 3 and 4): after a counted real turn badges the tab and the ping lands with classification still pending, the gate or parked variant capture leaves `isKeepAliveTurn()` false and the badge up, and the following busy stretch then classifies keep-alive from its first capture — `clearUnread` uncalled, badge preserved, plain finish raising no second badge. A wrong pre-feed consumes the pending classification during the injected capture, so the stretch classifies real, clears the badge, and fails these assertions.
- Existing suites that pin the preserved behaviors above keep passing unchanged: `src/harness/busy-status.test.ts` (positive pre-feed and real-module cases) and `src/harness/keep-alive.test.ts` (module classification cases).

## Out of scope

- Any production change to `src/harness/busy-status.ts`, `src/harness/keep-alive.ts`, or the capture detection in `src/harness/capture/detect.ts`; the current implementation already applies both exclusions.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- Backlog entries other than the resolved pre-observe busy feed entry, which is removed when this plan completes.

## Verification

1. Run `npm --silent run check:diff -- --quiet` after each implementation step. It must pass.
2. Fault-detection check: temporarily remove `!gate` from the pre-observe condition, rerun the busy-status tests through the diff check, and confirm the gate variants fail while the parked variants pass; restore it, temporarily remove `!parked`, and confirm the parked variants fail while the gate variants pass; restore it and rerun to green. The production file must be byte-identical to its starting state after this check.
3. Reading check: confirm the final diff touches only `src/harness/busy-status.test.ts`, this plan's move to `complete/`, and the removal of the resolved backlog entry (restoring the master skeleton when drained). Any other file is a failure.

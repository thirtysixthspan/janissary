# Classify a keep-alive turn from its first busy capture

**Complexity: 2/10** — ~7 added lines, 1 production file, 4 requirements (p=3.97)

## Goal

Make the first busy capture of a keep-alive turn classify as a keep-alive turn, so the unread badge and any pending idle escalation a quiet turn is meant to preserve survive the moment the turn starts. This repairs recorded entry: "The first busy capture of every keep-alive turn is classified as a plain turn, so the badge and idle escalation a quiet turn is meant to preserve are cleared when the turn starts." The functional spec already promises this behavior; only the local handler's feed order breaks it.

## Requirements

1. The first busy capture of a stretch opened by the module's own ping is observed with `keepAliveTurn` set, emits the marked busy decision (`keepUnread`), and therefore leaves an already-raised unread badge in place instead of clearing it (which is also what cancels a pending idle escalation).
2. That same first busy capture captures `BusyTracker`'s pre-turn baseline before the busy branch resets the recap exemption, so a plain quiet finish still restores the ready baseline (recap exemption and reported unread) held before the turn.
3. Captures that are not busy captures — ready debounce captures, gate captures, and parked captures — reach the module and the tracker exactly as today: no classification is committed for them early, and a stretch made real by another submission between the ping's send and its busy capture still starts plain from its first busy capture.
4. With no keep-alive module, every decision is exactly as today.

## Design decisions

- In the handler returned by `busyStatusHandler` in `src/harness/busy-status.ts`, when a module is present and the capture is a busy capture — not parked, not a permission gate, and `classifyBusy(capture, name) === 'busy'`, mirroring the tracker's own branch order — feed `keepAlive.onCommittedBusy(true)` before asking `isKeepAliveTurn()` and before `tracker.observe`. The module's own busy edge then classifies the stretch it opens (keep-alive only when a ping is awaiting classification with no intervening counted submission) in time for that same capture's decision, and the existing feed of `tracker.current()` after reporting still runs on every capture the handler reaches, where it is a repeat feed for a busy capture because the module is edge-triggered.
- Do not change the meaning of `isKeepAliveTurn()` in `src/harness/keep-alive.ts`: it stays true only from the busy flip that classified a stretch until that stretch's ready edge or a reclassifying submission. Making it answer true for every capture between a ping landing and its busy flip would instead classify the intervening ready, gate, and parked captures as keep-alive captures, which the settled module cases pin as false before the stretch.
- Do not change `BusyTracker` or `applyBusyTransition`: with the flag set on the first busy capture they already emit `keepUnread`, capture the baseline before `resetReady()`, and leave the badge (and so the escalation) alone.
- Change no spec or help page: `product/specs/harness.md` already states that a keep-alive turn's marked busy transition leaves the badge in place and neither cancels nor re-arms a pending escalation, and no command, flag, or key binding changes.
- The remote far-side detection (`harness-keep-alive-11-remote-keep-alive-sending.md`, still ready and unimplemented on this branch) must mirror this feed-before-observe order on a busy capture when it lands; this repair changes only the local handler, the one place the module is fed today.

## Preserved behavior

1. A keep-alive stretch classifies true only from its busy flip until its ready edge or a reclassifying submission, and false before and between stretches. Pinned by `src/harness/keep-alive.test.ts` "classifies stretches: false before and between, true through a keep-alive stretch, false for the next unsent stretch", which must keep passing unchanged.
2. A background harness that finishes real work still gets its unread badge. Pinned by `src/harness/busy-status.test.ts` "badges the tab unread when the debounced ready transition commits", which must keep passing.
3. A marked busy transition leaves a raised badge and its idle escalation deadline unchanged. Pinned by `src/harness/busy-status.test.ts` "keeps a raised badge and its idle escalation deadline across a marked busy transition", which must keep passing.
4. Another submission between a ping's send and its busy flip makes that stretch real from its first capture. Pinned by `src/harness/keep-alive.test.ts` "makes the stretch real from its first capture when another submission lands between send and busy", which must keep passing unchanged.

## Assumptions

1. The handler asks before observing and feeds only afterwards today: `src/harness/busy-status.ts:247` `const keepAliveTurn = keepAlive?.isKeepAliveTurn();` precedes `tracker.observe(...)`, and `keepAlive?.onCommittedBusy(tracker.current())` runs after `report(transition, needsUser)`.
2. The module classifies a stretch only at its busy edge: `src/harness/keep-alive.ts:279` `turnKind = awaitingSentAt !== undefined && !otherSubmissionSinceOwn ? 'keepAlive' : 'real';` inside `onCommittedBusy`, consuming `awaitingSentAt`.
3. The module is edge-triggered, so feeding the same busy value twice changes nothing the second time: `src/harness/keep-alive.ts:275` `if (busy === committedBusy) return;`.
4. The tracker decides gate or parked before busy, and busy via `classifyBusy`: `src/harness/busy-status.ts:85` `if (parked || permissionGate) {` ahead of `classifyBusy(capture, harnessName) === 'busy'` at line 91, with the busy branch capturing the baseline before `this.resetReady()` at lines 73-80 and 92.
5. A plain busy transition clears the badge, and a marked one does not: `src/harness/busy-status.ts:185` `if (!transition.keepUnread) managers.tab.clearUnread(label);` in `applyBusyTransition`.
6. The handler's observation always carries boolean gate and parked facts in production: `src/harness/capture/detect.ts:12` `export type CaptureObservation = { gate: boolean; stuck: boolean; parked: boolean; usageLimit: boolean }`, so `!parked && !gate` mirrors the tracker's permission-gate branch for handler purposes.
7. No existing case drives the real module through the handler, so the ask-before-feed order is unpinned end to end: `src/harness/busy-status.test.ts` "passes a keep-alive turn into observe and feeds committed busy after reporting, including an undefined transition" uses a stub handle whose `isKeepAliveTurn` is constant.

## Existing functionality

1. `busyStatusHandler` in `src/harness/busy-status.ts:199` is the one local caller that both asks about a turn and feeds committed busy, so the classification timing is fixed there rather than in the module, the tracker, or the capture wiring.
2. `BusyTracker.observe` in `src/harness/busy-status.ts:66` already saves the pre-turn baseline on the first flag-set capture before its branch resets state, emits the marker only on a flag-set busy decision, and restores the baseline at a plain quiet commit; no tracker change is needed.
3. `createKeepAlive` in `src/harness/keep-alive.ts:53` already snapshots a stretch's kind at its busy flip and reclassifies at once on a counted submission; feeding that flip at the busy capture is enough for the first capture to see it.
4. `captureWiring` in `src/harness/capture/wire.ts:52` already feeds the module its gate/parked/usage-limit facts before the busy handler on every capture, so no wiring change is needed.

## Implementation steps

1. In `src/harness/busy-status.ts`, in the handler returned by `busyStatusHandler`, before asking `isKeepAliveTurn()`: when a module is present and the capture is not parked, not a gate, and classifies busy for this harness name, feed `onCommittedBusy(true)`, with a short comment stating that the classification must land before this capture is observed so its busy decision carries the marker and captures the baseline. Keep the existing after-report feed of `tracker.current()` on every reached capture unchanged. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/busy-status.test.ts`, update the stub-handle case "passes a keep-alive turn into observe and feeds committed busy after reporting, including an undefined transition" for the new busy-capture order (the pre-observe feed on a busy capture, the after-report feeds, and the feed on an undefined-transition capture), and add a real-module case that badges the tab through a real turn, lets the module's own ping land, then drives the first busy capture through the handler and asserts the badge survives that capture and the quiet plain finish raises no second badge. Run `$janissary/scripts/run.mjs check-diff`.
3. Confirm `product/specs/harness.md` and `help/` need no change: the spec's Busy/ready status and idle-escalation sentences already state the preserved behavior, and no command, flag, or binding changes. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/busy-status.test.ts`, stub handle (requirement 3's order half): a busy capture feeds `onCommittedBusy(true)` before reporting as well as after it, a ready capture whose transition is `undefined` still feeds the tracker's current busy state after reporting, and the committing ready capture feeds `false` — so dropping the pre-observe feed, or the after-report feed, fails this case.
- `src/harness/busy-status.test.ts`, real `createKeepAlive` module driven through the real handler (requirements 1 and 2): a counted real turn badges the fake tab, the countdown arms, the ping lands after its delayed Enter with `isKeepAliveTurn()` still false, the first busy capture leaves `clearUnread` uncalled and the badge up with `isKeepAliveTurn()` now true through the stretch, and the two ready captures that end it plainly raise no second badge and leave classification false. Against the old order the first busy capture observes plain, clears the badge, and fails the badge assertion.
- Existing suites that pin the preserved behaviors above keep passing unchanged: `src/harness/busy-status.test.ts` (tracker quiet-turn, state-push, and idle-escalation cases) and `src/harness/keep-alive.test.ts` (module classification cases).

## Out of scope

- Any change to `BusyTracker`, `applyBusyTransition`, or the module's classification rules in `src/harness/keep-alive.ts`.
- The remote far-side mirror in `harness-keep-alive-11-remote-keep-alive-sending.md`; it is unimplemented on this branch and must adopt the same order when built.
- Spec or help edits, and backlog entries other than the resolved first-busy-capture entry, which is removed when this plan completes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` after each implementation step. It must pass.
2. Fault-detection check: temporarily remove the pre-observe busy feed, rerun the diff check, and confirm the new real-module case fails at its first-busy badge assertion while the tracker-only quiet-turn cases still pass; restore the feed and rerun to green.
3. Reading check: confirm the final diff touches only `src/harness/busy-status.ts`, `src/harness/busy-status.test.ts`, this plan's move to `complete/`, and the removal of the resolved backlog entry (restoring the master skeleton when drained). Any other file is a failure.

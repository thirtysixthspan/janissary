# Share the per-capture detection step between local and remote harness wiring

**Complexity: 5/10** — ~40 added lines across 3 production files, 7 requirements, 8 test scenarios (p=5.28)

## Goal

The rule deciding what one harness screen capture means for busy, gate, and parked state has two owners today. The local path splits it across `captureWiring()` (the settled-capture skip and feeding the approver and resumer) and `busyStatusHandler()` (deriving gate, stuck, and parked), while the far-side remote path repeats all of it inline in `buildHarnessDetection()`. The backlog item asks to "Share the per-capture detection step between the local harness wiring and the far-side remote detection instead of deriving gate, stuck, and parked twice." This plan extracts that step into one function both sinks call, so a change to when a settled capture still counts, or to what makes a harness stuck or parked, lands once and the same screen reads the same locally and over a remote session. Per the item's proposal risk, only the decision is shared; the local tab writes and the far side's frame sends stay separate.

## Requirements

1. A fresh (not settled) capture is fed to the auto-approver first and then to the auto-resumer, and the approver's answer is the capture's gate decision — "the settled-capture skip and the gate, stuck, and parked inputs to `BusyTracker.observe`".
2. A settled capture is fed to neither the approver nor the resumer, and its gate decision is read from the screen by permission-gate detection.
3. With no approver, the gate decision is read from the screen and the capture counts as stuck.
4. With an approver, stuck follows the approver's stuck state as of this capture.
5. Parked follows the resumer's parked state as of this capture, and is false when no resumer exists.
6. The local capture wiring and the far-side remote detection both obtain gate, stuck, and parked from that one shared function — "instead of deriving gate, stuck, and parked twice".
7. The local handler's tab writes (busy and unread application, the gate-needs-user record, dirty emission) and the far side's `busy-transition` frame sends stay in their own callers — "the extraction must share only the decision and not the reporting".

## Design decisions

- Add one function, `detectCapture`, in a new module `src/harness/capture/detect.ts`, beside `wire.ts`, which already owns "which consumers a harness tab's screen reader feeds, and in what order". It takes the capture, the harness name, and the optional approver and resumer, performs the settled skip and feeding, and returns a `CaptureObservation` with `gate`, `stuck`, and `parked` all resolved. See Assumptions 1–3.
- The backlog entry's proposal puts the helper in `busy-status.ts` and has it call `tracker.observe` too. This plan keeps `tracker.observe` with each caller instead: the far side builds no tracker for a harness with no busy-table entry but still feeds that harness's approver and resumer, and the local busy handler needs the tracker's transition inside its own dot-snapshot bracket. Sharing only the detection step keeps both of those as they are, and placing it beside `wire.ts` keeps `busy-status.ts` free of the approver and resumer types.
- Resolve `gate` inside `detectCapture` (approver answer, else `detectPermissionGate`), so neither caller derives it. `BusyTracker.observe` keeps its own `gate ?? detectPermissionGate(...)` fallback for direct callers; a resolved gate simply bypasses it (Assumption 4).
- `busyStatusHandler` drops its `approver` and `resumer` parameters, and its returned handler takes `(capture, observation)` instead of `(capture, gate?)`. It still computes `needsUser` from the observation, because that record is a local-only reporting concern.
- `captureWiring()` calls `detectCapture` once per capture and passes the observation to the busy handler; `buildHarnessDetection()` calls it once per capture and passes the observation to `tracker.observe`.
- The approver and resumer are still fed for harnesses with no busy-table entry, since `detectCapture` runs regardless of whether a tracker exists — the same as both callers do today.

## Preserved behavior

1. The approver runs before the resumer, and both before the busy handler, so busy tracking reads stuck and parked as of the same capture — pinned by `captureWiring` › "feeds an ordinary capture to the approver, then the resumer, then the busy handler" in `src/harness/capture/wire.test.ts`.
2. A settled re-read never reaches the approver or resumer locally — pinned by `captureWiring` › "feeds a settled re-read to the busy handler only".
3. A gate the approver is clearing is not recorded as needing the user, and becomes so once the approver stands down — pinned by "records nothing to answer for a gate auto-approve is clearing" and "records the gate once the approver stands down on it" in `src/harness/busy-status.test.ts`.
4. The ready transition is debounced across captures, including the settle re-read when a harness goes quiet — pinned by "claude 2.1.282: a turn that ends in one burst and then goes quiet commits idle through the settle capture" in `src/harness/busy-status.test.ts` and "commits ready through the settle re-read when the harness goes quiet at its prompt" in `src/remote/serve-processes.test.ts`.
5. Far side with auto-approve off still reports a gate as busy false, unread true — pinned by "injects nothing when auto-approve is off, but still reports busy/ready" in `src/remote/serve-processes.test.ts`.
6. Far side sends no `busy-transition` for a harness with no busy-table entry — pinned by "sends no busy-transition frame for a harness with no BUSY_TABLE entry, and reports it coarsely busy".

## Assumptions

1. Local feeding and the settled skip live in `src/harness/capture/wire.ts:39-43`: `if (!capture.settled) { gate = approver?.onCapture(capture); resumer?.onCapture(capture); }`.
2. Local stuck and parked are derived in `src/harness/busy-status.ts:123,130`: `const parked = resumer?.isParked ?? false;` and `const stuck = !approver || approver.isStuck;`, with the gate defaulted at `src/harness/busy-status.ts:117`: `gate = detectPermissionGate(capture.text, name)`.
3. The far side repeats the same at `src/remote/serve-processes-detect.ts:80-90`, passing `stuck: !approver || approver.isStuck` and `parked: resumer?.isParked ?? false` to `tracker?.observe`.
4. `BusyTracker.observe` at `src/harness/busy-status.ts:53-57` accepts `{ gate, stuck, parked = false }: BusyObservation` and evaluates `gate ?? detectPermissionGate(capture.text, harnessName)`.
5. `detectPermissionGate` at `src/harness/auto-approve.ts:63` returns false for a harness with no gate-table entry, and the gate table and busy table both list exactly claude, codex, and opencode, so resolving the gate eagerly adds no detection work for any harness.
6. `HarnessAutoApprover.onCapture` returns a boolean (`src/harness/auto-approve.ts:130`), `isStuck` is a getter (`:128`), and `HarnessAutoResumer.isParked` is a getter (`src/harness/auto-resume.ts:243`).

## Existing functionality

1. `captureWiring()` in `src/harness/capture/wire.ts:27` — the local consumer ordering; it becomes the local caller of `detectCapture`.
2. `buildHarnessDetection()` in `src/remote/serve-processes-detect.ts:47` — the far-side counterpart; it becomes the remote caller.
3. `BusyTracker` in `src/harness/busy-status.ts:30` — the shared busy/ready decision both callers already reuse; unchanged.
4. `detectPermissionGate` in `src/harness/auto-approve.ts:63` — the screen-based gate fallback `detectCapture` uses.

## Implementation steps

1. Add `src/harness/capture/detect.ts` exporting the `CaptureObservation` type and `detectCapture`. Move the settled-skip comment from `wire.ts` there, since that is now where the rule lives. Add `src/harness/capture/detect.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Change `busyStatusHandler` in `src/harness/busy-status.ts` to drop `approver` and `resumer` and take `(capture, observation)`; update `captureWiring()` to call `detectCapture` and pass the observation; update the helpers in `src/harness/busy-status.test.ts` and the assertions in `src/harness/capture/wire.test.ts` to the new contract. Build: `$janissary/scripts/run.mjs check-diff`.
3. Replace the inline block in `buildHarnessDetection()` with a `detectCapture` call feeding `tracker?.observe`, and update its comment. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

New, in `src/harness/capture/detect.test.ts`:

- Requirement 1: a fresh capture feeds the approver then the resumer, and the observation's gate is the approver's answer (true and false).
- Requirement 2: a settled capture reaches neither consumer, and its gate is read from the screen (a claude permission prompt reads true).
- Requirement 3: with no approver, a gate on screen reads as gate true, stuck true.
- Requirement 4: stuck follows the approver's `isStuck`.
- Requirement 5: parked follows the resumer's `isParked` as of this capture, and is false with no resumer.

Updated: `src/harness/capture/wire.test.ts` asserts the busy handler receives the observation; `src/harness/busy-status.test.ts` helpers build the handler input through `detectCapture` (Requirement 6). Requirement 7 is held by the unchanged local and remote reporting tests named in Preserved behavior.

## Out of scope

- Merging the local tab-write reporting with the far side's frame sends.
- Any change to `BusyTracker`'s own decision, the approver, or the resumer.
- Any user-visible behavior change; no spec or documentation update is expected.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) and confirm lint, typecheck, and the related server tests pass. Then confirm by reading the diff that `src/harness/busy-status.ts` and `src/remote/serve-processes-detect.ts` no longer contain `approver.isStuck`, `isParked`, or a `capture.settled` check, and that `detectCapture` is the only place each appears; any remaining copy means the rule still has two owners.

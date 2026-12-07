# Project held child frames onto the caller side when an attach settles

**Complexity: 4/10** — ~22 added lines, 2 files, 6 requirements (p=4.80)

## Goal

An attach opens a hold window so frames replayed by the far side are not lost before the tabs they belong to are rebuilt. Child frames are held in that window like output, but when the attach settles, `SessionRouter.discardUnclaimed` clears the whole pending buffer, so a child created after the Attach inventory snapshot but before the settlement is dropped: the running child never gets a projected tab and its output and terminal frames go nowhere. The fix hands the still-held child frames to the caller-side projection as the hold closes, so the projection decides what to do with them, while every other held frame is discarded exactly as before.

## Requirements

1. When an attach settles, every child frame still held for a process no tab claimed is delivered to the caller-side projection before the remaining held frames are discarded and the hold closes. From "Project held child frames onto the caller side when an attach settles instead of discarding them."
2. Delivery preserves arrival order, so a created/state/closed sequence for one run reaches the projection in the order the far side produced it.
3. A `child-created` held during an attach and absent from the session-state inventory still produces a projected tab in its caller's group once the attach settles.
4. A held `child-created` followed by a held `child-closed` for the same run creates exactly one tab and closes it, leaving no tab behind.
5. Held non-child frames (output, exit, history, gate, busy, resume) are still discarded at settlement, and a child frame claimed by a registered process listener is still delivered to that listener rather than to the projection.
6. The pending buffer's byte total excludes the claimed child frames, so the remaining budget reflects only the frames still held.

## Design decisions

- `PendingFrames` owns the extraction: a new `claimChildren()` returns every held child frame in arrival order and subtracts their recorded encoded lengths from the byte total in the same single pass, mirroring how `claim(id)` already removes a subset without re-encoding survivors.
- The child-frame type and guard live in `pending.ts`, which is the module that knows the pending frame union, and `sessions.ts` imports them instead of keeping a second copy of the same set.
- `discardUnclaimed` forwards each claimed frame to `handlers.onChildFrame` before `pending.clear()` and before `holding = false`; the hold stays open while the projection creates its tabs, exactly as it stays open while `attach(id, listener)` replays claimed frames.
- The projection needs no change: `RemoteChildTabs` is keyed by run id, ignores lifecycle and terminal frames for a run it does not hold, and closes a projected tab on `child-closed`, so a created/closed pair for a dead child nets out and a live one ends with a tab.

## Preserved behavior

1. A held frame with no listener is still dropped once the hold window closes for `busy-transition`. Pinned by `src/remote/channel/sessions.test.ts` "is dropped once discardUnclaimed closes the hold window"; a regression that kept the hold open or replayed non-child frames would fail it.
2. Held child frames are still delivered to a process listener that registers through `attach` before settlement, in arrival order. Pinned by `src/remote/channel/sessions.test.ts` "holds child frames during an attach and delivers them after the tab registers"; a regression that routed claimed frames to the projection would fail it.
3. The Attach inventory still reconciles the projected set: restores children it names and closes projected children it no longer lists. Pinned by `src/remote/attach.test.ts` "restores two children from the Attach inventory and creates no duplicates on a second attach" and "closes a previously projected child missing from the inventory".
4. The terminal frame still closes a projected tab and releases it exactly once. Pinned by `src/remote/attach.test.ts` "closes the tab and releases it once on the terminal frame".

## Assumptions

1. `src/remote/channel/sessions.ts:119` `discardUnclaimed` currently calls `this.pending.clear()` then `this.holding = false`, so every held frame is lost at settlement.
2. `src/remote/channel/pending.ts:43` `claim(id)` already removes a subset of the buffer and adjusts `this.bytes` by the removed frames' recorded lengths, the pattern `claimChildren` follows.
3. `src/remote/entry-factory.ts:114` wires `onChildFrame: (frame) => managers.remote.childFrame(entry, frame)` for a remote entry, and `src/remote/manager.ts:242` forwards it to `RemoteChildTabs.frame`.
4. `src/remote/child-tabs.ts:24` `frame` dispatches by type and keys the projection by `runId`; `src/remote/child-tabs.ts:91` `closed` ignores a run it does not hold.
5. `src/remote/channel/index.ts:215` sets the channel state to `attaching` when a handshake answers for an existing session id, and `src/remote/channel/index.ts:219` opens the hold in that state; a reconnect in the attach test therefore opens the hold.
6. `src/remote/resume.ts:76` calls `entry.channel.discardUnclaimed()` when an accepted attach is an automatic reconnect (not a resume), so an `attach-result` accepted frame settles the hold in the test.
7. `src/remote/child-tabs.ts:113` places the projected tab in `caller.group`, so a tab projected for caller `work` is in the same group as the setup's `work` tab.

## Existing functionality

1. `src/remote/channel/pending.ts:43` `claim(id)`: removes all held frames for one id and subtracts their bytes. `claimChildren` generalizes its selection from one id to the child-frame family.
2. `src/remote/channel/sessions.ts:100` `attach(id, listener)`: replays claimed frames into a just-registered listener, routing child frames through `this.child(frame)`. The settlement path mirrors this replay for the frames no listener ever claimed.
3. `src/remote/child-tabs.ts:30` `reconcile`: already projects children from the Attach inventory; the held created frame covers the child that arrives after that snapshot.

## Implementation steps

1. In `src/remote/channel/pending.ts`, add and export a `PendingChildFrame` type for the three delegated-child members of `PendingFrame`, a module-level child-frame type guard over `PendingFrame`, and `claimChildren(): PendingChildFrame[]` on `PendingFrames`. The method walks `this.frames` once, pushing child frames to the result in arrival order and other frames to a kept list, subtracting each claimed frame's `bytes` from a local total, then replaces `this.frames` and `this.bytes`. A short comment states why a held child frame leaves the buffer rather than being discarded with it. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/channel/sessions.ts`, replace the local `CHILD_FRAME_TYPES`/`isChildFrame` with the imported guard, and in `discardUnclaimed` iterate `this.pending.claimChildren()` calling `this.handlers.onChildFrame?.(frame)` for each before `this.pending.clear()`, `this.holding = false`, and `this.restoringMcpPtyId = undefined`. Run `$janissary/scripts/run.mjs check-diff`.
3. Extend the delegated child projection suite in `src/remote/attach.test.ts` with the two settlement cases: open the hold by losing and reconnecting the transport, answer `session-state-result` with an empty inventory, deliver `child-created`, settle with `attach-result` accepted, and assert the projected tab exists in the caller's group; then the created/closed pair, asserting one registration, one close, and no leftover tab. Run `$janissary/scripts/run.mjs check-diff`.
4. Add unit cases to `src/remote/channel/sessions.test.ts` (forwarding order at settlement, non-child frames still dropped) and a `src/remote/channel/pending.test.ts` case pinning that `claimChildren` leaves other frames claimable and frees their bytes from the budget. Run `$janissary/scripts/run.mjs check-diff`.
5. Update the version-53 paragraph of `product/specs/remote-server.md` with one sentence describing what happens to held child frames at settlement. No help page describes this, so none changes.

## Tests

- `src/remote/attach.test.ts` (delegated child projection suite):
  - "projects a held child frame the inventory never named when the attach settles" - hold open, empty `session-state-result`, held `child-created`, `attach-result` accepted; the tab exists in the caller group (Requirement 3).
  - "nets out a held created and closed pair into one tab created and closed" - hold open, held `child-created` then `child-closed`, settle; `registerRemotePty` once, `closeTab` once, no tab left (Requirement 4).
- `src/remote/channel/sessions.test.ts`:
  - forwards held child frames to `onChildFrame` in arrival order at `discardUnclaimed`, skipping held non-child frames (Requirements 1, 2).
  - keeps non-child held frames discarded and delivers nothing to the projection after the hold closes (Requirement 5).
- `src/remote/channel/pending.test.ts`:
  - `claimChildren` returns only child frames in arrival order, leaves other frames claimable by id, and reduces the byte total so a later hold does not overflow early (Requirements 2, 6).

## Out of scope

- The spec sentence calling an unknown child frame outside an attach "dropped" (a separate recorded entry).
- Reaping a PTY closed during projection creation, and a dedicated release-path test (separate recorded entries).
- Any edit under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes lint, typecheck, and the related server tests.
- Manual: `npx vitest run src/remote/attach.test.ts src/remote/channel/sessions.test.ts src/remote/channel/pending.test.ts`. Expected: every case passes, including the four preserved-behavior pins. A regression that restored `pending.clear()` without forwarding makes the two attach cases fail with no projected tab; a regression that forwarded non-child frames fails the sessions unit case. A live attach race against a real far side cannot be reproduced reliably in a scratch instance here, so the projection path is verified through the attach test's real channel and projection wiring.

# Define each remote process frame's listener delivery once for the live and attach-replay paths

**Complexity: 4/10** — ~35 added lines across 3 files, 6 requirements, 5 test scenarios (p=5.03)

## Goal

A remote process frame kind is routed in three parallel places today: the type `if` chain in `dispatchSessionFrame`, one live method per kind on `SessionRouter`, and the held-frame replay switch `deliverHeldFrame`. The rule for which listener callback a frame reaches, and whether it is held for a late attach, is written three times per kind, so a kind added to the live path but not the replay path (or the reverse) silently drops that frame after an attach that follows a restart. This refactor collapses the routing into one router entry and one compiler-checked delivery table that both the live path and the attach replay consult, so a new frame kind adds one table row instead of three sites. Behavior does not change.

## Requirements

1. Every process frame kind (`output`, `shell-history`, `gate-event`, `busy-transition`, `resume-event`, `resume-cancel`, `child-created`, `child-state`, `child-closed`, `exit`) enters `SessionRouter` through one routing entry, from the backlog proposal: "replace the per-kind live methods ... and `deliverHeldFrame` with one routing entry that looks the listener up by frame id and, when none is attached and the router is holding, hands the frame to `PendingFrames` unchanged".
2. One table keyed by frame type maps `output` to `onOutput`, `shell-history` to `onHistory`, `gate-event` to `onGateEvent`, `busy-transition` to `onBusyTransition`, `resume-event` to `onResumeEvent`, and `resume-cancel` to `onResumeCancel`, and both the live path and the attach replay consult it ("delivery itself becomes one table keyed by frame type ... which both the live caller and the held-replay claim in `attach` consult").
3. The table carries the replayed flag the caller supplies: `false` on the live path, `true` on the attach replay, for `gate-event` and `resume-event` ("`gate-event` to `onGateEvent` with the replayed flag the caller supplies").
4. The table is typed so that omitting a kind is a compile error ("the compiler sees every kind").
5. `dispatchSessionFrame` claims every process frame kind through the router's single entry and still resolves `capture-reply` through the capture tracker, returning `false` for any other frame ("collapse the per-kind `if` chain into the router's single entry for process frames while leaving the capture-reply arm ... as they are").
6. A `shell-history` frame is delivered live to `onHistory` and, when held during an attach, replayed to `onHistory` on attach (no existing router test pins this kind; the new table must cover it).

## Design decisions

- The single entry is a public `SessionRouter.route(frame: PendingFrame)`. It sends `exit` to the existing exit path and child kinds to the existing child fallback, and for the remaining kinds looks the listener up and either delivers through the table or holds when the router is holding. Requirement 1; the backlog proposal keeps `exit` and the child fallback outside the table.
- `exit` and `child` become private: nothing outside `SessionRouter` calls them once dispatch goes through `route` (only `dispatch.ts` and `sessions.test.ts` call them today, per Assumption 3).
- The delivery table is a mapped `Record` over the delivered kinds (`PendingFrame` minus `exit` and the child kinds), each entry taking the listener, the narrowed frame, and the replayed flag. One small `deliver` function indexes it; it needs a single widening cast because TypeScript cannot correlate the key with the narrowed entry type. Requirements 2–4.
- The held-frame comments on the six removed live methods collapse into one comment above the table explaining why each kind is held for a late attach (a rebuilt tab registers its listener a moment after the replay lands).
- `dispatchSessionFrame` needs a runtime test for "is this a process frame". A guard `isProcessFrame(frame: RemoteFrame): frame is PendingFrame` goes in `pending.ts` beside `isChildFrame`, backed by a `Record<PendingFrame['type'], true>` so the guard's kind list is compiler-checked against the existing `PendingFrame` union, which stays unchanged. Requirement 5.
- `sessions.test.ts` calls the removed per-kind methods directly, so its calls change mechanically to `router.route(...)` with no assertion changes. The backlog proposal expected no test edits; that missed the direct calls.

## Preserved behavior

1. A live gate event reaches `onGateEvent` with `replayed` false; it must never arrive flagged as a replay. Pinned by `SessionRouter — gate-event` › `delivers live to a registered listener`.
2. Frames held during an attach replay in arrival order on attach, with `replayed` true for a gate event; output and gate events must never be reordered. Pinned by `SessionRouter — gate-event` › `is held for an id whose tab is still being built, then delivered on attach, in arrival order alongside output`.
3. A frame for an unregistered id outside an attach is dropped, and once `discardUnclaimed` closes the hold it is dropped too. Pinned by `SessionRouter — busy-transition` › `is dropped once discardUnclaimed closes the hold window`.
4. A resume-cancel held during an attach replays after the resume-event it follows. Pinned by `SessionRouter — resume-cancel` › `is held during an attach and replayed after the resume-event it follows`.
5. A child frame goes to the listener's matching `onChild*` handler, and held child frames no tab claimed go to `handlers.onChildFrame` at settlement in arrival order. Pinned by `SessionRouter — delegated child frames` › `hands held child frames to the projection when the hold is discarded, in arrival order`.
6. An exit frame forgets the spawn, reports `onSessionExit` with the harness classification, then calls the listener's `onExit`. Pinned by `SessionRouter — shell process exit` › `keeps a harness exit classified as a harness`.
7. Output held for an attach is replayed end to end through `RemoteChannel` into the rebuilt tab. Pinned by the held-frame group in `src/remote/channel/index.test.ts` (the `data: 'held'` cases near line 1033).

## Assumptions

1. `src/remote/channel/sessions.ts:62` `function deliverHeldFrame(listener: SessionListener, frame: HeldFrame)` is the only replay switch, called once from `attach` at `src/remote/channel/sessions.ts:103`.
2. `src/remote/channel/pending.ts:17` `export type PendingFrame = Extract<ServerFrame, { type: 'output' | 'exit' | ... | 'child-closed' }>` lists exactly the ten process kinds the router routes.
3. `src/remote/channel/dispatch.ts:9` `dispatchSessionFrame` is the only production caller of the per-kind router methods, and `src/remote/channel/index.ts:221` `if (dispatchSessionFrame(frame, this.router, this.captures)) return;` is its only caller.
4. `src/remote/protocol-frames.ts:333` `export type RemoteFrame = ClientFrame | ServerFrame;` is the frame type dispatch receives.

## Existing functionality

1. `src/remote/channel/pending.ts:23` `isChildFrame` — the precedent for a frame-kind guard backed by a set of types; `isProcessFrame` sits beside it.
2. `src/remote/channel/sessions.ts:204` `private child(frame: ChildFrame)` — the child fallback, reused unchanged by `route` and by `attach`.
3. `src/remote/channel/sessions.ts:217` `exit(frame: ExitFrame)` — the bespoke exit path, reused unchanged by `route`.

## Implementation steps

1. In `src/remote/channel/pending.ts`, add `isProcessFrame` backed by a `Record<PendingFrame['type'], true>`. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/channel/sessions.ts`, replace `HeldFrame` and `deliverHeldFrame` with the delivered-kind type, the delivery table, and `deliver(listener, frame, replayed)`. Add `route(frame: PendingFrame)`, make `exit` and `child` private, delete `output`, `history`, `gateEvent`, `busyTransition`, `resumeEvent`, `resumeCancel`, `childCreated`, `childState`, and `childClosed`, and drop the frame aliases they alone used. `attach` calls `deliver(listener, frame, true)` for non-exit, non-child frames. In the same step, change `src/remote/channel/dispatch.ts` so `dispatchSessionFrame` calls `router.route(frame)` when `isProcessFrame(frame)`, keeping the `capture-reply` arm, and switch `src/remote/channel/sessions.test.ts` calls to `router.route(...)`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/channel/sessions.test.ts`: a `shell-history` frame is delivered live to `onHistory` with its runs, and a held one replays to `onHistory` on attach (Requirements 2, 6). The existing gate-event and resume-event cases cover the replayed flag (Requirement 3).
- `src/remote/channel/dispatch.test.ts` (new): `dispatchSessionFrame` routes each of the ten process kinds to `router.route` and returns `true`, resolves a `capture-reply` through the tracker and returns `true`, and returns `false` without routing for a non-process frame such as `filesystem-event` (Requirements 1, 5).
- Requirement 4 is enforced by the typecheck in `check-diff`.

## Out of scope

- The `PendingFrame` union itself, `PendingFrames`, `attach`'s exit handling, `detach`, `discardUnclaimed`, and `dispatchNavigatorFrame`.
- Any change to which frames are held or when the hold opens or closes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the `sessions`, `dispatch`, and channel `index` tests pass. Then read `src/remote/channel/sessions.ts` and confirm the six delivered kinds appear in exactly one place (the table), with no per-kind method left on `SessionRouter`; a leftover method or a second switch shows the refactor is incomplete.

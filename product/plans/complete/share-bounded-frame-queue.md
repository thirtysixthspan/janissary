# Share one bounded frame-queue core between the detached peer and the channel hold

**Complexity: 4/10** — ~70 added production lines, 2 files edited, 6 requirements (p=5.18)

## Goal

The same bounded-queue algorithm — push a frame, add its encoded length, evict oldest whole frames while over `PENDING_BUFFER_BUDGET_BYTES`, latch a dropped flag — is implemented twice: in `DetachedPeer.emit` in `src/remote/serve-detach.ts` (re-encoding each evicted frame to subtract its length) and in `PendingFrames` in `src/remote/channel/pending.ts` (storing the length beside each frame). Sharing the budget constant but not the mechanism means an accounting or eviction fix made in one place silently misses the other, so the far side's detached memory bound and the near side's hold window drift apart, and the detached peer pays a re-encode per eviction on large frames under burst load. One queue core owning push, eviction, and drop accounting removes the drift and the re-encode, with the callers keeping only their differing drains.

## Requirements

1. One bounded queue core owns pushing a frame (encoding it once and storing the encoded length beside it), evicting oldest whole frames while the total encoded length exceeds `PENDING_BUFFER_BUDGET_BYTES`, and latching that a drop happened; asking whether anything dropped consumes the latch so one overflow is reported once.
2. `PendingFrames` keeps its per-process-id `claim`, its `claimChildren`, and its `clear` over that core, delivering claimed frames in arrival order and freeing their bytes so the budget describes only what is still held.
3. `DetachedPeer` holds its pending frames in the same core, encoding each queued frame once instead of re-encoding evicted frames to subtract their lengths.
4. `DetachedPeer` keeps its drain-on-attach behavior at the call site: on a restoring attach it excludes transcript and output frames, it sends exit frames last, and the attach result reports `truncated` exactly when frames were dropped from its buffer or its replay history was trimmed.
5. `DetachedPeer.dispose` still clears the pending buffer, and `PendingFrames.clear` still empties the hold and resets its dropped latch.
6. `ReplayHistory`'s char-trimmed text buffer in `src/remote/replay-history.ts` is a different mechanism (partial-entry trimming) and is not changed.

## Design decisions

- The shared core is one small exported class, `BoundedFrameQueue<F extends ServerFrame>`, in `src/remote/channel/pending.ts` beside the `PendingFrames` that uses it, with `push(frame)` encoding once and storing `{ frame, bytes }` per held frame.
- The core exposes only the operations the two callers need: `push`, a `takeWhere` removal that returns matching frames in arrival order and frees their bytes (with a type-guard overload so `claimChildren` narrows to child frames), a `drain` that returns every held frame in arrival order and empties the queue, an `overflowed` that reads and clears the dropped latch, and a `clear` that empties the queue and resets the latch.
- `PENDING_BUFFER_BUDGET_BYTES` moves to `src/remote/channel/pending.ts`, the file that defines the core that enforces it. Keeping it in `src/remote/serve-detach.ts` while that file imports the core from `pending.ts` would create a runtime import cycle between the two modules; moving the definition to the core's file removes the cycle and every importer is updated to import it from its defining module, per the direct-import rule.
- `PendingFrames` becomes a thin per-id and per-child-family layer over a `BoundedFrameQueue<PendingFrame>`: `hold` pushes, `claim` takes frames whose id matches, `claimChildren` takes child frames, `overflowed` and `clear` delegate.
- `DetachedPeer` replaces its `pending` array, `pendingBytes` total, and `dropped` flag with one `BoundedFrameQueue<ServerFrame>` field. `emit` pushes into it when detached (after the existing busy-transition and untracked-pipe-output exclusions, unchanged); `accept` reads the dropped latch through `overflowed()` for the attach result exactly once, then drains the queue and applies the existing restore-time filtering and exit-last sort to the drained frames as before; `dispose` clears the queue.

## Preserved behavior

1. Held frames for a process id are claimed in arrival order, so a process's output and the exit that ends it reach its tab in the sequence the far side produced them — pinned by `claims child frames in arrival order and leaves the rest for their process` in `src/remote/channel/pending.test.ts`.
2. Claiming child frames frees their bytes, so an overflow that would have happened while they were held does not happen afterwards — pinned by `frees the claimed bytes so the buffer budget describes only what is still held` in `src/remote/channel/pending.test.ts`.
3. A detached peer that buffers more than the budget drops its oldest buffered frames and reports the gap with `truncated: true` on the attach result, keeping the newest frames — pinned by `drops the oldest buffered frames once the replay budget is exceeded, and reports the gap` in `src/remote/serve.test.ts`.
4. A restoring attach replays a detached peer's retained history and excludes transcript and output frames from its pending drain while still delivering the rest — pinned by the detached-peer replay cases in `src/remote/serve.test.ts` (for example `does not retain input written to a pty process` and the relaying-into-a-parked-session cases).
5. An overflow is reported once rather than on every subsequent attach or claim — pinned by the `overflowed()` assertions in `src/remote/channel/pending.test.ts` and by the single `truncated: true` attach result in the serve case named in item 3.

## Assumptions

1. `src/remote/channel/pending.ts:3` — "`import { PENDING_BUFFER_BUDGET_BYTES } from '../serve-detach.js'`" and `src/remote/serve-detach.ts:18` — "`export const PENDING_BUFFER_BUDGET_BYTES = 1_000_000`": the constant has exactly two importers, `pending.ts` and `pending.test.ts` (importing it from `../serve-detach.js`), so moving its definition to the core's file touches only those import sites.
2. `src/remote/serve-detach.ts:90` — "`const encoded = encodeFrame(frame)`" followed by re-encoding at `:96` — "`this.pendingBytes -= encodeFrame(removed).length`": the byte length subtracted on eviction is the encoding of the same immutable frame object that was pushed, so storing the length beside the frame yields identical accounting.
3. `src/remote/channel/pending.ts:42` — "`export class PendingFrames`" — is the near side's only holder of the algorithm, used by `SessionRouter` in `src/remote/channel/sessions.ts:79` through `hold`/`claim`/`claimChildren`/`overflowed`/`clear`, so that public surface stays unchanged and no caller outside `pending.ts` needs edits.
4. `src/remote/protocol.ts:349` — "`export function encodeFrame(frame: RemoteFrame): string`": both `PendingFrame` and `ServerFrame` are `RemoteFrame`s, so one generic core bounded by `ServerFrame` serves both callers with a single encode call site.

## Existing functionality

1. `src/remote/channel/pending.ts:47` — `PendingFrames.hold` already encodes once, stores the length beside the frame, evicts oldest while over budget, and latches `dropped`; the shared core is this mechanism generalized, and `PendingFrames` reuses it through delegation.
2. `src/remote/serve-detach.ts:90` — `DetachedPeer.emit`'s push/evict/latch block is the second copy of the same mechanism, differing only in re-encoding on eviction; replacing it with the core's `push` removes that difference.
3. `src/remote/serve.test.ts:1630` — `drops the oldest buffered frames once the replay budget is exceeded, and reports the gap` pins the far-side eviction and truncation report frame for frame, and `src/remote/channel/pending.test.ts` pins the near-side claim order and budget freeing; both suites are reused unchanged except for the moved constant's import.

## Implementation steps

1. In `src/remote/channel/pending.ts`, move the `PENDING_BUFFER_BUDGET_BYTES` definition (with its explanatory comment) from `src/remote/serve-detach.ts` into this file, delete the import of it from `../serve-detach.js`, and add the `BoundedFrameQueue<F extends ServerFrame>` core: `push` encodes once, stores `{ frame, bytes }`, evicts oldest whole frames while over the budget, and latches the dropped flag; `takeWhere` (including the type-guard overload) removes and returns matching frames in arrival order while subtracting only their stored bytes; `drain` returns every held frame in arrival order and empties the stored frames and byte total without consuming the dropped latch; `overflowed` reads and clears the latch; `clear` empties the queue and resets the latch. Rebuild `PendingFrames` over the core with its public surface (`hold`, `claim`, `claimChildren`, `overflowed`, `clear`) unchanged. Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean.
2. In `src/remote/serve-detach.ts`, delete the `PENDING_BUFFER_BUDGET_BYTES` definition and the `pending`, `pendingBytes`, and `dropped` fields; import `BoundedFrameQueue` from `./channel/pending.js` and hold one `BoundedFrameQueue<ServerFrame>` field. `emit` pushes into the queue where it previously pushed and evicted by hand. `accept` builds the attach result's `truncated` flag from the queue's `overflowed()` (exactly once, where the `dropped` flag was reset before), then drains the queue and applies the existing restore-time transcript/output exclusion and exit-last sort to the drained frames, removing the manual array and byte resets. `dispose` clears the queue. Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean.
3. Update `src/remote/channel/pending.test.ts` to import `PENDING_BUFFER_BUDGET_BYTES` from `./pending.js` alongside `PendingFrames`, and add direct `BoundedFrameQueue` cases (see Tests). Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean.

## Tests

- `src/remote/channel/pending.test.ts` (extended) — new `BoundedFrameQueue` cases: pushing past the budget evicts the oldest whole frames and latches the drop so `overflowed()` reports it exactly once; `takeWhere` returns only the matching frames in arrival order and frees their bytes so a later push within the budget evicts nothing; `drain` returns every held frame in arrival order and leaves the queue empty; `clear` empties the queue and resets the latch so a later push reports no overflow. The existing `PendingFrames` cases named under Preserved behavior keep pinning claim order, child claiming, and budget freeing through the delegation.
- `src/remote/serve.test.ts` (unchanged) — the detached-peer cases named under Preserved behavior keep pinning far-side eviction, the `truncated` attach result, restore-time filtering, and replay ordering with no edits.

## Out of scope

- `ReplayHistory`'s char-trimmed text buffer in `src/remote/replay-history.ts`: it trims partial text entries against a character budget, a different mechanism, and stays as it is.
- Any change to the budget value, the eviction policy (oldest whole frames first), the dropped-latch reporting points, or the frames `DetachedPeer` queues while detached.
- Any protocol, wire-format, or spec-visible behavior change: the change is a pure refactor of the two buffer implementations behind their existing surfaces.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` after each implementation step and confirm it is clean, covering lint, typecheck, and the tests selected for the changed paths (`src/remote/channel/pending.test.ts`, `src/remote/serve.test.ts`, and the channel suites).
- Manual check: start the app, open a remote shell, detach the transport, let the far side produce output past the point where a restart-and-reattach would replay it, and reattach — the tab shows the produced output in order with no duplication and, only if the detached buffer overflowed, the existing truncated-replay report; failure shows as missing, duplicated, or reordered output on reattach. Because no observable behavior changes, the existing suites' frame-for-frame assertions are the primary evidence, and this check confirms the wiring end to end.

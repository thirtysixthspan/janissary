# fix(remote): open a nested child's transcript from its metadatabar

**Complexity: 6/10** — ~140 added production lines, 14 files, 9 requirements (p=6.49)

## Goal

When a nested tab is shown — a delegated child projected from a remote host under its caller — the clipboard ("Open transcript") icon in its metadatabar launches an editor tab showing the child's own session transcript. Today it cannot: the client correctly names the shown child tab, but the child's near-side transcript tailer is built on the entry's single remote transcript source, which the far side feeds only with the caller's session blocks. The two tailers even poll that one draining source, so whichever polls first takes the blocks. The far side never follows the child's session record at all. This is the transcript follow-up the earlier nested-child workspace fix deferred. The fix streams each process's transcript blocks separately — the caller process and every delegated child process — so the child's tailer accumulates the child's blocks into the child's transcript file, and the existing button, controller, and `harness transcript` command open that file unchanged.

## Requirements

1. With a nested projected child shown, the metadatabar's transcript icon opens an editor tab on the child's session transcript file — the same file `harness transcript <child label>` opens — named `transcript <child label>` as the button names every harness tab's file today.
2. The child's accumulated transcript contains only the child's session blocks, and the caller's contains only the caller's: no process's blocks land in another process's transcript file, and no block is delivered to two files.
3. The far side follows each delegated child's session record, in the child's run-clone directory, from the moment the child spawns, and sends its blocks addressed by the child's far-side process id.
4. An ordinary remote tab's transcript behaves exactly as today: its blocks arrive on the same entry transcript source, and a transcript frame carrying no process id (a far side that does not send one) still lands there.
5. A nested child that has produced no transcript entries yet keeps today's harness behavior: its tailer has written no file, and clicking the icon opens nothing and reports no error.
6. A transcript frame whose process id is present but empty or not a string is malformed and refused; a frame with no process id field is valid.
7. Retained transcript history replayed after a detach/reattach is grouped per process id, so a restored child tab's tailer receives the child's replayed blocks and the owner's tab receives the owner's.
8. When a child process ends on the far side, following its session record stops; when the near-side child tab is released or closed, its per-process transcript source is dropped so later frames for that process are not routed to a dead tab's source.
9. Local tabs and local nested children are unchanged: they keep building their transcript source from the local session record.

## Design decisions

- Stream per process through the existing tailer instead of fetching a snapshot on click. Every harness tab's button opens its tailer's accumulated file today, and monitors and `harness transcript` read that same tailer; an on-click fetch would need a new request frame and a fresh source discovery at click time (with the spawn-time floor problems discovery has), and would leave the shared-source stealing in place for every other reader.
- Carry the process id as a new optional `id` field on the existing `transcript` frame, extending the protocol version-54 optional-fields note without moving the constant, following the `filesystem-open` `root` precedent (Assumption 5). Absence means the entry owner's transcript, which is both the old far side's behavior and the graceful degradation for a peer that never sends the field.
- The far side follows one session record per process id. The ordinary spawn follows under its spawn-frame id as today; a delegated child is followed by a callback threaded from `RemoteServer` through the provision context and `RemoteDelegation` to `RemoteRunLaunch.spawnChild`, invoked only after the child's spawn succeeds, with the child's run-clone directory as the record's directory (Assumptions 3 and 6). Following stops when the process finishes, through the delegation's existing per-process finish edge, and when a source reports its terminal error.
- The near side keeps one transcript source per process id on the remote entry, beside the entry's existing owner source. `RemoteManager.transcriptSource(label, processId)` resolves map-hit first, then the projected child's own source, then the entry owner source (recording the owner's process id so its later frames keep routing there); inbound frames route by id to the map, creating the buffered source when a frame arrives before its tab's tailer exists (the replay case), and frames with no id or the owner's id go to the owner source. The projected child's tab already registers under its far-side process id before its runtime is built (Assumptions 1, 2, and 4), so its tailer is handed the child's source.
- No client or controller change: the button already sends the shown tab's label, and `openTranscriptFileFor` already opens the named tab's tailer file. The whole fix is in what that tailer is fed.

## Preserved behavior

1. The transcript button opens the named tab's tailer file in an editor tab — `opens the tailer's transcript file in an editor tab` in `src/controller/transcript.test.ts` must keep passing, guarding against the fix changing the button's controller path or file naming.
2. The metadata row dispatches `openTranscriptFileFor` with the shown tab's label — `dispatches openTranscriptFileFor with the tab label when the transcript button is clicked` in `web/src/harness/HarnessTab.test.tsx` must keep passing, guarding against a client-side workaround replacing the server-side fix.
3. A remote transcript source hands each pushed batch to exactly one poll — `drains each batch exactly once` in `src/remote/transcript-source.test.ts` must keep passing, guarding against per-process routing duplicating or dropping blocks at the source.
4. A disposed far-side follow emits nothing further — `emits nothing on a poll with no new blocks, and nothing at all once disposed` in `src/remote/serve-transcript.test.ts` must keep passing, guarding against the per-process follow map leaking timers or emitting after shutdown.

## Assumptions

1. `src/remote/child-tabs.ts:113` — `children.set(record.runId, { processId: record.processId, label, ... })` records the projected child before `attachRemote` builds its tab, so the child's process id is known near-side before its runtime exists.
2. `src/harness/tab-spawn.ts:130` — a projected child spawns with `resumePtyId: options.projection.processId`, and `registerRemotePty` (`src/pseudoterminal-manager.ts:115`) returns that recorded id, so the runtime's process id for a child tab is its far-side process id.
3. `src/remote/serve-delegation-launch.ts:127` — `const processId = record.runId`, and the spawn frame built at `:147` carries `id: processId` and `cwd: directory`, so the far-side child spawn already names the process and its run clone.
4. `src/harness/observers.ts:68` — `managers.remote.transcriptSource(label)` is the one place a remote tab's tailer source is chosen, and the runtime options already carry the registered process `id`.
5. `src/remote/protocol.ts:315` — the `filesystem-open` frame's optional `root` "extends this note the same way" without moving the version, the precedent for an optional `id` on the transcript frame.
6. `src/remote/serve.ts:223` — the ordinary far-side follow runs after `processes.spawn` succeeds, with the provisioned workspace directory; the child follow mirrors that timing and success condition.
7. `src/remote/entry-factory.ts:161` — the entry's frame dispatch pushes every unhandled channel frame (the transcript frames) into `transcript.push(frame.blocks, frame.error)`; that single point is where per-process routing lands.

## Existing functionality

1. `src/harness/transcript/tailer.ts:64` — `HarnessTranscriptTailer.transcriptFile()` names the file the tailer has written, and `transcriptSubcommand` already reports it for any label with a tailer, so a correctly fed child tailer needs no new reader.
2. `src/controller/transcript.ts:11` — `openTranscriptFileFor` resolves the named tab's tailer file and opens it with `managers.openFile.edit`; the button's whole server path already works once the child's tailer holds the child's blocks.
3. `src/harness/transcript/sources.ts:10` — `createTranscriptSource(harness, dir, spawnedAt, dir)` builds the far-side session-record reader the per-process follow polls; the child follow reuses it with the child's directory.
4. `src/remote/replay-history.ts:95` — `terminalFrames` already groups retained entries per process id in first-heard order; the transcript history grouping follows the same shape.
5. `src/remote/manager.ts:250` — `projectedChildOf(label)` answers a projected child's process id and directory by tab label; per-process source resolution reuses it.
6. `src/remote/frame/decode-lifecycle.ts:199` — `decodeTranscript` validates the blocks and error; the optional id validation extends it.

## Implementation steps

1. **Wire the process id.** Add the optional `id` to the `transcript` frame in `src/remote/protocol-frames.ts`, validate it in `decodeTranscript` (present-but-empty or non-string is malformed, per Requirement 6), and extend the version-54 note in `src/remote/protocol.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Far-side per-process follow.** Generalize `RemoteTranscriptFollow` in `src/remote/serve-transcript.ts` from one source to a map keyed by process id: `follow(id, harness, dir)` is a no-op for an id already followed or a missing directory, emits frames carrying the id, deletes its own entry on a terminal error, and gains `forget(id)`; `dispose()` stops every follow. `RemoteServer.spawn` follows under the spawn frame's id. Thread `followTranscript`/`forgetTranscript` callbacks through `ProvisionContext` (`src/remote/serve-provision.ts`) into `RemoteDelegation` options (`src/remote/serve-delegation.ts`): `RemoteRunLaunch.spawnChild` invokes the follow after its spawn succeeds with the child's process id, harness, and run-clone directory, and the delegation's `processFinished` invokes the forget for the finished process. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Near-side per-process sources.** Add the per-process source map and the recorded owner process id to `RemoteEntry` (`src/remote/attach.ts`). In `src/remote/manager.ts`, change `transcriptSource(label, processId?)` to resolve map-hit, then projected child, then owner source (recording the owner id), and add `pushTranscript(entry, frame)` routing by the rules in the design decisions. Drop a child's map entry from `RemoteChildTabs.tabReleased` and `close` (`src/remote/child-tabs.ts`). Route the entry factory's transcript push (`src/remote/entry-factory.ts`) through `pushTranscript`, and pass the runtime's process id at the one resolution point in `src/harness/observers.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **Replay grouping.** In `src/remote/replay-history.ts`, record transcript entries under their frame's process id and emit one replayed transcript frame per process id (first-heard order), each carrying its id and its own error. Build command: `$janissary/scripts/run.mjs check-diff`.
5. **Specs.** Update `product/specs/tabs.md` (the nested-child sentence and the Open transcript paragraph) and `product/specs/remote-server.md` (the transcript frame's optional process id in the validation passage and the child-follow behavior). Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

No new surface and no changed chrome. The affected surface is the existing clipboard icon in the harness metadata row: shown on a nested projected child, pressing it now opens the child's session transcript in an editor tab (named `transcript <child label>`, focused as every transcript editor tab is). Every other state is the button's existing one — a child with no transcript file yet is a silent no-op, exactly as a local harness with no session transcript yet behaves — and the tooltip and accessible name stay "Open transcript".

## Tests

- `src/remote/serve-transcript.test.ts`: two process ids followed at once each emit their own blocks under their own id (Requirements 2 and 3); following one id twice stays a no-op while a second id still follows (Requirement 3); `forget(id)` stops that process's frames and leaves the other's flowing (Requirement 8); a terminal error removes only its own follow (Requirement 8). Existing single-follow cases updated to the id-carrying frames.
- `src/remote/protocol.test.ts`: a transcript frame carrying an id round-trips it (Requirement 3); a frame with an empty or non-string id is malformed (Requirement 6); a frame with no id still decodes as today (Requirement 4).
- `src/remote/attach.test.ts`: a projected child's transcript source is its own — a transcript frame addressed to the child's process id drains only from the child's source, an owner frame drains only from the owner's, and neither poll steals the other's blocks (Requirements 1 and 2); releasing the child tab drops its source (Requirement 8).
- `src/harness/observers.test.ts`: the remote branch resolves its source with the runtime's process id (`builds no screen reader and skips captureWiring for a remote tab`, assertion updated).
- `src/remote/serve-mcp.test.ts` (delegated-launch fixture): a far-side delegated launch invokes the follow callback with the child's run id, harness, and run-clone directory after its spawn (Requirement 3), and the child's finish invokes the forget (Requirement 8).
- `src/remote/replay-history.test.ts`: transcript entries recorded under two process ids replay as one frame per id, each with its id and only its own blocks and error (Requirement 7).
- `src/controller/transcript.test.ts` stays unchanged and green as the preserved-behavior guard that the button opens the named tab's tailer file (Requirement 1).

## Out of scope

- Local nested children: their tabs already tail their own local session record, so the button already opens the child's file; nothing local changes (Requirement 9).
- The `harness transcript <child>` command and monitor feeds gain a working child tailer as a consequence, but no new behavior is specified for them here.
- Session-discovery details for a child whose OpenCode session was created before its spawn (the same floor the local delegated path already applies); the follow starts at spawn exactly as the ordinary remote follow does.
- Any client change: the shipped button already names the shown tab.

## Verification

Build with `$janissary/scripts/run.mjs check-diff` after each step. Manual check: on a remote session, delegate a child so it nests under its remote caller, give both harnesses distinguishable turns, show the child, and press the clipboard icon — an editor tab opens on the child's transcript file showing the child's exchange and none of the caller's; showing the caller and pressing it again opens the caller's own transcript as before. Failure looks like nothing opening, or the editor showing the caller's transcript while the child is shown.

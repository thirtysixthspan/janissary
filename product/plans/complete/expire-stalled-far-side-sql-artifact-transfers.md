# Expire stalled far-side SQL artifact transfers

**Complexity: 4/10** — ~60 added lines across 3 production files, 8 requirements and 6 scenarios (p=5.35); the two inactivity windows and their shared cancellation drive the number.

## Goal

A completed export or console result on the remote host is cached until a SQL tab asks for it, then sent in acknowledged chunks. Today neither wait ends: a client that stops acknowledging pins a read stream and a transfer entry on the far host, and a result nobody requests stays in the cache until the whole server shuts down. Give both waits the same fifteen-second inactivity window the near side already uses, so stalled or disconnected clients leave no stream, acknowledgement, or cached path behind.

## Requirements

1. "arm a fifteen-second inactivity timer in `startSqlArtifact`" so a transfer whose acknowledgement never arrives releases its resources after fifteen seconds.
2. "restarts whenever `ackSqlArtifact` accepts an index" so a slow but progressing transfer keeps going.
3. "on expiry destroy the stream, release the pending acknowledgement so the loop unwinds, and delete the transfer" so all three pieces of a stalled transfer are gone together.
4. "also bound how long an artifact cached by `emitSqlResult` waits for a request" so a result nobody asks for leaves the cache after fifteen seconds.
5. "matching the near side's fifteen-second deadline" so the two ends give up at the same time.
6. "Call `cancelSqlArtifacts(process)` from the far-side process-exit handler in `src/remote/serve-processes.ts` and from the channel-close path in `src/remote/serve.ts`, not only from `RemoteServer.shutdown()`" so a process exit or a dropped channel cleans up before shutdown.
7. "Add tests in `src/remote/serve-sql-artifacts.test.ts` for an unacknowledged transfer expiring and for `cancelSqlArtifacts(process)` leaving no cached entry" so both new lifetimes are pinned.
8. "keep the bounded-ordered-chunks test passing" so pacing and byte integrity survive the timer changes.

## Design decisions

- Use one exported `SQL_ARTIFACT_TIMEOUT_MS = 15_000` in the far-side module, matching `CAPTURE_REPLY_TIMEOUT_MS` at `src/remote/channel/capture.ts:13` and the near-side tracker's re-arm at `src/remote/channel/sql-requests.ts:146`, without touching the near side.
- Keep the single module-level `transfers` map and add a timer handle to each `Transfer`: `emitSqlResult` arms it for an unclaimed artifact, `startSqlArtifact` replaces it with the inactivity timer, and an accepted acknowledgement re-arms it. One handle per entry means no second timer can outlive the transfer it guarded.
- Unref every timer like `PendingRequests` does at `src/remote/channel/pending-requests.ts:26`, so a waiting artifact never keeps the far-side process alive.
- Share one cancellation helper between expiry, `cancelSqlArtifacts`, and the transfer loop's `finally`: clear the timer, release the acknowledgement resolver, destroy the stream, and remove the map entry only if it still holds the same `Transfer`. That identity check keeps a late `finally` from deleting a fresh transfer cached under the same process and request id.
- Leave the frame shapes, protocol version, stream pacing, path withholding, and near-side deadline tracker alone; this is a far-side lifetime repair.
- Add one sentence to the remote memory SQL sections of `product/specs/sql-database.md` and `product/specs/remote-server.md`. No command, flag, or key binding changes, so no help page is touched.

## Preserved behavior

1. A chunk still waits for its acknowledgement and arrives in order with the declared length and final flag. `sends bounded ordered chunks only after each acknowledgement` in `src/remote/serve-sql-artifacts.test.ts` must keep passing; a regression would corrupt or duplicate a download.
2. A reply still hides the far-side path and keeps the console result marker. `withholds the peer path and keeps a console file marker` must keep passing; a regression would leak a remote path to the client.
3. A request whose kind disagrees with the cached artifact is still refused with no chunk. `refuses an artifact request whose kind does not match the stored answer` must keep passing; a regression would send the wrong file.
4. The near-side request deadline and its tests stay as they are. `restarts the deadline on each accepted chunk and delivers the staged path` in `src/remote/channel/sql-requests.test.ts` must keep passing; a regression would change user-visible timeout feedback.

## Assumptions

1. `src/remote/serve-sql-artifacts.ts:23` (`const transfers = new Map<string, Transfer>();`) is the only far-side artifact cache; `startSqlArtifact` and `cancelSqlArtifacts` are its only other readers.
2. `src/remote/serve-sql-artifacts.ts:73` (`await waitForAck(transfer);`) is the only await that can stall a transfer, and `ackSqlArtifact` at line 92 is the only place that resolves it.
3. `src/remote/serve-sql-artifacts.ts:41` (`transfers.set(key(process, result.requestId), ...)`) caches an answer with no timer today.
4. `src/remote/channel/capture.ts:13` (`export const CAPTURE_REPLY_TIMEOUT_MS = 15_000;`) and `src/remote/channel/sql-requests.ts:146` (`setTimeout(..., CAPTURE_REPLY_TIMEOUT_MS)`) are the fifteen-second precedent, with `unref` at line 147.
5. `src/remote/serve-processes.ts:254` (`private finish(id: string, exitCode: number): void`) is the far-side process-exit handler; `kill` at line 127 ends the process and reaches it through the PTY exit callback.
6. `src/remote/serve.ts:243` (`detach(): void`) is the channel-close path reached from stdin end, stdin error, stdout error, and stdout close at lines 68-71.
7. `src/remote/serve.ts:88` (`cancelSqlArtifacts();`) is already called in `shutdown`, but neither `finish` nor `detach` reaches it early enough for a stalled transfer.
8. `src/remote/serve-sql-artifacts.test.ts:40` pins the bounded ordered chunks behavior that must survive the change.

## Existing functionality

1. `src/remote/serve-sql-artifacts.ts:95` `cancelSqlArtifacts(process?)` already releases acknowledgements, destroys streams, and deletes entries; the new expiry and teardown calls reuse it.
2. `src/remote/serve-sql-artifacts.ts:46` `waitForAck` already hands the loop a resolver, which the expiry path calls to unwind it.
3. `src/remote/channel/sql-requests.ts:142` `rearm` is the restartable-timer precedent, including its clear-before-set order.
4. `src/remote/channel/pending-requests.ts:26` (`entry.timer.unref?.()`) is the unref precedent for a timer that must not hold the process open.
5. `src/remote/serve-processes.ts:130` (`releaseSqlStore(id);`) is the existing per-process cleanup call beside `kill`; the artifact cleanup joins `finish`.
6. `src/remote/serve.ts:89` (`settleSqlRequests()`) is the existing drain that shutdown performs before teardown; artifact cancellation belongs beside it.
7. `product/specs/sql-database.md:71-73` and `product/specs/remote-server.md:1022-1024` already describe the near-side deadline and cleanup, so the far-side promise extends those sections.

## Implementation steps

1. In `src/remote/serve-sql-artifacts.ts`, add the exported fifteen-second constant, put a timer handle and the transfer key on each `Transfer`, and add shared helpers that re-arm, cancel, and remove only the current entry. Arm the cache timer in `emitSqlResult`, replace it with the inactivity timer in `startSqlArtifact`, re-arm it in `ackSqlArtifact` only after an accepted index, and clear it in the loop's `finally` and in `cancelSqlArtifacts`. Keep the chunk loop, frame shapes, and path withholding unchanged. Run `npm --silent run check:diff -- --quiet` before moving on.
2. In `src/remote/serve-processes.ts`, import `cancelSqlArtifacts` and call it with the exiting process id in `finish`, before the `exit` frame is sent. Do not change process membership, `kill`, or `killAll`. Run `npm --silent run check:diff -- --quiet`.
3. In `src/remote/serve.ts`, call `cancelSqlArtifacts()` at the start of `detach`, so stdin/stdout loss clears artifacts whether or not that detach goes on to shutdown. Leave the existing call in `shutdown` in place. Run `npm --silent run check:diff -- --quiet`.
4. Read the three changed source files and confirm none crosses the 200-line `max-lines` limit; extract a focused module instead of compacting if one does. Run `npm --silent run check:diff -- --quiet`.

## User interface

1. No new surface. The SQL tab keeps its grid, console, export links, and notification links exactly as they are.
2. A remote export or console result whose far-side transfer stalls still appears to the person as the existing `Remote SQL request timed out.` feedback, with no partial link.
3. A remote store whose harness exits or whose channel drops leaves no open artifact on the far host; the tab's existing close behavior is unchanged.

## Tests

1. Requirement 1 and 3: in `src/remote/serve-sql-artifacts.test.ts`, start a transfer, let one chunk go out, advance fake timers fifteen seconds, and assert the start promise settles with no second chunk and no transfer left to restart.
2. Requirements 2, 4, and 5: assert a cached artifact is gone at the window, and that two accepted acknowledgements fourteen seconds apart keep a three-chunk transfer alive; keep the timing tied to the exported constant.
3. Requirement 6: assert `cancelSqlArtifacts('r1')` leaves no cached entry for that process while another process's cached artifact can still start.
4. Requirement 8: keep `sends bounded ordered chunks only after each acknowledgement` unchanged and passing.
5. Requirements 1-3 also need a late acknowledgement after expiry to be ignored, so an expired transfer cannot be revived.
6. Run `npm --silent run check:diff -- --quiet` after writing the tests; all must pass.

## Out of scope

- The near-side `RemoteSqlRequests` deadline tracker, `PendingRequests`, and the exact timeout text shown in the tab.
- New frames, a protocol version bump, changes to chunk size, staging, path withholding, or the `/open/<id>` guard.
- Help pages and `documentation/user-documentation/` or `documentation/developer-documentation/`; no command, flag, or key binding changes.
- General remote file transfers outside the SQL result-artifact frame family.

## Verification

Run `npm --silent run check:diff -- --quiet` after every step and after the tests; it must be green. In a running app with a remote memory harness and an open SQL tab, ask for a large export and stop acknowledging after the first chunk; after fifteen seconds the far side must drop the stream and cached path, and the tab must show the ordinary timeout line with no download link. In a second pass, run an export, kill the harness before requesting its artifact, and confirm no transfer remains on the far host; then drop the channel with a transfer cached and confirm the same. A stuck stream, a cached path after either teardown, or a changed near-side deadline fails the check.

# Transfer remote SQL artifacts in chunks with a 15-second deadline

**Complexity: 7/10** — ~220 added production lines, 7 existing files, 13 requirements and 18 scenarios (p=6.64); the staging module, far-side chunk sender and restartable deadline drive it.

## Goal

Bring completed CSV, JSON, and console-result files from the remote host back to the person who asked for them, using the SQL tab's existing download and notification links. Each request has a 15-second inactivity deadline that restarts on an accepted chunk, and a timed-out or invalid transfer leaves no downloadable partial file. This subplan follows `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-4-remote-store-protocol-and-sql-engine.md` and `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-5-remote-memory-tab-lifecycle.md`, lands after both, and adds no new frame type or protocol version bump.

Source plan: `./product/plans/complete/double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores.md` (the unchanged canonical record of the whole feature).

## Requirements

1. “Transfer completed files in chunks.” A remote CSV export appears in the SQL tab's finished-export download links.
2. “Transfer completed files in chunks.” A remote JSON export appears in those same finished-export download links.
3. “Transfer completed files in chunks.” A remote console result file appears through the existing notification link.
4. “Keep the existing SQL formatters on the far host.” The formatters and their row limits run only on the harness host; the app host never runs them for a remote artifact.
5. “Transfer user-requested artifacts in bounded chunks over the attached channel.” Only finished bytes cross the channel, in bounded ordered chunks identified by the request id and process id.
6. “Use a 15-second inactivity deadline for each remote SQL request.” A request still waiting for its first reply expires after 15 seconds without a reply.
7. “Restart it after each accepted artifact chunk.” An accepted chunk restarts the 15-second countdown for that request, so a slow but progressing transfer continues.
8. “After 15 seconds without a reply or an accepted file chunk, report `Remote SQL request timed out.` through the usual SQL feedback.” A stalled request reports exactly that text once.
9. “Clear the pending state and discard partial files on timeout.” A timed-out request leaves no downloadable or openable partial artifact.
10. “Discard partial staging on validation failure or disconnect.” A disconnect, duplicate chunk, out-of-order chunk, or declared-length mismatch leaves no registered file and no pending request.
11. “The user can submit a fresh request while the channel is attached.” A fresh request after a timeout mints a new id and proceeds on the same attached channel.
12. “A write whose result was lost is uncertain, so leave resolution to a fresh user read after reopen.” A timed-out write is never replayed automatically.
13. “Settle pending results once and discard late replies.” A timeout, a channel close, and a late final chunk produce at most one notification and one link.

## Design decisions

- Land in the order `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-4-remote-store-protocol-and-sql-engine.md` → `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-5-remote-memory-tab-lifecycle.md` → this plan. Every step below must be green at its own checkpoint, not only after the whole feature lands.
- Use only the result-artifact frames added by `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-4-remote-store-protocol-and-sql-engine.md`: a request names the process id, request id, artifact kind (csv, json, or console result), and name; a chunk carries a zero-based index, total chunk count, byte length, base64 bytes, and a final flag; the near side acknowledges request id, process id, and chunk index in that same frame family, and the far side sends the next chunk only after that acknowledgement. No new frame type and no second protocol bump.
- Bound a chunk at 64 KiB of raw bytes, base64 encoded. `RemoteChannel.send` at `src/remote/channel/index.ts:88-95` writes synchronously through `this.transport.write(...)` and exposes no drain signal, so pace the transfer with the read stream's own backpressure: pause after each chunk and resume only on its acknowledgement, never by adding a drain API to the channel.
- Stage each request in its own private directory made with `mkdtempSync(path.join(tmpdir(), 'janus-sql-artifact-'))`, following `src/remote/serve-detach.ts:57`. Append chunks in index order, check each declared length, and call `resources.registerFile` only after the final chunk matches the declared total; never place a partial file in `exportDir()` at `src/database/export.ts:80`. A duplicate, out-of-order, or short chunk deletes the staged file.
- Deliver a completed artifact through the shapes the SQL tab already consumes: a `kind: 'export'` `DatabaseResultView` at `src/protocol/database.ts:154` for CSV and JSON, and a query `report.file` at `src/protocol/database.ts:115` for a console result. Publish it once on the `databases` topic through `src/plugins/topics.ts:133`; `foldExport` at `src/plugins/sql/fold.ts:79`, `registerExports` at line 96, and `say` at `src/plugins/sql/activate.ts:213` already do the presentation. No new download or notification surface.
- Put the restartable 15-second timer in the focused SQL request tracker added by `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-4-remote-store-protocol-and-sql-engine.md`. Do not pass `deadlineMs` to `PendingRequests.open` at `src/remote/channel/pending-requests.ts:21`, because its timer has no reset method; the tracker clears and re-arms its own timer on each accepted chunk and settles the pending promise once. Match `CAPTURE_REPLY_TIMEOUT_MS` at `src/remote/channel/capture.ts:13` and leave `CaptureRequestTracker` untouched.
- Settle a request at most once: a timeout, a channel close, and a late final chunk settle the same pending entry only once, with the exact text `Remote SQL request timed out.` for a timeout. Wire partial-file cleanup into the close-and-release routine added by `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-5-remote-memory-tab-lifecycle.md` in `src/remote/memory-tabs.ts`; plugin `/open` refs are already released on tab close by `src/tab/cleanup.ts:63`. A fresh request mints a new id on the attached channel; a timed-out write stays uncertain and is never replayed.

## Preserved behavior

1. A finished export still gets exactly one `/open/<id>` reference that survives later payload updates. Reject any change that re-registers a completed export on each `databases` notification or drops its reference. Keep `src/plugins/sql/activate.test.ts`, “registers an export exactly once and keeps the reference across later updates”, passing.
2. A console result still produces one notification line whose `openFile` link opens the file holding all of it. Reject a second notification, a changed line for local results, or a link to a partial file. Keep `src/plugins/sql/activate.test.ts`, “says a result in one line, and links the file holding all of it”, passing.
3. The `/open/<id>` route still refuses unauthenticated or unregistered references. Reject any path that serves staged bytes by absolute path or skips the token check. Keep `src/index.test.ts`, “refuses an /open/ request with no token, and 404s an unregistered id with one”, passing.
4. A capture query still times out after fifteen seconds on its own tracker. Reject any change to `CaptureRequestTracker`, its deadline constant, or coupling it to SQL requests. Keep `src/remote/channel/capture.test.ts`, “settles a request the far side never answers with a timeout after fifteen seconds”, passing.

## Assumptions

1. `src/remote/protocol.ts:285` defines `export const REMOTE_PROTOCOL_VERSION = 49;`; the remote Node-minimum subplan bumps it to 50 before this subplan lands.
2. `src/remote/protocol-frames.ts:364` defines `CLIENT_FRAME_TYPES` and line 371 defines `SERVER_FRAME_TYPES`; the remote SQL subplan adds the result-artifact frames to those admission records.
3. `src/remote/channel/pending-requests.ts:21` defines `open(id: string, options: { deadlineMs?: number; onTimeout?: (id: string) => void } = {}): Promise<T>` and line 59 calls `clearTimeout(entry.timer)` in `take`, with no reset method for a live entry.
4. `src/remote/channel/capture.ts:13` defines `export const CAPTURE_REPLY_TIMEOUT_MS = 15_000;`.
5. `src/remote/channel/index.ts:95` writes a frame with `this.transport.write(...)` and returns void, so the channel offers no backpressure signal to a chunk sender.
6. `src/plugins/sql/fold.ts:87` builds the `SqlExport` entry with `ref: ''`, and line 106 calls `resources.registerFile(file)` to mint a `/open/<id>` reference.
7. `src/plugins/sql/tabs.ts:19` defines `export const MAX_EXPORTS = 5;`.
8. `src/plugins/sql/activate.ts:223` calls `capabilities.notifyUser(answer.report.text, { tab: key, ...(file && { openFile: file }) });` for a console result.
9. `src/protocol/database.ts:154` defines the `kind: 'export'` answer carrying `path`, `name`, `size`, and `rows`.
10. `src/database/export.ts:25` defines `export const RESULT_ROW_LIMIT = 1_000_000;`, bounding a console result before transfer.
11. `src/remote/serve-detach.ts:57` creates its socket directory with `mkdtempSync(path.join(tmpdir(), 'jp-'))`, the private-temp-dir precedent for staged files.
12. `src/tab/cleanup.ts:63` runs `for (const id of tab.plugin.fileRefs) attempt(() => { openFiles.delete(id); });` when a tab closes, so plugin file references already have a release path.
13. `src/remote/channel/index.ts:164` defines `closed(): void`, the transport-loss trigger the remote lifecycle subplan uses to close the owned SQL tab.
14. `src/remote/manager.ts:182` defines `release(label: string): boolean`, the source-tab trigger the remote lifecycle subplan uses to close the owned SQL tab.

## Existing functionality

1. `src/remote/channel/capture.ts:20` defines `CaptureRequestTracker`, the correlated request/reply precedent with its own deadline at line 13.
2. `src/remote/channel/pending-requests.ts:16` defines `PendingRequests`, whose once-only `settle` at line 34 and `settleAll` at line 48 clear state on terminal paths.
3. `src/remote/channel/index.ts:88` defines `send(frame)`, the single frame-write path used by remote request families.
4. `src/database/export.ts:25` defines `RESULT_ROW_LIMIT`, the console-result ceiling.
5. `src/plugins/sql/fold.ts:96` defines `registerExports`, the one-time `/open` registration path for finished exports.
6. `src/plugins/sql/tabs.ts:73` defines `addExport`, which keeps the newest five exports via `MAX_EXPORTS` at line 19.
7. `src/plugins/sql/activate.ts:213` defines `say`, which publishes a console result line with its file link at line 223.
8. `src/protocol/database.ts:154` defines the `kind: 'export'` result shape, and line 115 defines `DatabaseStatementReport.file` for console results.
9. `src/plugins/topics.ts:133` emits one `databases` `changed` event per action, which re-runs the SQL plugin's notification.
10. `src/remote/serve-detach.ts:57` uses `mkdtempSync` under `tmpdir()` for a private remote socket directory.
11. `src/tab/cleanup.ts:63` deletes plugin file references when a tab closes.
12. `src/remote/manager.ts:182` defines `release`, one of the close triggers the remote lifecycle subplan uses.
13. `src/remote/channel/index.ts:164` defines `closed()`, the transport-loss trigger the remote lifecycle subplan uses.

## Implementation steps

1. Add `src/remote/channel/sql-artifact-staging.ts`, a focused module beside the channel that owns one private staging directory per request and process, appends chunks in declared index order, verifies each chunk's byte length and the final total, and exposes the completed path only after validation. Delete the staged file on a duplicate, out-of-order, short, or oversized chunk; never register a partial file. Server relative imports in the new module use `.js`. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

2. Extend the result-artifact frame payloads admitted by `src/remote/protocol-frames.ts` and the strict `decodeFrame` at `src/remote/protocol.ts:343` with the request id, process id, artifact kind and name, chunk index, total count, byte length, base64 bytes, final flag, and acknowledgement fields from the design decision; update the existing artifact-frame fixture in `src/remote/protocol.test.ts` in the same step. Add `src/remote/serve-sql-artifacts.ts` beside the far-side SQL dispatch: read each completed export or result file with `createReadStream`, encode bounded chunks with `Buffer`, pause the stream after each chunk, and resume only on its acknowledgement. Keep formatting and row limits on that side and add no frame type or version bump. Scope expansion, needed to deliver the transfer: `src/remote/serve-sql.ts` caches a path-bearing answer before its path is withheld so an artifact request can resolve to a far-side file the client never named; `src/remote/serve.ts` dispatches the existing artifact request and acknowledgement frames and cancels transfers on shutdown; `src/remote/frame/decode-sql.ts` adds the artifact-availability marker after withholding and bounds chunk length and base64 in strict decoding; `src/protocol/database.ts` leaves an empty-string marker on a withheld console report's `file` so the near side can tell an artifact follows without learning a peer path. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

3. Extend the focused tracker in `src/remote/channel/sql-requests.ts` with a restartable per-request timer that matches `CAPTURE_REPLY_TIMEOUT_MS`: re-arm it when a chunk is accepted, settle once with `Remote SQL request timed out.` on expiry, and clear pending state without changing `PendingRequests` or joining `src/remote/channel/index.ts`. Feed accepted chunks to the staging module, send the acknowledgement after each accepted chunk, and discard a late chunk after settlement. Scope expansion: `src/remote/channel/index.ts` exposes its existing `ChannelRequests` owner and `src/remote/channel/requests.ts` forwards chunk acceptance and disposal to the focused tracker, so the tracker can use the channel's one frame-write path without moving its timer into the channel state machine. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

4. Deliver a validated artifact as the existing `DatabaseResultView` shapes: a `kind: 'export'` answer for CSV and JSON and a query `report.file` for a console result, published once through the remote `databases` path at `src/plugins/topics.ts:133`. Extend `src/plugins/sql/fold.ts`, `src/plugins/sql/tabs.ts`, and `src/plugins/sql/activate.ts` only where a remote answer needs its staged path carried into `registerExports` or `say`; extract an `src/plugins/sql/artifact-delivery.ts` module if `activate.ts`, which has 162 counted lines today, would pass 200. Keep the local file path and the five-link bound unchanged. Scope expansion: `src/plugins/topic-actions.ts` publishes the reply's result as-is, replacing the temporary peer-path suppression at that boundary with the validated staged path the tracker substituted in; the wire-level withholding stays. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

5. Wire staged-artifact cleanup into the close-and-release routine in `src/remote/memory-tabs.ts` from `double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores-5-remote-memory-tab-lifecycle.md`, so a disconnect, timeout, validation failure, or closed tab deletes staged bytes and settles pending work once. Let `src/tab/cleanup.ts:63` release the plugin's `/open` references; add no unregister API. A fresh request mints a new id on the attached channel and a timed-out write is never replayed. Scope expansion: `src/remote/entry-factory.ts` routes inbound artifact chunks to the channel's tracker so stashing and settlement live with the request that owns them. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

6. Extend `src/remote/protocol.test.ts` for the new frame fields, add `src/remote/serve-sql-artifacts.test.ts` for bounded ordered chunks and acknowledgement pacing, add `src/remote/channel/sql-artifact-staging.test.ts` for length and ordering validation, extend `src/remote/channel/sql-requests.test.ts` for deadline restart and one-shot settlement, extend `src/plugins/sql/activate.test.ts` and `web/src/plugins/sql/SqlTab.test.tsx` for the delivered links, and extend `src/remote/memory-tabs.test.ts` for cleanup and no replay. Scope expansion: `src/plugins/topics.test.ts` replaces its two temporary-suppression assertions with the local staged path, and `src/protocol/database.test.ts` updates the pure transform for the empty-string console-file marker, so the replaced repair behavior is pinned at both boundaries. Update `product/specs/sql-database.md` and `product/specs/remote-server.md` with the chunk contract, the 15-second deadline, and the partial-file rule. Keep the four tests named in `Preserved behavior` passing. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

## User interface

1. A remote CSV or JSON export lands in the SQL tab's finished-export list as an ordinary download link, with the same name, row count, size tooltip, and newest-five bound as a local export (`web/src/plugins/sql/SqlTab.tsx:82-93`, `src/plugins/sql/tabs.ts:19`).
2. A remote console result lands as the ordinary one-line notification whose `openFile` link opens the result file (`src/plugins/sql/activate.ts:223`), with the same file icon as a local result.
3. While bytes are arriving, no partial link is visible and no `/open/<id>` reference for the artifact exists. A timeout shows `Remote SQL request timed out.` in the tab's existing feedback and Notifications, with no download link.
4. The person can submit a new request immediately after a timeout; no progress bar, retry prompt, or modal appears.

## Tests

1. Requirements 1–3: `src/plugins/sql/activate.test.ts` and `web/src/plugins/sql/SqlTab.test.tsx` cover a completed CSV export, a completed JSON export, and a completed console result ending as the usual download or notification link with intact bytes, names, sizes, and row counts.
2. Requirements 4–5: `src/remote/serve-sql-artifacts.test.ts` asserts formatting stays on the far host and that chunks carry stable request and process ids, bounded byte lengths, ordered indexes, and a final flag, with the next chunk sent only after its acknowledgement.
3. Requirements 6–8: `src/remote/channel/sql-requests.test.ts` covers a first reply at 15 seconds, a chunk accepted before the deadline that restarts it, and a stalled request reporting `Remote SQL request timed out.` exactly once.
4. Requirements 9–10: `src/remote/channel/sql-artifact-staging.test.ts` covers timeout, disconnect, duplicate index, out-of-order chunk, and declared-length mismatch, each leaving no registered file and no pending request.
5. Requirements 11–12: `src/remote/memory-tabs.test.ts` covers a fresh request after a timeout on the same attached channel and asserts the timed-out write is never replayed.
6. Requirement 13: `src/remote/channel/sql-requests.test.ts` covers a late final chunk or channel close after settlement producing no second notification and no second link.

## Out of scope

- Remote snapshots and local copies, general remote SQLite files, and live polling from the SQL tab.
- New database-connection commands, remote support for the typed `memory open` command, and a store ID copy control.
- Changing the SQL formatters, row limits, or the existing download and notification UI.
- A new frame type, a second protocol version bump, a change to `CaptureRequestTracker`, or a change to `PendingRequests`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `src/remote/channel/sql-artifact-staging.ts`, `src/remote/serve-sql-artifacts.ts`, `src/remote/channel/sql-requests.ts`, `src/plugins/sql/fold.ts`, `src/plugins/sql/activate.ts`, and `src/remote/memory-tabs.ts`; confirm a file is registered only after ordered length validation, every failure path settles once, and the private staging directory is empty after tab close. In a running app with a remote harness and its open memory SQL tab, run `SELECT title, content FROM records;` and open the notification's result file, then download a CSV and a JSON export from the tab. Throttle or stall the far side until 15 seconds pass and confirm the exact timeout text appears once with no partial link; submit the same request again on the attached channel and confirm it succeeds. A downloadable partial file, a second timeout line, or a replayed write fails the check.

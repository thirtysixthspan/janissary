<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Bound near-side SQL artifact staging so a peer cannot stream unlimited chunks into the temp directory

Existing Issue: The chunk decoder and staging module validate each chunk against the 64 KiB bound but never bound the declared total or cumulative staged bytes, so a peer can send an unlimited run of valid chunks that each restart the request deadline and grow a temp file without end. Severity: 8/10

Existing Risk: 7/10 - A compromised or malicious far host can exhaust the near host's temp disk while keeping the request alive, blocking later downloads and the app's own writes.

Proposal Risk: 2/10 - A fixed artifact-size ceiling and cumulative byte counter at the ingest boundary bound the damage, with the remaining risk that a ceiling set too high still fails to protect a small disk.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "bound near-side SQL artifact staging against peer-driven disk exhaustion". Add a maximum artifact size beside `SQL_ARTIFACT_CHUNK_BYTES` in `src/remote/sql-frames.ts`, reject an oversized `total` as a malformed frame in `decodeArtifactChunk` in `src/remote/frame/decode-sql.ts`, and enforce the same ceiling in `SqlArtifactStaging.accept` in `src/remote/channel/sql-artifact-staging.ts` by tracking cumulative accepted bytes. On rejection, delete the staging directory through the existing `discard()` and settle the request once through `RemoteSqlRequests.acceptChunk` in `src/remote/channel/sql-requests.ts`; a rejected chunk must not rearm the deadline. Extend `src/remote/protocol.test.ts` with an oversized-total decode case and `src/remote/channel/sql-artifact-staging.test.ts` with a cumulative-limit case asserting the directory is gone. The accepted-chunk and deadline tests in `src/remote/channel/sql-requests.test.ts` must keep passing untouched.


* Delete completed staged SQL artifacts when their tab or channel ends

Existing Issue: On the final chunk `RemoteSqlRequests.finish` keeps the staging object but deletes its entry, so `discard()`, `settleAll()`, and `RemoteMemoryTabs.discardArtifacts` can no longer reach it and the temp directory survives tab close, disconnect, and shutdown. Severity: 6/10

Existing Risk: 6/10 - Every successful remote export or console result leaves a permanent copy of remote data in the near host's temp directory, so ordinary use slowly fills the disk and the bytes outlive the tab that opened them.

Proposal Risk: 2/10 - A retained reference keyed to the owning session, process, and request makes completed stages reachable by the existing close-and-release path, with the remaining risk of a stale reference when identifiers are reused.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "clean up completed staged SQL artifacts when their tab or channel ends". Keep completed `SqlArtifactStaging` instances in a registry in `src/remote/channel/sql-requests.ts` keyed by session, process, and request rather than dropping them in `finish(request, true)`, and dispose them through the existing `discard()` for a tab, a process, and the whole channel. Call that disposal from `discardSqlArtifacts` in `src/remote/channel/requests.ts` and from `discardArtifacts` and `releaseOwned` in `src/remote/memory-tabs.ts`, including `settleAll()`. Do not try to delete bytes through the plugin's `/open` reference: `src/tab/cleanup.ts` and `registerFile` in `src/tab/manager.ts` only drop the id mapping. Add a case to `src/remote/memory-tabs.test.ts` asserting the staged directory for a completed transfer is gone after tab release and after channel end, and keep the completion tests in `src/remote/channel/sql-requests.test.ts` passing.


* Give far-side SQL artifact transfers an inactivity deadline

Existing Issue: `startSqlArtifact` waits indefinitely for each acknowledgement and `emitSqlResult` caches a transfer until a request arrives, so a stalled or disconnected client leaves an open read stream and cached path in the far-side map until the whole server shuts down. Severity: 5/10

Existing Risk: 5/10 - A client that stops acknowledging after the first chunk pins a file descriptor and transfer entry on the far host, and enough stalled transfers exhaust descriptors or retain paths for files already removed.

Proposal Risk: 2/10 - A per-transfer inactivity timer matching the near side's fifteen-second deadline releases the stream and map entry on the same schedule, with the remaining risk that a legitimately slow transfer between chunks is cut off early.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "expire stalled far-side SQL artifact transfers". In `src/remote/serve-sql-artifacts.ts`, arm a fifteen-second inactivity timer in `startSqlArtifact` that restarts whenever `ackSqlArtifact` accepts an index, and on expiry destroy the stream, release the pending acknowledgement so the loop unwinds, and delete the transfer; also bound how long an artifact cached by `emitSqlResult` waits for a request. Call `cancelSqlArtifacts(process)` from the far-side process-exit handler in `src/remote/serve-processes.ts` and from the channel-close path in `src/remote/serve.ts` instead of relying only on `RemoteServer.shutdown()`. Add tests in `src/remote/serve-sql-artifacts.test.ts` for an unacknowledged transfer expiring and for `cancelSqlArtifacts(process)` leaving no cached entry, and keep the bounded-ordered-chunks test passing.

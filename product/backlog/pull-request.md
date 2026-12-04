<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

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

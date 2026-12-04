<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Give far-side SQL artifact transfers an inactivity deadline

Existing Issue: `startSqlArtifact` waits indefinitely for each acknowledgement and `emitSqlResult` caches a transfer until a request arrives, so a stalled or disconnected client leaves an open read stream and cached path in the far-side map until the whole server shuts down. Severity: 5/10

Existing Risk: 5/10 - A client that stops acknowledging after the first chunk pins a file descriptor and transfer entry on the far host, and enough stalled transfers exhaust descriptors or retain paths for files already removed.

Proposal Risk: 2/10 - A per-transfer inactivity timer matching the near side's fifteen-second deadline releases the stream and map entry on the same schedule, with the remaining risk that a legitimately slow transfer between chunks is cut off early.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "expire stalled far-side SQL artifact transfers". In `src/remote/serve-sql-artifacts.ts`, arm a fifteen-second inactivity timer in `startSqlArtifact` that restarts whenever `ackSqlArtifact` accepts an index, and on expiry destroy the stream, release the pending acknowledgement so the loop unwinds, and delete the transfer; also bound how long an artifact cached by `emitSqlResult` waits for a request. Call `cancelSqlArtifacts(process)` from the far-side process-exit handler in `src/remote/serve-processes.ts` and from the channel-close path in `src/remote/serve.ts` instead of relying only on `RemoteServer.shutdown()`. Add tests in `src/remote/serve-sql-artifacts.test.ts` for an unacknowledged transfer expiring and for `cancelSqlArtifacts(process)` leaving no cached entry, and keep the bounded-ordered-chunks test passing.

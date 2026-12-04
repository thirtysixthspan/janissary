<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle an oversized artifact transfer without closing the whole remote channel

Existing Issue: The new total bound in decodeArtifactChunk returns a malformed-frame error, and RemoteChannel.dispatch treats every malformed frame as fatal, so a legitimate export over 64 MiB closes the channel and fails every unrelated request instead of settling only that transfer. Severity: 8/10

Existing Risk: 8/10 - One large export or console result severs the attached session, settles all in-flight SQL requests with a malformed-frame error, closes the SQL tab, and forces the person to reconnect and redo other work.

Proposal Risk: 2/10 - With the bound enforced on the per-request staging path instead, an oversized transfer is refused, discarded, and settled once through the existing failure feedback while the channel stays attached; the only residue is that the first chunk is decoded before rejection, which the explicit declared-total check makes harmless.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "handle an oversized artifact transfer without closing the whole remote channel". Remove the total bound from decodeArtifactChunk in src/remote/frame/decode-sql.ts so an oversized declared count still decodes as a normal frame, then add the equivalent bound to the valid expression in SqlArtifactStaging.accept in src/remote/channel/sql-artifact-staging.ts so the first chunk is refused, the existing discard() removes the directory, and RemoteSqlRequests.acceptChunk in src/remote/channel/sql-requests.ts settles the request once through failArtifact with no acknowledgement and no deadline restart. Keep SQL_ARTIFACT_MAX_BYTES in src/remote/sql-frames.ts as the single ceiling and derive the chunk-count bound from it at each use. Update the oversized-total case in src/remote/protocol.test.ts to expect a decoded frame rather than a malformed error, add a case in src/remote/channel/sql-artifact-staging.test.ts asserting an oversized total is invalid with the directory gone, and add a channel-level case in src/remote/channel/sql-requests.test.ts asserting the transport is not killed and an unrelated in-flight request still settles normally. Verify with those test files, including the channel-level assertion that the channel remains attached.


* Keep the far-side artifact timeout tied to the near-side deadline

Existing Issue: SQL_ARTIFACT_TIMEOUT_MS in src/remote/serve-sql-artifacts.ts duplicates CAPTURE_REPLY_TIMEOUT_MS from src/remote/channel/capture.ts with neither a shared source nor a test, so the two ends of one exchange can drift apart silently. Severity: 2/10

Existing Risk: 3/10 - A future edit to either deadline gives the two ends different inactivity windows, contradicting the promised shared fifteen-second schedule while every current test still passes.

Proposal Risk: 1/10 - A single equality assertion pins the relationship without changing any runtime path, leaving only the small chance that a later contributor deletes the assertion.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "keep the far-side artifact timeout tied to the near-side deadline". Add a small case in src/remote/serve-sql-artifacts.test.ts that imports CAPTURE_REPLY_TIMEOUT_MS from src/remote/channel/capture.ts and asserts it equals SQL_ARTIFACT_TIMEOUT_MS, so changing either value fails a test; alternatively hoist one shared constant into src/remote/sql-frames.ts, which both sides already import, and reference it from both modules while leaving the near-side capture behavior untouched. Verify with the serve-sql-artifacts test file.

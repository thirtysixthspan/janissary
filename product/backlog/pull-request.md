<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Order the far-side SQL in-flight drain before teardown closes the handles it is meant to protect.

Existing Issue: In src/remote/serve.ts, `shutdown` captures `settleSqlRequests()` but calls `processes.killAll()` first, and that `killAll` closes every store through `disposeProcessResources` in src/remote/serve-processes-dispose.ts, so the drain is awaited only after the handles it protects are gone; `settleSqlRequests` in src/remote/serve-sql.ts also polls with `queueMicrotask`, which would spin without yielding if completion ever left the synchronous path. Severity: 5/10

Existing Risk: 4/10 - If a SQL operation ever outlives its frame through a re-entrant emit, a later async operation, or a long statement, its `DatabaseSync` is closed under it and the correlated `sql-reply` is lost with no path left to reopen the store.

Proposal Risk: 2/10 - Awaiting the drain before process teardown only delays shutdown for work that is synchronous today, and the gate that refuses requests once `stopping` is set is unchanged, so no new surface appears.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "order the far-side SQL in-flight drain before teardown closes the handles it protects". In src/remote/serve.ts, move the await of `settleSqlRequests()` ahead of `this.provisioned?.processes.killAll()` so no store is disposed while a request is still answering; because `killAll()` is synchronous, restructure `shutdown` into an async prelude that closes the gate, awaits the drain, then runs the existing synchronous teardown and `finishShutdown`, keeping the fast path for when no drain is pending and preserving the order that `removeAll` follows the ACP and run-clone drains as pinned by `shuts down and removes the workspace on an explicit shutdown frame`. Keep the `!this.stopping` gate on `answerSqlRequest` and its existing refusal unchanged. In src/remote/serve-sql.ts, replace the `queueMicrotask` polling in `settleSqlRequests` with a deferred resolved when the counter reaches zero so the drain cannot starve other work. Add a case in src/remote/serve.test.ts holding a request in flight at shutdown and asserting store release and exit happen only after its `sql-reply`, and keep `settles an answering request before releasing its store` in src/remote/serve-sql.test.ts passing unchanged.


* Share the remote-result path-withholding transform between the decoder and the publisher instead of keeping two copies that can drift apart.

Existing Issue: The repair adds the same export-`path` blanking and query-`report.file` removal twice, as `withholdPeerPaths` in src/remote/frame/decode-sql.ts and `withholdRemotePaths` in src/plugins/topic-actions.ts, so a future path-bearing result kind must be handled in both places or one boundary silently lets a peer path through. Severity: 3/10

Existing Risk: 3/10 - These two functions are the whole guard between a peer-chosen path and the OS file opener; if only one is updated when result shapes grow, a remote export or console line can regain a locally openable path with no decoder test covering the missed boundary.

Proposal Risk: 1/10 - One shared pure transform called from both existing boundaries keeps the two-boundary defense intact and changes no frame shape, local export path, or notification.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "share the remote SQL path-withholding transform across both boundaries". Extract the identical export-`path` blanking and query-`report.file` removal into one exported pure function taking and returning `DatabaseResultView`, placed with the result type in src/protocol/database.ts or a small sibling module that both src/remote/frame/decode-sql.ts and src/plugins/topic-actions.ts can import. Call it from `decodeSqlReply` and from the successful `channel.requestSql` branch before `publish`, leaving both call sites, the malformed-report validation, refusal shapes, and local `DatabaseBrowser` handling exactly as they are. Keep the path-withholding cases in src/remote/protocol.test.ts and the export and console publication cases in src/plugins/topics.test.ts passing unchanged; no new frame field, protocol version, or documentation change belongs here.

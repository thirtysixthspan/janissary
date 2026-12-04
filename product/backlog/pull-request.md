<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share the remote-result path-withholding transform between the decoder and the publisher instead of keeping two copies that can drift apart.

Existing Issue: The repair adds the same export-`path` blanking and query-`report.file` removal twice, as `withholdPeerPaths` in src/remote/frame/decode-sql.ts and `withholdRemotePaths` in src/plugins/topic-actions.ts, so a future path-bearing result kind must be handled in both places or one boundary silently lets a peer path through. Severity: 3/10

Existing Risk: 3/10 - These two functions are the whole guard between a peer-chosen path and the OS file opener; if only one is updated when result shapes grow, a remote export or console line can regain a locally openable path with no decoder test covering the missed boundary.

Proposal Risk: 1/10 - One shared pure transform called from both existing boundaries keeps the two-boundary defense intact and changes no frame shape, local export path, or notification.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "share the remote SQL path-withholding transform across both boundaries". Extract the identical export-`path` blanking and query-`report.file` removal into one exported pure function taking and returning `DatabaseResultView`, placed with the result type in src/protocol/database.ts or a small sibling module that both src/remote/frame/decode-sql.ts and src/plugins/topic-actions.ts can import. Call it from `decodeSqlReply` and from the successful `channel.requestSql` branch before `publish`, leaving both call sites, the malformed-report validation, refusal shapes, and local `DatabaseBrowser` handling exactly as they are. Keep the path-withholding cases in src/remote/protocol.test.ts and the export and console publication cases in src/plugins/topics.test.ts passing unchanged; no new frame field, protocol version, or documentation change belongs here.

# Keep the locally staged artifact path at plugin publication

**Complexity: 4/10** — 12 requirements and 8 test scenarios across 2 production files, ~6 added lines (p=5.09).

## Goal

A remote SQL export or console result whose bytes have finished staging locally must keep the staged path when the host publishes the answer to the `databases` topic. The current publication boundary applies the peer-path-withholding transform to every successful reply, so it erases the very path that gives the export a download link and the console result a notification file link. Mark the replies that carry a locally staged path and withhold paths only from unmarked replies, so a person can open what the feature just staged while every far-host path stays hidden.

## Requirements

1. "Deliver the plan's remote export and console-result download links by keeping the locally staged path at the plugin publication boundary."
2. "stop applying `withholdRemotePaths` unconditionally to every successful `reply.result`" in `runRemoteDatabaseAction`.
3. "Carry an explicit marker on the reply from RemoteSqlRequests".
4. "set where `withArtifactPath` substitutes the staged path during chunk completion".
5. "apply the transform at publication only when that marker is absent".
6. "leaving refusals [...] in their existing withheld shape" — a locally minted refusal is published exactly as built.
7. "answers that never went through staging in their existing withheld shape" — a successful unmarked reply is transformed before publication.
8. "Do not weaken the peer-path security guard: every unmarked remote answer must still have its paths withheld."
9. "Add the regression cases in `src/plugins/topics.test.ts` for a complete remote export and a console result with locally staged paths".
10. "keep the far-host-path blanking cases passing".
11. "Keep `src/remote/channel/sql-requests.test.ts` and `src/plugins/sql/activate.test.ts` unchanged."
12. "Confirm the folded export in `src/plugins/sql/fold.ts` registers a /open/<id> reference and the notification in `src/plugins/sql/activate.ts` carries openFile."

## Design decisions

- The marker lives on `SqlReply`, the reply type `RemoteSqlRequests` settles, because that is the one place that knows a locally staged path replaced a blanked peer path.
- The marker is internal to the near host. It is never decoded from a wire frame, so a far host cannot mark its own paths as local.
- The marker is set in the same branch that substitutes the staged path, after the final chunk validates, so a partial or failed transfer stays unmarked.
- Publication checks the marker rather than inspecting the path value. Path shape is not a trust signal; the staging history is.
- The peer-path transform stays a single pure function applied at the frame decoder, the far-side emitter, and publication for unmarked replies. No second blanking rule is introduced.
- Refusals are minted locally and carry no result, so they keep their current shape and never reach the transform.
- The staged path is published verbatim so the existing file registration and notification code can keep building the download and open links.

## Preserved behavior

1. A far-host export path is still blanked at publication for an unmarked reply, and no peer path appears in the published result. Keep `src/plugins/topics.test.ts`, "withholds the far-host path from a remote export reply", passing.
2. A far-host console result file is still blanked at publication for an unmarked reply, with the report text unchanged and no peer path in the serialized result. Keep `src/plugins/topics.test.ts`, "withholds the far-host file from a remote console result", passing.
3. A remote action naming a session with no channel still publishes the exact schema refusal under the plugin request id. Keep `src/plugins/topics.test.ts`, "records one refusal under the plugin request id when the remote session is gone", passing.
4. A completed chunk transfer still settles with the locally staged path and the staged bytes remain readable. Keep `src/remote/channel/sql-requests.test.ts`, "restarts the deadline on each accepted chunk and delivers the staged path", unchanged and passing.
5. A finished export still gets one `/open/<id>` reference and a console result still reaches `notifyUser` with `openFile`. Keep `src/plugins/sql/activate.test.ts`, "registers an export exactly once and keeps the reference across later updates", unchanged and passing.

## Assumptions

1. `src/plugins/topic-actions.ts:61-63` passes every successful `reply.result` through `withholdRemotePaths` immediately before `publish`, while line 62 publishes a locally minted refusal.
2. `src/remote/channel/sql-requests.ts:16` defines `SqlReply` as `{ result?: DatabaseResultView; error?: string }`, and line 107 settles the completed reply with the result from `withArtifactPath`.
3. `src/remote/channel/sql-requests.ts:47-51` `withArtifactPath` substitutes the staged path only for an export with a blank path or a query with a blank report file; other result kinds pass through unchanged.
4. `src/remote/frame/decode-sql.ts:98` and `src/remote/serve-sql-artifacts.ts:76` already withhold peer paths before the reply reaches the near host.
5. `src/protocol/database.ts:165-173` `withholdRemotePaths` blanks an export `path` and a query `report.file` without altering other result kinds or the report text.
6. `src/plugins/sql/fold.ts:96-107` `registerExports` turns a recorded export path into a `registerFile` reference, and `src/plugins/sql/activate.ts:221-226` `say` passes a non-empty `report.file` as `openFile`.
7. `product/specs/sql-database.md:73` currently claims every published remote answer has an empty export path and result file, which contradicts the staged-artifact links described just above it.

## Existing functionality

1. `src/remote/channel/sql-requests.ts:47` `withArtifactPath` replaces a blanked peer path with the locally staged file after the final validated chunk.
2. `src/remote/channel/pending-requests.ts:34` `settle` resolves one request exactly once with the supplied reply value.
3. `src/plugins/topic-actions.ts:46` `publish` records the result and emits the single `databases` change signal.
4. `src/protocol/database.ts:165` `withholdRemotePaths` is the one pure transform for peer paths.
5. `src/plugins/topics.test.ts:249` `remoteReplyFixture` supplies a mocked `requestSql` and records what `browseRecord` receives.
6. `src/plugins/sql/fold.ts:96` `registerExports` and `src/plugins/sql/activate.ts:215` `say` consume the published paths to build the download and notification links.

## Implementation steps

1. In `src/remote/channel/sql-requests.ts`, add a marker field to `SqlReply` and set it only in the final-chunk branch of `acceptChunk`, in the same settlement that carries the result from `withArtifactPath`. Leave `resolve`, refusals, early completion, and all other settlement paths unmarked. Run `npm --silent run check:diff -- --quiet`; it must be green before continuing.
2. In `src/plugins/topic-actions.ts`, branch the successful-reply path on that marker: an unmarked result goes through `withholdRemotePaths` as before; a marked result is published verbatim. Keep the channel-unavailable and rejection refusals, `publish`, `operationOf`, and `refusal` untouched. Run `npm --silent run check:diff -- --quiet`; it must be green before continuing.
3. In `product/specs/sql-database.md`, correct the paragraph that says every published remote answer has empty paths: unmarked answers keep their paths withheld, and an answer whose artifact finished staging publishes the local path so the export link and console file link work. Leave the far-host-path guarantee and the allow-list wording intact. Run `npm --silent run check:diff -- --quiet`; it must be green before continuing.

## UI design

None. The SQL tab renders the same export list, notifications, and grid; only a published path that used to be blank now reaches the existing link builders.

## Tests

`src/plugins/topics.test.ts` — add two regression cases beside the existing far-host cases. The export case drives a complete remote export through `runRemoteDatabaseAction` with a reply carrying the staged-path marker and a local path, and asserts `browseRecord` receives that path unchanged with name, size, and row count intact. The console case supplies a marked query reply whose report file is a local staged path and asserts the published result keeps that file, which is the value the notification's `openFile` link reads. Keep both far-host withholding tests and the missing-channel refusal test exactly as they are; their unmarked replies must still be transformed.

`src/remote/channel/sql-requests.test.ts` and `src/plugins/sql/activate.test.ts` — no edits. Their staged-path delivery case, export reference case, and notification link cases pin the behavior that must not move. Read `src/plugins/sql/fold.ts` and `src/plugins/sql/activate.ts` to confirm the published path feeds `registerFile` and `openFile`.

## Out of scope

- Changing `withholdRemotePaths`, the frame decoder, the far-side emitter, or the wire contract.
- Changing artifact staging, chunk transfer, timeouts, size limits, or file registration.
- Changing the refusal shape or local database operations.
- Adding a marker to wire frames or letting a far host supply one.
- Help pages, user and developer documentation, and the pull request description: no command, flag, key binding, or documented behavior outside this fix changes.

## Verification

Run `npm --silent run check:diff -- --quiet` after each implementation step and after the tests; lint, typecheck, and server tests must all pass. In a running app with a remote harness whose store has a ready Memory icon, open the store, run a console statement that returns rows, and download a CSV export. Expect the notification's file link and the finished-export link to open locally staged bytes, while no `/srv/ws/...` path appears in the tab, notification, or published result. A blank export path, a missing file link, or a visible far-host path is a failure.

# Withhold peer-supplied paths from remote SQL results

**Complexity: 4/10** — ~35 production lines across 2 files, 7 requirements and 7 scenarios (p=5.09); the two-boundary guard and report validation drive it.

## Goal

Keep a remote `sql-reply` from handing the local SQL tab a file path chosen on the far host. The new decoder accepts any string in `export.path` and `query.report.file`, so a peer can make the tab remember a path and hand it to the OS file opener. Until framed artifact transfer writes a local file, both the in-flight decoding boundary and the publishing boundary must strip those paths, while leaving local export handling exactly as it is.

## Requirements

1. “Keep peer-supplied SQL result file paths away from the local OS file opener.” A peer-chosen path in a remote answer must never become a locally openable path.
2. “In `src/remote/frame/decode-sql.ts`, reject or explicitly mark absolute `path` on `export` results and `report.file` on `query` results rather than accepting any string.” A decoded answer must not carry the peer's path as a usable local path.
3. “Validate `report` when it is present.” A `query` result whose `report` is not a report object with text is a malformed frame.
4. “When publishing a reply obtained through `channel.requestSql`, clear or tag those path fields so `src/plugins/sql/fold.ts` cannot call `rememberPath` with a far-host path.” A published remote export has no path the tab can remember.
5. “and `src/plugins/sql/activate.ts` cannot pass `report.file` to `notifyUser({openFile})`.” A published remote console result has no file the notification can open.
6. “Leave the local `DatabaseBrowser` result path unchanged.” A local export still gets its real path and download link.
7. “Add cases to `src/remote/protocol.test.ts` and `src/plugins/topics.test.ts` asserting a remote reply with an absolute `path` or `report.file` publishes no locally openable path.” Both boundaries get regression cases.

## Design decisions

- Strip at both boundaries rather than rejecting the frame: an honest far host legitimately reports rows whose file does not exist locally, and rejecting the whole reply would lose the grid the user asked for. An empty export `path` and a console `report` without `file` are the explicit markers that the peer's path was withheld.
- Strip every peer-supplied path, not only paths absolute on the local OS: the peer runs on another host, so a Windows path sent to a Unix client (or the reverse) is still peer-chosen. Both fields are withheld at decode, and again at publication where a fake channel can bypass the decoder.
- Validate `report` as an object with a `text` string and an optional `file` string; the frame is malformed when the field is anything else. The text is preserved so the console line still says what the statement returned.
- Keep the `sql-reply` wire shape and protocol version untouched: the marker is a value withheld after decode, not a new frame field. The existing result shapes already tolerate an empty path and a report without a file.
- This is a holding measure. Framed artifact transfer supplies a locally written path later and replaces the withheld link; this plan does not stage or write any artifact.

## Preserved behavior

1. A local export still writes a real file and the tab still remembers its path and offers a download link. Reject any change that blanks a `DatabaseBrowser` result or the local export path. Keep `src/database/export.test.ts`, “writes every row of the query, not one page of it”, passing.
2. A local console result still produces one notification line whose `openFile` link opens the file holding all of it. Reject a second notification or a line with no link for a local result. Keep `src/plugins/sql/activate.test.ts`, “says a result in one line, and links the file holding all of it”, passing.
3. An ordinary schema answer still round-trips as a `sql-reply`. Reject a change that refuses a valid result with no path fields. Keep `src/remote/protocol.test.ts`, “round-trips a correlated SQL request and its schema answer”, passing.
4. A remote action still publishes exactly one result under the plugin's request id. Reject a change that drops the answer or publishes twice. Keep `src/plugins/topics.test.ts`, “records one refusal under the plugin request id when the remote session is gone”, passing.

## Assumptions

1. `src/protocol/database.ts:115` and `:154` define `DatabaseStatementReport.file` and the `kind: 'export'` result's `path`; both are optional or empty-tolerant at their consumers.
2. `src/plugins/sql/fold.ts:86` calls `tabs.rememberPath(key, answer.name, answer.path)` for every export, and `src/plugins/sql/fold.ts:105` skips registration for a falsy `pathFor` result.
3. `src/plugins/sql/activate.ts:223` adds `openFile` only when `answer.report.file` is truthy.
4. `src/remote/channel/sql-requests.ts:13` defines `SqlReply` as `{ result?: DatabaseResultView; error?: string }`; every reply delivered through `channel.requestSql` comes from a remote frame.
5. `src/plugins/topic-actions.ts:58` is the only production caller of `channel.requestSql`, and its result goes straight to `managers.database.browseRecord`.
6. `src/remote/frame/decode-sql.ts:11` already imports the shared decode helpers, so the new predicate belongs beside `isResult` in that module.

## Existing functionality

1. `src/remote/frame/decode-sql.ts:52` defines `isResult`, the single validation point for `sql-reply` result shapes.
2. `src/remote/frame/decode-shared.ts:8` defines `malformed`, the shared refusal for an invalid frame.
3. `src/plugins/topic-actions.ts:45` defines `publish`, the one path from a remote answer to the database topic.
4. `src/plugins/sql/fold.ts:105` already refuses to register a file for a falsy remembered path.
5. `src/plugins/sql/activate.ts:219` already omits the link when a report carries no `file`.

## Implementation steps

1. In `src/remote/frame/decode-sql.ts`, add a report predicate beside `isResult` that requires an object with a `text` string and an optional `file` string, and require it for `query` results that carry `report`. Extend `decodeSqlReply` so a result with an export `path` is decoded with that path withheld, and a query result whose report carries `file` is decoded with the report text but no file. Keep the refusal text and all other branches unchanged. Relative imports stay `.js`. Build and check with `npm --silent run check:diff -- --quiet`, leaving the tree green.

2. In `src/plugins/topic-actions.ts`, add a helper that takes a `DatabaseResultView` from a remote reply and returns it with an export `path` blanked and a query report's `file` removed, leaving all other fields intact. Apply it to `reply.result` in the successful `channel.requestSql` branch before `publish`; refusals and failures keep their current shapes. Do not change local `DatabaseBrowser` actions. Build and check with `npm --silent run check:diff -- --quiet`, leaving the tree green.

3. Confirm the two modules stay under the 200-line limit; extract a small pure helper module only if an edit crosses it, never by compacting code. Build and check with `npm --silent run check:diff -- --quiet`, leaving the tree green.

## UI design

1. A remote CSV or JSON export no longer appears as a download link pointing at the far host's path; until artifact transfer lands, the tab shows the export entry without a path it can open.
2. A remote console result still shows its one notification line and text, but without a file icon or `openFile` link while the peer's path is withheld.
3. Local exports and local console results keep their existing links and icons unchanged.

## Tests

1. `src/remote/protocol.test.ts`, in the `remote SQL frames` describe: a `sql-reply` whose `export.path` is absolute decodes with no usable local path; one whose `query.report.file` is absolute keeps the report text but no file; a malformed `report` is refused as a malformed frame. These pin requirements 2, 3, and 7.
2. `src/plugins/topics.test.ts`, in the `databases topic source` describe: a remote export action whose faked `channel.requestSql` reply carries an absolute `path` publishes a result with no openable path; a remote query reply whose `report.file` is absolute publishes a report with no file. These pin requirements 4, 5, and 7.
3. The preserved-behavior tests named above run unchanged with `npm --silent run check:diff -- --quiet`.

## Out of scope

- No framed artifact transfer, staging directory, acknowledgement, or locally written artifact file.
- No change to local `DatabaseBrowser` result handling, `DatabaseManager`, or `src/database/export.ts`.
- No change to the `sql-reply` frame union, protocol version, or SQL tab client components.
- No change to existing tests, help pages, or user and developer documentation.

## Verification

Run `npm --silent run check:diff -- --quiet` after each implementation step and after the tests. Read `src/remote/frame/decode-sql.ts` and `src/plugins/topic-actions.ts` and confirm a peer path cannot survive either boundary while a local result keeps its path. With an attached remote harness whose memory store has rows, run a `SELECT` in its SQL tab and an export from the grid: the console line has no file icon, and the finished export has no download link, until artifact transfer lands; the same operations on a local database still show both links. A peer path opening a local file fails the check.

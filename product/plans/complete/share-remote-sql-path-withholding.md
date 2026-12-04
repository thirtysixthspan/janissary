# Share the remote SQL path-withholding transform across both boundaries

**Complexity: 3/10** — About 10 added lines, 3 existing production files, and 5 behavior requirements (p=4.69).

## Goal

Remote SQL answers must never hand the local machine a path the far host chose. The decoder and the plugin publication path currently carry separate copies of the same transform, so adding a future path-bearing result kind could update one boundary and silently let a peer path through the other. One shared transform keeps both routes under the same rule without changing what the user sees.

## Requirements

1. The repair adds the same behavior “into one exported pure function taking and returning `DatabaseResultView`”.
2. That function performs the “export-`path` blanking”.
3. That function performs the “query-`report.file` removal”.
4. The function is “Call[ed] ... from `decodeSqlReply`”.
5. The function is called “from the successful `channel.requestSql` branch before `publish`”.

## Design decisions

- Define the transform beside `DatabaseResultView` in `src/protocol/database.ts`, the module that owns the result shape, so no new module or wire type is introduced.
- Keep the function pure: it returns a new result for the two path-bearing kinds and the unchanged input for every other kind, matching both existing function bodies.
- Import the function directly from its defining module in each boundary, per the project's direct-import rule; do not route a value through the `src/protocol.ts` wire-contract re-exports.
- Leave both call sites, the malformed-report validation, the refusal shapes, local `DatabaseBrowser` handling, frame shapes, protocol version, and documentation as they are.

## Preserved behavior

1. A decoded remote export answer still carries an empty path and no locally openable file. Pinned by “withholds an absolute export path from a remote answer” in `src/remote/protocol.test.ts`.
2. A decoded remote query answer keeps its console text without a `report.file`. Pinned by “keeps the console text but withholds its file path from a remote answer” in `src/remote/protocol.test.ts`.
3. A malformed query report is still refused rather than decoded. Pinned by “refuses a query result whose report is %j” in `src/remote/protocol.test.ts`.
4. An export answer published from a remote request still has no locally openable path. Pinned by “publishes no locally openable path for a remote export reply” in `src/plugins/topics.test.ts`.
5. A console answer published from a remote request still has no openable file link. Pinned by “publishes no openable file for a remote console result” in `src/plugins/topics.test.ts`.
6. A missing remote channel still publishes the existing refusal shape. Pinned by “records one refusal under the plugin request id when the remote session is gone” in `src/plugins/topics.test.ts`.

## Assumptions

1. `src/protocol/database.ts:121` defines the `DatabaseResultView` union whose export branch carries `path` and whose query branch carries an optional `report`.
2. `src/remote/frame/decode-sql.ts:76` and `src/plugins/topic-actions.ts:45` hold identical transform bodies, so a single exported function can replace both.
3. `src/plugins/topic-actions.ts:66` is the successful `channel.requestSql` branch that publishes the result; the refusal branches at lines 64 and 74 are separate.
4. `src/protocol.ts:85` re-exports database types as the client wire contract, but server modules import values directly from the defining module as `ai/guidelines/imports-and-barrel-files.md` requires.

## Existing functionality

1. `src/protocol/database.ts:115` defines `DatabaseStatementReport` with its optional `file`.
2. `src/remote/frame/decode-sql.ts:25` validates a query report before the transform runs.
3. `src/remote/frame/decode-sql.ts:99` already applies path withholding inside `decodeSqlReply`.
4. `src/plugins/topic-actions.ts:70` already applies path withholding before `publish` in the successful reply branch.
5. `product/specs/remote-server.md:1022` records that a far-host path is never offered as a local file and that local exports and links are unaffected.

## Implementation steps

1. Add one exported pure transform to `src/protocol/database.ts` beside `DatabaseResultView`: it accepts and returns `DatabaseResultView`, blanks `path` for an export result, drops `report.file` for a query result with a report, and returns every other result unchanged. Match the existing branch order and object-spread style. Run `npm --silent run check:diff -- --quiet`.
2. In `src/remote/frame/decode-sql.ts`, import the transform directly from `../../protocol/database.js`, remove the local `withholdPeerPaths` function, and call the shared transform at the same point inside `decodeSqlReply`. Leave validation and every other decoder branch unchanged. Run `npm --silent run check:diff -- --quiet`.
3. In `src/plugins/topic-actions.ts`, import the transform directly from `../protocol/database.js`, remove the local `withholdRemotePaths` function, and call the shared transform in the successful `channel.requestSql` branch before `publish`. Leave the refusal branches and `publish` unchanged. Run `npm --silent run check:diff -- --quiet`.
4. Add direct tests for the shared transform and update the remote SQL spec. Run `npm --silent run check:diff -- --quiet`.

## UI design

1. No surface changes: a remote export still offers no download link, a remote console result still offers no file link, and local exports and result links keep theirs.

## Tests

1. In `src/protocol/database.test.ts`, pass an export result with a peer path to the shared transform and assert the path is empty while name, size, rows, request id, database, and any error survive (requirement 2).
2. In the same file, pass a query result whose report has text and a file and assert only the text remains, with the grid untouched (requirement 3).
3. In the same file, pass a query result without a report and a schema result through the transform and assert each comes back unchanged (requirement 1's pure, non-path-bearing cases).
4. Keep every case in `src/remote/protocol.test.ts` and `src/plugins/topics.test.ts` unchanged, including the preserved behavior cases above (requirements 4 and 5).

## Out of scope

- A new frame field, artifact transfer, or a protocol-version bump.
- Changes to malformed-report validation, refusal shapes, local `DatabaseBrowser` handling, frame shapes, help pages, or `documentation/`.
- Adding a new result kind or changing the rendered SQL tab.

## Verification

Run `npm --silent run check:diff -- --quiet`. For a manual check, drive a remote SQL export and a console statement whose far host names a path: the published export has an empty path and no download link, and the console report keeps its text with no file icon. A peer path appearing as a local link on either route, or a local export losing its link, is a failure.

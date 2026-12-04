# Withhold far-host paths at the plugin publication boundary

**Complexity: 3/10** — ~3 added lines in 1 production file, 6 requirements and 5 test scenarios (p=4.21).

## Goal

A remote SQL answer published to the `databases` topic must never carry a file path from the harness host. `withholdRemotePaths` already blanks those paths at the frame decoder and the far-side emitter, but the plugin publication route publishes `reply.result` directly. Apply the same transform there so the promise in the delivered plan holds on every route, without changing artifact staging or the wire contract.

## Requirements

1. “pass every successful `reply.result` through it immediately before `publish`” — an answer from a remote SQL request is transformed before it reaches `managers.database.browseRecord`.
2. “leaving the refusal result unchanged” — an answer minted locally because the channel is gone or the request failed is published exactly as the refusal built it.
3. “put a far-host file such as `/srv/ws/result.txt` in the mocked remote reply for the console-result case” and “assert the published result carries an empty `report.file` and no far-host path in its serialized form” — the console-result test's fixture actually contains the path it checks for.
4. “add the same assertion for an export reply” — an export reply carrying a far-host path publishes an empty `path` and serializes with no far-host path.
5. “replace the assertion against a string the fixture never contains” — no test passes by asserting the absence of a path that was never in the mocked reply.
6. “no change to how staged artifact paths are detected” — near-side staging and download-link registration are untouched, and an already blanked path remains blank.

## Design decisions

- Import `withholdRemotePaths` directly from `../protocol/database.js`, the module that defines it; do not re-export it or reach through a barrel.
- Apply the transform only to a successful `reply.result`, at the call that publishes it. Refusals are authored on the near host and need no transform.
- Reuse the existing pure transform unchanged. It is idempotent, so an answer already blanked by the decoder stays blank when the plugin publishes it.
- Use far-host paths in both mocked replies, so each test fails against the current direct publish and passes only when the publication boundary withholds the path.

## Preserved behavior

1. A remote SQL action naming a session with no channel publishes the exact schema refusal under the plugin's request id, not a transformed or differently worded answer. Keep `src/plugins/topics.test.ts`, “records one refusal under the plugin request id when the remote session is gone”, passing.
2. A completed artifact still reaches the near-side download or notification link after its chunks validate; blanking the published result's path never removes the staged file. Keep `src/remote/channel/sql-requests.test.ts`, “restarts the deadline on each accepted chunk and delivers the staged path”, passing.
3. Local database operations still reach their managers and publish their own results without a remote target. Keep `src/plugins/topics.test.ts`, “reads the browser view and routes every one of the eight actions”, passing.

## Assumptions

1. `src/plugins/topic-actions.ts:60` publishes `reply.result` verbatim, and line 56 publishes a locally minted refusal.
2. `src/protocol/database.ts:165` exports `withholdRemotePaths`, blanking an export `path` and a query `report.file` while leaving other result kinds and the report text alone.
3. `src/remote/frame/decode-sql.ts:98` and `src/remote/serve-sql-artifacts.ts:76` already apply the same transform at the other two boundaries.
4. `src/plugins/topics.test.ts:287` supplies a `/tmp/...` path while line 302 asserts the absence of `/srv/ws/result.txt`, a string the fixture never contains; line 276 asserts a staged export path is published verbatim.
5. `product/specs/sql-database.md:73` already states that a far-host path is never offered as a local file, so the fix extends that promise to the publication route rather than introducing a new behavior.

## Existing functionality

1. `src/protocol/database.ts:165` `withholdRemotePaths` is the single pure transform for remote result paths.
2. `src/plugins/topic-actions.ts:45` `publish` is the single function that records a remote result and emits the databases change signal.
3. `src/plugins/topics.test.ts:249` `remoteReplyFixture` supplies a mocked `requestSql` channel and records what `browseRecord` receives.
4. `src/remote/channel/sql-artifact-staging.ts` registers validated staged files for download independently of the published result view.

## Implementation steps

1. In `src/plugins/topic-actions.ts`, import `withholdRemotePaths` from `../protocol/database.js`. In the successful branch of the `requestSql` callback, pass `reply.result` through the transform immediately before `publish`; keep the refusal branch's result exactly as it is. Leave `refusal`, `publish`, operation mapping, and all other files untouched. Run `npm --silent run check:diff -- --quiet`; it must be green before continuing.
2. In `src/plugins/topics.test.ts`, change the console-result fixture's `report.file` to `/srv/ws/result.txt`, assert the published `report.file` is empty, and keep a serialization assertion naming that same far-host path. Change the export fixture to a far-host path, rename its test to describe withholding, and assert the published `path` is empty and the serialized result has no far-host path. Delete the assertion against the string the fixture never contained. Run `npm --silent run check:diff -- --quiet`; it must be green.
3. In `product/specs/sql-database.md`, extend the existing no-far-host-path statement so it covers every remote answer published to the SQL tab, including one that reaches the host without passing through the frame decoder. Run `npm --silent run check:diff -- --quiet`; it must be green.

## UI design

None. The SQL tab's file links, notifications, and grids render exactly the same result shapes as before; the only change is that a remote result carries no peer path.

## Tests

`src/plugins/topics.test.ts` — the console-result case publishes an empty `report.file` with the unchanged report text for a mocked reply whose file is `/srv/ws/result.txt`, and its serialization contains no `/srv/ws/result.txt`; the export case publishes an empty `path` for a mocked far-host export and its serialization contains no far-host path; the missing-channel refusal keeps its exact wording and request id.

`src/protocol/database.test.ts` and `src/remote/frame/decode-sql.test.ts` — no edits. Their existing withholding cases pin the shared transform and the decode boundary unchanged.

## Out of scope

- Changing `withholdRemotePaths`, the frame decoder, the far-side emitter, or any protocol/version behavior.
- Changing staged artifact detection, chunk transfer, or download-link registration.
- Local database results, which never carry a peer path.
- Help pages, user and developer documentation, and the PR description: no command, flag, key binding, or documented user-facing behavior changes.

## Verification

Run `npm --silent run check:diff -- --quiet` after each implementation step; lint, typecheck, and server tests must all pass. In a running app with a remote harness, run `SELECT 1;` in its SQL tab and download a CSV export: the console notification and the export row appear with their text, size, and row count, while neither the notification nor the export carries a path from the harness host. A visible `/srv/ws/...` path in the tab is a failure.

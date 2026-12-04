# Run SQL against a harness-owned remote memory store

**Complexity: 7/10** — ~220 added production lines across 11 files, 15 requirements and 18 scenarios (p=6.92); the new frame codec, SQL request tracker and far-side dispatch drive the score.

## Goal

Give the local and far hosts a correlated protocol for the remote harness's own memory store, and execute database work on the host that owns the harness. The store never leaves that host; only row-limited results and refusals travel back, and the SQL browser's existing schema, grid, edit, console, and export behavior runs against a connection scoped to that one store.

Source plan: `./product/plans/complete/double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores.md` (the unchanged canonical record of the whole feature).

## Requirements

1. “Live remote store.” The remote SQL tab reads the SQLite database on the harness host, never a local copy.
2. “Full SQL tab.” The grid supports editing memory records in the live store on the remote host.
3. “Full SQL tab.” The console runs SQL against the live store on the remote host.
4. “Use the harness process ID.” Each remote database request names the owned process.
5. Each remote database request carries a correlation id that its reply echoes.
6. The far host resolves the named process's memory id from its own launch state, never from a path or id supplied by the client.
7. A request naming a process the channel does not own, one that has exited, or one that was launched without memory is refused before any store is opened.
8. “Use the far host's SQLite authorizer” to constrain console SQL to the harness-owned store, including database attachment, extension loading, and statements that write a separate database file.
9. A console request naming a second file fails before that file is touched.
10. “Reuse synchronous execution.” Each operation runs to completion on the far host in the SQL browser's existing sequential request order.
11. The correlated reply or failure is recorded as a `DatabaseResultView` and published once on the `databases` topic.
12. “Extend the existing databases topic.” The SQL plugin's operation model and `DatabaseGridQuery`/`DatabaseResultView` shapes stay unchanged; only a remote target is added to the action.
13. Far-side MCP memory calls remain local to the far host and are unaffected by the SQL channel.
14. A reply that arrives after its request has settled is discarded.
15. One request settles exactly once.

## Design decisions

- This subplan follows the remote Node minimum subplan, which moves `REMOTE_PROTOCOL_VERSION` from 49 to 50; it adds no second bump. Add the readiness, correlated SQL, and result-artifact frame types to `src/remote/protocol-frames.ts`, their codec admission in `CLIENT_FRAME_TYPES` at line 364 and `SERVER_FRAME_TYPES` at line 371, and a version-50 changelog note above the constant in `src/remote/protocol.ts` that keeps `src/remote/protocol.test.ts:1390-1394` green.
- Keep request tracking in `src/remote/channel/sql-requests.ts` beside `RemoteChannel`, built on `PendingRequests` at `src/remote/channel/pending-requests.ts:16` and shaped like `CaptureRequestTracker` at `src/remote/channel/capture.ts:20`; settle pending entries through `PendingRequests.settleAll` at line 48 on every terminal channel path: `close()` at `src/remote/channel/index.ts:104`, `disconnect()` at line 113, `finish()` at line 128, and transport loss `closed()` at line 164. Put the far-side dispatch in `src/remote/serve-sql.ts` beside `RemoteProcesses`, joining the frame switch at `src/remote/serve.ts:123` the way the capture case does at line 142, not inside `RemoteServer`.
- Resolve the store only for a live harness process owned by this channel, from the far side's own launch record: `McpLaunch.memory` minted by `src/remote/serve-mcp.ts:86` (`memory: randomUUID()`) and retained on that process's `Entry` in `RemoteProcesses` at `src/remote/serve-processes.ts:40`, populated from `endpoint.launch` at line 88. `RemoteProcessState.memory` at `src/remote/protocol-frames.ts:351` is the boolean launch decision copied by `spawnFrameState` at `src/remote/process-state.ts:9`, not the store id; the later remote lifecycle subplan publishes the id to the client, and this subplan does not wait on it.
- Use `DatabaseBrowser` at `src/database/browser.ts:34` for schema, grid, row keys, writes, console and exports, with a store-scoped `DatabaseSync` connection instead of the local registry `getConnection` at `src/connections.ts:55`. Keep the browser's row limits and result formatting on the far side; `RESULT_ROW_LIMIT` at `src/database/export.ts:25` bounds console result files.
- Install the far host's SQLite authorizer on that connection before any statement runs; the authorizer is the store boundary, not a string check on the statement. Node 24.10.0 or newer is guaranteed by the remote Node minimum subplan and provides `DatabaseSync.setAuthorizer`. [Node SQLite API](https://nodejs.org/download/release/latest-v24.x/docs/api/sqlite.html#databasesetauthorizercallback), [SQLite authorizer actions](https://www.sqlite.org/c3ref/c_alter_table.html)
- Extend the databases action union at `src/plugins/api-topics.ts:161-182` with an optional remote target rather than a new topic. `actOnDatabases` at `src/plugins/topics.ts:119` delegates every database verb to one manager; stamp the action's `requestId` (line 122) on the `DatabaseResultView` at `src/protocol/database.ts:121`, publish it with the single `databases` emit at line 133, and let the fold at `src/plugins/sql/fold.ts:17` reach `src/plugins/sql/activate.ts`.
- The plugin's `dispatch` at `src/plugins/sql/request.ts:124` sends and returns; the far-side operation then completes synchronously and bounded by the browser's row limits before its reply is published. A long statement can delay other far-side work, but the SQL tab's existing request order is preserved; a worker is a later option, not part of this subplan.
- Add only additive fields to the SQL payload and instance-key helpers. Changing `instanceKeyFor` at `src/plugins/sql/tabs.ts:59` or `emptyPayload` at line 39 in place would break tabs opened before this change.

## Preserved behavior

1. The remote harness answers its own MCP memory calls while detached and sends no frame to the app host. Reject any change that forwards a `memory` MCP call, waits for the SQL channel, or makes the call depend on the link. Keep `src/remote/serve-mcp.test.ts`, “answers a memory call while the link is down and sends no frame”, passing.

## Assumptions

1. `src/remote/protocol.ts:285` defines `export const REMOTE_PROTOCOL_VERSION = 49;`; the remote Node minimum subplan bumps that constant and its changelog test at `src/remote/protocol.test.ts:1386-1394` to 50 before this subplan lands.
2. `src/remote/process-state.ts:9` defines `spawnFrameState`, which copies the spawn's `memory` decision at line 18 (`...(frame.memory !== undefined && { memory: frame.memory })`) but no store id.
3. `src/remote/serve-processes.ts:102` exposes `states(): RemoteProcessState[]` from the far side's live process map, so ownership and exit status are checkable before a store is opened.
4. `src/remote/channel/pending-requests.ts:16` provides `PendingRequests`, whose `settleAll` at line 48 and once-only `settle`/`fail` at lines 34 and 41 clear state on channel loss.
5. `src/remote/channel/index.ts:104`, `:113`, `:128` and `:164` settle existing request families through `agentRequests.failAll(...)` or `captures.settleAll()`, the four paths a new tracker must join.
6. `src/database/browser.ts:34` defines `DatabaseBrowser`, whose `private open` at line 84 resolves handles through `getConnection` at `src/connections.ts:55`.
7. `src/plugins/topics.ts:119` defines `actOnDatabases`, whose `const id = action.requestId;` at line 122 is stamped on the answer.
8. `src/plugins/topics.ts:133` emits one `databases` `{ type: 'changed' }` change per action, which is what re-runs the plugin's notify.
9. `src/remote/protocol-frames.ts:364` and `:371` define `CLIENT_FRAME_TYPES` and `SERVER_FRAME_TYPES`, the compile-time admission records for the unions above them.
10. `src/remote/serve-mcp.ts:86` returns `memory: randomUUID()` from `launch` for a memory-enabled harness, so the far side, not the client, mints the store id, and `src/remote/serve-processes.ts:40` defines the `Entry` where this subplan must retain it.

## Existing functionality

1. `src/remote/protocol-frames.ts:364` and `:371` hold `CLIENT_FRAME_TYPES` and `SERVER_FRAME_TYPES`, which admit declared frames at both ends.
2. `src/remote/channel/capture.ts:20` defines `CaptureRequestTracker`, the correlated request/reply precedent, with `settleAll` at line 40.
3. `src/remote/channel/pending-requests.ts:16` defines `PendingRequests`, the once-only settlement primitive, with `settleAll` at line 48.
4. `src/remote/channel/index.ts:104`, `:113`, `:128` and `:164` are the channel's terminal and transport-loss paths where existing request families are settled.
5. `src/remote/process-state.ts:9` defines `spawnFrameState`, which carries the spawn's memory decision into `RemoteProcessState`.
6. `src/remote/serve-mcp.ts:86` mints the far-side store id as `memory: randomUUID()`, and `src/remote/serve-processes.ts:40` provides the process `Entry` that holds it.
7. `src/remote/serve-processes.ts:102` defines `RemoteProcesses.states()`, the far side's live process list.
8. `src/remote/serve.ts:123` switches on the incoming frame type; line 142 routes `capture-request` to a focused handler.
9. `src/database/browser.ts:34` defines `DatabaseBrowser` and its row-key store; line 84 is its handle-opening boundary.
10. `src/plugins/topics.ts:119` defines `actOnDatabases` and line 133 emits one `databases` change per action.
11. `src/database/export.ts:25` defines `RESULT_ROW_LIMIT`, which bounds console result files.
12. `src/protocol/database.ts:77` defines `DatabaseGridQuery` and line 121 defines `DatabaseResultView`, the shapes consumed by the SQL tab.
13. `src/plugins/sql/request.ts:124` defines `dispatch`, which sends the topic action after recording pending state.
14. `src/plugins/sql/fold.ts:17` defines `fold`, the answer-to-tab transition `src/plugins/sql/activate.ts` applies.
15. `src/plugins/sql/tabs.ts:39` defines `emptyPayload` and line 59 defines `instanceKeyFor`, the additive fields to extend.

## Implementation steps

1. Add the readiness, correlated SQL request/reply, and result-artifact frame types to `src/remote/protocol-frames.ts`, with strict decoders that require nonempty process and request ids and reject undeclared shapes; add each name to `CLIENT_FRAME_TYPES` at line 364 and `SERVER_FRAME_TYPES` at line 371. Extend the codec in `src/remote/protocol.ts` so both ends admit them under version 50, and add the version-50 changelog note above the constant so `src/remote/protocol.test.ts:1390-1394` keeps passing without a bump. Scope expansion, needed to deliver this step: the strict decoders live in `src/remote/frame/decode-sql.ts` and are dispatched from `src/remote/frame/decode.ts`; `src/remote/base64-fields.ts` needs one entry per new frame because its record is keyed by the frame union; and the new frame shapes are declared in `src/remote/sql-frames.ts` and imported into `protocol-frames.ts`, which already sits at 196 counted lines and would otherwise pass 200. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

2. Add `src/remote/channel/sql-requests.ts` beside `RemoteChannel`, using `PendingRequests`: mint a correlation id per request, register its deadline-free promise, settle it once from a reply or refusal, and call `settleAll` from `close()` at `src/remote/channel/index.ts:104`, `disconnect()` at line 113, `finish()` at line 128, and `closed()` at line 164 so no caller waits on a dead channel. Add senders for the readiness and SQL frames that later subplans call. Scope expansion: `src/remote/channel/index.ts` already counts 194 lines, so extract the existing capture/agent request-family bookkeeping and its terminal settlement into `src/remote/channel/requests.ts` in this step and leave thin delegates on the channel rather than stripping comments to fit. `src/remote/channel/types.ts` gains one optional handler so the readiness and artifact server frames reach the later lifecycle subplan instead of being refused as unexpected by the channel's dispatcher. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

3. Add `src/remote/serve-sql.ts` beside `RemoteProcesses` and route the new request frame to it from the `src/remote/serve.ts:123` switch, as the capture case does at line 142. It accepts a request naming one process, checks the process is live, owned, harness-backed, and memory-enabled through `states()` at `src/remote/serve-processes.ts:102`, resolves that process's store id from the retained `McpLaunch.memory` on its `Entry` at `src/remote/serve-processes.ts:40` (set from `endpoint.launch` at line 88), opens a store-scoped connection rather than the `getConnection` registry at `src/connections.ts:55`, installs the SQLite authorizer before any statement, and runs the requested schema, grid, row-key, write, console, or export operation through `DatabaseBrowser`. Refuse unknown, exited, unowned, or memory-less processes before opening any store. Scope expansion: the authorizer is a focused `src/remote/serve-sql-authorizer.ts` so `serve-sql.ts` stays under the line limit, and `src/remote/sql-frames.ts` from step 1 supplies its frame types. `src/remote/serve.ts` itself counts 200 lines, so move its frame-writing helper into `src/remote/serve-write.ts` in this step rather than compacting it or rewriting the dispatch switch. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

4. Add an optional remote target to the databases action union at `src/plugins/api-topics.ts:161-182` and route it through `actOnDatabases` at `src/plugins/topics.ts:119`: the target carries the session, process id, and correlation id, and `const id = action.requestId;` at line 122 is echoed on the `DatabaseResultView` at `src/protocol/database.ts:121` that `fold` at `src/plugins/sql/fold.ts:17` applies through `src/plugins/sql/activate.ts`. Publish it with the existing single `databases` emit at line 133. Keep the local `DatabaseBrowser` path unchanged when no remote target is present. Scope expansion: the answer has to re-enter the local `DatabasesView` before that emit, so `src/database/manager.ts` gains one `browseRecord` method and the scoped connection/on-result hook goes on `src/database/browser.ts`; the remote action's operation mapping and failure answers go in `src/plugins/topic-actions.ts` so `topics.ts` stays under 200 counted lines. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

5. Extract cohesive helpers into new modules beside `RemoteServer`, `RemoteChannel`, `DatabaseBrowser`, or `src/plugins/sql/activate.ts` if any of those would pass 200 counted lines; move their importers with them rather than adding a barrel or stripping comments. Server relative imports use `.js`. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

6. Extend `src/remote/protocol.test.ts` for frame validation, the admission records, a late reply and duplicate settlement; extend `src/remote/manager.test.ts` and `src/remote/serve-processes.test.ts` for owned-process routing. Exercise the far-side dispatch against a real SQLite memory store and prove a grid edit and an allowed console write reach that store; assert that a request naming an unrelated process fails and that a console request for a second file fails before touching it. Keep `src/remote/serve-mcp.test.ts` passing. Update `product/specs/remote-server.md` with the frames, ownership check, authorizer boundary, and synchronous execution. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

## User interface

1. No new visible control lands here. A remote SQL tab is not opened by this subplan, so the harness metadata row is unchanged.
2. The behavior a person will later see is the ordinary SQL grid, pager, console, and export surfaces reading and writing the live remote store; the remote target must not make them read-only or hide the console.
3. A refusal is surfaced through the tab's existing SQL feedback and Notifications, never as a new modal or a message pasted into the harness terminal.

## Tests

1. Requirements 1–3 and 10: `src/remote/serve-processes.test.ts` drives a real SQLite memory store through schema, grid, row edit, and console write operations and asserts the bytes changed on the far host, not locally.
2. Requirements 4–7: `src/remote/manager.test.ts` and `src/remote/serve-processes.test.ts` cover a request naming an unrelated, exited, unowned, or memory-less process, with no store opened.
3. Requirements 8–9: a colocated far-side SQL test asserts a console request that attaches another database, loads an extension, or writes a separate file fails before that file is touched.
4. Requirements 11–12 and 15: `src/remote/protocol.test.ts` covers strict frame decoding, the admission records, a late reply, and duplicate settlement; `src/plugins/topics.test.ts` asserts one answer per action with the same request id.
5. Requirements 5 and 14: a colocated `src/remote/channel/sql-requests.test.ts` covers correlation-id echo, one-shot settlement, and settling all pending entries on close, disconnect, finish, and transport loss.
6. Requirement 13: `src/remote/serve-mcp.test.ts` must still pass “answers a memory call while the link is down and sends no frame”.

## Out of scope

- Remote icon states, opening or closing the SQL tab, attach and detach handling, and tab titles; those land in the next subplan.
- Chunked artifact transfer, the 15-second inactivity deadline, and timeout feedback; those land in the final subplan.
- Remote snapshots, local copies, general remote SQLite files, new database-connection commands, and live polling from the SQL tab.
- Remote support for the typed `memory open` command.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `src/remote/protocol-frames.ts`, `src/remote/channel/sql-requests.ts`, `src/remote/serve-sql.ts`, `src/plugins/topics.ts`, `src/plugins/api-topics.ts` and `src/database/browser.ts`; confirm the store id is resolved only from far-side launch state, the authorizer precedes every statement, and one request produces one answer. In a scratch instance with a configured remote host, start `harness codex as memory-remote on <host> --no-workspace`, have it record a note, then drive one new SQL request frame for its process through a scratch `RemoteChannel` using the fixture pattern in `src/remote/channel/capture.test.ts` and confirm the decoded schema reply lists `records` with the note. A local file with the same name answering first, an edit that does not reach the far store, or a console statement against a second file passing the authorizer fails the check.

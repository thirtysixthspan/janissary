# Open a harness memory store from its metadata icon

**Complexity: 8/10** — About 920 added lines across 38 existing production files, with 30 verification scenarios (p=8.20). Live remote SQL, artifact transfer and session teardown drive the work.

## Goal

Open a harness's live SQLite memory store in the SQL tab directly from the metadata bar, so the person watching the harness can inspect and edit the store on whichever host owns it.

## Requirements

1. “double clicking on the memory icon in the metadata bar of a harness should open the relevant sqlite file in a sql tab.”
2. “Live remote store.” The remote SQL tab reads the SQLite database on the harness host.
3. “Full SQL tab.” The grid supports editing memory records in the live store on either host.
4. “Full SQL tab.” The console runs SQL against the live store on either host.
5. “Show a disabled Memory icon” when the owning host reports the database file absent.
6. “Make the icon actionable after the server learns the file exists.”
7. “Close the SQL tab on disconnect” when the source remote harness detaches or loses its connection.
8. “Disable the icon while disconnected.”
9. “The user opens it again after reconnect.”
10. “Open memory store.” Use this exact accessible name and tooltip for an enabled icon.
11. Use the agreed disabled tooltip “Memory store has not been created yet.” when the file is absent.
12. Use the agreed disabled tooltip “Connect to the harness to open its memory store.” when a remote harness is disconnected.
13. “Require Node 24.10.0 for all remote sessions.” Refuse an older remote runtime before it provisions a workspace or spawns a process.
14. “minimum version, not a pin.” Document the remote minimum of 24.10.0 in a comment in `.nvmrc` while keeping the version selector at `24`.
15. “Show found and required versions.” The runtime refusal reads `Remote Node.js is <version>. Update it to 24.10.0 or later.`
16. “Transfer completed files in chunks.” Remote CSV and JSON exports appear through the usual SQL tab download links.
17. “Transfer completed files in chunks.” Remote console result files appear through the usual notification links.
18. “15 seconds.” After 15 seconds without a reply or an accepted file chunk, report `Remote SQL request timed out.` through the usual SQL feedback.

## Design decisions

- Use a named native button for activation, following the metadata row's recording control. Use the browser's double-click event through React and give keyboard users access to the same action. [W3C Button Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/button/), [HTML activation behavior](https://html.spec.whatwg.org/multipage/interaction.html#activation), [React DOM event handlers](https://react.dev/reference/react-dom/components/common#mouseevent-handler), [W3C UI Events](https://www.w3.org/TR/uievents/#event-type-click)
- Keep the remote database on the harness host and read it through the live remote channel.
- “Extend the existing databases topic.” Keep the SQL plugin's operation model. Route a harness-owned remote target through the host to the same database browser engine on the far host.
- “Use the harness process ID.” Each remote request names the owned process and carries a correlation ID. The far host resolves that process's memory ID from its own launch state. Follow the existing remote capture request and reply pattern.
- “Use memory action completion.” Check readiness when the harness starts and when a remote harness reattaches. After a valid memory action that could have created a file, publish readiness if it changed. Recheck the file on every open and correct stale readiness when it disappeared.
- “Reuse synchronous execution.” Keep the SQL tab's existing sequential request flow. Run each database operation to completion on the far host with the existing synchronous browser engine.
- The SQL browser's row limits bound returned results. A long statement can still delay other far-side work. If that interferes with terminal traffic in practice, the same browser adapter can run in a worker.
- “Transfer completed files in chunks.” Keep the existing SQL formatters on the far host. Transfer user-requested artifacts in bounded chunks over the attached channel and use the existing download and notification links once they arrive.
- Use a 15-second inactivity deadline for each remote SQL request, matching the remote capture deadline. Restart it after each accepted artifact chunk. Clear the pending state and discard partial files on timeout. The user can submit a fresh request while the channel is attached.
- Use the far host's SQLite authorizer to constrain console SQL to the harness-owned store. Node 24.10.0 introduced `DatabaseSync.setAuthorizer`. [Node SQLite API](https://nodejs.org/download/release/latest-v24.x/docs/api/sqlite.html#databasesetauthorizercallback), [SQLite authorizer actions](https://www.sqlite.org/c3ref/c_alter_table.html)
- Enforce the minimum during remote negotiation. Use a comment in `.nvmrc` to document it, since nvm takes one version selector and ignores comments. [nvm .nvmrc format](https://github.com/nvm-sh/nvm#nvmrc)

## Preserved behavior

1. A harness with `--no-memory` keeps MCP enabled. Reject regressions that suppress MCP or leave a store ID or memory flag. Keep `src/harness/tab-spawn.test.ts`, “passes no memory id and leaves the tab flag unset with --no-memory, keeping MCP on”, passing.
2. The memory flag follows the MCP flag in the harness metadata. Reject changes that put it elsewhere. Keep `src/tab/view.test.ts`, “lists 'memory' directly after 'mcp' for a harness tab launched with memory”, passing.
3. The typed local open dispatches the correct file to SQL, including a path with spaces. Reject quoting or splitting the path on the way to SQL. Keep `src/commands/memory.test.ts`, “dispatches sql file with the unquoted absolute path, even when it holds a space”, passing.
4. Reopening the same local path focuses the existing SQL tab with its view intact. Reject duplicate tabs and resets of the existing payload. Keep `src/plugins/sql/open-tab.test.ts`, “focuses one tab for the same path twice and keeps the payload it had”, passing.
5. The remote harness answers its own MCP memory calls while detached. Reject forwarding memory MCP frames to the app host or waiting for the live SQL channel. Keep `src/remote/serve-mcp.test.ts`, “answers a memory call while the link is down and sends no frame”, passing.

## Assumptions

1. The memory database may be absent after launch. `product/specs/agent-memory.md:19` says “a harness that never calls memory leaves no file.”
2. The local harness tab currently retains the launch flag. `src/harness/tab-spawn.ts:73` sets `tab.memory`.
3. The far host mints a remote harness's store ID. `src/remote/serve-mcp.ts:84` returns the launch's `memory: randomUUID()`.
4. The SQL browser currently requires a local database file. `product/specs/sql-database.md:57` says “The SQL browser requires a local database file.”
5. The remote protocol requires an exact version match. `src/remote/protocol.ts:378` checks `version !== REMOTE_PROTOCOL_VERSION`.
6. The current nvm selector follows the Node 24 line. `.nvmrc:1` contains `24`.
7. SQLite memory stores use WAL. `src/memory/store.ts:74` executes `PRAGMA journal_mode=WAL`.

## Existing functionality

1. `src/memory/open.ts:9` exports `memoryOpenTarget`, which validates a store ID and resolves its existing local file.
2. `src/commands/memory.ts:40` sends the resolved file to the SQL plugin through `executeCommand('sql', …)`.
3. `product/specs/sql-database.md:34` specifies that “Opening the same path again focuses the one tab.”
4. `web/src/harness/harness-tab-intents.ts:51` sends `openRecordingFor` with the harness label, an existing metadata control that opens a resource owned by that tab.
5. `src/plugins/host.ts:88` exposes `openSibling` for guarded activation from a source tab.
6. `src/plugins/topics.ts:119` dispatches existing `databases` operations.
7. `src/database/browser.ts:34` defines `DatabaseBrowser`, which owns the SQLite browsing operations and their bookkeeping.
8. `src/remote/channel/pending-requests.ts:16` defines `PendingRequests` for correlated replies, deadlines and cleanup on channel loss.
9. `src/database/export.ts:25` defines `RESULT_ROW_LIMIT` for console result files.
10. `src/memory/with-store.ts:12` defines `withMemoryStore`, the shared action boundary for valid calls that open a store.
11. `src/native-commands/dispatch-policy.ts:20` defines `refuseDisabledCommand`, which issues the existing refusal notification.
12. `src/plugins/sql/request.ts:124` defines `dispatch`, which publishes pending state before sending the topic action.
13. `src/tab/manager.ts:146` exposes `pluginTabByInstanceKey` for looking up the owning SQL tab.
14. `src/plugins/sql/activate.ts:223` publishes a finished console artifact through `notifyUser`.

## Implementation steps

1. In `src/harness/tab-spawn.ts`, retain the exact store ID passed to the local harness on its server-owned tab record. Let `withMemoryStore` report that a valid action successfully opened the store after it has closed its handle, including actions that return a missing-record error. Use that event to update the tab's availability and project only availability through `src/tab/view.ts`. Wire a label-only `openMemoryFor` intent through `src/protocol/core-rpc.ts`, `src/client-message.ts`, `src/client-params/core.ts`, `src/message/handler.ts` and `src/message/tabs.ts`. Delegate to `src/controller/memory.ts` to resolve the current harness, check `refuseDisabledCommand` for SQL and call `memoryOpenTarget` before the guarded SQL opener. If the file disappeared, mark the icon unavailable and report the existing `No memory store "<id>".` refusal in Notifications. In `web/src/harness/HarnessTab.tsx`, supply the intent via `harness-tab-intents.ts` to a harness-local Memory control in `HarnessTabMeta`. Keep the flag inert in remote views until the remote browser is wired. Include local tests and the harness and memory specs. Build and check with `$janissary/scripts/run.mjs check-diff`.

2. Land the remote startup check, protocol and SQL tab flow together. In `src/remote/serve-start.ts`, refuse an installed Node version below 24.10.0 before provisioning. Reuse the `parseHandshake` error result to surface requirement 15. Keep `.nvmrc` selecting `24` and document the floor there. Retain the far-minted ID in `RemoteProcesses` and restore readiness through `RemoteProcessState` on attach. Use the same memory-action event as the local path to publish readiness changes while attached. Add readiness, correlated SQL, and result artifact frames with their senders and decoders. Follow `CaptureRequestTracker` and `PendingRequests` and bump `REMOTE_PROTOCOL_VERSION` once.

   Extend the guarded SQL sibling route and reuse `openDatabase`'s open-or-focus flow. Key the tab by session and process and display the store ID. Bind the remote target to the SQL tab's server record and look it up with `pluginTabByInstanceKey`. Extend the `databases` topic with this target, reusing `DatabaseGridQuery` and `DatabaseResultView`. Complete remote work asynchronously and publish the correlated reply or failure through the same topic. On the far side, resolve the existing store only for a process owned by the channel. Use `DatabaseBrowser` with a store-scoped SQLite connection for schema, grid, row keys, writes, console and exports. Reject unknown or exited processes. Enforce the store boundary in SQLite, including database attachment, extension loading and statements that write a separate database file. Route refusals through the existing SQL feedback.

   Reuse the SQL formatters and their row limits. Stream each requested, completed file with Node's `createReadStream` in ordered chunks identified by the request and process. Encode chunk bytes with `Buffer` and honor channel backpressure. Stage the bytes privately on the app host and check order and declared length before handing the file to the existing authenticated download or notification path. Discard partial staging on validation failure or disconnect.

   Use `RemoteChannel.closed` and source-tab release to close the remote SQL tab on detach, transport loss or source termination. Release its database handle, requests and temporary artifacts when either tab closes. Settle pending results once and discard late replies. A write whose result was lost is uncertain, so leave resolution to a fresh user read after reopen. Update the remote protocol changelog and `product/specs/agent-memory.md`, `product/specs/harness.md`, `product/specs/sql-database.md` and `product/specs/remote-server.md` for the implemented behavior. Build and check with `$janissary/scripts/run.mjs check-diff`.

Keep frame decoding, request tracking, and artifact transfer in focused modules beside their owners. Extract a cohesive module from `RemoteServer`, `RemoteChannel`, `DatabaseBrowser`, or the SQL activation file if a change would put it over 200 counted lines. Server relative imports use `.js`.

## UI design

1. `web/src/harness/HarnessTabMeta.tsx:74` renders the memory flag in the harness metadata flags row. `web/src/shared/tab/flag-display.ts:33` supplies the lit brain glyph and the label `Memory`.
2. `web/src/shared/RecordingFlag.tsx:26` renders a resource-opening control in the same flags row.
3. Open a “Standard centre SQL tab” using the same placement as `sql file`. Focus a matching open SQL tab in its current pane or dock.
4. “Focus the icon” on a single pointer click. A double-click sends one open action.
5. “Use existing SQL feedback.” Show `Loading…` in the SQL tab while it gets its first page. Send an open failure to Notifications with the existing error text.
6. The named icon button participates in the normal Tab order. Enter, Space, and assistive activation each send the same open action as a pointer double-click. On success, keep “SQL console” autofocus. Escape follows the focused surface's existing behavior.
7. “Match the Recording control.” Keep the brain glyph and metadata row wrapping. Use the flat green treatment for the enabled button and the muted, inert treatment when unavailable.
8. Use the current SQL file tab title format, the store ID with no `.sqlite` suffix. The remote SQL tab uses the same grid, pager, console and export surfaces as an ordinary SQL tab.

## Tests

1. Requirements 1 and 5–12 extend `web/src/harness/HarnessTabMeta.test.tsx` to cover the named button, one open on double-click, keyboard activation, inert unavailable states, tooltip text and metadata order. Exercise the actual label-only intent through the harness wiring.
2. Requirements 1 and 5–6 extend `src/harness/tab-spawn.test.ts` and add `src/controller/memory.test.ts` for existing-only open, availability updates, SQL disabled refusal, and matching the selected harness when another one has a store. Update the launch test that expects only the boolean to be retained to distinguish internal identity from the projected flags.
3. Requirements 2–4 and 7–9 extend `src/remote/protocol.test.ts`, `src/remote/manager.test.ts` and `src/remote/serve-processes.test.ts` to cover owned process routing, attach, disconnect, stale replies and reopening. Exercise the far-side SQL dispatch with a real SQLite memory store and prove the affected grid edits and allowed console writes reach it. Assert that a request naming an unrelated process fails. Assert that a console request for a second file fails before touching it.
4. Requirements 13–15 extend `src/remote/serve-start.test.ts` and `src/remote/protocol.test.ts` to exercise older, minimum and newer versions. Verify the nvm version selector remains `24`.
5. Requirements 16–18 cover CSV, JSON and console result transfer in colocated remote and database tests. A valid chunk extends the deadline. Assert that disconnect, timeout, or an out-of-order chunk leaves no downloadable partial artifact. Verify a stalled write reports the timeout once and is never replayed.

## Out of scope

Remote database snapshots and local copies.

Store ID copy control, harness context-menu entry, and remote support for the typed `memory open` command.

General remote SQLite files, new database-connection commands, and live polling from the SQL tab.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

In the running app, run `harness codex as memory-local --no-workspace` with the default MCP and memory settings. Confirm its Memory icon is muted with the empty-store tooltip. Have the harness record a note using the memory MCP tool with `JANISSARY_MEMORY`. Single-click the now-green icon, then double-click it. The first click only focuses the icon. The double-click opens one SQL tab. Select the `records` table and confirm its row contains the note. Reopen from the icon and check the same tab is focused. Return to the harness and repeat with Enter on the focused icon.

Repeat with `harness codex as memory-remote on <host> --no-workspace`, with `<host>` set to a configured remote Janissary host. In the SQL tab, update the note in the `records` grid, then have the harness retrieve the record using the memory tool. The remote harness should see the edit. Run `SELECT title, content FROM records;` and open the notification's result file. Download a CSV export from the tab. Detach the remote harness and confirm the SQL tab closes and the icon becomes inert. Reattach and confirm the icon opens the live store again. A tab for the wrong store, an edit that only reaches the local host, a partial download, or a remote SQL tab that survives detach fails the check.

Connect to a far host running a Node release below 24.10.0 and confirm the app reports both the installed and required versions before any process spawns. Repeat with Node 24.10.0 or newer and confirm the remote launch proceeds.

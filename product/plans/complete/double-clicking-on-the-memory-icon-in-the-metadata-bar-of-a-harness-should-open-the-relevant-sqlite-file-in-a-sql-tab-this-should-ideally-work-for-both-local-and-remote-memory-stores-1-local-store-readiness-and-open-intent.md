# Track a local harness memory store and route its open intent to SQL

**Complexity: 6/10** — ~70 added production lines across 12 existing files, 9 requirements and 18 scenarios (p=6.37); the new controller helper, store-ready bus event and label-only RPC plumbing drive it.

## Goal

Give a local harness tab a server-owned memory-store identity and availability, and add the label-only RPC that opens its store in SQL when a person activates the metadata control. This is the server half of the feature: the clickable icon and its disabled states come in a later subplan. The server begins projecting `memoryAbsent` for a fresh local harness whose store file is not there yet; the current client has no display entry for that flag, so the icon does not appear until the later subplan draws its unavailable state. No remote store, remote channel, or remote SQL behavior lands here.

Source plan: `./product/plans/complete/double-clicking-on-the-memory-icon-in-the-metadata-bar-of-a-harness-should-open-the-relevant-sqlite-file-in-a-sql-tab-this-should-ideally-work-for-both-local-and-remote-memory-stores.md` (the unchanged canonical record of the whole feature).

## Requirements

1. “double clicking on the memory icon in the metadata bar of a harness should open the relevant sqlite file in a sql tab.” On the server, a label-only open resolves the requesting harness's own current store file.
2. “double clicking on the memory icon in the metadata bar of a harness should open the relevant sqlite file in a sql tab.” On the server, the open checks that `sql` is enabled and uses that command's own refusal instead of opening a tab when it is not.
3. “double clicking on the memory icon in the metadata bar of a harness should open the relevant sqlite file in a sql tab.” On the server, the open hands the resolved absolute path to the existing SQL opener without quoting or splitting it.
4. “Show a disabled Memory icon” when the owning host reports the database file absent. The server projects `memoryAbsent` from launch until a valid memory action creates the file.
5. “Make the icon actionable after the server learns the file exists.” A valid memory action publishes readiness after its store handle has closed, even when the action answered a missing-record error.
6. A store file that disappears after readiness moves the tab back to the absent state.
7. An open attempt for a missing store reports `No memory store "<id>".` in Notifications without opening a SQL tab.
8. The client view carries availability only and never the store id, which stays on the server-owned tab record.
9. A label that names no harness with a local store id is a no-op.

## Design decisions

- Keep the id on the tab record beside `tab.memory` rather than in a manager map. Add two server-only optional fields to `Tab`: `memoryStoreId` for the exact id minted at `src/harness/tab-spawn.ts:40`, and `memoryReady` for availability. Copy the id only for a fresh local launch; a remote or resumed tab has no local store and keeps the plain flag. (Assumptions 1–3)
- Publish readiness from `withMemoryStore` after `closeMemoryStore` has run: emit a named `store-ready` event on a new `memory` channel of `src/bus.ts`, wired from the `finally` at `src/memory/with-store.ts:16` after `closeReportingFailure`. The controller's existing `wireControllerEvents` subscriber finds the harness tab by id, sets `memoryReady`, and emits `state: dirty`. An id refused before `openMemoryStore` never reaches the `finally`, so it cannot publish readiness. (Assumptions 4 and 6)
- Project availability through `tabFlags` at `src/tab/view.ts:212`: `memory` for a ready local store and for any harness with no retained local id, `memoryAbsent` for a local store that has not been created or has gone away, and no flag when the launch had no memory. `memoryDisconnected` is reserved for the remote channel's state delivered by a later subplan and is not emitted here. The id stays out of the view because `buildTabView` builds its base from named fields. (Assumptions 3, 5 and 11–12)
- Route the intent like the recording flag does: one `{ method, params: { label } }` member on the shared core RPC, one ack entry, one shape validator, one handler case, one dispatcher case, and one `ControllerCore` method delegating to a new `src/controller/memory.ts` helper. `src/protocol/core-rpc.ts:75` pins `openRecordingFor`. (Assumption 7)
- The helper resolves the tab the way the recording opener does at `src/controller/recording.ts:16`, then calls `refuseDisabledCommand(managers, 'sql', 'sql file', label)` before `memoryOpenTarget` so a disabled SQL command wins over a missing file. `executeCommand` rechecks the same guard, so no second refusal is issued on the success path. (Assumptions 8–9)
- Reuse the existing SQL command path from `src/commands/memory.ts:40` instead of creating a second opener, so a path with spaces and open-or-focus behavior stay identical.
- Refusals go to Notifications through `notify` at `src/notifications/index.ts:201`, using its generic `manual` event and the exact `No memory store "<id>".` text. A harness tab's body is a PTY, so nothing appended to its transcript would be seen.

## Preserved behavior

1. A harness with `--no-memory` keeps MCP enabled and still leaves no store id or memory flag. Reject a change that suppresses MCP or sets either memory field. Keep `src/harness/tab-spawn.test.ts`, “passes no memory id and leaves the tab flag unset with --no-memory, keeping MCP on”, passing.
2. The memory flag still follows the MCP flag immediately in the harness metadata row for a tab with no retained local id — the existing test fixture, remote tabs, and resumed tabs. Reject any reordering or a flag that appears without MCP. Keep `src/tab/view.test.ts`, “lists 'memory' directly after 'mcp' for a harness tab launched with memory”, passing.
3. The typed `memory open` still dispatches the resolved absolute file path to SQL without quoting or splitting it, including when it holds a space. Keep `src/commands/memory.test.ts`, “dispatches sql file with the unquoted absolute path, even when it holds a space”, passing.
4. Reopening the same local path still focuses one SQL tab and keeps its payload. Keep `src/plugins/sql/open-tab.test.ts`, “focuses one tab for the same path twice and keeps the payload it had”, passing.

## Assumptions

1. `src/harness/tab-spawn.ts:40` returns `launch: mint ? { ...launch, memory: randomUUID() } : launch`, so a fresh local launch's exact id is available as `mcp.launch.memory` at the spawn boundary.
2. `src/harness/tab-spawn.ts:73` reads `if (mcp.memory) tab.memory = true`, so the launch flag stays independent of the new id field.
3. `src/tab/types.ts:449` defines `memory?: boolean` on `Tab`; `src/tab/view.ts:134` builds the wire view from named fields, so server-only fields cannot leak onto it.
4. `src/memory/with-store.ts:12` defines `withMemoryStore`, and its `finally` at line 16 calls `closeReportingFailure(handle, memory)` after work whether or not the action threw.
5. `src/memory/open.ts:13` returns `No memory store "${id}".` when the file is absent, so the open refusal text already exists.
6. `src/mcp/dispatch.ts:11` and `src/commands/memory.ts:19` are the two production callers of `runMemoryAction`, and both reach `withMemoryStore`, so one event at that boundary covers MCP and typed actions.
7. `src/protocol/core-rpc.ts:75` carries `openRecordingFor` with a plain label, so the same shape is valid for a memory open.
8. `src/command/manager.ts:172` calls `refuseDisabledCommand(this.managers, name, command, label)`, so `executeCommand` applies the SQL command's own refusal and rechecks it on the success path.
9. `src/native-commands/dispatch-policy.ts:20` defines `refuseDisabledCommand`, so the same four arguments give the pre-check the same answer as the opener.
10. `product/specs/agent-memory.md:19` states that a harness which never calls memory leaves no file, so the initial local state is absent rather than ready.
11. `src/protocol/tab.ts:163` declares `flags?: string[]`, so `memoryAbsent` needs no wire type change.
12. `web/src/harness/HarnessTabMeta.tsx:76` reads `if (!display) return null`, so the client ignores the new flag until the later subplan adds its display entry.
13. `src/bus.ts:194` declares `BusChannels`, a typed map of named channels, so a `memory` channel follows the existing low-frequency pattern used by `schedules` and `databases`.

## Existing functionality

1. `src/harness/tab-spawn.ts:40` mints the local store id with `randomUUID()` on a copy of the launch's MCP config.
2. `src/harness/tab-spawn.ts:73` sets the launch's memory flag on the harness tab.
3. `src/tab/view.ts:251` defines `memoryFlag` and `src/tab/view.ts:212` includes it in `tabFlags`.
4. `src/memory/with-store.ts:12` defines `withMemoryStore`, the shared valid-action boundary, with its close in `finally` at line 16.
5. `src/memory/open.ts:9` exports `memoryOpenTarget`, which validates an id and resolves its existing local file; line 13 carries the missing-store refusal.
6. `src/commands/memory.ts:40` sends the resolved path through `executeCommand('sql', …)`.
7. `src/protocol/core-rpc.ts:75` declares the label-only `openRecordingFor` intent.
8. `src/client-message.ts:52` declares its `ack` reply, and `src/client-params/core.ts:61` validates its label.
9. `src/message/handler.ts:46` and `src/message/tabs.ts:74` route that intent to `controller.openRecordingFor`.
10. `src/controller.ts:96` exposes `ControllerCore.openRecordingFor`, and `src/controller/recording.ts:16` is the guard-and-open helper pattern.
11. `src/native-commands/dispatch-policy.ts:20` defines `refuseDisabledCommand`.
12. `src/notifications/index.ts:201` exports `notify` for feed messages attributed to a tab.
13. `src/bus.ts:194` declares the typed channel map, and `src/controller/events.ts:11` wires its process-lifetime subscribers.
14. `src/protocol/tab.ts:163` types the view's flags as `string[]`.

## Implementation steps

1. Add the two optional server-only fields to `src/tab/types.ts` beside `memory?: boolean` at line 449 — `memoryStoreId?: string` and `memoryReady?: boolean` — and add no other code there, since that file already counts 192 lines against the 200-line `max-lines` rule. In `src/harness/tab-spawn.ts`, copy `mcp.launch?.memory` — the id minted at line 40 — onto `memoryStoreId` and initialize `memoryReady` to false only when `mcp.memory` is set and neither `remote` nor `resumePtyId` is set, matching the mint condition in `launchDecision` at lines 33–40. Leave `tab.memory`, the MCP config object, and the harness environment untouched. Every new server-side relative import uses a `.js` specifier. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

2. Add a `memory` channel carrying `{ type: 'store-ready'; memory: string }` to `BusChannels` at `src/bus.ts:194`, following the low-frequency `schedules` and `databases` channels at lines 155–177. Emit `store-ready` from the `finally` in `src/memory/with-store.ts` at lines 16–18, after `closeReportingFailure`, so a missing-record answer publishes readiness too; an id refused before `openMemoryStore` throws before the `try` and emits nothing. In `src/controller/events.ts`, subscribe to that event, find the harness tab whose `memoryStoreId` equals `event.memory`, set `memoryReady = true`, and emit `state: dirty` so the next broadcast carries the new flag. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

3. Rewrite `memoryFlag` at `src/tab/view.ts:251` to derive from `tab.memory`, `tab.memoryStoreId`, and `tab.memoryReady`: no flag without launch memory, `memoryAbsent` for a local store that is not ready, and `memory` for a ready local store or any tab with no retained local id. Keep the call in `tabFlags` at line 212 so the state flag stays directly after the MCP flags, and never project the id. `memoryDisconnected` is not emitted in this subplan. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

4. Add the `openMemoryFor` member beside `openRecordingFor` at `src/protocol/core-rpc.ts:75`, its `ack` entry in `src/client-message.ts`, its `isString(p.label)` validator in `src/client-params/core.ts`, its case in `src/message/handler.ts`, and its union member and dispatch case in `src/message/tabs.ts`. Add `ControllerCore.openMemoryFor` in `src/controller.ts` delegating to a new `src/controller/memory.ts` helper, resolved by label the way `src/controller/recording.ts:16` does, with a no-op for a label that is not a harness carrying a local store id. The helper calls `refuseDisabledCommand(managers, 'sql', 'sql file', label)` before `memoryOpenTarget(tab.memoryStoreId)`; on a missing file it clears `memoryReady`, emits `state: dirty`, and reports the target's error through `notify(managers, 'manual', label, message)`. On success it calls `managers.command.executeCommand('sql', 'sql file <path>', label, index)` with the unquoted absolute path, matching `src/commands/memory.ts:40`. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

5. Extend `src/harness/tab-spawn.test.ts`: change the case at line 287, which currently asserts the tab holds no minted id, to assert that the exact id is retained server-side while the MCP config and the tab view stay id-free, and add cases for two harnesses with distinct ids and for `--no-memory` setting neither field. Add `src/memory/with-store.test.ts` for the `store-ready` event after the handle closes, the same event for a missing-record answer, and no event for an id refused before `openMemoryStore`. Extend `src/tab/view.test.ts` with ready, absent, no-local-id, and MCP-ordering cases for a tab carrying `memoryStoreId`, and assert the id is absent from the view. Add `src/controller/memory.test.ts` for a successful open, a path with a space, the `No memory store "<id>".` notification with no SQL tab and cleared readiness, a disabled `sql` command, a label with no matching harness, and a second harness with its own store. Keep the four named tests in `Preserved behavior` unchanged, and update `product/specs/harness.md` and `product/specs/agent-memory.md` with the retained id, the availability transition, and the exact refusals. Also narrow the bus assertion in `src/mcp/executor.test.ts`: its “runs a memory record call and leaves the harness MCP flag unset and the panel state untouched” case currently requires that *no* bus event is emitted, but the readiness event is emitted at the shared valid-action boundary this step relies on, so the case must keep its no-`state`-emit and MCP-flag guarantees while admitting the new `memory: store-ready` event. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

## User interface

1. This subplan adds no clickable control, tooltip, focus order, or key binding. The metadata row still draws the plain `Memory` flag from `web/src/shared/tab/flag-display.ts:33` for tabs with no retained local id, including remote and resumed harnesses.
2. A fresh local harness now carries `memoryAbsent` until a memory action creates the file. That string has no entry in `tabFlagDisplay`, so `web/src/harness/HarnessTabMeta.tsx:76` renders nothing for it in this subplan; the later client subplan adds the disabled icon. The new RPC is deliberately unused by the client here, so no half-wired control is reachable.

## Tests

1. Requirement 9 and preserved behavior 1: `src/harness/tab-spawn.test.ts` must still pass “passes no memory id and leaves the tab flag unset with --no-memory, keeping MCP on”, and gains the retained-id, distinct-id, and no-local-id cases described in step 5.
2. Requirement 5: `src/memory/with-store.test.ts` shows that `store-ready` fires after the handle closes, also for an action that answers `No memory 1 in store <id>.`, and never for an id refused before `openMemoryStore`.
3. Requirements 4, 6 and 8, and preserved behavior 2: `src/tab/view.test.ts` must still pass “lists 'memory' directly after 'mcp' for a harness tab launched with memory”, and covers absent, ready, and no-memory tabs without leaking the id, including the state flag after `mcpInUse`.
4. Requirements 1–3 and 7, and preserved behaviors 3–4: `src/controller/memory.test.ts` covers the label's own harness, an unquoted path with a space, the `No memory store "<id>".` notification with cleared readiness and no SQL tab, the SQL-disabled refusal, a label with no harness, and a second harness with its own store. `src/commands/memory.test.ts` and `src/plugins/sql/open-tab.test.ts` must still pass their named tests unchanged.

## Out of scope

- The clickable icon, its tooltip text, its keyboard activation, its disabled styling, and its display entries for `memoryAbsent` and `memoryDisconnected`; those land in the client subplan.
- Any remote channel, remote store, remote SQL behavior, or remote readiness flag; this subplan is local only, and remote tabs keep the existing lit `memory` flag.
- Emitting `memoryDisconnected`; it is reserved for a later subplan.
- Remote support for the typed `memory open` command.
- Store ID copy control, harness context-menu entry, remote snapshots, and local copies.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `src/harness/tab-spawn.ts`, `src/tab/types.ts`, `src/bus.ts`, `src/memory/with-store.ts`, `src/controller/events.ts`, `src/tab/view.ts`, the new `src/controller/memory.ts` and the five core-RPC plumbing files; confirm the id appears only on the server tab record, that readiness follows a closed handle, that `memoryAbsent` is never sent with the id, and that no client code sends `openMemoryFor` yet. In a running app, launch a local harness with default MCP and memory settings and confirm its row has no lit Memory icon at launch, because the server now sends `memoryAbsent`. Use the memory MCP tool to record a note and confirm the lit `memory` flag appears on the next state broadcast; typing `memory open <id>` still opens the one SQL tab with the note. A lit icon at launch, a leaked id, a second SQL tab, or a row that never changes is a failure.

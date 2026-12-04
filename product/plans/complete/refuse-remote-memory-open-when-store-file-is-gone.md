# Refuse a remote memory open when the store file has disappeared

**Complexity: 4/10** — ~16 added lines across 2 production files, 8 requirements and 7 scenarios (p=5.00); the far-side refusal and readiness withdrawal drive the number.

## Goal

A remote harness whose memory store file has gone away is still reported ready, so the Memory icon opens a SQL tab whose first request recreates an empty database and silently answers against it. Check the file on the harness host before opening it, answer the request with the store's own refusal, and withdraw the far side's retained store so the icon returns to absent. Work written to a vanished store must never land in a brand-new empty file under a green readiness indicator.

## Requirements

1. “check `existsSync(memoryStorePath(store))` before calling `storeFor`.” No `DatabaseSync` handle is constructed for a store whose main file is absent.
2. “on a missing file answer with `sql-reply` error `No memory store "<store>".`” The refusal echoes the store id held by the process and carries no result.
3. “clear the process's retained store so it is no longer reported ready.” After the refusal the process has no retained store id and its reported state carries no `store`.
4. “Add a small store-clearing method on `src/remote/serve-processes.ts`.” The method is the single place that removes the retained store and reports the new state.
5. “publish the updated process state through the existing `session-state-result` frame in `src/remote/entry-factory.ts`, so `restoreReadiness` in `src/remote/memory-tabs.ts` returns the harness icon to absent on the near side without a new frame type or protocol bump.” The existing consumer derives the absent icon from the cleared state; no frame vocabulary or version constant changes.
6. “a store that still exists keeps its current live read and write path.” Every existing operation against a present file behaves exactly as before.
7. “Add a case to `src/remote/serve-sql.test.ts` that deletes the store file after launch and asserts the refusal, that no database file is recreated, and that the process state no longer carries the store.” The new case is a regression for the recreate-and-answer behavior.
8. “keep the existing authorizer, process-reuse, and handle-release cases passing untouched.” Those cases keep their assertions and their setup verbatim.
9. No PR description correction is named by the work item, so the description stays as the author wrote it.

## Design decisions

- Put the existence check in `answer()` immediately after the existing process-state and store-id validation, not inside `storeFor`. An unrelated, exited, or memory-less process keeps its present generic refusal and is never asked for a file path.
- Give `RemoteProcesses` a `clearStore(id)` method that is a no-op unless the process actually holds a store, deletes the retained id, releases that process's SQL handles, and sends the fresh `states()` through the existing `session-state-result` frame on the same `send` callback already used for `store-ready`.
- Emit the `sql-reply` refusal before clearing the store, so the SQL tab sees its error and then the near side sees the readiness withdrawal.
- Leave `src/remote/entry-factory.ts` and `src/remote/memory-tabs.ts` untouched: the `session-state-result` case already calls `restoreReadiness`, which derives `memoryStoreId` and `memoryReady` from the reported `store`, and the view projects a remote tab with no store as `memoryAbsent`.
- Reuse the exact refusal text already promised for a missing local store; do not add an error-code or message helper for one call site.
- Keep the store-clearing state change on the far side only; the near side learns it through the frame it already handles.
- The clearing method pushes `src/remote/serve-processes.ts` past the 200-line lint limit, so the process-table type declarations move into a new `src/remote/serve-processes-types.ts` module and are imported back. No comment, spacing, or behavior is compacted to fit.

## Preserved behavior

1. A present store keeps its ordinary schema, grid, cell edit, and console path against the live file. Keep `src/remote/serve-sql.test.ts`, “reads the schema and a grid from the store on the far host”, passing unchanged; a substituted empty database would change the grid contents.
2. A process that is unrelated, exited, or launched without memory still gets the generic `No live memory store for this process on this host.` refusal before any file check. Keep “refuses an unrelated, exited, or memory-less process before opening a store” passing unchanged.
3. The SQL authorizer still refuses an `ATTACH` to a file that does not exist and refuses extension loading. Keep “refuses a console statement that attaches another database before that file exists” passing unchanged.
4. A handle is still closed when its process exits, and a reused process id opens the new store rather than the old one. Keep “releases the handle on exit and opens a fresh store when the process id is reused” passing unchanged.
5. An in-flight answer still settles before its store is released. Keep “settles an answering request before releasing its store” passing unchanged.
6. Readiness is still published from the far side's launch record. Keep “publishes readiness from the launch record, not from the client” passing unchanged.

## Assumptions

1. `src/remote/serve-sql.ts:27` `new DatabaseSync(memoryStorePath(store), { timeout: BUSY_TIMEOUT_MS })` creates a missing file, which is the reported defect.
2. `src/memory/directory.ts:30` `export function memoryStorePath(id: string): string` names the single main `.sqlite` file and throws for a malformed id; `answer()` already gates on `isMemoryStoreId(store)` first.
3. `src/remote/serve-processes.ts:44` `type Entry = ProcessResources & { frame: SpawnFrame; store?: string }` is the only retained store record, and `states()` at line 112 projects it into every reported process state.
4. `src/remote/channel/types.ts:49-51` includes `'session-state-result'` in `ChannelFrame`, so a far-side push of that frame reaches `onFrame` through `src/remote/channel/index.ts:247` rather than being refused as unexpected.
5. `src/remote/entry-factory.ts:148-151` handles `'session-state-result'` with `answerSessionState` and `restoreReadiness`; `answerSessionState` at `src/remote/resume.ts:120` simply resolves a pending ask when there is one.
6. `src/remote/memory-tabs.ts:35-36` sets `tab.memoryStoreId = state?.store` and `tab.memoryReady = state?.store !== undefined`, and `src/tab/view.ts:260` projects a remote tab with no store as `memoryAbsent`.
7. `src/remote/serve-sql.test.ts:54-71` launches a process around a real store file, so the new case can delete that file after launch and observe every assertion with the existing helpers.

## Existing functionality

1. `node:fs` is already a dependency of this area: `src/memory/directory.ts:1` and the test file import from it, so `existsSync` and `rmSync` need no new package.
2. `releaseSqlStore(id)` at `src/remote/serve-sql.ts:94` already closes and disposes every handle held for one process, which the clearing method can call.
3. `RemoteProcesses.send` already publishes a far-side-initiated frame at `src/remote/serve-processes.ts:104` (`this.send({ type: 'store-ready', id: frame.id, store })`).
4. `reportFarStoreReady` at `src/remote/serve-store-ready.ts:7` already uses the same far-side `send` path for memory readiness, so the new state push follows an established route.
5. `restoreReadiness` at `src/remote/memory-tabs.ts:28` already turns a reported process list into per-tab icon state on every `session-state-result`.
6. `withMemoryStore` at `src/memory/with-store.ts` and the test file's `failure()`/`reply()` helpers already provide the fixture and assertions the new case needs.

## Implementation steps

1. Move the process-table types (`ProcessResources`, `SpawnFrame`, `BrowserHandle`, `McpResultFrame`, and `Entry`) from `src/remote/serve-processes.ts` into a new `src/remote/serve-processes-types.ts`, exporting them and importing them back with the `ClientFrame` and `HarnessDetection` type imports. Build with `npm --silent run check:diff -- --quiet`.
2. Add `clearStore(id: string)` to `RemoteProcesses` in `src/remote/serve-processes.ts`, next to `storeFor(id)`. Look up the entry and return when it is missing or holds no store; otherwise delete its `store`, call `releaseSqlStore(id)`, and send `{ type: 'session-state-result', processes: this.states() }` through the injected `send`. Build with `npm --silent run check:diff -- --quiet`.
3. In `src/remote/serve-sql.ts`, import `existsSync` from `node:fs`. In `answer()`, after the state-and-id validation and before the `try` block, compute `memoryStorePath(store)` and, when `existsSync` is false, emit `{ type: 'sql-reply', id: frame.id, request: frame.request, error: 'No memory store "${store}".' }`, call `processes?.clearStore(frame.id)`, and return. Leave the generic refusal, the operation switch, and the `catch` untouched. Build with `npm --silent run check:diff -- --quiet`.
4. Add one concise sentence to `product/specs/agent-memory.md` beside its store paragraph and one to `product/specs/sql-database.md` under “Remote memory store tabs”, stating the user-visible refusal, that no empty store is created, and that the Memory icon returns to absent. Build with `npm --silent run check:diff -- --quiet`.

## UI design

1. The remote harness's Memory flag keeps its existing states. After the refusal the far host reports no store for that process, so the Metadata row returns to the muted, inert `memoryAbsent` state; no new icon, label, or tooltip is introduced.
2. The SQL tab already open for that harness reports the refusal through its ordinary error feedback and shows no grid from a recreated file. No new dialog, notification type, or control is added.

## Tests

1. `src/remote/serve-sql.test.ts`: add a case that deletes the store file after the launch in `beforeEach`, submits a request, and asserts the `sql-reply` error is exactly `No memory store "<STORE>".`, that `existsSync(memoryStorePath(STORE))` is still false, that `processes.storeFor('r1')` is undefined, that the process state reported in a `session-state-result` frame carries no `store`, and that no result frame was emitted. This ties requirements 1 through 5 to a regression that fails against the old open path.
2. Keep every existing case in that file unchanged, especially the authorizer, process-reuse, and handle-release cases named in “Preserved behavior”.
3. No new test file and no changes to `src/remote/serve-sql-authorizer.ts` tests, protocol codec tests, or client tests are needed: this fix changes no frame shape and no client component.

## Out of scope

- No new frame type, no protocol version bump, and no edit to the frame codec, decoder, or `SERVER_FRAME_TYPES`.
- No change to the local memory-open path, the authorizer, the artifact transfer path, or the spawn/finish lifecycle.
- No work on the second pull-request backlog entry, no PR title or description edit, and no merge or branch change.
- No help page change: no command, flag, or key binding is added or altered. No page under `documentation/user-documentation/` or `documentation/developer-documentation/` is edited.

## Verification

Run `npm --silent run check:diff -- --quiet` and confirm lint, typecheck, and related tests pass. For a manual check, launch a remote harness with memory, record a note so the store is created, open its SQL tab from the green Memory icon, then delete `<remote project>/.janissary/memory/<store id>.sqlite` on the harness host and submit a query. The tab must answer `No memory store "<store id>".` with no grid and no recreated file on the far host, and the harness row's icon must return to absent on the next state report. A populated grid, a reappearing file, or a still-green icon fails the check; a store left in place must still read and write normally.

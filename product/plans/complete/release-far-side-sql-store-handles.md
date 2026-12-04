# Release far-side memory SQL store handles on harness teardown

**Complexity: 5/10** — ~45 added lines across 3 production files, 7 behavioral requirements, and 6 test scenarios (p=5.22).

## Goal

The remote server opens one SQLite handle the first time a harness's memory store is browsed, and today never closes it. When a harness exits, is killed, or the remote server shuts down, that handle and its lock file stay open on the far host, and a later harness reusing the same process id can be served the earlier store. The goal is to tie each open store to the process and store that own it, close it at every teardown path, and never dispose it while a SQL request is still running.

## Requirements

1. "key the open-store cache by process id and store id" so two harnesses that reuse one process id but name different stores cannot share a handle.
2. "compare the current store before reusing a browser" so a cached entry whose store differs from the one the live process now owns is replaced rather than reused.
3. "call `releaseSqlStore` from `finish`, `kill`, and `killAll` ... where `disposeResources` runs" so a process exit or a server-wide process teardown closes the store the process opened.
4. "release every still-open store in `shutdown` before `exit`" so a handle opened for a process the table no longer lists is also closed.
5. "Guard against disposal while a `sql-request` is still executing by settling or draining it first" so no handle is closed between the start of a SQL operation and its correlated answer.
6. "runs a query, exits the process, asserts the handle closed, and spawns again with the same id to confirm the new store is opened" — the regression case that proves release and fresh-open behavior.
7. "keep the existing cases in `src/remote/serve-sql.test.ts` and `src/remote/serve-processes.test.ts` passing unchanged" — every existing refusal, schema, grid, write, and process-table case keeps its result.

## Design decisions

- The cache stays in `src/remote/serve-sql.ts`; each key carries both the process id and the store id, and each entry records the store it was opened for so reuse can be checked before it is returned.
- Releasing by process id drops every store entry recorded for that id, which keeps the single-argument `releaseSqlStore(id)` call sites and test cleanup working.
- A store that a live process no longer owns is released before a new handle is opened for that process, so a reused id cannot accumulate an orphaned handle.
- `answerSqlRequest` stays synchronous: all nine operations already finish and answer before they return, so a counter around the call is enough to prove there is no in-flight request at release time.
- `shutdown` closes the SQL gate before it waits for ACP and run-clone teardown, then drains the request counter and releases all remaining stores before it removes the workspace and exits. Requests that arrive after the gate closes get the existing "No live memory store" refusal, which is the same answer an exited process already gets.
- The spec's remote memory SQL section gains one sentence about handle lifetime; no command, flag, or key binding changes, so no help page is touched.

## Preserved behavior

1. A SQL request for a live memory harness still answers with its schema, grid, write, or export result in the same synchronous order. `reads the schema and a grid from the store on the far host` must keep passing; a regression would leave a browser unanswered or change a result shape.
2. A request naming an unknown, exited, or memory-less process is still refused before any store is opened. `refuses an unrelated, exited, or memory-less process before opening a store` must keep passing; a regression would open a database for a process that does not own one.
3. A grid edit and an allowed console statement still write to the process's own store. `writes a grid edit and an allowed console statement to that store` must keep passing; a regression would write to a stale handle or the wrong store.
4. The process table still reports the live set and drops an entry on exit. `answers an empty list once every process has exited` must keep passing; a regression would make a released store look owned or keep an exited process listed.
5. Remote server shutdown still kills processes, drains ACP and run clones, removes the workspace, and exits once. `shuts down and removes the workspace on an explicit shutdown frame` must keep passing; a regression would exit early or leave the clone behind.

## Assumptions

1. `src/remote/serve-sql.ts:13` (`const openStores = new Map<string, OpenStore>()`) is the only far-side store cache; no other module opens a browser for a remote memory store.
2. `src/remote/serve-sql.ts:59` (`export function releaseSqlStore(id: string): void`) is already the disposal primitive, but `src/remote/serve-sql.test.ts:72` is its only caller, so teardown never invokes it today.
3. `src/remote/serve-processes.ts:251` (`private disposeResources(entry: Entry): void`) is the shared teardown point reached by `finish` and `killAll`, while `kill` at line 121 ends the process before its exit callback reaches `finish`.
4. `src/remote/serve.ts:83` (`shutdown(code: number): Promise<void>`) is the single exit path, and its `finish` callback at line 92 runs immediately before `this.exit(code)`.
5. `src/database/browser.ts:196` (`run(...)`) and its sibling operations are synchronous, and `src/remote/serve-sql.ts:41` calls them inside one `try` with a correlated `sql-reply`, so a request has no await point at which disposal could interleave.
6. `src/remote/serve-processes.ts:108` (`storeFor(id: string): string | undefined`) is the authoritative current store for a process id, so it can decide which cached entry is still valid.

## Existing functionality

1. `src/remote/serve-sql.ts:59` `releaseSqlStore` already disposes the browser and closes the `DatabaseSync`; the fix reuses it instead of writing a second close path.
2. `src/remote/serve-sql.ts:32` `answerSqlRequest` already refuses a request whose process is unknown, exited, or memory-less, so the shutdown gate can reuse that refusal.
3. `src/remote/serve-processes.ts:251` `disposeResources` already centralizes detection and browser teardown for `finish` and `killAll`; the store release joins that list.
4. `src/remote/serve.ts:98` `runClones.stop()` and `src/remote/serve.ts:99` `acp.dispose()` already provide the awaited drain that shutdown uses before `finish`; the SQL drain joins that sequence.
5. `src/database/browser.ts:277` `DatabaseBrowser.dispose()` already clears result, count, key, and path state when a browser is let go.

## Implementation steps

1. In `src/remote/serve-sql.ts`, give each cache entry its store, key entries by process id plus store id, and compare the entry's store to the requested store before reuse. When a live process's store differs from a cached one, release the old entry before opening the new handle. Keep `releaseSqlStore(id)` releasing every entry for that id, and add an all-entries release for server shutdown. Add the request counter and a `settleSqlRequests` function that closes the gate and waits for the counter to reach zero; gate `answerSqlRequest` with the existing refusal. Run `npm --silent run check:diff -- --quiet` before moving on.
2. In `src/remote/serve-processes.ts`, import `releaseSqlStore` and release the entry's id in `disposeResources` so `finish` and `killAll` close it; release in `kill` as well, where the process is ended before its exit callback. Do not change the process table's membership rules or the `exit` frame. Run `npm --silent run check:diff -- --quiet`.
3. In `src/remote/serve.ts`, close the SQL gate at the start of `shutdown`, await the SQL drain with the other teardown waits, and release all remaining stores in `finish` before `removeAll` and `exit`. Run `npm --silent run check:diff -- --quiet`.
4. Read the resulting three files and confirm none crosses the 200-line `max-lines` limit; extract a focused module instead of compacting if one does. Run `npm --silent run check:diff -- --quiet`.

## User interface

1. No new surface. The existing remote SQL tab keeps its icon, result grid, console, and export controls; only the far-side lifetime of the store handle changes.
2. A SQL request issued after its harness exits still shows the existing "No live memory store for this process on this host." feedback.
3. A harness that reuses a process id with a different store sees that store's own schema and rows, never the earlier harness's data.

## Tests

- Extend `src/remote/serve-sql.test.ts` with the exit-and-reuse case: run a query that opens a store, invoke the spawn's exit callback, assert the `DatabaseSync` handle was closed and a later request for that id is refused, spawn the same id with a different store id, run another query, and assert the fresh store's content is returned. This ties to requirements 1, 2, 3, and 6.
- Add a `src/remote/serve.test.ts` case that calls `shutdown` and asserts the all-stores release runs before the injected exit callback, tying to requirement 4 and the ordering half of requirement 5.
- Add a direct settle case to `src/remote/serve-sql.test.ts` that holds a request in flight, calls the settle function, and confirms the handle is closed only after the request has answered, tying to requirement 5.
- Preserved behavior is pinned by the five tests named in `Preserved behavior`; run them unchanged.
- Run `npm --silent run check:diff -- --quiet` after writing the tests; all must pass.

## Out of scope

- App-host SQL tab close handling when its harness tab closes; that belongs to the tab lifecycle subplan.
- Transferring remote export artifacts and result files as framed chunks.
- Changing the remote protocol version, the `sql-request` frame shapes, or the SQL authorizer's reach.
- Adding help or user/developer documentation pages; no command, flag, or key binding changes.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each implementation step and after the tests; it must be green.
- Manually start a remote session with a memory harness, browse its SQL store, exit the harness, and confirm no SQLite `-wal`/`-shm` files remain beside that store on the far host; relaunch with a new store id and confirm the tab shows the new store's rows rather than the old ones.

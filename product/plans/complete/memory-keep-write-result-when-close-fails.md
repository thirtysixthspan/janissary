# Keep a committed memory write's result when closing the store fails

**Complexity: 3/10** — ~10 added lines in 1 file, 6 requirements, 4 scenarios (p=4.38)

Every memory action closes its store through `withMemoryStore` in `src/memory/actions.ts`, and `closeMemoryStore` runs a WAL checkpoint that can throw. The close runs in a `finally`, so when the checkpoint fails after the transaction has committed, the thrown error replaces the successful `{"id":<n>}` result and the caller is told a write failed that in fact persisted. An agent that sees the error retries and stores a duplicate, or believes an `update` or `remove` was lost.

## Goal

A failure while closing the store never replaces the outcome of the action's work. A committed write still answers its result, a failure of the work still rejects with the work's own error, and a close failure is reported somewhere other than the action result so a real storage fault such as a full disk does not go unannounced.

## Requirements

1. When the work succeeds and closing the store throws, the action returns the work's result.
2. A close failure after a successful action is written to standard error as one line that names the store and carries the close error's message.
3. When the work throws and closing the store also throws, the action rethrows the work's error unchanged.
4. A close failure after a failed action is written to standard error the same way.
5. The store is always closed, whether the work returns or throws, and a failed open still leaves no handle to close.
6. Every returned value and error text of the four actions stays exactly as it is when closing succeeds.

## Design decisions

- The change is made once, in the shared `withMemoryStore` helper, so `recordMemory`, `getMemory`, `updateMemory`, and `removeMemory` all gain it and a later action cannot forget it.
- A private helper beside it wraps `closeMemoryStore` in a `try`/`catch` and reports the failure with `process.stderr.write` and `errorText`, the project's existing way of reporting a swallowed failure (`src/schedule/system/firing.ts`, `src/activity-log/logger.ts`).
- The close stays in the `finally`, so the work's error propagates unchanged and a close error cannot mask it.
- `src/memory/store.ts` is not changed; `closeMemoryStore` still closes the database in its own `finally` and still throws.

## Preserved behavior

1. An update holds the write lock from its read to its write, and the store is closed afterward. A second writer must not slip in between. Pinned by the update lock test in `src/memory/actions.test.ts`.
2. A failure in the work rolls back and leaves no `-wal` or `-shm` file behind. The work's error must not be altered. Pinned by the rollback test in `src/memory/actions.test.ts`.
3. Each action returns the same JSON text and the same not-found text as before. No result text may change. Pinned by the record, get, update, and remove output tests in `src/memory/actions.test.ts`.

## Assumptions

1. `closeMemoryStore(handle)` checkpoints the WAL, can throw from it, and closes the database in its own `finally`. Anchored at `src/memory/store.ts:87` `closeMemoryStore`.
2. `runInTransaction` commits before returning, so a close failure after it cannot undo the write. Anchored at `src/memory/store.ts:15` `runInTransaction` and its `COMMIT`.
3. `errorText(error)` gives the message of any thrown value. Anchored at `src/error-text.ts:1` `errorText`.

## Existing functionality

1. The shared open-run-close helper at `src/memory/actions.ts:25` `withMemoryStore`.
2. The stderr reporting convention at `src/schedule/system/firing.ts:17` `process.stderr.write(\`System schedule ...\`)`.
3. The one-shot hook mocks of `./records.js` at `src/memory/actions.test.ts:14` `vi.mock('./records.js'`.

## Implementation steps

In `src/memory/actions.ts`, import `errorText` from `../error-text.js`, add a private helper `closeReportingFailure` that closes the store and writes one stderr line naming the store when the close throws, and have the `finally` of `withMemoryStore` call it in place of `closeMemoryStore`. Nothing else in the file changes and it stays under the 200-line limit. Update the `Store` and `Record actions` paragraphs of `product/specs/agent-memory.md` to state that a close failure never replaces an action's outcome and is reported on standard error. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. No user interface changes.

## Tests

In `src/memory/actions.test.ts`, mock `./store.js` in the file's existing one-shot hook style so the next close runs the real close and then throws, and spy on `process.stderr.write`.

- A `record` whose close throws returns `{"id":1}`, the row is stored, and the stderr line names the store and the error (requirements 1 and 2).
- An `update` whose close throws returns `{"id":1}`, the new title is stored, and the failure is reported (requirements 1 and 2).
- A work failure followed by a close failure rejects with the work's error and reports the close failure (requirements 3 and 4).
- The existing rollback, lock, and output tests pass unchanged (requirements 5 and 6).

## Out of scope

The search action, any change to `store.ts` or `records.ts`, a retry of the close, and any logger other than standard error.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/memory/actions.ts` and confirm that `closeMemoryStore` is called only inside `closeReportingFailure`, that `withMemoryStore` still closes in a `finally`, and that the four actions contain no `try` or `finally`. Read the `Store` and `Record actions` paragraphs of `product/specs/agent-memory.md` and confirm they say a close failure is reported on standard error and never replaces the result; a spec that still implies the error is thrown would show the change was not made correctly.

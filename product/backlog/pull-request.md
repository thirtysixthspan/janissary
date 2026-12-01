<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share one open-run-close helper across the four record actions instead of repeating the store lifecycle in each (technical debt).

Existing Issue: Each of the four record actions repeats the same open the store, try, run the work in a transaction, finally close the store sequence with only the write flag and the work differing, so the lifecycle rule lives in four copies and the search action planned next will add a fifth. Severity: 3/10

Existing Risk: 3/10 - A later action that forgets the close in its finally, or passes the wrong write flag, leaks a connection or takes the wrong lock without any existing test noticing, because each copy is only exercised by its own action's tests.

Proposal Risk: 1/10 - The helper is a small pure wrapper whose behavior is already pinned by the existing action tests, so a regression would show as a failing test in the same file.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "share one open-run-close helper across the memory record actions". In src/memory/actions.ts add a private generic helper, for example `withMemoryStore(memory, write, work)`, that calls `openMemoryStore(memory)` before its `try`, runs `work(handle)` through `runInTransaction(handle, write, ...)`, and calls `closeMemoryStore(handle)` in the `finally`. Rewrite `recordMemory`, `getMemory`, `updateMemory`, and `removeMemory` to call it with their write flag (true for record, update, and remove, false for get) and their existing work body, leaving the result helpers and every returned value and error text unchanged. Keep the open call outside the `try` so a failed open leaves no handle to close. Do not change src/memory/store.ts or src/memory/records.ts. The existing tests in src/memory/actions.test.ts cover every action's output, the write lock held from read to write in update, and the rollback with no leftover `-wal` or `-shm` file, and must pass unchanged; the file must stay under the 200-line limit.


* Stop a failure while closing the store from replacing the result of a write that has already committed (functionality gap).

Existing Issue: Each record action closes its store in a `finally` whose `closeMemoryStore` runs a WAL checkpoint that can throw, so when the checkpoint fails after the transaction has committed, the thrown error replaces the successful `{"id":<n>}` result and the caller is told a write failed that in fact persisted. Severity: 3/10

Existing Risk: 3/10 - An agent that sees an error from `record` retries and stores a duplicate record, or believes an `update` or `remove` was lost when it applied, and the product spec's statement that a failed write leaves the record as it was becomes untrue on this path.

Proposal Risk: 2/10 - A swallowed close error can hide a real storage fault such as a full disk, so the failure must still surface somewhere other than the action result or the next open will meet it unannounced.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "keep a committed memory write's result when closing the store fails". In src/memory/actions.ts, change the point where each of `recordMemory`, `getMemory`, `updateMemory`, and `removeMemory` closes its store (the single shared helper if the open-run-close helper entry has landed, otherwise each of the four `finally` blocks) so that a throw from `closeMemoryStore` after the work succeeded does not replace the returned result, while a throw from the work itself still propagates unchanged and is not masked by a close error. Decide where a swallowed close error is reported, for example through the project's existing logger, and state that choice in the matching paragraph of product/specs/agent-memory.md so the spec's "any other failure is reported as it happens" sentence stays true. Add a test in src/memory/actions.test.ts that uses the file's existing `./records.js` mock style, or a spy on the close, to make the checkpoint throw after a successful `record` and `update`, asserting the original `{"id":<n>}` result is returned and the row is stored, plus a test that a work failure followed by a close failure still rejects with the work's error. Existing tests for rollback and lock behavior must pass unchanged.

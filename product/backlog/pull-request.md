<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make removed record ids permanent so a later record can never take over the id an agent was handed for a removed one.

Existing Issue: The `records` table declares `id INTEGER PRIMARY KEY` without `AUTOINCREMENT`, so once `removeRecord` deletes the highest-numbered row the next `insertRecord` is given that same id, and the new code path makes this reachable while no test pins the behavior either way. Severity: 4/10

Existing Risk: 5/10 - Agents sharing one store pass record ids to each other and keep them in notes, so a stale id that now names an unrelated record lets one agent's `get`, `update`, or `remove` silently read, overwrite, or delete another agent's memory with no error.

Proposal Risk: 2/10 - Ids stop being reused and the stale-id lookup returns the ordinary "no such record" result, but a store file created by an earlier build keeps the old table definition because the schema is only created when the table is missing, so such a file keeps reusing ids until it is swept.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "stop the memory store from reusing the ids of removed records". In `src/memory/schema.ts`, change the `RECORDS_TABLE` definition to `id INTEGER PRIMARY KEY AUTOINCREMENT`; the external-content full-text table and the three triggers key on `records.id` and need no change, and `createMemorySchema` stays the only place the schema is written. In `src/memory/records.test.ts`, add a case to the `removeRecord` describe block that adds two records, removes the second, adds a third, and asserts the third id is greater than the second and that `getRecord` on the removed id is still `undefined`. The existing `returns ascending numeric ids` test and `src/memory/schema.test.ts` cover id assignment and index behavior and must keep passing; check `schema.test.ts` for any assertion on the exact `CREATE TABLE` text or on `sqlite_master` contents, because AUTOINCREMENT adds an `sqlite_sequence` table. If the spec's store paragraph in `product/specs/agent-memory.md` describes record ids, add one sentence that a removed record's id is never given to a later record.

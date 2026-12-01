<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Create the memory directory and store files readable by their owner only, as the other places that persist agent data do.

Existing Issue: The store opener creates the memory directory with the default mode and lets SQLite create the database file, and its write-ahead and shared-memory companions, with the default file mode, so records an agent saved (which can hold tokens, paths, or other sensitive working notes) are readable by other local users, while the credentials, peer-record, workspace-state, and serve-lock code in this repository all restrict what they persist to owner-only modes. Severity: 4/10

Existing Risk: 3/10 - On a shared machine another local account can read every stored memory record for the whole retention window, and the exposure is silent because nothing in the store or its spec mentions permissions.

Proposal Risk: 2/10 - A store file pre-created with a restrictive mode must still be opened normally by SQLite and must keep the same mode for its companion files, which a test must pin, and a directory that already exists with a looser mode is not tightened unless the change does so explicitly.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "create the memory directory and store files with owner-only permissions". In the store opener module under src/memory (store.ts), pass an owner-only directory mode (the 0o700 used by the other persistence code under src/, for example src/remote/serve-root-lock.ts and src/acp/credentials.ts) to the recursive directory creation, and create the store file before constructing the connection with an exclusive-create open and an owner-only file mode (the pattern in src/atomic-write.ts and src/mcp/manager.ts that applies OWNER_ONLY_FILE_MODE), then close that descriptor and open the database as today. Reuse the existing owner-only mode constant rather than adding a new literal, and keep the creation inside the same code path so a malformed id still fails in the store path function before anything is created. SQLite gives the write-ahead and shared-memory files the main file's mode, so no extra step is needed for them. Add tests to the store's test file asserting that the directory mode and the database mode are owner-only after the first open and that the companion files created during an open connection carry the same mode, and keep the existing open, close, and creation-time tests passing untouched. Add one sentence to the Store section of product/specs/agent-memory.md stating that the directory and files are owner-only.


* Pin in tests the failed-first-open rollback and the connection close that the store's spec and test names already claim.

Existing Issue: The spec says a failed first open leaves no half-built schema and the test named "closes the connection and rethrows when the file is not a database" claims the connection is closed, yet that test only asserts that the call throws, and no test makes schema creation fail partway through or checks that the schema creation and the creation-time row are all-or-nothing. Severity: 3/10

Existing Risk: 4/10 - A later change to the open path, such as moving the creation-time insert outside the transaction or dropping the close in the failure branch, would leave a store with a schema and no creation-time row (so it vanishes from the list) or a leaked connection, and no test would fail.

Proposal Risk: 2/10 - The new tests must force a failure deterministically, and a test that depends on a SQLite error message or on file-descriptor counts can be brittle across Node releases, so they should assert on observable state (schema objects and the creation-time row) rather than on messages.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "add tests that pin the failed-first-open rollback and the close on a failed open". In the store's test file under src/memory (store.test.ts), add a test that makes the first open fail after the connection exists but before the transaction commits, for example by mocking the schema module's creation function to throw with a vitest module mock, then asserts that the call rethrows, that a fresh raw connection to the same file finds no records, meta, or records_fts objects in the schema catalog, and that a following open of the same id succeeds and writes exactly one meta row. In the same file, strengthen the "closes the connection and rethrows when the file is not a database" test so it proves the close: wrap the database constructor in a vitest module mock so the test can spy on the close method of the connection the failed open created and assert it was called once. Do not change the production code in store.ts or schema.ts, and keep the existing tests in the file unchanged apart from that one test's assertions.


* Correct the spec's statement that a closed store is always one complete file with no write-ahead or shared-memory file beside it.

Existing Issue: The Store section of the agent memory spec says closing writes the log into the main file so a closed store is one complete file with no `-wal` or `-shm` file, but a store is shared by several agents, so when another connection to the same store is open the checkpoint cannot truncate the log and those files stay until the last connection closes. Severity: 3/10

Existing Risk: 3/10 - A reader (or a later backup or copy feature) that trusts the sentence copies only the main file while another agent's connection is open and silently loses records still in the log.

Proposal Risk: 1/10 - Only wording changes, and the reaping description in product/specs/state-directory.md already treats the log and shared-memory files as part of a store, so the two documents agree afterwards.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "qualify the spec's claim that a closed memory store is one complete file". In product/specs/agent-memory.md, reword the sentence in the Store section about closing so it says that closing writes the log into the main file and removes the log and shared-memory files when it is the last open connection to the store, and that while another connection is open those files remain and belong to the store. Add the same qualification to the comment above the close function in src/memory/store.ts, which states the unconditional guarantee, and do not change the close behavior itself. Keep the existing close test, which covers the single-connection case, passing untouched, and optionally add a test in the store's test file that opens two handles on one store, closes one, and asserts the store still opens and reads correctly through the other.

<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the new comment above the close function, which says the checkpoint cannot truncate the log while another connection is open, since an idle connection does not block it.

Existing Issue: The comment above the close function in the memory store says that while another connection is open the checkpoint cannot truncate the log, so the -wal and -shm files stay, but a TRUNCATE checkpoint is blocked only by a connection that is actively reading or writing, and the files stay beside an idle connection because SQLite deletes them only when the last connection closes. Severity: 2/10

Existing Risk: 2/10 - A later reader of the comment will believe the log always survives a close while another connection is open and may build a copy or backup step on it, or may add a workaround for a limitation that does not exist.

Proposal Risk: 1/10 - Only a comment changes, and the spec sentence already says the files remain while another connection is open without giving a reason, so the two stay consistent.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "correct the close comment's reason that the log and shared-memory files remain". In src/memory/store.ts, reword the comment above closeMemoryStore so it says the checkpoint writes the log into the main file and truncates it unless another connection is actively reading or writing, and that SQLite removes the -wal and -shm files only when the last connection to the store closes, so they remain beside the main file while any other connection is open. Do not change the close behavior and do not change the spec sentence in product/specs/agent-memory.md, which is already accurate. The existing close tests in src/memory/store.test.ts cover the single-connection and shared-connection cases and must keep passing untouched.

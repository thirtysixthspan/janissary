<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep the far-side artifact timeout tied to the near-side deadline

Existing Issue: SQL_ARTIFACT_TIMEOUT_MS in src/remote/serve-sql-artifacts.ts duplicates CAPTURE_REPLY_TIMEOUT_MS from src/remote/channel/capture.ts with neither a shared source nor a test, so the two ends of one exchange can drift apart silently. Severity: 2/10

Existing Risk: 3/10 - A future edit to either deadline gives the two ends different inactivity windows, contradicting the promised shared fifteen-second schedule while every current test still passes.

Proposal Risk: 1/10 - A single equality assertion pins the relationship without changing any runtime path, leaving only the small chance that a later contributor deletes the assertion.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "keep the far-side artifact timeout tied to the near-side deadline". Add a small case in src/remote/serve-sql-artifacts.test.ts that imports CAPTURE_REPLY_TIMEOUT_MS from src/remote/channel/capture.ts and asserts it equals SQL_ARTIFACT_TIMEOUT_MS, so changing either value fails a test; alternatively hoist one shared constant into src/remote/sql-frames.ts, which both sides already import, and reference it from both modules while leaving the near-side capture behavior untouched. Verify with the serve-sql-artifacts test file.

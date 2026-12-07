<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add colocated tests for the new write boundary and its PTY-manager wiring.

Existing Issue: `src/harness/write-boundary.ts` ships with no test file of its own; its only coverage is indirect through `src/harness/delegation/delivery.test.ts`, and the new `humanInput` entry point and invalidation call sites in `src/pseudoterminal-manager.ts` have no tests at all. Severity: 2/10

Existing Risk: 2/10 - a regression in hold and replay ordering, or in the kill, close, exit, and replacement invalidation wiring, would silently splice or drop input without a failing test.

Proposal Risk: 1/10 - this adds tests only and changes no production behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "add colocated tests for the write boundary". Add `src/harness/write-boundary.test.ts` covering serialized acquires running in order, held input replaying in arrival order after release, invalidate discarding held input and suppressing the stale submit, release being idempotent, and a throwing write not leaving the boundary locked. Extend `src/pseudoterminal-manager.test.ts` to cover `humanInput` writing through when idle and holding while a lease is held, plus invalidation reached from `kill`, `closeTab`, `closeAll`, `handleExit`, and `registerRemotePty`. Leave the existing `src/harness/input.test.ts` and `src/harness/delegation/delivery.test.ts` cases intact.

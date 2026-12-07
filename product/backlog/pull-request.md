<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Release the write lease when a write callback throws so one failure cannot wedge a PTY's prompt path.

Existing Issue: `WriteBoundary.acquire` in `src/harness/write-boundary.ts` runs the writer callback and the delayed submit in `src/harness/input.ts` without a `try/finally`, so a throw from `pty.input` leaves the lease held forever and nothing releases it afterwards. Severity: 3/10

Existing Risk: 3/10 - one throwing write permanently blocks every later automated prompt on that PTY and causes all human typing on it to be held and never replayed, until the process restarts.

Proposal Risk: 1/10 - the lease is always released; the original exception still propagates and that one prompt is still lost.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "always release the write lease on failure". In `src/harness/input.ts`, wrap the paste write and the delayed submit in `try/finally` so `lease.release()` runs even when `pty.input` throws. In `src/harness/write-boundary.ts`, make `acquire` release the lease and rethrow when the start callback throws, and make `release` tolerate a replay write that throws so the waiting queue still advances. Add a `src/harness/write-boundary.test.ts` case with a throwing write that proves a later acquire still runs and held input is not stranded.


* Add colocated tests for the new write boundary and its PTY-manager wiring.

Existing Issue: `src/harness/write-boundary.ts` ships with no test file of its own; its only coverage is indirect through `src/harness/delegation/delivery.test.ts`, and the new `humanInput` entry point and invalidation call sites in `src/pseudoterminal-manager.ts` have no tests at all. Severity: 2/10

Existing Risk: 2/10 - a regression in hold and replay ordering, or in the kill, close, exit, and replacement invalidation wiring, would silently splice or drop input without a failing test.

Proposal Risk: 1/10 - this adds tests only and changes no production behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "add colocated tests for the write boundary". Add `src/harness/write-boundary.test.ts` covering serialized acquires running in order, held input replaying in arrival order after release, invalidate discarding held input and suppressing the stale submit, release being idempotent, and a throwing write not leaving the boundary locked. Extend `src/pseudoterminal-manager.test.ts` to cover `humanInput` writing through when idle and holding while a lease is held, plus invalidation reached from `kill`, `closeTab`, `closeAll`, `handleExit`, and `registerRemotePty`. Leave the existing `src/harness/input.test.ts` and `src/harness/delegation/delivery.test.ts` cases intact.

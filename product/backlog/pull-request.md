<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Prevent the delivery gate from treating a queued prompt as already written.

Existing Issue: `typeIntoHarness` can now defer its paste behind the per-PTY write boundary, but `Delivery.tick` in `src/harness/delegation/delivery.ts` and `CallerWriteQueue.tick` in `src/harness/delegation/caller-writes.ts` stamp `writtenAt` before the call and then accept a settled empty-composer capture after that timestamp as proof the write landed. Severity: 4/10

Existing Risk: 3/10 - when a burst of automated writes is queued ahead of a prompt, the settle check can clear the in-flight flag before the paste happened and take the next prompt while the previous one is still pending, slipping past the composer and readiness gate the delivery loop depends on.

Proposal Risk: 1/10 - the bookkeeping follows the real write once the callback exists, and contention only delays prompts; the submit delay stays part of the settle window.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "align delivery bookkeeping with the serialized write". Give `typeIntoHarness` in `src/harness/input.ts` an optional `onWritten` callback and invoke it immediately after the paste is written in both the boundary and no-boundary paths, so a caller learns the paste's actual time. In `src/harness/delegation/delivery.ts` and `src/harness/delegation/caller-writes.ts`, set `writtenAt` from that callback instead of before the call, leaving `inFlight` set until it fires; if the boundary can drop a queued write, the callback must report the failure so the queue clears or retries instead of waiting forever. Keep `deliveryGate`, `eventGate`, and `writeSettled` unchanged. `src/harness/delegation/delivery.test.ts` covers the gate and settle behavior and must keep passing; add one case where a second automated write holds the boundary and assert the deferred prompt is not marked landed before it is written.


* Drop automated writes that were queued before a PTY invalidation instead of delivering them to the next owner of the id.

Existing Issue: `WriteBoundary.invalidate` in `src/harness/write-boundary.ts` discards held human input and makes the running lease stale so its submit is suppressed, but writers already waiting in `BoundaryEntry.waiting` run afterwards under the new generation and write both their paste and their submit to whatever now owns the PTY id. Severity: 4/10

Existing Risk: 4/10 - a replacement or reattach that reuses an id can receive a prompt meant for the previous session, and a write queued behind a terminal that has gone away is silently treated as delivered with no error to its caller.

Proposal Risk: 2/10 - queued prompts are dropped on invalidation, so their callers must treat that as a failed write and retry; the boundary itself stays simple and the replacement is never written to.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "cancel queued writes when a PTY is invalidated". In `src/harness/write-boundary.ts`, remember the generation each waiting run was queued under and have `invalidate` mark those runs stale; when `release` advances the queue, skip a stale run instead of starting it with the new generation, so neither its paste nor its submit reaches the replacement session. Keep `release` replaying held human input before the next live writer only when the lease's generation still matches, and keep `release` idempotent. `src/harness/delegation/delivery.test.ts` already covers close and replacement; extend it with a case where a second write is waiting when the PTY is replaced and assert only the post-invalidation write reaches the new session.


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

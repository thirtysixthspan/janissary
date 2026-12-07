<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep the Claude continuation to one fallback per unchanged limit notice, closing the functionality gap in its re-arm guard.

Existing Issue: RunContinuation.observeClaude stores the clock-derived resume instant in actedAt and recomputes it from the current time on every capture, so once a stated reset is in the past - which is true right after the scheduled entry fires, since it fires a minute after the reset - the same limit screen yields a different instant and arms another resume. Severity: 4/10

Existing Risk: 4/10 - A harness the user has to clear manually gets `resume the task you were working on.` typed and submitted every minute, interrupting the child and spending tokens on a wall that cannot move.

Proposal Risk: 2/10 - Deduplicating on the parsed notice removes the repeat for an identical screen; a notice whose reset wording changes between captures still counts as a new blockage, which is the intended boundary.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "keep one Claude fallback per unchanged limit notice". In src/harness/delegation/continuation.ts, observeClaude derives resumeAt through resumeInstant(reset, now) on every capture and compares it with actedAt, so the guard only holds while the reset is ahead of the clock; src/harness/auto-resume.ts already shows the stable shape, where HarnessAutoResumer keeps lastText and never re-reads an unchanged screen. Track the notice the fallback was armed for - the parsed ResumeReset plus the native flag, compared structurally or by a serialized key, or the reset clause text - and return while it is unchanged, clearing it only when observeClaudeLimit reports no limit or a different notice. Keep the block() call before the guard so the run stays waiting_for_usage_limit with the latest resumeAt, and keep blockNative's actedAt reset. Extend the run continuation block in src/harness/delegation/delivery.test.ts with a capture whose stated reset is already behind the pinned clock, observed twice around a fired entry, asserting the fake schedule recorded one entry; the existing future-reset case must keep passing.


* Stop the delegated continuation when the run settles successfully, not only when the launch outcome fails, closes, or exits.

Existing Issue: RunLaunchOutcome.settle stops the continuation, but a successful completion settles through RunService.complete, which never reaches it, so the observer and any pending auto-resume entry outlive the run until a later capture or the tab's close. Severity: 3/10

Existing Risk: 3/10 - A fallback still pending when the child completes can fire afterwards and type the resume prompt into a finished child, which may start working again after the caller was told the run was over.

Proposal Risk: 1/10 - A settlement-driven stop closes that path synchronously; the only thing left is the child tab's own auto-resume entry, which belongs to the tab rather than the run.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "stop the continuation when the run settles successfully". settleRun in src/harness/delegation/run-settlement.ts is the single terminal entry point and already stops the delivery loop (record.deliveryLoop?.stop()) for the same reason, while the continuation's stop handle lives only in RunLaunchOutcome in src/harness/delegation/local-launch.ts and is reached from failed and cancelled outcomes but not from RunService.complete in src/harness/delegation/run-service.ts. Give the record a host-local stop handle beside deliveryLoop, or have startContinuation in src/harness/delegation/local-delivery.ts register a cleanup with record.settlementWaiters, so settlement withdraws the entry through the cancel path RunContinuation.stop already uses, and keep RunLaunchOutcome.settle's call as an idempotent second stop. Add a case to the run continuation block in src/harness/delegation/delivery.test.ts that settles a record with a scheduled continuation and asserts the fake cancel ran; the existing continuation tests must keep passing.

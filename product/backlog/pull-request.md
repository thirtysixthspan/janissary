<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Stop the delegated continuation when the run settles successfully, not only when the launch outcome fails, closes, or exits.

Existing Issue: RunLaunchOutcome.settle stops the continuation, but a successful completion settles through RunService.complete, which never reaches it, so the observer and any pending auto-resume entry outlive the run until a later capture or the tab's close. Severity: 3/10

Existing Risk: 3/10 - A fallback still pending when the child completes can fire afterwards and type the resume prompt into a finished child, which may start working again after the caller was told the run was over.

Proposal Risk: 1/10 - A settlement-driven stop closes that path synchronously; the only thing left is the child tab's own auto-resume entry, which belongs to the tab rather than the run.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "stop the continuation when the run settles successfully". settleRun in src/harness/delegation/run-settlement.ts is the single terminal entry point and already stops the delivery loop (record.deliveryLoop?.stop()) for the same reason, while the continuation's stop handle lives only in RunLaunchOutcome in src/harness/delegation/local-launch.ts and is reached from failed and cancelled outcomes but not from RunService.complete in src/harness/delegation/run-service.ts. Give the record a host-local stop handle beside deliveryLoop, or have startContinuation in src/harness/delegation/local-delivery.ts register a cleanup with record.settlementWaiters, so settlement withdraws the entry through the cancel path RunContinuation.stop already uses, and keep RunLaunchOutcome.settle's call as an idempotent second stop. Add a case to the run continuation block in src/harness/delegation/delivery.test.ts that settles a record with a scheduled continuation and asserts the fake cancel ran; the existing continuation tests must keep passing.

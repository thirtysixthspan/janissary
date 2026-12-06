<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep the run's child identity in step with its tab: record the tab label when it exists and retire both identities when the child tab closes.

Existing Issue: RunLaunchOutcome.tab only registers a stop handle and RunLaunchOutcome.settle never clears the identity, so childLabel appears only at PTY start and both childLabel and childProcessId stay on the retained record after the tab is closed, while product/specs/harness.md says the identities are recorded as soon as they exist and that closing the child tab retires them. Severity: 4/10

Existing Risk: 3/10 - A retained record keeps pointing at a tab label that a later launch can reuse, so any future answer or cancellation routing that reads childLabel could target an unrelated tab, and the spec's identity contract is wrong today.

Proposal Risk: 1/10 - The record would track the real tab lifecycle; the only care needed is not to clear the identity before a completed settlement checks it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "record and retire the delegated child identity with its tab". In src/harness/delegation/local-launch.ts, set the tab identity on the record when the `tab` event arrives (the RunRecord's childLabel in src/harness/delegation/run-record.ts, with childProcessId still attached at `started`), and clear both when the child tab closes - RunRegistry.closeChildTab in src/harness/delegation/run-registry.ts already exists for that case and has no caller outside its test. Keep the identity readable for a completed settlement that reads it (settleRun's isRecordedChild in src/harness/delegation/run-settlement.ts), and update product/specs/harness.md only if the final behavior differs from what it already says. Extend src/harness/manager.test.ts to assert childLabel is present while the clone is still provisioning and both fields are gone after a close or an exit; the existing identity and settlement tests must keep passing.

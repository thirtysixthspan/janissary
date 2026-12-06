<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Settle a non-terminal run when its child tab closes instead of stranding it as running and un-completable.

Existing Issue: RunRegistry.closeChildTab deletes a record's childLabel and childProcessId without checking terminalStatus, so a run that is still provisioning, running, or waiting loses the child identity that settleRun requires for a completed settlement while nothing in the registry settles it. Severity: 5/10

Existing Risk: 5/10 - A child tab that closes while its run is live leaves a permanently running entry in the caller's list, silently refuses any completion the child had already queued, and gives the caller no signal that the run is dead until its session ends.

Proposal Risk: 2/10 - The record becomes terminal at tab close, but the registry chooses the reason and timestamp rather than the caller, so a caller wanting a more specific outcome loses that choice.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "settle a non-terminal run when its child tab closes". RunRegistry.closeChildTab in src/harness/delegation/run-registry.ts deletes childLabel and childProcessId from whatever record it finds, without checking terminalStatus. Give it a now argument and, when the record is not terminal, settle it through settleRun from src/harness/delegation/run-settlement.ts as cancelled with reason "Child tab closed." before clearing the child identity; keep today's behaviour for a terminal record so the retained snapshot stays readable. Extend the closeChildTab cases in src/harness/delegation/run.test.ts: the existing terminal-retention test must keep passing unchanged, and add a test that closes a running record and asserts it is cancelled with that reason, with a later completed settlement from the old child identity returning false.


* Clear a pending clarification when a run transitions away from waiting for input.

Existing Issue: transitionRun in src/harness/delegation/run-settlement.ts clears reason and resumeAt when they are absent but never clears pendingClarification, so a record moved from waiting_for_input back to running keeps a stale question that only settleRun or an explicit setRunClarification(record, undefined, ...) removes. Severity: 3/10

Existing Risk: 3/10 - A surface that projects the pending clarification for the answer action shows a question that is already answered, and the caller can be asked to answer it twice.

Proposal Risk: 1/10 - Clearing on every transition out of waiting_for_input also drops a clarification a caller intended to keep across a status change, though no current path does that.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "clear a stale pending clarification on transition". In src/harness/delegation/run-settlement.ts, delete record.pendingClarification in transitionRun whenever the transition sets a status other than waiting_for_input, matching settleRun's cleanup, and keep setRunClarification as the explicit way to set or replace one. Add a case to src/harness/delegation/run.test.ts that sets a clarification, transitions back to running, and asserts it is gone; the existing settle test that clears it must keep passing.


* Protect a run record's identity fields from mutation so the registry's key and ownership checks cannot drift.

Existing Issue: RunRecord in src/harness/delegation/run-record.ts declares runId and caller mutable, and RunRegistry.publish and get hand out the same object stored in the map, so any holder can reassign the identity the registry uses as its map key and ownership filter. Severity: 3/10

Existing Risk: 3/10 - A later producer that reassigns caller or runId makes the record invisible to its owner's list, immune to discardCallerSession, and mismatched with its harness://runs/<runId> link, all silently.

Proposal Risk: 1/10 - Readonly types stop compile-time writes only; a cast or a mutable alias can still bypass them, so the guarantee stays a TypeScript boundary rather than a runtime one.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "make run record identity immutable". In src/harness/delegation/run-record.ts, declare runId and caller as readonly on RunRecord so the settlement functions in src/harness/delegation/run-settlement.ts keep mutating only status, reason, timestamps, progress, clarification, answer, and child identity, and keep RunRegistry's map keyed by the published run ID. The colocated tests in src/harness/delegation/run.test.ts already exercise publish, list, discard, and settlement and should compile unchanged, since none of them assigns identity.


* Derive the run status vocabulary from one classified list so no status can become terminal by omission.

Existing Issue: src/harness/delegation/run-record.ts defines RUN_STATUSES and TERMINAL_RUN_STATUSES as independent arrays, so nothing statically proves every status in RUN_STATUSES is classified as terminal or non-terminal, and NonTerminalRunStatus in src/harness/delegation/run-settlement.ts is an Exclude that silently treats an unlisted status as non-terminal. Severity: 3/10

Existing Risk: 3/10 - A future status added only to RUN_STATUSES is accepted by transitionRun as non-terminal and can move a record out of a terminal-looking state without ever setting terminalStatus, defeating the first-terminal-wins latch.

Proposal Risk: 1/10 - The union is only as good as its two component lists; a status added to neither is absent from the vocabulary entirely, which every use site then catches at compile time.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "derive the run statuses from classified lists". In src/harness/delegation/run-record.ts, split the vocabulary into NON_TERMINAL_RUN_STATUSES and TERMINAL_RUN_STATUSES and define RUN_STATUSES as their concatenation, so each status is classified exactly once and RunStatus is the union of both. Keep TerminalRunStatus derived from TERMINAL_RUN_STATUSES, keep NonTerminalRunStatus as Exclude in src/harness/delegation/run-settlement.ts, and keep isTerminalRunStatus in src/harness/delegation/run-status.ts reading the terminal list. The round-trip test in src/harness/delegation/run.test.ts that iterates RUN_STATUSES and compares isTerminalRunStatus with membership in TERMINAL_RUN_STATUSES must keep passing.

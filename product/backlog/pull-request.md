<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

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

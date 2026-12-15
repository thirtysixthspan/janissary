<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the first progress report on a role run so its caller event shows the serving entry that the report commits.

Existing Issue: The progress path queues the caller's progress event before it reports the progress commit to the role walker and copies the serving entry onto the record, so that event's rendered snapshot still shows the attempt running with no serving entry. Severity: 3/10

Existing Risk: 4/10 - A caller reading only the progress event can take the attempt for still uncommitted and expect a fallback that never comes, until a later poll happens to show the serving entry.

Proposal Risk: 2/10 - The event snapshot then agrees with the status projection, with the residual risk confined to the success-only gate around the reorder, which the regression assertion and the existing explicit progress tests must pin.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "show the serving entry in the progress event that commits a role attempt". In src/harness/delegation/run-service.ts, restructure progress() so a role walker's progress commit and its servedBy copy onto the record happen before the progress event is queued, while preserving the current success-only rule that a terminal record commits nothing and explicit records queue exactly the same progress event as today — for example by checking the same terminal predicate setRunProgress uses in src/harness/delegation/run-settlement.ts before reporting to the walker and then writing progress, or by splitting that helper so the field write and the event queueing can straddle the walker report without duplicating the predicate. Mirror the ordering already used in src/harness/delegation/caller-question.ts, where beginClarification reports to the walker before the transition that queues its event. Because src/harness/delegation/events.ts renders the event prompt eagerly when the entry is appended, the reordered progress event will carry attempts with the serving outcome and servedBy. Add a regression assertion in src/harness/delegation/run.test.ts that the queued progress event after the first progress report on a role run contains servedBy and the served attempt outcome, and keep the existing explicit-run progress tests passing unchanged.

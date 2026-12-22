<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Avoid walking every retained run on each harness capture.

Existing Issue: Each capture and delegation recheck calls `isRunOutstanding`, which allocates a copy of all retained run records, scans it for caller work, and may scan the registry again for the child role. Severity: 4/10

Existing Risk: 4/10 - A long-lived delegation session makes unrelated harness captures progressively more expensive as settled records accumulate.

Proposal Risk: 2/10 - A stale incarnation index could give a wrong suppression result if an attach or cleanup path skips its update.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "scope outstanding work lookups to the current incarnation". In `src/harness/delegation/run-registry.ts` and `src/harness/delegation/run-outstanding.ts`, keep the lookup within the registry's caller and child ownership data, and avoid copying or visiting unrelated records on capture. Keep retained run results and the shared caller write lookup intact. Verify launch, role-attempt replacement, child retirement, caller discard, and disposal in `src/harness/delegation/run-outstanding.test.ts`, including a caller that remains outstanding only because a settled run has an undelivered event.

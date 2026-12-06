<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Cover the new lifecycle's failure paths, which currently have no test at all.

Existing Issue: The cancellation suite exercises only happy paths; requestWorkspace throwing, workspace.ready rejecting, spawnChild rejecting, stopChild rejecting, cancelDescendants, and cancelling an unknown run are all unexercised even though each is a branch in the new RunLifecycle. Severity: 3/10

Existing Risk: 4/10 - Error-path regressions in the cancellation lifecycle would ship unseen, and the swallowed release and stop failures are exactly where a leaked workspace or child would hide.

Proposal Risk: 1/10 - The tests pin current behavior only; every branch is small and the assertions are direct.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "test the cancellation lifecycle's failure paths". In src/harness/delegation/run.test.ts add cases using the existing fakeWorkspace and lifecycleFixture: a requestWorkspace that throws settles failed and returns the status; a workspace whose ready rejects settles failed and clears workspaceRequest; a spawnChild that rejects settles failed and stops a handle it registered; a stopChild whose promise rejects does not escape cancelRun; cancelDescendants on a parent returns only the descendants' statuses and leaves the parent live; and cancelRun on an unknown ID returns undefined. Keep every existing case in the suite passing and do not change src/harness/delegation/run-lifecycle.ts behavior in this entry.

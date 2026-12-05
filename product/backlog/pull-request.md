<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Describe the complex build's separate create counts in the pull request's partial-failure reading check.

Existing Issue: The pull request's deferred-write example says that a confirmed create is retained after a failure but never names the two per-work-unit counts that the complex build now shows in its final report. Severity: 3/10

Existing Risk: 3/10 - A reviewer can pass the reading check even if the final report loses the builder's count, credits its create to the orchestrator, or drops the failure reason.

Proposal Risk: 1/10 - Citing the final report makes this behavior checkable, with later report edits still able to move its citation.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "describe separate feature-map create counts in the PR reading check". Extend the existing deferred-write Do and Expect lines in the PR body to include a successful builder create, a successful deferred create, and a later failed deferred write for the same work unit. Expect `Builder memory records created: 1` and `Deferred feature-map records created: 1` with the failure reason. Cite Steps 4, 5, and 10 in ai/tasks/feature/build-a-complex-feature.md and verify the revised anchors against the published head. Keep the standalone report example and unrelated description text intact.

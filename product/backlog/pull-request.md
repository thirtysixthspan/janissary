<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Include Git evidence validation in the trusted feature-map rules supplied to review, test, and repair delegates.

Existing Issue: The complex workflow gives delegates trusted export and ownership instructions and asks them to verify notes, but its handoff omits the Git argument rules for validating and reading note-supplied commits, paths, and symbols. Severity: 7/10

Existing Risk: 6/10 - An eligible note with malformed evidence can cause a delegate to inspect the wrong commit or path, and a tester whose base branch predates the rules has no trusted feature-map validation procedure to fall back on.

Proposal Risk: 2/10 - Passing the existing validation rules confines Git reads to verified commits and exact paths, with unusual valid names still depending on correct literal argument handling.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "supply trusted Git evidence rules to feature-map readers". In Step 0 of ai/tasks/feature/build-a-complex-feature.md, capture Validate Git evidence arguments from ai/tasks/feature/create-a-feature-map.md at the same trusted launch source used for ownership, and include it in the one read-only lookup handoff. Instruct review, behavioral test, and repair delegates to validate repository operands before Git reads and skip each invalid fact within their existing effective scope. Report incomplete trusted policy and continue without a map lookup. Update product/specs/pull-request-review.md to document the validation requirement. Walk both scoped review variants, aggregate review, test, and repair with a base that lacks the rules and a head that changes them. Check that an invalid evidence value is skipped and that an eligible record with a valid literal path is still checked in the correct tree.


* Describe the complex build's separate create counts in the pull request's partial-failure reading check.

Existing Issue: The pull request's deferred-write example says that a confirmed create is retained after a failure but never names the two per-work-unit counts that the complex build now shows in its final report. Severity: 3/10

Existing Risk: 3/10 - A reviewer can pass the reading check even if the final report loses the builder's count, credits its create to the orchestrator, or drops the failure reason.

Proposal Risk: 1/10 - Citing the final report makes this behavior checkable, with later report edits still able to move its citation.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "describe separate feature-map create counts in the PR reading check". Extend the existing deferred-write Do and Expect lines in the PR body to include a successful builder create, a successful deferred create, and a later failed deferred write for the same work unit. Expect `Builder memory records created: 1` and `Deferred feature-map records created: 1` with the failure reason. Cite Steps 4, 5, and 10 in ai/tasks/feature/build-a-complex-feature.md and verify the revised anchors against the published head. Keep the standalone report example and unrelated description text intact.

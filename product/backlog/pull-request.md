<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Describe and verify the source of the delegated feature-map lookup rules in the pull request.

Existing Issue: The description's delegate example covers the diff and checkout scopes but omits the trusted launch-source handoff, validation of note-supplied Git evidence, and continuation when policy is incomplete. Severity: 4/10

Existing Risk: 4/10 - The reading check can pass after a change regresses to using branch-controlled lookup rules or skips valid evidence after rejecting an invalid note.

Proposal Risk: 1/10 - A scenario with conflicting branches and an incomplete handoff makes the source, scope, and failure behavior visible to reviewers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "cover trusted map lookup rules in the PR description". Extend the complex delegate description and reading check to trace the captured launch-source policy from Step 0 through the handoff before checkout in ai/tasks/feature/build-a-complex-feature.md, the literal evidence rules in ai/tasks/feature/create-a-feature-map.md, and the scoped behavior in product/specs/pull-request-review.md. Walk a base that predates the rules and a PR head with conflicting policy, one invalid note followed by a valid in-scope record, and an incomplete handoff that skips the lookup with a concrete reason and continues. Cite the current paths and steps in the resulting Do and Expect lines, preserve the existing review and test safeguards, and verify the published body.

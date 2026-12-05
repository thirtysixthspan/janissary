<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Align the plan's deferred-write retry check with the standalone and complex publication workflows.

Existing Issue: The verification plan and PR reading example ask the reader to trace a rebased retry through standalone Step 7, whose PR-opening task delegates to a helper that retries the transport without rebasing. Severity: 4/10

Existing Risk: 4/10 - A builder following the reading check can improvise a rebase for a rejected initial push and mistake an unrelated remote branch for the published evidence for its deferred facts.

Proposal Risk: 1/10 - Tying the scenarios to the push behavior their workflows own leaves confirmation of the published implementation SHA and the no-write failure path directly checkable.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "align standalone and complex deferred-write retry checks". In ai/tasks/feature/build-a-feature.md, tie the standalone checkpoint to the successful implementation push in ai/tasks/workspace/open-feature-pull-request.md and describe the retries actually performed by scripts/pr-push-branch.sh. Keep the rebased retry in complex Step 5 of ai/tasks/feature/build-a-complex-feature.md, which owns that retry on an existing PR branch. Update the deferred retry reading check in product/plans/complete/validate-feature-map-git-evidence-arguments.md and the corresponding example in the PR description to distinguish the two routes. Walk a successful standalone transport retry, an exhausted standalone push, and a successful complex retry with a new implementation SHA. Confirm the evidence check uses the published implementation, keeps it distinct from any screenshot commit, and performs no deferred write on an unpublished commit.


* Update the pull request description's citations for the workflow steps moved by the trusted lookup repair.

Existing Issue: Several references in What, Behavior examples, and How to verify still cite the old complex-workflow line numbers, including the pre-PR seeding and PR identity examples whose cited ranges end before the named action. Severity: 3/10

Existing Risk: 3/10 - A reviewer following the reading checks can miss where the seeder is invoked, where the original key is saved, or where the confirmed PR identity is written.

Proposal Risk: 1/10 - Checking each citation at the published head gives reviewers a direct path to the relevant instruction, with later edits still able to move line-based citations.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "refresh complex feature-map workflow citations in the PR description". In the live PR body, correct the complex-workflow citations in What, Behavior examples, and the seeding, build routes, and failed-seeder reading checks against ai/tasks/feature/build-a-complex-feature.md at the published head. Include the actual Step 0 seeder call, Step 2 identity reconciliation, and the focused and range review hooks where each is claimed. Follow each revised reference from the published body after the edit. Preserve accurate seeder, builder, spec, and separate create-count citations and leave the PR title intact.


* Describe and verify the source of the delegated feature-map lookup rules in the pull request.

Existing Issue: The description's delegate example covers the diff and checkout scopes but omits the trusted launch-source handoff, validation of note-supplied Git evidence, and continuation when policy is incomplete. Severity: 4/10

Existing Risk: 4/10 - The reading check can pass after a change regresses to using branch-controlled lookup rules or skips valid evidence after rejecting an invalid note.

Proposal Risk: 1/10 - A scenario with conflicting branches and an incomplete handoff makes the source, scope, and failure behavior visible to reviewers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "cover trusted map lookup rules in the PR description". Extend the complex delegate description and reading check to trace the captured launch-source policy from Step 0 through the handoff before checkout in ai/tasks/feature/build-a-complex-feature.md, the literal evidence rules in ai/tasks/feature/create-a-feature-map.md, and the scoped behavior in product/specs/pull-request-review.md. Walk a base that predates the rules and a PR head with conflicting policy, one invalid note followed by a valid in-scope record, and an incomplete handoff that skips the lookup with a concrete reason and continues. Cite the current paths and steps in the resulting Do and Expect lines, preserve the existing review and test safeguards, and verify the published body.

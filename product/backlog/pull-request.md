<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the pull request description to cover the repaired ownership and standalone evidence rules.

Existing Issue: The verification examples cover a foreign plan and unpublished builder edits but omit ambiguous ownership fields and the standalone seeder's treatment of a readable plan with local changes. Severity: 3/10

Existing Risk: 3/10 - The description can pass its own reading checks while skipping the boundary cases that now govern map reconciliation and standalone seeding.

Proposal Risk: 1/10 - Reading checks still rely on their references being refreshed when the playbooks move.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "add the repaired feature-map cases to the pull request description". Update the existing description's feature-map summary and its Do and Expect examples. Anchor the ownership example to Reconcile the map in `ai/tasks/feature/create-a-feature-map.md` and Step 2a in `ai/tasks/feature/build-a-feature.md`, checking that a record with repeated or misplaced ownership fields is excluded and preserved. Anchor the standalone example to Verify the facts and Reconcile the map in `ai/tasks/feature/create-a-feature-map.md` and Creating a feature map in `product/specs/task-picker.md`. Use a readable dirty plan with an independently verifiable committed contract, a local-only candidate, and existing matches. Confirm that only the committed contract can be written with a SHA and local-only evidence leaves the matches intact. Verify every new description anchor against the published playbooks.

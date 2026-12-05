<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Preserve pull request identity records in projects that use the installed complex-build playbook.

Existing Issue: The complex workflow supports installed task files, but Step 2 requires a repository reference to its own contract even when that file exists only in the Janissary installation. Severity: 4/10

Existing Risk: 4/10 - A project using shipped tasks can lose the verified PR identity fact or receive a repository reference its delegates cannot resolve.

Proposal Risk: 1/10 - A reader may have to verify the GitHub identity again when the project has no relevant local task file to cite.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "preserve pull request identity with installed feature playbooks". In `ai/tasks/feature/build-a-complex-feature.md` Step 2, keep the checkout-relative contract ref when it resolves and allow an empty refs list when the contract is only in the installation. Use the verified PR number, URL, and base branch as the evidence for this metadata-only fact, preserving the canonical header and lowest-eligible-ID rule. Describe how readers verify such a fact in `ai/tasks/feature/build-a-feature.md` Step 2a and `product/specs/agent-guidance.md`. Walk a project with a local task file and one using the shipped copy. Both should produce a usable identity record without storing installation paths.


* Keep relevant references to the source plan verifiable after promotion.

Existing Issue: The seeder can cite the ready source plan, but the complex builder hands off only that original path and Step 2a gives no way to resolve a source-plan reference after the file moves to `complete/`. Severity: 4/10

Existing Risk: 4/10 - A later work unit can find the correct map and still discard useful facts whose source plan was moved without changing its evidence.

Proposal Risk: 2/10 - Facts based on a plan section that subsequently changes still require independent verification before use.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "verify source-plan refs after promotion". In `ai/tasks/feature/build-a-complex-feature.md`, include the verified promoted source-plan path as separate handoff context for builders while keeping the original path as the map key. In `ai/tasks/feature/build-a-feature.md` Step 2a, document how to verify a relevant ref to the original plan using the published evidence and the recorded move, including a legacy record without a SHA. Describe the behavior in `product/specs/agent-guidance.md`. Walk a seeded fact with a source-plan section ref through both build routes and an unrelated record with a similar filename. Keep the focused and range reviewers' no-plan-ref behavior intact.


* Update the pull request description to cover the repaired ownership and standalone evidence rules.

Existing Issue: The verification examples cover a foreign plan and unpublished builder edits but omit ambiguous ownership fields and the standalone seeder's treatment of a readable plan with local changes. Severity: 3/10

Existing Risk: 3/10 - The description can pass its own reading checks while skipping the boundary cases that now govern map reconciliation and standalone seeding.

Proposal Risk: 1/10 - Reading checks still rely on their references being refreshed when the playbooks move.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "add the repaired feature-map cases to the pull request description". Update the existing description's feature-map summary and its Do and Expect examples. Anchor the ownership example to Reconcile the map in `ai/tasks/feature/create-a-feature-map.md` and Step 2a in `ai/tasks/feature/build-a-feature.md`, checking that a record with repeated or misplaced ownership fields is excluded and preserved. Anchor the standalone example to Verify the facts and Reconcile the map in `ai/tasks/feature/create-a-feature-map.md` and Creating a feature map in `product/specs/task-picker.md`. Use a readable dirty plan with an independently verifiable committed contract, a local-only candidate, and existing matches. Confirm that only the committed contract can be written with a SHA and local-only evidence leaves the matches intact. Verify every new description anchor against the published playbooks.

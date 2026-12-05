<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Select the lowest eligible record ID before deciding whether a duplicate fact needs a correction.

Existing Issue: The builder checks for an unchanged match before specifying which record to reconcile, leaving the outcome unspecified when the lowest matching ID is stale and a higher duplicate is current. Severity: 4/10

Existing Risk: 4/10 - A builder can reuse a current duplicate and repeatedly leave the record that the plan designates for correction stale.

Proposal Risk: 1/10 - Higher duplicates remain unchanged and still require verification if encountered on a later read.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "choose the lowest duplicate before feature-map reconciliation". In `ai/tasks/feature/build-a-feature.md` under Maintain verified facts, choose the lowest eligible ID for the exact stable title before comparing content, refs, and evidence, then reuse or update that record alone. Apply the same order to the PR identity write in `ai/tasks/feature/build-a-complex-feature.md` Step 2 and keep the deferred writes on the shared builder rule. Walk the reading check with a stale lower ID and a current higher ID, then reverse which one is stale. Confirm the lower ID is corrected only when its own evidence needs correction, the higher copy is unchanged, and neither path increments the create count.


* Define how standalone seeding handles facts supported only by the working tree.

Existing Issue: Standalone seeding accepts a readable plan in a dirty checkout, and its evidence rules leave out the case where a verified fact depends on a working-tree change with no supporting Git commit. Severity: 4/10

Existing Risk: 4/10 - A transient plan or contract location can be recorded without reproducible Git provenance, or the current commit can be cited even though it lacks the evidence.

Proposal Risk: 1/10 - The map can omit facts that only become available when the user commits the supporting changes and runs the seeder again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "handle working-tree evidence in standalone feature-map seeding". Clarify Verify the facts and Reconcile the map in `ai/tasks/feature/create-a-feature-map.md` so the seeder checks repository evidence at the commit it plans to cite and skips any fact or retirement decision supported only by local changes. Preserve standalone seeding with a readable plan and no PR, including the ability to keep independently verified harness facts. Update Creating a feature map in `product/specs/task-picker.md` and walk the standalone reading check against a readable locally edited plan and a committed contract reference. Confirm each committed fact carries its supporting SHA and the local-only evidence leaves existing records intact.

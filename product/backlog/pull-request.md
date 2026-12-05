<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Establish trust in the project revision before passing its feature-map rules to pull request delegates.

Existing Issue: The complex workflow captures sibling playbook instructions from the project launch commit before workspace preparation, but it does not define how to distinguish a trusted project revision from an unreviewed checkout. Severity: 6/10

Existing Risk: 6/10 - A build launched from a clean unreviewed branch can pass branch-controlled lookup rules to its reviewers, testers, and repair workers under the trusted handoff.

Proposal Risk: 2/10 - Delegates may skip the optional map lookup when no trusted project revision or complete installed policy is available.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "verify project feature-map policy provenance before delegation". In Step 0 of `ai/tasks/feature/build-a-complex-feature.md`, require independently established provenance for the project revision before reading the builder and seeder policy, such as the known trusted primary-branch revision or a revision explicitly approved as a source of instructions. Treat an arbitrary clean launch checkout as insufficient evidence of trust. Keep the trusted installed-source route and the existing incomplete-policy path for an unverified project source. Update the trust rule in `product/specs/pull-request-review.md`. Verify by reading a launch from a trusted project revision, an installed playbook launch, and a clean unreviewed launch that carries different sibling lookup rules. Check that only the first two can supply trusted rules, that delegates still wait for their scope checks, and that a skipped lookup reports why and preserves the delegate's normal work.


* Make the pull request’s missing-policy expectation match the reason the workflow specifies.

Existing Issue: The build-routes reading check expects the literal `Feature map: Git evidence validation rules missing from the trusted handoff`, but the lookup handoff specifies a report prefix and a concrete reason with no fixed wording for that case. Severity: 2/10

Existing Risk: 3/10 - A reader following the example can reject a correct lookup skip that explains the same missing rule in different words.

Proposal Risk: 1/10 - Reviewers still need to check that the reported reason identifies the missing rules.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "match the missing-policy report expectation to the workflow". In the live PR body's build-routes Expect line, require the `Feature map:` report to identify missing trusted Git evidence validation rules and label the current wording as an example if it is retained. Keep the explicit check that the delegate skips the export and continues. Verify the revised expectation against the feature-map handoff in `ai/tasks/feature/build-a-complex-feature.md` and the delegated lookup behavior in `product/specs/pull-request-review.md`, then reread the published body and confirm the rest is preserved.


* Anchor the deferred-write reading check to the publication and count assertions in the playbooks.

Existing Issue: The deferred-write Do and Expect lines cite broad step names and a verification section without a source line or specific test assertion for the retry outcomes and separate create-count report. Severity: 2/10

Existing Risk: 3/10 - A reviewer can follow the named headings yet miss the instruction that counts only confirmed creates or the exact report fields that distinguish the two counts.

Proposal Risk: 1/10 - Later edits to the cited workflows can move the cited lines.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "anchor deferred-write retries and create counts in the PR reading check". Add direct source line or named reading assertion references to both lines of the existing deferred-write example in the live PR description. Trace the successful and exhausted standalone pushes in `ai/tasks/feature/build-a-feature.md`, `ai/tasks/workspace/open-feature-pull-request.md`, and `scripts/pr-push-branch.sh`. Anchor the complex rebase checkpoint, builder count handoff, deferred create rule, and final report fields to their respective instructions in `ai/tasks/feature/build-a-complex-feature.md` or the specific assertions in `product/plans/complete/report-confirmed-deferred-feature-map-creates.md`. Preserve the named steps and example results. Verify that each reference supports the action or expected result at the published head.

<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Anchor the deferred-write reading check to the publication and count assertions in the playbooks.

Existing Issue: The deferred-write Do and Expect lines cite broad step names and a verification section without a source line or specific test assertion for the retry outcomes and separate create-count report. Severity: 2/10

Existing Risk: 3/10 - A reviewer can follow the named headings yet miss the instruction that counts only confirmed creates or the exact report fields that distinguish the two counts.

Proposal Risk: 1/10 - Later edits to the cited workflows can move the cited lines.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "anchor deferred-write retries and create counts in the PR reading check". Add direct source line or named reading assertion references to both lines of the existing deferred-write example in the live PR description. Trace the successful and exhausted standalone pushes in `ai/tasks/feature/build-a-feature.md`, `ai/tasks/workspace/open-feature-pull-request.md`, and `scripts/pr-push-branch.sh`. Anchor the complex rebase checkpoint, builder count handoff, deferred create rule, and final report fields to their respective instructions in `ai/tasks/feature/build-a-complex-feature.md` or the specific assertions in `product/plans/complete/report-confirmed-deferred-feature-map-creates.md`. Preserve the named steps and example results. Verify that each reference supports the action or expected result at the published head.

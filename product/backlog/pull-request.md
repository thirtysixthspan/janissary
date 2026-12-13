<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Anchor the pull request’s behavior examples, screenshot claim, and verification outcomes to their implementation.

Existing Issue: The example transcripts, screenshot claim, and nine Do and Expect pairs give observable results without the source locations or existing test assertions that establish them. Severity: 4/10

Existing Risk: 4/10 - Reviewers have to infer which instructions and picker behavior support each claim and can miss a discrepancy in publication or recovery semantics.

Proposal Risk: 2/10 - Linked line locations can drift on later pushes, and the named assertions or step names help locate the same evidence.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "anchor the PR examples screenshot and verification steps to source evidence". Add precise references to both Behavior examples, the Screenshots claim, and each Do and Expect item in the description. Use `src/tasks.ts` and `web/src/pickers/useTaskPicker.test.ts` for discovery and insertion behavior, `ai/tasks/research-a-product-question.md` and `product/specs/task-picker.md` for task behavior, and `ai/tasks/workspace/quick-commit.md` for publication outcomes. Identify fixture actions and their evidence separately from runtime claims. Verify every reference against the repaired PR head and keep the screenshot’s link to `product/screenshots/2534/research-task-picker.png`.

# Add the harness-child limits and the delegated-review rule to the pull request description

**Complexity: 1/10** — 6 requirements, no production files edited, no test scenarios (p=2.95)

## Goal

"The pull request description never mentions the twelve-minute limit on harness-child reviewers or the new rule that a delegated review reads its task from `master`." Repairs on this branch added both, and a later repair added a check that stops the review when a harness-child reviewer may have pushed. Someone who approves the change from its description learns none of this, and has nothing to explain a dimension that shows as `not reviewed`. After this change the description of pull request 2702 covers all three.

## Requirements

1. The description says that a harness-child reviewer has twelve minutes for each attempt, and what happens to its dimension and its partial findings when every attempt fails ("a reviewer still working after twelve minutes is stopped and its partial findings dropped").
2. The description says that a playbook using the delegation guideline as a fallback must set a shorter deadline when it can itself run as a delegated child ("requires a shorter deadline from any fallback playbook that can itself run as a delegated child").
3. The description says that whoever delegates a review must tell the child to read the review task from `master` ("callers of a delegated review have a new duty").
4. The description says that a review whose reviewers ran as harness children stops when the pull request's remote branch moved or a reviewer reports a push (the caller's instruction: "Cover it in the same paragraph in a sentence").
5. Every other character of the description, and the title, stays as it is ("change only the text that entry names and keep the rest of the description as it is").
6. The resolved entry leaves `product/backlog/pull-request.md`, which returns to the exact skeleton on `master` because no entry remains.

## Design decisions

- **The description changes, not the tasks.** The completed plans `end-hung-reviewers-before-the-review.md`, `run-pull-request-review-from-master.md`, and `catch-a-reviewer-push-before-recording.md` record the three behaviors as intended, and the task files and the spec already state them. See [Assumptions](#assumptions) 1 to 6.
- **Sentences are added to one paragraph, and none is rewritten.** The second paragraph of the "What" section already covers relaunches, harness children, and the guideline's fallback rule. Its sentences are true as far as they go.
- **The harness-child behavior follows the sentence that introduces harness children.** The guideline's two further rules follow the sentence that credits it with one.
- **The arithmetic behind the limit stays out.** Step 3 of the review task explains why the number is twelve. The description needs the limit and its effect.
- **The description is edited after the push.** The branch then already holds the plan and the backlog change when the live description changes.

## Preserved behavior

None found

## Assumptions

1. The limit applies to every attempt: `ai/tasks/feature/review-pull-request.md:169` "Set `timeoutMs: 720000`, twelve minutes, on every launch and relaunch".
2. A timeout is a failed run, and a third failure drops the partial findings: `ai/tasks/feature/review-pull-request.md:181` "a child whose run failed or timed out" and "Keep none of its partial findings".
3. The remote check covers only the harness-child route and stops the review: `ai/tasks/feature/review-pull-request.md:189` "**Harness children need a second check.**" and "no envelope may say `Pushed: yes`".
4. The shorter deadline is required, not optional, for a playbook that can be delegated: `ai/guidelines/harness-delegation.md:15` "It must set one when it can itself run as a delegated child."
5. The caller's `context` carries the switch to `master`: `ai/guidelines/harness-delegation.md:55` "**A review child reads its task from `master`.**" and "so the `context` carries the switch as well".
6. The spec already describes all three behaviors: `product/specs/pull-request-review.md:9` "published branch hasn't moved and that no reviewer reported a push", `product/specs/pull-request-review.md:11` "so the workflow tells it to follow the primary branch's copy of the task", and `product/specs/pull-request-review.md:17` "has twelve minutes for each attempt".

## Existing functionality

1. The accurate wording to match: `product/specs/pull-request-review.md:17` "A reviewer launched as a harness child has twelve minutes for each attempt, and one that runs out of time has failed."
2. The empty backlog's exact content: `ai/shared/pull-request-backlog-template.md:3` "# pull-request".

## Implementation steps

1. **Backlog.** Remove the resolved entry from `product/backlog/pull-request.md` and restore the file to the exact content of `ai/shared/pull-request-backlog-template.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Description.** After the push, read the live description of pull request 2702, make the two insertions below in the second paragraph of its "What" section, and apply the result with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.
   - After "does the work itself when neither is available.": "A harness child gets twelve minutes for each attempt, and one that runs out of time has failed. When all three attempts fail, the dimension is reported as not reviewed and its partial findings are dropped. After harness children have run, the review also stops without recording anything if the pull request's remote branch has moved or a reviewer says it pushed."
   - After "without adopting all of it.": "Such a playbook must set a deadline shorter than the usual hour when it can itself run as a delegated child. The guideline also gives anyone who delegates a review a new duty: the child's `context` must tell it to read the review task from `master`, or from the installation when `master` has no copy, and not from the pull request's branch."

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. The description is verified by reading it against the task files.

## Out of scope

- Any edit to the task files, the guidelines, or the spec, which already state these behaviors.
- The rest of the description, including its behavior examples and its verification steps.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Compare the description before and after the edit. Only the two insertions may differ. Any other difference means the edit changed text it shouldn't have.
3. Read the new sentences beside Step 3 of `ai/tasks/feature/review-pull-request.md` and "Use this guideline as a fallback" and "The no-install setup" in `ai/guidelines/harness-delegation.md`. A sentence that says more than those files do is wrong.
4. Compare `product/backlog/pull-request.md` with `git show origin/master:product/backlog/pull-request.md`. They must be identical.

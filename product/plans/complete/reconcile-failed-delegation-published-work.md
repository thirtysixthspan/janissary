# Make a relaunched delegation step account for work its failed predecessor already published

**Complexity: 1/10** — no production code lines or files, 12 requirements, 0 test scenarios (p=3.39)

## Goal

`ai/guidelines/harness-delegation.md` "Recover from a failed delegation" tells the caller to read the branch's remote head after a failed child and relaunch the same step from it, but never to bring its own checkout up to that head first, and never says which launch head the step's later checks measure from. Three cases go wrong. A build child that pushed its commit and then timed out is relaunched against a subplan that has already left the ready plans. The complex orchestrator's Step 5 scope check and Step 6 commit-scope review measure from the relaunch's head, so the earlier commit escapes both. A conflict child that rewrote the branch and then failed leaves the caller's checkout at the old head, so after the relaunch the resynchronization rule's launch-head check can't pass. The one-hour deadline makes a timeout after a push plausible on a long build or rebase. This fix has the caller reconcile published partial work before any relaunch, keeps the step's first launch head as the base for every check on the step's result, lets the complex orchestrator accept a build commit that a failed child already pushed when it passes Step 5's checks, and reviews multi-commit step results as a range.

## Requirements

1. The guideline's recovery rule says that when the branch's remote head moved during the failed run, the caller first resynchronizes its checkout under "Resynchronize your checkout", treating the failed run's launch head as the head it launched that child from. From the backlog entry: "say that when the branch's remote head moved during the failed run, the caller first resynchronizes its checkout under 'Resynchronize your checkout', treating the failed run's launch head as the head it launched that child from".
2. The recovery rule names the remote head the caller read as the head the resynchronization confirms in place of the reported `Head SHA` a failed run doesn't hand in. From the backlog entry's Existing Issue: "relaunches a step from whatever head a failed child left, without first resynchronizing the caller's checkout".
3. The recovery rule says the step's first launch head stays the base for every check the playbook makes on the step's result, across all relaunches. From the backlog entry: "the step's first launch head stays the base for every check the playbook makes on the step's result, across all relaunches".
4. The recovery rule lets a playbook step accept a failed run's published work in place of a relaunch when the step's own text says so, and relaunches otherwise. From the backlog entry: "the orchestrator accepts that commit instead of relaunching the build".
5. `build-a-complex-feature.md` Step 5 item 1 requires the head to be a new commit after the head the step's first launch started from. From the backlog entry: "make items 1 and 3 compare against the head the step's first launch started from".
6. Step 5 item 3 lists changed files from the head the step's first launch started from. From the same sentence.
7. Step 5 says that when a failed build child already pushed a commit that passes Step 5's three checks, the orchestrator accepts that commit instead of relaunching the build. From the backlog entry: "add that when a failed build child already pushed a commit that passes Step 5's three checks, the orchestrator accepts that commit instead of relaunching the build".
8. Step 5 says a failed build child's pushed commit that fails those checks is reported as a blocker. From the backlog entry: "and reports a blocker when it fails them".
9. Step 6 item 1 reviews the step's published work with `scope: range <first launch head>..<head>` instead of `scope: commit` when it spans more than one commit. From the backlog entry: "In Step 6 item 1, when the step's published work spans more than one commit, review it with `scope: range <first launch head>..<current head>` instead of `scope: commit`".
10. Step 6 item 1 confirms that range review's `Scope:` line the way item 4 does. From the backlog entry: "and confirm the review's `Scope:` line the way item 4 does".
11. Step 10 item 2 says a failed conflict child's rewrite is reconciled through the same resynchronization before any relaunch. From the backlog entry: "In Step 10 item 2, note that a failed conflict child's rewrite is reconciled through the same resynchronization before any relaunch".
12. The pull-request-review spec states that a step whose delegate failed after publishing work is reconciled before any retry, that a build commit already published is accepted when it passes the same checks and blocks otherwise, that a step's checks and review cover everything the step published since its first attempt, and that a failed conflict resolution's rewrite is reconciled the same way.

## Design decisions

- Put the general rule in the guideline and the build-specific acceptance in the playbook. The guideline owns relaunching (Assumption 1), and only the complex orchestrator's Step 5 defines what makes a build result acceptable (Assumption 4).
- Reuse "Resynchronize your checkout" unchanged and only name its two inputs for a failed run: the failed run's launch head for item 3, and the remote head the caller just read for item 4 (Assumptions 2 and 3). The rule already fast-forwards an ordinary push, resets over a sanctioned rewrite, and blocks on anything else, so a failed run of a task that sanctions no rewrite still blocks instead of being reset over.
- Detect "the failed run published something" by comparing the remote head with that run's launch head. A child that pushed nothing leaves them equal, and the step relaunches from the same head with no resynchronization, as today.
- Distinguish the step's first launch head from each run's own launch head. The first stays the base for the step's checks; each run's own serves only the resynchronization after that run, because that is the head the caller's checkout sat at when the run started.
- In Step 5, accept a failed build child's pushed commit when it passes items 1 and 3, and rest item 2 on Step 4 override 2, which lets a build child commit and push only a green subplan, because a failed run hands in no report (Assumption 5). Relaunching instead would hand the builder a subplan that has already left the ready plans (Assumption 6).
- A failed run also hands in no feature-map export outcome or record count, so Step 4's existing missing-outcome rule applies to its candidates, and the builder count is reported as unknown rather than zero.
- In Step 6 item 1, decide "spans more than one commit" with `git rev-list --count <first launch head>..<implementation commit SHA>`, and use the implementation commit SHA Step 5 handed over as the range head rather than a head read later, matching item 4's rule never to compare with a head read after the review (Assumption 7).
- Leave the child tasks, `build-a-feature.md`, and the resynchronization rule's own steps unchanged, as the backlog entry directs.

## Preserved behavior

1. A failed child that pushed nothing is still relaunched from the same head, at most three times per step, and a third failed relaunch still blocks the step with each run ID, status, and reason. The regression to avoid is a relaunch skipped or a resynchronization run when nothing moved. These are `ai/` playbooks with no automated tests; confirm by reading the recovery section.
2. A `launch` the tool refuses outright is still not relaunched and blocks at once. The regression to avoid is the new reconciliation applying to a refusal that started no run. No automated test covers this; confirm the refusal paragraph is unchanged.
3. A single-commit implementation is still reviewed with `scope: commit`, and its `Scope:` check still reads `commit <short-sha>`. The regression to avoid is every focused review switching to a range. No automated test covers this; confirm by reading Step 6 item 1.

## Assumptions

1. The guideline relaunches from the remote head without resynchronizing. `ai/guidelines/harness-delegation.md:95`: "So read the branch's remote head first, then relaunch the same step as a fresh run from that head, with that SHA in its `context`."
2. The resynchronization rule's rewrite check compares with the launch head. `ai/guidelines/harness-delegation.md:88`: "confirm `git status --porcelain` prints nothing and `git rev-parse HEAD` equals the head SHA you launched that child from".
3. Its last step confirms the child's reported head. `ai/guidelines/harness-delegation.md:89`: "Run `git reset --hard origin/<branch>`, then confirm `git rev-parse HEAD` equals the child's reported `Head SHA`."
4. Step 5 measures from the head the child was launched from. `ai/tasks/feature/build-a-complex-feature.md:112`: "it is a new commit after the head the child was launched from" and `:114`: "`git diff --name-only <launch head SHA>..<Head SHA>`".
5. A build child pushes only a green subplan. `ai/tasks/feature/build-a-complex-feature.md:96`: "Never commit or push a red subplan: if its checks stay red, push nothing".
6. The build child's one commit carries the plan promotion. `ai/tasks/feature/build-a-complex-feature.md:96`: "Make the subplan's one implementation commit, with its plan promotion, on the PR branch, and push it."
7. Step 6 item 4 confirms a range review's `Scope:` line against recorded SHAs. `ai/tasks/feature/build-a-complex-feature.md:133`: "confirm its `Scope:` line reads `range <base>..<head>`, with that `<base>` a prefix of the recorded head SHA and that `<head>` a prefix of the recorded range head SHA".
8. Step 10 item 2 resynchronizes only after a successful conflict child. `ai/tasks/feature/build-a-complex-feature.md:181`: "When its terminal event arrives, judge it under the guideline, require its reported `Head SHA` to be the PR branch's remote head, and resynchronize your checkout".
9. The review task accepts a range scope. `ai/tasks/feature/review-pull-request.md:7`: "`scope: range <base>..<head>`".

## Existing functionality

1. "Resynchronize your checkout", `ai/guidelines/harness-delegation.md:82`, is reused as the reconciliation step with its inputs named for a failed run.
2. Step 6 item 4's range-scope confirmation, `ai/tasks/feature/build-a-complex-feature.md:133` "confirm its `Scope:` line reads `range <base>..<head>`", is the check item 1 reuses for a multi-commit step.
3. Step 4's missing-outcome rule, `ai/tasks/feature/build-a-complex-feature.md:104` "For a missing or invalid outcome, report `Feature map: <concrete reason>`", already covers a failed run's absent export outcome.

## Implementation steps

All edits are prose in `ai/` and `product/specs/`; build command for each step: `$janissary/scripts/run.mjs check-diff`.

1. In `ai/guidelines/harness-delegation.md` "Recover from a failed delegation", rewrite the first paragraph: read the branch's remote head; when it differs from the failed run's launch head, resynchronize under "Resynchronize your checkout" with that launch head as the head launched from and the remote head as the reported `Head SHA`; then, unless the playbook's step accepts the published work in place of a relaunch, relaunch from the resynchronized head. Keep the three-relaunch bound and the blocked report. Add a paragraph saying the step's first launch head stays the base for every check the playbook makes on the step's result across all relaunches, while each run's own launch head serves only the resynchronization after it. Leave the refusal paragraph unchanged.
2. In `ai/tasks/feature/build-a-complex-feature.md` Step 5, change item 1 and item 3 to measure from the head the step's first launch started from. Add a paragraph after the three items: when a failed build child already pushed a commit, the orchestrator resynchronizes under the guideline's recovery rule and applies the three checks to the remote head in place of a reported `Head SHA`; item 2 rests on Step 4 override 2; a commit that passes is accepted instead of relaunching the build, and one that fails is reported as a blocker. Name the missing export outcome and the unknown builder count.
3. In Step 6 item 1, add that when `git rev-list --count <first launch head>..<implementation commit SHA>` exceeds 1, the command carries `scope: range <first launch head>..<implementation commit SHA>` instead, and the `Scope:` line is confirmed as item 4 confirms it, with `<base>` a prefix of the first launch head and `<head>` a prefix of the implementation commit SHA.
4. In Step 10 item 2, add that a conflict child that failed after its rebase already rewrote the branch is reconciled through the same resynchronization, under the guideline's recovery rule, before any relaunch.
5. In `product/specs/pull-request-review.md`, add the reconciliation, acceptance, and first-attempt base to "Staged reviews for complex features", and the failed conflict resolution's reconciliation to "Final complex-feature recovery".

## Tests

Documentation-only plan with no code changes: every edited file is under `ai/` or `product/specs/`, which get no automated tests per [Testing practices](../../../ai/guidelines/testing-practices.md#what-to-cover). Verify the documents by reading them as described under Verification.

## Out of scope

- The child tasks (`build-a-feature.md`, `resolve-conflicts.md`, `work-pull-request-issue.md`, `review-pull-request.md`), which the backlog entry leaves unchanged.
- `build-a-feature.md`'s own review and repair delegations, which inherit the guideline change without edits.
- An automatic recovery for a failed child that pushed something unexpected; that still ends in a blocked report, as the entry's Proposal Risk accepts.
- `documentation/` pages, owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then walk three cases through the edited text and confirm each ends either in a reviewed, scope-checked commit or a blocked report, never in an unreviewed commit or a stuck resynchronization:

1. A build child pushes its implementation commit and then times out. The remote head differs from its launch head, so the orchestrator fast-forwards, applies Step 5's checks from the first launch head, accepts the commit, and Step 6 item 1 reviews it with `scope: commit`; or, when the checks fail, reports a blocker.
2. A conflict child force-pushes its rebase and then fails. The orchestrator's fetch shows a rewrite from a sanctioned task; its clean `HEAD` equals that run's launch head, so it resets to the rewritten head, confirms it equals the remote head it read, and relaunches from there, after which the next resynchronization starts from a matching launch head.
3. A failed child pushed nothing. The remote head equals its launch head, so nothing is resynchronized and the step relaunches from the same head, with the same first launch head as its base.

The edit is incomplete if any case can relaunch a build whose subplan already left the ready plans, review only a relaunch's commit when an earlier one also landed, or leave the conflict case unable to pass the launch-head check.

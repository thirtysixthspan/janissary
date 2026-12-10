# Let a delegated conflict resolution rewrite the branch and resynchronize the caller afterwards

**Complexity: 1/10** — no production code lines or files, 11 requirements, 0 test scenarios (p=3.33)

## Goal

`ai/guidelines/harness-delegation.md` tells every harness child it never force-pushes, yet `resolve-conflicts.md`, which the complex-feature orchestrator now launches as a harness child, and the conflict subagent inside a delegated `update-pull-request.md` must rebase the pull request branch onto `master` and push it through `pr-rebase`'s `--force-with-lease`. Both feature playbooks then bring the caller's checkout up to date only with `git pull --ff-only`, which fails once the remote branch has been rewritten. When `master` moves under a long feature, the conflict child either refuses the rebase its task requires and blocks the run, or performs it and leaves the caller unable to fast-forward, so the complex playbook's Step 10 check that the remote head matches local `HEAD` never passes. This fix sanctions the one rewrite the conflict task already owns, has that child report the rewritten head, and gives every caller a single resynchronization rule: fast-forward when possible, and after a sanctioned rewrite, reset a clean checkout that holds nothing unpublished to the rewritten head.

## Requirements

1. The guideline's "Hand the work back" section still forbids a child to push to another branch, amend a pushed commit, or force-push, except through a rewrite its own task sanctions. From the backlog entry: "a child never force-pushes except through a rewrite its own task sanctions".
2. The guideline names today's sanctioned rewrite: `resolve-conflicts.md`'s rebase pushed through `$janissary/scripts/run.mjs pr-rebase` with `--force-with-lease`, which `update-pull-request.md` Step 2 also reaches through its conflict subagent. From the backlog entry: "today `resolve-conflicts.md`'s `$janissary/scripts/run.mjs pr-rebase` with `--force-with-lease`, which `update-pull-request.md` Step 2 also reaches through its conflict subagent".
3. A child that rewrote the branch reports the rewritten head as its envelope's `Head SHA`. From the backlog entry: "it reports the rewritten head as `Head SHA`".
4. The guideline gains a resynchronization rule that, after a child that pushed, first fast-forwards with `git pull --ff-only origin <branch>`. From the backlog entry: "after a child that pushed, fast-forward with `git pull --ff-only origin <branch>`".
5. When the fast-forward fails because the remote branch was rewritten, the rule resets only after confirming `git status --porcelain` is empty and the caller holds no commit missing from the remote, then runs `git fetch origin <branch>` and `git reset --hard origin/<branch>`. From the backlog entry: "confirm `git status --porcelain` is empty and that the caller has no commit missing from the remote, then run `git fetch origin <branch>` and `git reset --hard origin/<branch>`".
6. When either precondition fails, or the child that rewrote the branch has no task that sanctions a rewrite, the caller does not reset and stops as blocked, leaving its checkout as it is. From the backlog entry's Proposal Risk: "a reset after a rewrite could still discard a local commit the caller forgot to push if that precondition check is skipped", and "The rewrite is confined to the task that already sanctions it".
7. `build-a-complex-feature.md`'s "Delegate each work step to a harness child" paragraph points at the resynchronization rule instead of restating `--ff-only` alone. From the backlog entry: "Point the 'Delegate each work step to a harness child' paragraph ... at that rule".
8. Every later "fast-forward your checkout" instruction in `build-a-complex-feature.md` points at the same rule. From the backlog entry: "and every later 'fast-forward your checkout' instruction in `ai/tasks/feature/build-a-complex-feature.md`".
9. `build-a-complex-feature.md` Step 10 item 2, the conflict-resolution launch, resynchronizes the orchestrator's checkout under the rule once the child completes, so item 1's remote-head-matches-local-`HEAD` check can pass on the next recovery sequence. From the backlog entry: "the edit is incomplete if ... a fast-forward instruction has no path for a rewritten branch", and its Existing Risk: "the complex playbook's Step 10 check that the remote head matches local `HEAD` can never pass".
10. `build-a-feature.md`'s Step 8 introduction and Step 9 closing paragraph point at the rule instead of restating `--ff-only` alone. From the backlog entry: "the Step 8 introduction and Step 9 closing paragraph of `ai/tasks/feature/build-a-feature.md`".
11. The pull-request-review spec's final complex-feature recovery section states that conflict resolution rewrites the pull request branch and that the workflow then resynchronizes its own checkout only when that checkout holds nothing unpublished.

## Design decisions

- Qualify the existing no-force-push sentence rather than adding a separate permission, so the default stays forbidden and the exception is visibly narrow (Assumption 1).
- Name the sanctioned rewrite by task and mechanism instead of by a general rule, matching how `resolve-conflicts.md` and `update-pull-request.md` already describe it (Assumptions 2 and 3). A future task that sanctions another rewrite adds itself to that sentence.
- Put the resynchronization rule in its own section, "Resynchronize your checkout", directly after "Judge the result", so playbooks can link it by anchor the way they link "Tell the child how to set up". It runs after a delegation is judged successful and before the caller reads the branch.
- Detect a rewrite precisely: after the failed fast-forward, fetch the branch and check `git merge-base --is-ancestor HEAD origin/<branch>`. A nonzero exit means the remote no longer contains the caller's head; any other fast-forward failure is not a rewrite and is not resolved by a reset.
- Prove "no commit missing from the remote" by comparing `git rev-parse HEAD` with the head SHA the caller launched that child from. "Publish before the launch" already requires the caller to push everything and read that SHA, and the caller makes no commit while it waits, so an equal `HEAD` holds nothing unpublished (Assumption 4). Comparing with `origin/<branch>` would not work, because the failed pull has already moved the tracking ref to the rewritten head.
- After the reset, confirm `HEAD` equals the child's reported `Head SHA`, so the caller continues from exactly the head the child published.
- Accept a rewrite only from a child whose task sanctions one, today `resolve-conflicts.md` and `update-pull-request.md`. A rewrite from any other child stops as blocked rather than being reset over, since relaunching the same step would not undo it.
- In the playbooks, replace each "fast-forward your checkout" wording with "resynchronize your checkout" and a link to the rule, so a reader never meets `--ff-only` as the whole instruction (Assumptions 5 and 6).
- Add the resynchronization to Step 10 item 2 explicitly, because that launch is the one that rewrites the branch and today it is followed by no checkout update at all (Assumption 7).
- Leave `resolve-conflicts.md`, `update-pull-request.md`, and `scripts/pr-rebase.sh` unchanged, as the backlog entry directs; they already sanction and perform the rewrite.

## Preserved behavior

1. A child that pushes ordinary commits still leaves a branch the caller fast-forwards to; the reset path never runs when `git pull --ff-only` succeeds. The regression to avoid is a caller that resets a checkout it could have fast-forwarded. These are `ai/` playbooks with no automated tests; read the new rule's first step to confirm.
2. Every child other than a sanctioned conflict resolution still never force-pushes, amends a pushed commit, or pushes to another branch. The regression to avoid is a review or repair child reading the exception as general permission. No automated test covers this; confirm by reading "Hand the work back".
3. The orchestrator's own publications keep Step 5's rule: a new commit, never amended or force-pushed. The regression to avoid is the orchestrator extending the child exception to itself. No automated test covers this; confirm by reading `build-a-complex-feature.md` Step 5's push-rules paragraph, which this fix does not edit.

## Assumptions

1. The guideline forbids every child to force-push. `ai/guidelines/harness-delegation.md:51`: "It never pushes to another branch, amends a pushed commit, or force-pushes."
2. The conflict task sanctions a lease-guarded rewrite. `ai/tasks/workspace/resolve-conflicts.md:17`: "Force-push — but only through `$janissary/scripts/run.mjs pr-rebase`, which uses `--force-with-lease`." and `ai/tasks/workspace/resolve-conflicts.md:25`: "The only rewrite permitted is `pr-rebase`'s `--force-with-lease`".
3. The update task reaches the same rewrite through its conflict subagent. `ai/tasks/feature/update-pull-request.md:37`: "The only rewrite a run makes is the rebase a delegated `resolve-conflicts.md` pushes through `pr-rebase`'s `--force-with-lease`." The push itself is `scripts/pr-rebase.sh:87`: "git push --force-with-lease".
4. The caller pushes everything before a launch and records the head it launched from. `ai/guidelines/harness-delegation.md:23-24`: "Commit and push every work file the child needs to the branch it will work on" and "Read that branch's full head SHA on the remote with `git ls-remote origin refs/heads/<branch>`."
5. The complex playbook restates `--ff-only` as its whole sync rule. `ai/tasks/feature/build-a-complex-feature.md:9`: "After each child that pushed, fast-forward your own checkout to the branch's remote head with `git pull --ff-only origin <branch>` before reading the branch or launching the next step." Later instructions say "Fast-forward your checkout" at lines 64, 116, 131, 132, 158, and 170.
6. The single-feature playbook does the same. `ai/tasks/feature/build-a-feature.md:154`: "After each child that pushed, fast-forward your checkout to the PR head with `git pull --ff-only origin <branch>`." and `ai/tasks/feature/build-a-feature.md:169`: "Fast-forward your checkout to the PR head, then confirm the PR is still open, its remote head matches local `HEAD`, and the working tree is clean."
7. Step 10 item 2 launches the conflict child with no following checkout update, and item 1 requires a synchronized checkout. `ai/tasks/feature/build-a-complex-feature.md:181`: "launch `ai/tasks/workspace/resolve-conflicts.md` as a harness child on the PR branch" and `ai/tasks/feature/build-a-complex-feature.md:180`: "its remote head matches local `HEAD`, and the working tree is clean".
8. The spec's recovery section describes conflict handling without the rewrite. `product/specs/pull-request-review.md:49`: "Conflicts go through the conflict-resolution workflow on that same open pull request".

## Existing functionality

1. The guideline's "Tell the child how to set up" section is already linked by anchor from both playbooks, `ai/tasks/feature/build-a-complex-feature.md:130` "[no-install setup](../../guidelines/harness-delegation.md#tell-the-child-how-to-set-up)"; the new section is linked the same way.
2. The guideline's "Judge the result" ancestry check, `ai/guidelines/harness-delegation.md:76` "`git merge-base --is-ancestor <SHA> origin/<branch>`", is the same command form the rewrite detection reuses.

## Implementation steps

All edits are prose in `ai/` and `product/specs/`; build command for each step: `$janissary/scripts/run.mjs check-diff`.

1. In `ai/guidelines/harness-delegation.md` "Hand the work back", qualify the no-force-push sentence with the sanctioned-rewrite exception, name `resolve-conflicts.md`'s `pr-rebase` push with `--force-with-lease` and `update-pull-request.md` Step 2's conflict subagent, and say the child reports the rewritten head as `Head SHA` and the caller resynchronizes under the new section. Add "## Resynchronize your checkout" after "Judge the result": after a child that pushed and before reading the branch or launching the next step, run `git pull --ff-only origin <branch>`; when it fails, run `git fetch origin <branch>` and check `git merge-base --is-ancestor HEAD origin/<branch>`; when that shows a rewrite from a child whose task sanctions one, confirm `git status --porcelain` prints nothing and `git rev-parse HEAD` equals the head SHA the child was launched from, then `git reset --hard origin/<branch>` and confirm `HEAD` equals the reported `Head SHA`; otherwise stop with `Status: blocked — checkout cannot be resynchronized with <branch>: <reason>`, changing nothing. Add resynchronizing the caller's checkout to the introduction's list of what the guideline covers.
2. In `ai/tasks/feature/build-a-complex-feature.md`, rewrite the delegation paragraph's last-but-one sentence to resynchronize under the linked rule, and change each later "Fast-forward your checkout" (Step 3's plan-publication confirmation, Step 5's confirmation, Step 6 items 2 and 3, Step 8 item 2, Step 9 item 3) to "Resynchronize your checkout" with the link. In Step 10 item 2, add that when the conflict child completes, the orchestrator judges it, requires its `Head SHA` to be the remote head, and resynchronizes under the rule, whose reset path covers the rebase.
3. In `ai/tasks/feature/build-a-feature.md`, rewrite the Step 8 introduction's `--ff-only` sentence and the Step 9 closing paragraph's "Fast-forward your checkout" to resynchronize under the linked rule.
4. In `product/specs/pull-request-review.md` "Final complex-feature recovery", add that conflict resolution rebases the pull request branch onto its primary branch and rewrites it with a push that refuses to discard others' work, and that the workflow then resets its own checkout to the rewritten branch only when that checkout has no uncommitted change and nothing unpublished, stopping as blocked otherwise.

## Tests

Documentation-only plan with no code changes: every edited file is under `ai/` or `product/specs/`, which get no automated tests per [Testing practices](../../../ai/guidelines/testing-practices.md#what-to-cover). Verify the documents by reading them as described under Verification.

## Out of scope

- `ai/tasks/workspace/resolve-conflicts.md`, `ai/tasks/feature/update-pull-request.md`, and `scripts/pr-rebase.sh`, which already sanction and perform the rewrite.
- The orchestrator's own push rules in `build-a-complex-feature.md` Step 5 and the build child's "Never amend or force-push" in Step 4 override 2; neither delegates a rewrite.
- Reinstalling the orchestrator's dependencies after a branch change, which is a separate backlog entry on this pull request.
- `documentation/` pages, owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `ai/guidelines/harness-delegation.md` "Hand the work back" and "Resynchronize your checkout" beside `ai/tasks/workspace/resolve-conflicts.md`'s Allowed list and Forbidden 5, and confirm a delegated conflict resolution may rebase, push with lease, and report the rewritten head, and that its caller can then reach that head with a clean checkout. Search both feature playbooks for "fast-forward" and `--ff-only` and confirm each remaining mention points at the rule. The edit is incomplete if any child launch context still forbids the lease-guarded push its task requires, if any fast-forward instruction has no path for a rewritten branch, or if the reset can run without both the clean-tree and launch-head checks.

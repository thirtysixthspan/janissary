# <code>merge-change-to-master</code>

<img class="agent-float" src="/agents/aslan-south.png" alt="" />

Ship the changes in a workspaced tab: put them in a pull request and merge it to `master` straight away. Use it when a change is finished and nobody needs to review it. Many other tasks use it as their last step.

```
execute $janissary/ai/tasks/workspace/merge-change-to-master.md
```

## What to give it

Nothing. It ships every change in the working tree and any commits ahead of `master`, so check that nothing unrelated is there first.

## What it does

1. Creates a branch and commits everything to it, with a message and branch name it writes itself.
2. Pushes the branch and opens a pull request that says what changed and why.
3. If the branch conflicts with `master`, rebases it, which means replaying your change on top of the latest `master`. It resolves the conflicts while keeping both sides.
4. Merges the pull request and reports the result.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/hamza-south-west.png" alt="" />

Your change lands on `master` as a single squashed commit, and the remote branch is deleted. Resolving conflicts can force-push the new branch, but only in the safe form that refuses to overwrite someone else's commits.

**It doesn't wait for the pull request's checks.** If there are no conflicts, it runs no tests of its own either. After a rebase it lints, typechecks, and tests only what the branch changed. Run your project's checks before you start.

## When it stops

- There's nothing to ship.
- The branch still conflicts after five attempts. The pull request stays open for you.
- The merge fails. The pull request stays open, and the report shows the error.

## What it needs

A GitHub remote named `origin`, and a login for the `gh` command that can push and merge.

## Related tasks

- [`open-feature-pull-request`](/user-documentation/task-reference/open-feature-pull-request): open a pull request and leave the merge to you.
- [`quick-commit`](/user-documentation/task-reference/quick-commit): commit and push to the current branch with no pull request.
- [`resolve-conflicts`](/user-documentation/task-reference/resolve-conflicts): fix a pull request that this task left with conflicts.

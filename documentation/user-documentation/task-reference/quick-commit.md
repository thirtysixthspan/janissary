# <code>quick-commit</code>

<img class="agent-float" src="/agents/idris-south.png" alt="" />

Commit everything in the working tree and push it to the branch you're on, with no pull request. Use it for small changes that don't need a review.

```
execute $janissary/ai/tasks/workspace/quick-commit.md
```

## What to give it

Nothing. Check two things first: which branch you're on, and that the working tree holds only what you want to ship. If you're on `master`, the change goes straight to `master`.

## What it does

1. Reads your changes and writes a commit message that describes them.
2. Commits everything as one commit, with no AI credit in the message.
3. Pushes the current branch.

It doesn't run your tests or other checks, so do that first if the change needs it.

## What it changes

It adds one commit to your current branch, locally and on GitHub. It opens no pull request.

If the remote branch has moved ahead, the task rebases your commit on top of it, which means replaying it after the newer commits. It resolves any conflicts while keeping both sides, then pushes again. After three failed attempts it stops and leaves the commit on your machine.

[`research-a-product-question`](/user-documentation/task-reference/research-a-product-question) uses a stricter form of this task that ships only the files it approved and stops if anything else has changed.

## Related tasks

- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship through a pull request that merges right away.
- [`open-feature-pull-request`](/user-documentation/task-reference/open-feature-pull-request): open a pull request for someone to review.

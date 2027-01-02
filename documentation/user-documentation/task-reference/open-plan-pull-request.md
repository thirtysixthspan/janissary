# <code>open-plan-pull-request</code>

<img class="agent-float" src="/agents/mahir-south-east.png" alt="" />

Open a pull request that holds only a plan, before any code exists. Feature builds use it to publish the plan first, then add the code to the same pull request. You'll rarely need to run it yourself.

```
execute $janissary/ai/tasks/workspace/open-plan-pull-request.md
```

## What to give it

Nothing. It expects the working tree to hold a plan that has been moved to `product/plans/complete/`, and any subplans (smaller plans split from it) in `product/plans/ready/`. It commits everything in the tree, so nothing else should be there.

## What it does

1. Creates a branch, commits the plan files, and pushes.
2. Opens a pull request against `master` with a short summary: the plan's title and goal, the path to the plan, and a list of any subplans.

It runs on its own and doesn't ask questions. If there's nothing to ship, it stops.

## What it changes

You get a new branch with one commit, and an open pull request. The task never merges it. It runs no checks, because there's no code to check yet.

The description has no behavior examples, screenshots, or testing steps. Once the code is done, [`update-pull-request`](/user-documentation/task-reference/update-pull-request) writes the full description and replaces the title if it no longer fits.

## What it needs

A GitHub remote named `origin`, and a login for the `gh` command.

## Related tasks

- [`build-a-feature`](/user-documentation/task-reference/build-a-feature) and [`build-a-complex-feature`](/user-documentation/task-reference/build-a-complex-feature): build a plan from start to finish.
- [`open-feature-pull-request`](/user-documentation/task-reference/open-feature-pull-request): open a pull request for work that's already built.

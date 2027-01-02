# <code>resolve-conflicts</code>

<img class="agent-float" src="/agents/demir-south-east.png" alt="" />

Clear an open pull request's conflicts with `master`, and make sure its feature survived. Use it when GitHub says a pull request can't merge because of conflicts.

```
execute $janissary/ai/tasks/workspace/resolve-conflicts.md [pull request]
```

## What to give it

A pull request number, `#number`, URL, or branch name. With none, the task uses the pull request for the branch you have checked out, or the only open one. If it can't settle on exactly one, it lists the candidates and stops.

## What it does

1. Checks out the pull request's branch, installs its dependencies, and reads the plan it carries.
2. Rebases the branch, which means replaying its commits on top of the latest `master`. It resolves each conflict while keeping both sides.
3. Compares the result with the plan, item by item, and puts back anything the rebase lost. With no plan, it uses the description and commit messages.
4. Runs the project's typecheck, lint, and tests, and fixes what the rebase broke.
5. Pushes, and reports whether the plan's goal is still met.

It runs on its own and doesn't ask questions. The comparison and the checks run even when there are no conflicts.

## What it changes

<img class="agent-float left" src="/agents/malik-south-west.png" alt="" />

The rebase rewrites the pull request's branch and force-pushes it, in the safe form that refuses to overwrite someone else's commits. If you have that branch checked out somewhere else, update your copy afterward. Any repairs go in one extra commit.

The task can edit code, tests, styles, and specs. If `master` has changed so much that the plan's approach no longer works, it reaches the same goal another way and adds a short note to the plan. It adds nothing the plan didn't ask for.

It never merges or closes the pull request.

## When it stops

- The pull request isn't open.
- Conflicts remain after five attempts.
- It can't get the checks to pass. It reports what failed, and never weakens a test to get past it.

## What it needs

An npm project with `typecheck`, `lint`, `test`, and `check:diff` scripts, and a GitHub login for the `gh` command that can push to the branch.

## Related tasks

- [`fix-build`](/user-documentation/task-reference/fix-build): repair a pull request whose checks fail.
- [`update-pull-request`](/user-documentation/task-reference/update-pull-request): clear conflicts and failing checks, then refresh the description, plan, and specs.

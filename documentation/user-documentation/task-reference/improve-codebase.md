# <code>improve-codebase</code>

<img class="agent-float" src="/agents/cavus-south-east.png" alt="" />

Inspect the whole project, pick the one cleanup that looks most valuable, and carry it out. Use it when you want the code to get a little better and don't have a particular problem in mind.

```
execute $janissary/ai/tasks/hygiene/improve-codebase.md [target]
```

## What to give it

Nothing is required. To choose the work yourself, name a file, a function, a package, or a duplicated block, or describe the job, such as `"reduce complexity in the message handler"`. If the request doesn't match any of the cleanups below, the task says so and stops. It never swaps in a different one.

## What it does

1. Runs [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`, then checks that the working tree is clean.
2. Runs the project's type checker, linter, quality scores, duplicate and unused code reports, and outdated package list. It records a "before" number for the problem it targets.
3. Picks one improvement, unless you named one. A problem that blocks the build outranks a warning.
4. Runs the matching task on that target.
5. Reports the target, the before and after numbers, and the outcome.

It runs on its own and doesn't ask questions.

## Which cleanup it picks

| What it finds | Task it runs |
| --- | --- |
| A file that is too long or scores badly for quality | [`improve-modularity`](/user-documentation/task-reference/improve-modularity) |
| A function that is too complex | [`reduce-complexity`](/user-documentation/task-reference/reduce-complexity) |
| Many files sharing a name prefix | [`improve-namespacing`](/user-documentation/task-reference/improve-namespacing) |
| Unused files, exports, or dependencies | [`remove-deadcode`](/user-documentation/task-reference/remove-deadcode) |
| A duplicated block | [`remove-duplication`](/user-documentation/task-reference/remove-duplication) |
| A file with too little test coverage | [`improve-test-coverage`](/user-documentation/task-reference/improve-test-coverage) |
| A vulnerable dependency with a patch | [`improve-security`](/user-documentation/task-reference/improve-security) |
| One package update that looks safe | [`update-package`](/user-documentation/task-reference/update-package) |
| Several patch updates | [`update-packages-with-patches`](/user-documentation/task-reference/update-packages-with-patches) |

## What it changes

<img class="agent-float left" src="/agents/orhan-south.png" alt="" />

What changes depends on the cleanup it runs, so check that task's page. The stated goal is to ship the improvement to `master` through a pull request, and to merge it. Run it only where an unattended merge is acceptable.

The instructions don't spell out a separate shipping step, and most of the cleanups leave their changes uncommitted. Read the `Outcome` line of the report to see whether the work was merged, reverted, or left open.

## When it stops

<img class="agent-float" src="/agents/bilal-south-east.png" alt="" />

It stops if the working tree has uncommitted changes, if no safe and worthwhile improvement turns up, or if the chosen cleanup's own rules block the target. The report names the rule.

## What it needs

An npm project with `typecheck`, `lint`, `quality`, `duplication`, and `knip` scripts, plus `coverage` when it considers adding tests. The cleanup it picks may need more.

## Related tasks

- [`find-technical-debt`](/user-documentation/task-reference/find-technical-debt): record problems in a backlog instead of fixing one now.
- [`resolve-technical-debt`](/user-documentation/task-reference/resolve-technical-debt): work through the debt already recorded.

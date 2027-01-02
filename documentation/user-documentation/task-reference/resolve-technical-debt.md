# <code>resolve-technical-debt</code>

<img class="agent-float" src="/agents/cavus-south-east.png" alt="" />

Take the first item in your technical debt backlog that's simple enough to do in one run, fix it, and ship it. Run it whenever you want to work the list down by one.

```
execute $janissary/ai/tasks/resolve-technical-debt.md
```

There's nothing to add to the command. To choose what gets fixed, move that entry to the top of `product/backlog/technical-debt.md`.

## What it does

1. Prepares the workspace.
2. Goes through the backlog from the top, rating how complex each item is from 1 to 10.
3. Moves any item rated 8 or higher to `deferred`, with its rating and a reason, and goes on to the next one.
4. Fixes the first item rated 7 or lower, including tests for any changed behavior.
5. Updates the specs and any help or user documentation the fix affects.
6. Removes the item from the backlog and ships everything together.

It runs on its own and doesn't ask questions.

## Items that name another task

<img class="agent-float left" src="/agents/yusuf-south-east.png" alt="" />

Some entries say which task should fix them, in a sentence such as "Resolve by running the `ai/tasks/hygiene/reduce-complexity.md` task against...". The research tasks write this for you. In that case, `resolve-technical-debt` runs the named task on the target in the entry. If the named task can't safely make the change, the item moves to `deferred` with the reason, and the run continues with the next one.

For any other entry, the agent writes its own plan, even when the work sounds like something another task does.

## What it changes

It changes the code, tests, specs, and affected documentation, along with the backlog. If the agent wrote its own plan, that's saved in `product/plans/complete/`.

How the work ships depends on the item:

- **Most items are merged.** The task opens a pull request and merges it into `master` without waiting for you or for the pull request's checks on GitHub. The project's own checks have to pass on your machine first. If the merge fails or has conflicts it can't resolve, the pull request stays open.
- **Some wait for you.** If the item names a task that leaves its pull request open for review, this task leaves it open too. An upgrade with [`update-package-outside-range`](/user-documentation/task-reference/update-package-outside-range) is one example. The report says it's waiting and points out anything you should weigh.

<img class="agent-float" src="/agents/dogan-south.png" alt="" />

If every item is too complex, the task fixes nothing and merges only the updated backlog. If the backlog is empty, it says so and stops.

Start with a clean working tree. The shipping step commits everything it finds there, including changes of your own.

## What it needs

- `product/backlog/technical-debt.md` with at least one item.
- A `check:diff` npm script, which checks only what changed. See [Checking your changes](/user-documentation/command-bar/checking-your-changes).
- A GitHub repository where the agent can open and merge pull requests.

## Related tasks

- [`find-technical-debt`](/user-documentation/task-reference/find-technical-debt), [`find-complex-code`](/user-documentation/task-reference/find-complex-code), [`find-namespaces`](/user-documentation/task-reference/find-namespaces), and [`find-packages-to-update`](/user-documentation/task-reference/find-packages-to-update): add items to the backlog.
- [`work-an-issue`](/user-documentation/task-reference/work-an-issue): do the same for your issues backlog.

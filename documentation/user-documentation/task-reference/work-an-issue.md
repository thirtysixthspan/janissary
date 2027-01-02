# <code>work-an-issue</code>

<img class="agent-float" src="/agents/aslan-south.png" alt="" />

Take one small issue from start to finish: plan it, make the change, test it, and merge it into `master`. Use it for small changes you're happy to have merged without reviewing them first.

```
execute $janissary/ai/tasks/work-an-issue.md [issue]
```

## What to give it

With nothing added, the task works from the top of `product/backlog/issues.md` and takes the first issue that doesn't need significant new architecture.

You can also name an issue by its text, a paraphrase, or a position such as "the second one". If nothing in the backlog matches, your text becomes the issue, and it isn't added to the backlog:

```
execute $janissary/ai/tasks/work-an-issue.md "Show the file size in the image tab"
```

Anything you add is read as issue text, even a number or a pull request URL. This task never works on an existing pull request. For that, use [`work-pull-request-issue`](/user-documentation/task-reference/work-pull-request-issue).

## What it does

1. Prepares the workspace and picks the issue.
2. Writes a plan and rates how complex it is from 1 to 10.
3. Makes the change and adds tests for any changed behavior.
4. Updates the matching spec, plus any help or user documentation that already describes the behavior.
5. Removes the issue from the backlog, if it was there.
6. Opens a pull request and merges it.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/orhan-south-west.png" alt="" />

It changes the code, tests, specs, and affected documentation, removes the entry from the issues backlog, and saves the plan in `product/plans/complete/`.

The project's own checks have to pass on your machine before it ships. The pull request is then merged as soon as it has no conflicts, without waiting for you or for its checks on GitHub. If the merge fails or has conflicts it can't resolve, the pull request stays open for you.

Start with a clean working tree. The shipping step commits everything it finds there, including changes of your own.

## When it stops

<img class="agent-float" src="/agents/hakim-south-east.png" alt="" />

The task doesn't take on work rated 7 or higher. If you named the issue, it reports the rating and stops. If it was choosing from the backlog, it looks for a simpler one, and stops with its ratings when there isn't one.

It also stops if the backlog is empty and you didn't name an issue.

## What it needs

- A `check:diff` npm script, which checks only what changed. See [Checking your changes](/user-documentation/command-bar/checking-your-changes).
- A GitHub repository where the agent can open and merge pull requests.

## Related tasks

- [`fix-a-bug`](/user-documentation/task-reference/fix-a-bug): reproduce and fix a bug, and leave the pull request for you to merge.
- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): plan something too large for this task.
- [`resolve-technical-debt`](/user-documentation/task-reference/resolve-technical-debt): work through the technical debt backlog.

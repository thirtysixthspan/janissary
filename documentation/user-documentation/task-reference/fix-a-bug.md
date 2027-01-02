# <code>fix-a-bug</code>

<img class="agent-float" src="/agents/demir-south-east.png" alt="" />

Reproduce one bug, fix it, add a test that keeps it from coming back, and open a pull request for you to merge. Use it for a bug in your backlog or one you've just noticed.

```
execute $janissary/ai/tasks/fix-a-bug.md [bug]
```

## What to give it

With nothing added, the task takes the first bug under `ready` in `product/backlog/bugs.md`. It doesn't rank the bugs, so put the one you want first at the top.

You can also name a bug by its text, a paraphrase, or a position such as "the second one". If nothing in the backlog matches, your text becomes the bug report:

```
execute $janissary/ai/tasks/fix-a-bug.md "Undo puts a deleted note in the wrong list"
```

A bug you describe this way isn't added to the backlog.

## What it does

1. Prepares the workspace and picks the bug.
2. Makes the bug happen, with a failing test where possible.
3. Works out the correct behavior from the bug report, the specs, and the code.
4. Writes a short plan, makes the fix, and adds a test that fails without it.
5. Runs the project's checks and tries the original steps again.
6. Tries the fix in a running copy of your app, if it can.
7. Opens a pull request.

It runs on its own and doesn't ask questions.

## Checking the fix in your app

<img class="agent-float left" src="/agents/idris-south.png" alt="" />

Tests show that the code works. They don't show that you'd see the fix. So the agent builds your app, starts a separate copy with scratch data, and repeats the bug's steps there. It never uses an app session you have open, and it shuts the copy down afterward.

For a web app, this needs a harness tab with an [attached browser](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser), which every harness has unless you turned it off. Without one, the task still fixes the bug but skips this check. The pull request and the report both say whether the check ran and, if not, why.

## What it changes

- The code and tests for the fix.
- The matching spec in `product/specs/`.
- Help and user documentation pages that already describe the behavior, if the fix changes it.
- A plan in `product/plans/complete/`.
- The bugs backlog, where it removes the entry it fixed.

It may also add `temp/` to `.gitignore`, where the scratch copy keeps its files.

All of this goes into a pull request, which includes the steps to reproduce the bug and the name of the new test. The task never merges it.

## When it stops

<img class="agent-float" src="/agents/ahmed-south-west.png" alt="" />

The task stops if it can't reproduce the bug after two or three different attempts. It tells you what it tried and doesn't guess at a fix or move on to another bug. It also stops when the bug report, the specs, and the code leave the correct behavior unclear.

If nothing is under `ready` and you didn't name a bug, it reports that and ends.

## What it needs

- A `check:diff` npm script, which checks only what changed. See [Checking your changes](/user-documentation/command-bar/checking-your-changes).
- A GitHub repository where the agent can open pull requests.

## Related tasks

- [`find-bugs`](/user-documentation/task-reference/find-bugs): test your app against its specs and record bugs.
- [`work-an-issue`](/user-documentation/task-reference/work-an-issue): make a small change and merge it without a review.
- [`fix-build`](/user-documentation/task-reference/fix-build): repair a failing build.
- [`review-pull-request`](/user-documentation/task-reference/review-pull-request): review the pull request before you merge it.

# <code>work-pull-request-issue</code>

<img class="agent-float" src="/agents/yusuf-south-west.png" alt="" />

Fix one problem on an open pull request and push the repair to its branch. Use it to work through what a review or a test run recorded, or to fix something you noticed yourself.

```
execute $janissary/ai/tasks/feature/work-pull-request-issue.md <number|#number|PR URL> [work item]
```

## What to give it

The pull request is required, as a number, `#number`, or GitHub URL. A branch name doesn't work, and the task never guesses a pull request from context.

After it, you can say what to fix. For example:

```
execute $janissary/ai/tasks/feature/work-pull-request-issue.md 232 "the description claims the guard rejects binary frames"
```

The task looks for a match in the pull request's backlog, `product/backlog/pull-request.md` on its branch. That's the list [`review-pull-request`](/user-documentation/task-reference/review-pull-request) and [`test-pull-request`](/user-documentation/task-reference/test-pull-request) write to. What happens next depends on what you wrote:

- **An entry's text, a paraphrase, or a position** such as "the second one" picks that entry.
- **Text that matches no entry** is the work item itself. The task fixes it as you described it and doesn't add it to the backlog.
- **A position with no entry behind it** stops the run.
- **Nothing** picks the first entry, in file order, with a complexity below 7 out of 10. To have an entry fixed sooner, move it up in the file.

The task works out the complexity from the code. It isn't the `Severity` or `Risk` score written in the entry.

## What it does

1. Checks out the pull request's branch and installs its dependencies.
2. Picks one work item, and checks a recorded entry's claims against the code.
3. Writes and rates a fix plan, then makes the fix and its tests, running the project's quick checks after each step.
4. Updates the specs, and the help pages when a command, flag, or key binding they describe has changed.
5. Commits, pushes, and reports the result.

It runs on its own and doesn't ask questions. Each run fixes one item, so run it again for the next one.

## What it changes

<img class="agent-float left" src="/agents/cavus-south-east.png" alt="" />

The fix goes to the pull request's own branch as a new commit, and the pull request stays open. The task never merges or closes it, rewrites commits already on the branch, or force-pushes.

Along with the code, tests, specs, and help, the commit includes:

- The fix plan, in `product/plans/complete/`. [`update-pull-request`](/user-documentation/task-reference/update-pull-request) later folds these into the pull request's main plan.
- The backlog, with the resolved entry removed. When the last entry goes, the file stays, with only its opening comment and heading.

If the work item says the pull request's description is wrong, the task corrects those paragraphs after the push. It leaves the rest of the description and the title alone. A wrong commit, file, or line count is removed, because GitHub already shows the real one.

User and developer documentation pages are never edited. When a backlog entry asks for a change there, the task moves that work to `product/backlog/documentation.md` and says so in its report.

## When it stops

- The pull request is missing from the command or isn't in an accepted form. It reports `Status: blocked` and `Reason: explicit pull request number, #number, or PR URL required`, and checks nothing out.
- The lookup fails, or the pull request isn't open.
- The item you named rates 7 or higher for complexity. It doesn't pick another one.
- You named nothing, and every entry rates 7 or higher. It lists the ratings.
- You named nothing, and the backlog is missing or empty.

<img class="agent-float" src="/agents/ahmed-south-west.png" alt="" />

If the remote branch has moved, the task rebases its new commit and pushes again, up to three times. If that fails, it keeps the commit locally and reports the work as unfinished.

A build task that calls this one to clear review findings skips the complexity limit.

## What it needs

A GitHub login for the `gh` command that can push to the pull request's branch, and an npm project with a `check:diff` script.

## Related tasks

- [`work-an-issue`](/user-documentation/task-reference/work-an-issue): fix an ordinary issue and merge it to `master`, with no existing pull request.
- [`fix-build`](/user-documentation/task-reference/fix-build): repair a failing build on a pull request.
- [`resolve-conflicts`](/user-documentation/task-reference/resolve-conflicts): clear conflicts with `master`.

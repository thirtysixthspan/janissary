# <code>update-pull-request</code>

<img class="agent-float" src="/agents/ahmed-south.png" alt="" />

Get an open pull request ready to merge: clear anything blocking it, then bring its description, plan, specs, and help pages in line with the final code. Use it at the end, after the pull request has been reviewed, tested, and revised.

```
execute $janissary/ai/tasks/feature/update-pull-request.md [pull request]
```

## What to give it

A pull request number, `#number`, URL, or branch name. With none, the task uses the pull request for the branch you have checked out, or the only open one. If it can't settle on exactly one, it lists the candidates and stops.

Before you run it, deal with any [recorded findings](/user-documentation/task-reference/work-pull-request-issue) you care about. The update [clears the list](#the-backlog).

## What it does

1. Checks out the pull request's branch and installs its dependencies.
2. Clears merge conflicts and failing checks.
3. Reads everything the pull request changes, and corrects the text that no longer matches.
4. Has the screenshots retaken.
5. Commits and pushes, then updates the description and title.

It runs on its own and doesn't ask questions. It tells you when it hands work to another agent, and what came back.

## Merge blockers come first

The description has to match the code that will merge, so the task checks for blockers before it writes anything. It hands conflicts with `master` to an agent running [`resolve-conflicts`](/user-documentation/task-reference/resolve-conflicts), and failing GitHub checks to one running [`fix-build`](/user-documentation/task-reference/fix-build). Each pushes its repair to the pull request's branch.

It checks again after a repair, and makes at most three passes. If something still blocks the merge, it stops there, and the report names the blocker.

## What gets updated

<img class="agent-float left" src="/agents/bilal-south-west.png" alt="" />

The code is the truth. Where the text and the code disagree, the text changes.

### Description and title

The task makes sure the description has all four sections: **What**, **Behavior examples**, **Screenshots**, and **How to verify**. It keeps text that's already accurate. A pull request that opened with only a [short plan summary](/user-documentation/task-reference/open-plan-pull-request) gets its full description here.

Each example, screenshot claim, and testing step must name the line of code or the test that proves it. The task deletes any that can't. It also removes commit, file, and line counts, because GitHub already shows them.

It never touches **Additional test cases**, which belongs to [`test-pull-request`](/user-documentation/task-reference/test-pull-request). It replaces the title only when it no longer describes the work.

### Plan

Each repair made with [`work-pull-request-issue`](/user-documentation/task-reference/work-pull-request-issue) adds its own fix plan. The task folds those into the pull request's main plan, rewrites that plan to describe what was built, and deletes the extras. The subplans of a complex feature are folded in the same way.

The main plan is the one the pull request's first commit adds. If that commit adds none, or more than one, the task leaves every plan alone and says so.

### Specs and help

The task corrects every product spec that covers changed behavior, and writes one where none exists. It updates the help pages for changed commands and key bindings. User and developer documentation isn't included. Use [`update-documentation`](/user-documentation/task-reference/update-documentation) for that.

### Screenshots

An agent running [`screen-shot-feature`](/user-documentation/task-reference/screen-shot-feature) starts a separate copy of the app and takes new pictures of the change. It removes pictures of anything that's gone. If that isn't possible, the update carries on, and the description gives the reason.

### The backlog

Anything still listed in `product/backlog/pull-request.md` is removed without being fixed, because updating ends the round of reviews and repairs. The report names each entry it removed. The file stays, with only its opening comment and heading.

## What it changes

<img class="agent-float" src="/agents/hamza-south.png" alt="" />

The plan, spec, help, backlog, and screenshot changes go into one commit on the pull request's branch. The description and title change on GitHub only after that push succeeds. If everything already matches, there's no commit and the description stays as it was.

The update itself never changes code or runs tests. Only the agents that clear blockers do, and clearing a conflict can rewrite and force-push the branch in the safe form that refuses to overwrite someone else's commits. The pull request stays open for you to merge.

If some behavior looks like a mistake, the task describes it as it is and lists it on the report's `Divergences` line. Read that line before you merge.

## When it stops

- The pull request isn't open, or the working tree has uncommitted changes.
- A merge blocker is still there after three passes.
- The push fails three times. The commit stays on your machine, and the description isn't changed.

## What it needs

- A GitHub login for the `gh` command that can push to the pull request's branch.
- For screenshots, a harness tab with an [attached browser](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser).

## Related tasks

- [`review-pull-request`](/user-documentation/task-reference/review-pull-request) and [`test-pull-request`](/user-documentation/task-reference/test-pull-request): find problems before you update.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship a change from a workspace without leaving a pull request open.
- [`build-a-feature`](/user-documentation/task-reference/build-a-feature): runs an update for you at the end of a build.

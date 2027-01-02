# <code>find-user-documentation-gaps</code>

<img class="agent-float" src="/agents/fariz-south.png" alt="" />

Compare everything your app does with its user documentation, and add each gap to the documentation backlog. Use it to find out where the docs have fallen behind. It records gaps and doesn't fix them.

```
execute $janissary/ai/tasks/documentation/find-user-documentation-gaps.md
```

This is a full audit, with no limit on how much it checks. It starts a separate agent for every area of the app, so expect a long run that uses a lot of tokens on a large project.

## What it does

1. Switches to `master` and pulls the latest version. It stops if you have uncommitted or untracked files.
2. Lists every area of the app from your specs, the full git history, and the code.
3. Checks the facts a user needs about each area against `documentation/user-documentation/` and `help/`, and marks each one correct, missing, or wrong.
4. Scores each area from 1 to 10. A 10 has no coverage at all. A 1 or 2 needs no change.
5. Records every area scoring 3 or more in the backlog.
6. Reports the outcome for every area, including those with no gap.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/ekrem-south-east.png" alt="" />

Only `product/backlog/documentation.md`. It commits that file and pushes it straight to `master`, without a pull request. If nothing in the backlog changed, it makes no commit.

New gaps go under `development`. Each entry says what is missing or wrong, where the fix belongs, and how big the change is. Move the ones you want done to `ready`, because [`update-documentation`](/user-documentation/task-reference/update-documentation) only takes items from there.

On a later run, the task checks its own earlier entries again. It updates the ones that are still true and moves closed ones to `resolved`. It leaves entries written by people or other tasks alone.

## What it needs

It works best with feature specs in `product/specs/`, and it looks for docs only in the two folders named above. It creates the backlog file if you don't have one.

## Related tasks

- [`update-documentation`](/user-documentation/task-reference/update-documentation): write the docs for the first ready item.
- [`find-feature-gaps`](/user-documentation/task-reference/find-feature-gaps): look for gaps in the product instead of the docs.

# <code>update-package</code>

<img class="agent-float" src="/agents/orhan-south-west.png" alt="" />

Update one npm package to the newest version your `package.json` already allows, fix any code the update breaks, and merge the result to `master`. Use it for routine updates that might need a small code change.

```
execute $janissary/ai/tasks/hygiene/update-package.md [package]
```

## What to give it

Nothing is required. To choose the package, give its name. Without one, the task takes the first package in the `npm outdated` list that has an update within its allowed range.

It never goes beyond that range, even if you name a version. For that, use [`update-package-outside-range`](/user-documentation/task-reference/update-package-outside-range).

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`.
2. Checks that the project compiles and that lint and tests pass. It stops if they don't.
3. Checks the new version against Janissary's list of known malicious packages. It won't install a listed version, or any version from a publisher whose account was compromised.
4. Installs the update and runs the checks again. If something breaks, it tries up to twice to fix the code.
5. Merges the update, or puts the old version back if it can't get the checks to pass.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/ahmed-south-east.png" alt="" />

`package.json`, `package-lock.json`, and any source files the update broke. The change is committed to a new branch, pushed, opened as a pull request, and **merged into `master`** without waiting for the pull request's checks. If conflicts with `master` can't be resolved, or the merge fails, the pull request stays open for you.

Start with a clean working tree. The commit includes every change in the workspace, so your own uncommitted edits could be merged too.

## When it stops

It stops when no package has an update within its range. If it's choosing for itself and an update can't be made to work, it tries the next package, and gives up after the second one it has to put back.

## What it needs

An npm project that uses TypeScript, with `lint` and `test` scripts, and a GitHub remote you can push to and merge into.

## Related tasks

- [`update-packages-with-patches`](/user-documentation/task-reference/update-packages-with-patches): apply all the smallest updates at once, with no code changes.
- [`find-packages-to-update`](/user-documentation/task-reference/find-packages-to-update): research larger upgrades before you commit to one.

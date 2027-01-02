# <code>update-packages-with-patches</code>

<img class="agent-float" src="/agents/mahir-south.png" alt="" />

Apply every available patch update to your npm packages in one go, then merge the result to `master`. A patch update changes only the last part of the version number, such as `4.2.1` to `4.2.7`. Use it for regular upkeep.

```
execute $janissary/ai/tasks/hygiene/update-packages-with-patches.md
```

## What to give it

Nothing. The task takes no argument and always works on every patch update that `package.json` already allows.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`.
2. Checks that the project compiles and that lint and tests pass. It stops if they don't.
3. Lists the patch updates and checks each one against Janissary's list of known malicious packages. It drops any that are listed or come from a compromised publisher.
4. Installs the rest together and runs the checks again.
5. If something breaks, leaves out the packages that caused it and tries once more.
6. Merges the updates, or puts every old version back if the checks still fail.

It runs on its own and doesn't ask questions. The report lists the new versions and anything it left out.

## What it changes

<img class="agent-float left" src="/agents/idris-south-east.png" alt="" />

The task edits only `package.json` and `package-lock.json`. It never changes your code to make an update work. The updates are committed to a new branch, pushed, opened as a pull request, and **merged into `master`** without waiting for the pull request's checks. If conflicts with `master` can't be resolved, or the merge fails, the pull request stays open for you.

Start with a clean working tree. The commit includes every change in the workspace, so your own uncommitted edits could be merged too.

## What it needs

An npm project that uses TypeScript, with `lint` and `test` scripts, and a GitHub remote you can push to and merge into.

## Related tasks

- [`update-package`](/user-documentation/task-reference/update-package): update one package and fix any code it breaks.
- [`update-package-outside-range`](/user-documentation/task-reference/update-package-outside-range): move one package to a new major version.
- [`improve-security`](/user-documentation/task-reference/improve-security): patch only the dependencies with known vulnerabilities.

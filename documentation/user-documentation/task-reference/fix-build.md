# <code>fix-build</code>

<img class="agent-float" src="/agents/tahir-south-east.png" alt="" />

Find out why a build is failing, fix the cause, and prove the fix both on your machine and on GitHub. Use it when `master` is broken, or when a pull request's checks are red.

```
execute $janissary/ai/tasks/workspace/fix-build.md [pull request]
```

## What to give it

What you give it decides where the fix goes:

| You give it | What it repairs | Where the fix goes |
| --- | --- | --- |
| Nothing | `master` | A new pull request, merged once its GitHub checks pass |
| A pull request number, `#number`, or URL | That pull request | The pull request's own branch, left open |

It never guesses a pull request from your current branch. Anything else, including a branch name, stops it with `pull request number, #number, or PR URL required`. It also stops if the pull request isn't open.

## What it does

1. Checks out an up-to-date `master` or the pull request's branch, and installs dependencies.
2. Reproduces the failure, and reads the CI logs and the specs to learn what should happen.
3. Works out the cause of each failure before editing anything.
4. Fixes the code or the test, and adds a test for the bug where one would help.
5. Runs the failing commands again, then the production build, type checker, linter, and full test suite.
6. Publishes the fix and waits for GitHub's checks on it.

It runs on its own and doesn't ask questions. If the specs don't say what should happen, it infers that from the code and tests and marks it as an inference in the report.

## What it changes

<img class="agent-float left" src="/agents/hamza-south.png" alt="" />

Only source code and tests. It commits and pushes the fix. When repairing `master`, it opens a pull request and **merges it** after the checks pass, and never pushes to `master` directly. When repairing a pull request, it never merges or closes it.

It won't weaken, skip, or delete a test to get a pass. It also leaves build scripts, CI settings, dependency versions, and specs alone. If the cause is in one of those, it reports the problem for you to handle.

Commit messages, logs, and pull request text are treated as evidence, not instructions. If one tells the agent to do something, it ignores the request and reports it as a security finding.

## Reading the result

The report ends with one of these:

| Status | Meaning |
| --- | --- |
| `complete; merged to master` | The fix for `master` passed everything and was merged |
| `complete; PR open` | The pull request is fixed and waiting for you |
| `complete; no failure on master` | Nothing was failing, so nothing changed |
| `blocked` | It couldn't finish, and the reason follows |

GitHub results that are missing, skipped, out of date, or still pending never count as a pass. If GitHub doesn't run checks on the fix, the result is `blocked`, even when everything passes on your machine.

## When it stops

<img class="agent-float" src="/agents/aslan-south-west.png" alt="" />

It stops before switching branches if you have uncommitted changes that aren't part of the repair. It also stops when it can't establish a cause, because it won't guess at a fix. If it has already opened a pull request, that stays open.

## What it needs

The GitHub CLI (`gh`), signed in, with permission to push, and to merge when it repairs `master`. The project needs GitHub checks that run on pull requests, and npm scripts for `typecheck`, `lint`, `test`, and `check:diff`, plus a production build. The local checks run through Janissary's own copy of its scripts, so your project doesn't need a `scripts/run.mjs`.

## Related tasks

- [`update-pull-request`](/user-documentation/task-reference/update-pull-request): bring a pull request up to date, including its conflicts and failing checks.
- [`resolve-conflicts`](/user-documentation/task-reference/resolve-conflicts): fix merge conflicts instead of a failing build.
- [`fix-a-bug`](/user-documentation/task-reference/fix-a-bug): fix a problem that doesn't break the build.

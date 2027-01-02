# <code>prepare-workspace</code>

<img class="agent-float" src="/agents/ekrem-south-west.png" alt="" />

Switch to an up-to-date `master` and install the project's dependencies. Many other tasks do this as their first step, so you rarely need to run it yourself. It's useful on its own when you want a fresh starting point.

```
execute $janissary/ai/tasks/workspace/prepare-workspace.md
```

## What to give it

Nothing. It always works on the current project and always uses `master`.

## What it does

1. Checks out `master` and pulls the latest commits from `origin`.
2. Checks `package-lock.json` against a list of known malicious package versions, and installs nothing if it finds one. A project that isn't a Janissary checkout and has no checker of its own skips this check.
3. Installs dependencies without running their install scripts.
4. Runs the install scripts of three packages that need them: `esbuild`, `node-pty`, and `unrs-resolver`.

## What it changes

<img class="agent-float left" src="/agents/yusuf-south-west.png" alt="" />

It switches your current branch to `master` and updates `node_modules`. It doesn't commit or push anything. Commit your work first if you have changes on another branch, because nothing in the task saves them for you.

Because install scripts are skipped, the browser that Playwright normally downloads isn't installed. A workspace doesn't need its own copy.

## Working on another branch

A workspace Janissary creates starts with only `master` and its most recent commits, so that it opens quickly. Other branches are still on GitHub. To work on one, fetch it by name:

```
git fetch origin <branch>
git checkout <branch>
```

For a pull request, `gh pr checkout <number>` does both. Name the branch whenever you fetch or pull, since a plain `git fetch` downloads every branch. To see older history, run `git fetch --unshallow origin master`.

## What it needs

An npm project with an `origin` remote and a branch called `master`.

## Related tasks

- [`start-application`](/user-documentation/task-reference/start-application): build and start the app once dependencies are ready.
- [`fix-build`](/user-documentation/task-reference/fix-build): repair a build that fails on a fresh `master`.

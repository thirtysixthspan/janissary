# <code>find-packages-to-update</code>

<img class="agent-float" src="/agents/malik-south-east.png" alt="" />

Find npm packages that are a minor or major version behind, research what each upgrade would involve, and record the ones worth doing. It's most useful for versions outside the range in your `package.json`, which routine updates never reach. This task doesn't install or upgrade anything.

```
execute $janissary/ai/tasks/research/find-packages-to-update.md
```

## What it does

1. Updates `master` and reads the technical debt backlog so it doesn't repeat an entry.
2. Lists outdated packages and known security advisories.
3. Checks each new version against a list of known malicious packages. Blocked and quarantined versions are left out, and the report says why.
4. Reads each package's changelog and migration guide, then checks which breaking changes affect your code.
5. Records up to five upgrades, putting security fixes first.

It runs on its own and doesn't ask questions.

It leaves out upgrades with no benefit beyond being newer, major versions released in the last few weeks, and versions that drop something your project needs. Patch updates are left to [`update-packages-with-patches`](/user-documentation/task-reference/update-packages-with-patches).

## What it records

<img class="agent-float left" src="/agents/idris-south-west.png" alt="" />

Each entry goes at the end of `development` in `product/backlog/technical-debt.md`. It gives the installed and target versions, how much of your code uses the package, which breaking changes affect you, what you'd gain, and what could go wrong. If other packages have to move at the same time, it names them.

Packages whose failure would be visible to users or affect security get a risk score of at least 4 out of 10.

Each entry also names the [`update-package-outside-range`](/user-documentation/task-reference/update-package-outside-range) task and the version that was researched. That task does the upgrade and opens a pull request for you to review.

## What it changes

Only the technical debt backlog. The task commits the new entries on `master` and pushes them, with no pull request.

It needs a clean working tree. If there are modified or untracked files, it stops and lists them.

## What it needs

An npm project, `product/backlog/technical-debt.md`, and an agent that can search the web.

## Related tasks

- [`update-package-outside-range`](/user-documentation/task-reference/update-package-outside-range): do one of these upgrades.
- [`update-package`](/user-documentation/task-reference/update-package): update a package within its current range.
- [`improve-security`](/user-documentation/task-reference/improve-security): scan for security problems and apply compatible fixes.

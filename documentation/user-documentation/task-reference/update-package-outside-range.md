# <code>update-package-outside-range</code>

<img class="agent-float" src="/agents/dogan-south.png" alt="" />

Upgrade one npm package to a version your `package.json` doesn't currently allow, usually a new major version. The agent adapts your code, looks for changes in behavior that tests can miss, reviews the new version for security risks, and opens a pull request for you to review. It never merges.

```
execute $janissary/ai/tasks/hygiene/update-package-outside-range.md <package>[@<version>]
```

## What to give it

A package name, which is required, and a version if you want a specific one. Without a version, it uses the latest. For example:

```
execute $janissary/ai/tasks/hygiene/update-package-outside-range.md marked@15.0.0
```

The task never picks a package itself, because deciding that a breaking upgrade is worth the risk is your call. Run [`find-packages-to-update`](/user-documentation/task-reference/find-packages-to-update) first if you want researched candidates.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`, and checks that the project compiles and that lint and tests pass.
2. Reads the release history between your version and the new one, and finds every place your project uses the package.
3. Reads the specs in `product/specs/` and lists the behavior that has to stay the same.
4. Checks the new version against Janissary's list of known malicious packages, then installs it along with any packages that have to move with it.
5. Fixes your code, in up to three attempts.
6. Checks for silent changes, adds missing tests, and reviews security.
7. Opens a pull request.

It runs on its own and doesn't ask questions.

## How it checks behavior

<img class="agent-float left" src="/agents/cavus-south-west.png" alt="" />

A major version can change a default, a sort order, or an error type without breaking the build. The agent lists those changes and works through each one. Where one affects your project, it sets the old behavior explicitly in your code and adds a test for it.

It won't change a test's expected result to suit the new version, loosen a check, or edit a spec. If the new version can't do what a spec describes, the agent undoes the upgrade.

## How it checks security

The agent compares known vulnerabilities before and after, and looks at the new packages that come along, any scripts they run on install, and any change of maintainer. It also downloads both versions and compares their code. It looks for new network, file, or shell access, code that runs dynamically, and safety checks that were removed.

Every finding goes into the **Security** section of the pull request, including the ones the agent dealt with. That section also says how much of the new code it read.

## What it changes

<img class="agent-float" src="/agents/selim-south.png" alt="" />

`package.json`, `package-lock.json`, the code that uses the package, and new tests. The allowed range widens only as far as the new version needs. All of this is committed to a new branch, pushed, and opened as a pull request. Nothing reaches `master` until you merge it.

Start with a clean working tree, because the commit includes every change in the workspace. The task also uses `./temp/` for downloads, and its cleanup deletes any `.tgz` files there.

## When it stops

It stops before installing anything in these cases:

- You didn't name a package, or the project doesn't use it.
- Your project already has the version you asked for.
- The project's checks fail before the upgrade.
- The version came out only days ago, or doesn't support your Node.js version.
- More than about three packages would have to move together.
- The version is known to be malicious, or its publisher's account was compromised.

After installing, it undoes the whole upgrade if the checks still fail after three attempts, if old behavior can't be kept, or if a new security risk can't be removed. It doesn't try a lower version instead. The report says what stopped it.

## What it needs

An npm project that uses TypeScript, with `typecheck`, `lint`, and `test` scripts, web access for the research, and a GitHub remote you can push to. Specs in `product/specs/` tell it which behavior to protect.

## Related tasks

- [`update-package`](/user-documentation/task-reference/update-package): update a package within the range you already allow.
- [`update-packages-with-patches`](/user-documentation/task-reference/update-packages-with-patches): apply all the smallest updates at once.
- [`resolve-technical-debt`](/user-documentation/task-reference/resolve-technical-debt): run upgrades already recorded in the backlog.
- [`review-pull-request`](/user-documentation/task-reference/review-pull-request): get a second review of the pull request.

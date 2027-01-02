# <code>improve-security</code>

<img class="agent-float" src="/agents/bilal-south-west.png" alt="" />

Scan a project for security problems, apply the one fix that's safe to automate, and report everything else for you to decide. Use it for a regular check, or after adding dependencies.

```
execute $janissary/ai/tasks/hygiene/improve-security.md [target]
```

## What to give it

Nothing is required. To put one finding at the top of the report, name a package, an advisory, a file, or a rule. The task scans the whole project either way.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace).
2. Lists the security warnings from the linter, known vulnerabilities in dependencies, and secrets committed by mistake.
3. If a vulnerable dependency has a compatible fix, checks that the project compiles and passes its linter and tests, then runs `npm audit fix`. If any of those fail afterward, it puts the old versions back. If they already failed beforehand, it reports the vulnerability and fixes nothing.
4. Reports what it fixed and what needs you.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/yusuf-south-east.png" alt="" />

Only `package.json` and `package-lock.json`, and only for a compatible dependency fix. It never edits your code, silences a warning, removes a secret, or forces an upgrade that could break something. A wrong security fix can still pass every test, so those decisions stay with you.

It doesn't commit the change. Preparing the workspace switches you to the `master` branch.

## What it needs

An npm project with `lint`, `test`, `security:deps`, and `security:secrets` scripts. If gitleaks isn't installed, the task skips the secrets scan and says so.

## Related tasks

- [`update-packages-with-patches`](/user-documentation/task-reference/update-packages-with-patches): apply patch updates to all dependencies, not only vulnerable ones.
- [`resolve-technical-debt`](/user-documentation/task-reference/resolve-technical-debt): work through recorded debt, including security entries.

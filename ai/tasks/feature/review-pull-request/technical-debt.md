# Analyze Technical Debt

Your job: answer one question about the current branch. **What technical debt does this diff add?** Return each piece as a Problem Item and change nothing.

Invocation: `execute ./ai/tasks/feature/review-pull-request/technical-debt.md`. It judges the checked-out branch and prints its findings. `ai/tasks/feature/review-pull-request/task.md` runs it with a brief instead.

Without a brief from a caller, first run `git fetch origin master`. Then follow this file and every section of `ai/tasks/feature/review-pull-request/shared.md` as they stand on `master`, read with `git show 'origin/master:<path>'`, or under `$janissary/` when `master` has no copy.

## What you need

The project's own guidelines that govern the changed files, starting with `ai/guidelines/code-guidelines.md`. List what the project has with `git ls-tree -r --name-only origin/master ai/guidelines/`, and read those files from `master` alone. The installation's copies describe Janissary, so never judge another project by them.

**A project with no guidelines is still judged.** Compare the change with the surrounding code, and hold it to no size limit, structure, or test placement that the project hasn't written down.

You need no promises, so leave `Promises:` out of your result.

## What to find

Judge only what this diff *adds*. Name the design gap behind the smell, not the smell itself. These are findings:

- Duplication the diff creates instead of sharing.
- A shape inconsistent with the surrounding code or with the project's own guidelines.
- A file pushed past the size limit in the project's own guidelines, when they set one.
- An eroded type boundary.
- A `TODO`, `FIXME`, or `HACK` marker left behind.
- Risky logic, such as parsing, state transitions, or error paths, arriving with no test where the project keeps its tests.

## What the other tasks own

- A missing test that the plan names belongs to `plan-fidelity.md`. So does a test that pins behavior the plan forbids.
- A spec or help page the change leaves stale belongs to `plan-fidelity.md`. `commit` and `range` scopes don't run that task, and there it isn't a finding at all.
- A copy of the behavior that the change missed belongs to `completeness.md`. Yours is the duplication the diff adds.
- What a person sees or does on screen belongs to `user-interface.md`. Yours is how the interface code is built.
- An unhandled case belongs to `functionality-gaps.md`. Yours is the missing test, not the missing behavior.
- A test that misses one of the [test standards](../../../guidelines/test-standards.md) belongs to `test-quality.md`. So does a case the tests skip in a behavior they cover. Yours is risky logic with no test at all.
- A new suppression of a security finding belongs to `security.md`.

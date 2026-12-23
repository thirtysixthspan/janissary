# Analyze Technical Debt

Your job: answer one question about the current branch. **What technical debt does this diff add?** Return each piece as a Problem Item and change nothing.

Invocation: `execute ./ai/tasks/analysis/technical-debt.md`. It judges the checked-out branch and prints its findings. `review-pull-request.md` runs it with a brief instead.

Without a brief from a caller, first run `git fetch origin master`. Then follow this file and every section of `ai/shared/analysis.md` as they stand on `master`, read with `git show 'origin/master:<path>'`, or under `$janissary/` when `master` has no copy.

## What you need

The guidelines under `ai/guidelines/` that govern the changed files, starting with [`code-guidelines.md`](../../guidelines/code-guidelines.md). You need no promises, so leave `Promises:` out of your result.

## What to find

Judge only what this diff *adds*. Name the design gap behind the smell, not the smell itself. These are findings:

- Duplication the diff creates instead of sharing.
- A shape inconsistent with the surrounding code or with `ai/guidelines/`.
- A file pushed past the 200-line limit in `code-guidelines.md`.
- An eroded type boundary.
- A `TODO`, `FIXME`, or `HACK` marker left behind.
- Risky logic, such as parsing, state transitions, or error paths, arriving with no colocated test.

## What the other tasks own

- A missing test that the plan names belongs to `plan-fidelity.md`. So does a test that pins behavior the plan forbids.
- A spec or help page the change leaves stale belongs to `plan-fidelity.md`. `commit` and `range` scopes don't run that task, and there it isn't a finding at all.
- An unhandled case belongs to `functionality-gaps.md`. Yours is the missing test, not the missing behavior.
- A new suppression of a security finding belongs to `security.md`.

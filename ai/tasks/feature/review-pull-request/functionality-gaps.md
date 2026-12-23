# Analyze Functionality Gaps

Your job: answer one question about the current branch. **Independent of the plan, what does this implementation not handle?** Return each gap as a Problem Item and change nothing.

Invocation: `execute ./ai/tasks/feature/review-pull-request/functionality-gaps.md`. It judges the checked-out branch and prints its findings. `ai/tasks/feature/review-pull-request/task.md` runs it with a brief instead.

Without a brief from a caller, first run `git fetch origin master`. Then follow this file and every section of `ai/tasks/feature/review-pull-request/shared.md` as they stand on `master`, read with `git show 'origin/master:<path>'`, or under `$janissary/` when `master` has no copy.

## What you need

The own plan's `Out of scope` list, when the branch has a plan and the scope isn't `commit` or `range`. You need no promises, so leave `Promises:` out of your result.

## What to find

For each behavior the diff adds or changes, ask what happens in:

- the empty state
- the error path
- cancellation
- concurrent use
- the second call
- the failure of something it depends on

These are the usual places to look, not a limit. A case the code handles wrongly or not at all is a finding.

**Read the `Out of scope` list before you write one up.** Reporting a deliberate deferral as a gap is the most likely false positive this task produces.

## What the other tasks own

- An undelivered plan item belongs to `plan-fidelity.md`, never here, even when it leaves a real gap. `commit` and `range` scopes read no plan, so judge the gap on its own there.
- A spec or help page the change leaves stale belongs to `plan-fidelity.md`. `commit` and `range` scopes don't run that task, and there it isn't a finding at all.
- Another variant of the behavior that the change didn't reach, such as a second provider or a remote host, belongs to `completeness.md`. Yours is a state the changed code doesn't handle.
- A state the code handles but a person can't see, understand, or act on belongs to `user-interface.md`.
- A gap an attacker could use belongs to `security.md`.
- Working code with no test at all belongs to `technical-debt.md`. A case the tests skip in a behavior they cover belongs to `test-quality.md`.

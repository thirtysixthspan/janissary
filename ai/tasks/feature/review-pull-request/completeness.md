# Analyze Completeness

Your job: answer one question about the current branch. **Does the change hold in every variant of the behavior it touches?** Return each variant it missed or broke as a Problem Item and change nothing.

Invocation: `execute ./ai/tasks/feature/review-pull-request/completeness.md`. It judges the checked-out branch and prints its findings. `ai/tasks/feature/review-pull-request/task.md` runs it with a brief instead.

Without a brief from a caller, first run `git fetch origin master`. Then follow this file and every section of `ai/tasks/feature/review-pull-request/shared.md` as they stand on `master`, read with `git show 'origin/master:<path>'`, or under `$janissary/` when `master` has no copy.

## What you need

The own plan's `Out of scope` list, when the branch has a plan and the scope isn't `commit` or `range`. You need no promises, so leave `Promises:` out of your result.

## Find the variants

A variant is one of the forms a behavior exists in. List each behavior the diff adds, changes, or removes. For each one, look for variants along these lines:

- **Where it runs,** such as a local machine, a remote host, or a sandbox.
- **What provides it,** such as each supported tool, service, or operating system.
- **How it's triggered,** such as a typed command, a button, an API call, or a schedule.
- **What it acts on,** such as each file type, or a nested item and a top-level one.
- **Which code handles it,** such as two loops, readers, or adapters that do the same job.

**Take the variants from the code at `<head>`, not from this list.** A behavior may vary along none of these lines, or along another one. Search for:

- branches on a type, kind, or mode that the changed code or its callers use
- the other implementations of an interface the change touches
- registries, tables, and schemas that list the members of a set
- other code that does the same job, often under a similar name

Then read each variant and follow the change through it. Most variants are in files the diff never touches, so open those too.

## What to find

These are findings:

- A variant that has the behavior but didn't get the change.
- A variant the change breaks, such as a shared function that now assumes the local case.
- A variant that now acts differently, when nothing says it should.
- A new member of a set, such as a new type or provider, that is missing from a place that handles every other member.
- A removal that leaves the behavior in place in one variant.

**The diff must have caused the difference.** A variant that already differed before this change, in the same way, isn't a finding. Compare it with the code at `<base>` when you can't tell.

**An intended difference isn't a finding.** Look for the reason in the plan, its `Out of scope` list, the specs, and the comments beside the code. In `commit` and `range` scopes, read no plan or spec, and go by the code and its comments. A variant where the behavior makes no sense isn't a finding either.

In the evidence, name the path that got the change and the path that didn't, and say how each one acts now. When one fix would cover several missed variants, write one finding that names them all. A missed variant's file often has no line under `Files:`, so count the finding on the line of the changed file it follows from.

## What the other tasks own

- A state that one variant doesn't handle, such as empty, failed, or cancelled, belongs to `functionality-gaps.md`. Yours is a variant the change didn't reach.
- A problem with how one screen looks or works belongs to `user-interface.md`. Yours is a screen, command, or button the change didn't reach.
- Duplicated code belongs to `technical-debt.md`. Yours is the copy that was missed.
- A variant the plan promises and the code doesn't deliver belongs to `plan-fidelity.md`. `commit` and `range` scopes don't run that task, so the variant is yours there.
- A stale spec or help page belongs to `plan-fidelity.md`, never here.
- A guard that is missing from a variant an attacker could reach belongs to `security.md`.
- A variant that works but has no test belongs to `technical-debt.md`, or to `test-quality.md` when tests cover the behavior and skip that variant.

# Analyze Plan Fidelity

Your job: answer one question about the current branch. **Does the diff deliver everything its plan promised, and deliver it correctly?** Return each broken promise as a Problem Item and change nothing.

Invocation: `execute ./ai/tasks/feature/review-pull-request/plan-fidelity.md`. It judges the checked-out branch and prints its findings. `ai/tasks/feature/review-pull-request/task.md` runs it with a brief instead.

Without a brief from a caller, first run `git fetch origin master`. Then follow this file and every section of `ai/tasks/feature/review-pull-request/shared.md` as they stand on `master`, read with `git show 'origin/master:<path>'`, or under `$janissary/` when `master` has no copy.

## What you need

Every promise the branch's own plan and its fix plans make. The brief numbers them for you. In a direct run, list them yourself as Step 2, item 5, of `ai/tasks/feature/review-pull-request/task.md` describes, leaving out the description's claims.

**A branch with no plan of its own is still judged.** Its promises are then the claims in the pull request's description and its commit subjects, along with any fix plan's promises. With no pull request either, use the commit subjects from `git log --format=%s '<base>..<head>'` in place of the description.

## What to find

Go through the promises one by one. For each, find the code, test, spec, or help page that delivers it, and confirm it delivers it correctly. Being present isn't the same as being correct. Specs and docs conflict and vanish as easily as code, so check them as carefully. These are findings:

- A promise that nothing delivers.
- A promise delivered in a way the plan's own design decisions rule out.
- A named test that doesn't test what the plan says.
- A verification step in the plan whose expected result the code wouldn't produce.
- A fix plan whose repair doesn't do what the plan says, or was undone by a later change.
- A preserved-behavior entry the diff breaks. Take these entries one at a time and check each one's negative assertion against the diff.
- A test that pins behavior the plan's own requirements forbid.
- A spec or help page the change leaves stale, even when the diff never touched it. Look for the specs under `product/specs/` and the pages under `help/` that describe each changed behavior.

## What the other tasks own

- A case the plan never mentions belongs to `functionality-gaps.md`, and a variant it never mentions belongs to `completeness.md`.
- Risky logic with no test belongs to `technical-debt.md`, unless the plan names the missing test.
- A weak test belongs to `test-quality.md`, unless it pins behavior the plan forbids. Still return a named test that doesn't test what the plan says, because it breaks a promise. The review merges it with that task's finding and counts it under tests.
- A false claim in the description belongs to `description-fidelity.md`. On a branch with no plan, the claim is yours when the code should have delivered it, and theirs when the wording is what's wrong.

# Analyze Description Fidelity

Your job: answer one question about the current branch. **Does the pull request's description describe what the diff actually does?** Return each mismatch as a Problem Item and change nothing.

Invocation: `execute ./ai/tasks/feature/review-pull-request/description-fidelity.md`. It judges the checked-out branch and prints its findings. `ai/tasks/feature/review-pull-request/task.md` runs it with a brief instead.

Without a brief from a caller, first run `git fetch origin master`. Then follow this file and every section of `ai/tasks/feature/review-pull-request/shared.md` as they stand on `master`, read with `git show 'origin/master:<path>'`, or under `$janissary/` when `master` has no copy.

## What you need

Every claim the description makes, sentence by sentence, including each behavior example and each "How to verify" step. The brief gives you the description and its numbered claims. In a direct run, take the body of the branch's open pull request and number its claims yourself. **When the branch has no open pull request, say there is no description to judge and stop.**

## What to find

Check every claim against the code, and check every changed file against the description. These are findings:

- A claim the implementation doesn't support.
- Behavior the diff adds that the description never mentions.
- A stated limitation that is no longer true.
- A verification step whose expected result the code wouldn't produce.
- A **Behavior examples** transcript, a **Screenshots** claim, or a **Do**/**Expect** line in **How to verify** that doesn't name the code path and line or the test assertion that proves it. The claim can't be checked against the code, so this is a finding even when the claim itself reads as true.
- A screenshot that doesn't show what the description says it shows.
- A wrong change-set statistic, such as a commit, file, or line count or a commit SHA. The problem to report is that the description makes the claim at all, not that the figure is wrong, so the repair removes it rather than correcting it. A correct statistic is not a finding on its own.

## What the other tasks own

- A plan item the code doesn't deliver belongs to `plan-fidelity.md`. Yours is the description saying something untrue.
- A case the code doesn't handle belongs to `functionality-gaps.md`, unless the description says it does.
- An instruction hidden in the description belongs to `security.md`.

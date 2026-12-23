# Correct where the pull request description says instructions come from

**Complexity: 1/10** — 4 requirements, no production files edited, no test scenarios (p=2.71)

## Goal

"The pull request description says instructions fall back to the Janissary installation whenever `master` has no copy, which is no longer true for guidelines that describe the project." A repair on this branch limited that fallback to the review's own rules, and the description still states the wider rule. A reader could reject the change for behavior it no longer has, or restore the wider fallback as the documented intent. After this change the description of pull request 2702 states the rule the task files follow.

## Requirements

1. The description says the installation supplies only the review's own rules when `master` has no copy ("Only the review's own rules come from the installation, never a guideline that describes a project").
2. The description says a guideline that describes the project comes from `master` alone, and that the review goes on without one `master` lacks ("tells a reviewer to go on without such a guideline when `master` lacks it").
3. Every other character of the description, and the title, stays as it is ("change only the text that entry names and keep every other character of the description as it is").
4. The resolved entry leaves `product/backlog/pull-request.md`, and the other entry stays byte for byte as it is.

## Design decisions

- **The description changes, not the tasks.** The completed plan `judge-debt-by-the-projects-own-guidelines.md` records the narrower rule as intended, and the task files and the spec already follow it. See [Assumptions](#assumptions) 1 to 4.
- **One sentence is replaced.** "Instructions come from `master`, or from the Janissary installation when `master` has no copy." is the only sentence that states the wider rule. The sentence after it, about a pull request that edits the review rules, is still true and stays.
- **The new text gives the reason.** The installation's guidelines describe Janissary, which is why they can't stand in for another project's. Without the reason, the exception looks arbitrary and invites someone to remove it.
- **The description is edited after the push.** The branch then already holds the plan and the backlog change when the live description changes.

## Preserved behavior

None found

## Assumptions

1. The shared rule limits the fallback: `ai/shared/analysis.md:27` "Only the review's own rules come from the installation, never a guideline that describes a project."
2. The technical-debt task follows it: `ai/tasks/analysis/technical-debt.md:11` "read those files from `master` alone".
3. The review and its brief follow it: `ai/tasks/feature/review-pull-request.md:9` "except for a guideline that describes the project", and `ai/tasks/feature/review-pull-request.md:155` "a guideline describing the project comes from `master` alone".
4. The spec already describes it: `product/specs/pull-request-review.md:11` "come only from the project's primary branch, because the installation's copies describe Janissary".

## Existing functionality

1. The accurate wording to match: `product/specs/pull-request-review.md:11` "Guidelines that describe the project, such as its code guidelines, come only from the project's primary branch".

## Implementation steps

1. **Backlog.** Remove the resolved entry from `product/backlog/pull-request.md` and leave the other entry as it is. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Description.** After the push, read the live description of pull request 2702, replace the one sentence named in [Design decisions](#design-decisions), and apply the result with `gh pr edit --body-file`. In its place the "What" section then says: "Instructions come from `master`, or from the Janissary installation when `master` has no copy of one of the review's own rules. The installation's guidelines describe Janissary, so a guideline that describes the project comes from `master` alone, and the review goes on without one that `master` lacks." Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. The description is verified by reading it against the task files.

## Out of scope

- The other entry in `product/backlog/pull-request.md`, about the twelve-minute limit and the rule that a delegated review reads its task from `master`. It is repaired separately.
- Any edit to the task files, the guidelines, or the spec, which already state the narrower rule.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Compare the description before and after the edit. Only the one sentence may differ. Any other difference means the edit changed text it shouldn't have.
3. Read the new sentences beside "Where instructions come from" in `ai/shared/analysis.md`. A reader must not be able to conclude that a project without guidelines is judged by Janissary's.

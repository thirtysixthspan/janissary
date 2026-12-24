# End the build when a review is blocked by an unexplained push

**Complexity: 2/10** — ~8 added lines, 2 playbook and guideline files, 7 requirements (p=3.99)

## Goal

A review stops when the pull request's published branch moves while its reviewers run, or when a reviewer reports a push, because nobody can tell whose commit it is. A build that repeats every blocked review at the branch's current head takes that commit as its own and carries on. The build should end there instead, as it did before the review service, and report the commit.

## Requirements

1. A review blocked because the published head moved during it is not repeated and ends the build at once. Caller's decision: "it is a blocker that ends the build at once".
2. A review blocked because a reviewer reported a push is handled the same way. Caller's decision: "or because a reviewer reported a push, is not repeated".
3. The build's report names the unexplained commit. Caller's decision: "the report names the unexplained commit".
4. The build repeats a blocked review, or sends any review request, only at a head it can account for. Caller's decision: "the head must be one the build can account for (its own push, or a child's reported Head SHA)".
5. When a service dies with a review unanswered, a backlog commit it may have pushed is accepted, and any other new commit ends the build. Caller's decision: "a failed service may have pushed one without reporting it".
6. A reviewer whose envelope says `Pushed: yes` is never used again. Caller's decision: "must never be reused".
7. Every other blocked review is still repeated once. Caller's decision: "keep the one repeat for every other blocked reason".

## Design decisions

- This departs from Requirement 20 of `product/plans/complete/pull-request-review-service-mode.md`, "A build that gets a blocked answer sends the same review once more at the branch's current head". The repeat stays for every blocked reason except an unexplained push. The original plan isn't edited, because a later update folds fix plans into it.
- The caller checks the branch's head itself and doesn't rely on the service's wording alone. One paragraph in "Run a review service" defines a head the build can account for, and the blocked and dead-service rules point to it.
- A dead service's unreported commit is recognized by its content. It changes only the review backlog, the one file a review may commit ([Assumptions](#assumptions) 2).
- A head taken over from a failed child counts as accounted for, because the recovery rules, or the dead-service rule for a review, have already checked it ([Assumptions](#assumptions) 3).
- The reviewer rule goes in the service's own file, beside the other reasons to cancel a reviewer.

## Preserved behavior

None found

## Assumptions

1. A review already stops and reports both heads when either sign of a push appears, at `ai/tasks/feature/review-pull-request/task.md:231` "Stop even when no reviewer admits to a push, because you can't tell whose commit it is."
2. A review commits one file only, at `ai/tasks/feature/review-pull-request/task.md:44` "Committing anything other than `./product/backlog/pull-request.md`."
3. A failed child may leave work the build takes over, at `ai/guidelines/harness-delegation.md:103` "A failed child may have pushed partial work."

## Existing functionality

1. The repeat rule, at `ai/guidelines/harness-delegation.md:133` "**A blocked answer** leaves the service running."
2. The rule for ending a build on a blocker, at `ai/guidelines/harness-delegation.md:142` "Any blocker that ends the build, such as a blocked repair, stops a running service too." Both builds already point to this section and need no edit.
3. The reviewer cancel rule, at `ai/tasks/feature/review-pull-request/service.md:77` "Cancel that run if it is still live".

## Implementation steps

1. In "Run a review service" of `ai/guidelines/harness-delegation.md`, add a paragraph on accounting for a head after the one on sending a later review. Make "A blocked answer" end the build for an unexplained push, and make the unanswered case of "A dead service" check the head before it recovers. Run `$janissary/scripts/run.mjs check-diff`.
2. In "Accept or relaunch" of `ai/tasks/feature/review-pull-request/service.md`, say what happens to a reviewer that pushed. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/pull-request-review.md`, describe the exception in the review service and review cycle sections. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is playbook, guideline, and spec text only, and is verified by reading it.

## Out of scope

- The other entry in the pull request backlog.
- What a review does when it finds a push. It already stops and records nothing.
- A push made while no review is running, when the next step is a repair or an update rather than a review.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read "Run a review service" and follow four cases: a blocked answer after the head moved, a blocked answer that says a reviewer pushed while the head didn't move, a blocked answer for a reviewer that couldn't be launched, and a dead service that left a new commit. Only the third repeats the review. The fourth continues only when the new commits touch the review backlog alone. A path that takes any other new commit as the next request's head means the edit is incomplete.
3. Search both builds for a retry rule of their own. Finding one means the policy has a second home.

# Give an unexplained push one fixed reason in a blocked review answer

**Complexity: 1/10** — ~4 added lines, 2 playbook files, 3 requirements (p=3.38)

## Goal

A build ends at once when a review service reports an unexplained push, and repeats the review after any other blocked answer. The service has no fixed wording for the push, so the build has to interpret a free-text reason. One literal reason, written by the service and matched by the caller, settles it.

## Requirements

1. A service whose request met a push it didn't make, or a reviewer that reported a push, answers `Status: blocked — unexplained push: <detail>`. Entry: "the service's answer format defines no fixed reason for a push".
2. The caller treats a blocked answer as an unexplained push only when its status line starts with those words. Entry: "must tell an unexplained push from any other blocked review by interpreting free-text reasons".
3. A published head that differs before the reviewers start, which can be a slow GitHub update, never gets that reason. Entry: "A slow GitHub update reported as a moved head would end a long build for nothing".

## Design decisions

- The reason is defined once, under "A blocked request" in the service file. `task.md` doesn't change, so a one-time review stays as it is ([Assumptions](#assumptions) 1).
- The definition covers any commit the service didn't push that reached the branch during the request, and names today's two checks as what shows it. A later check can use the same reason.
- The push reason wins when a request is blocked for two causes, because repeating the review would hide the push.

## Preserved behavior

None found

## Assumptions

1. A one-time review hands back a free-text reason, at `ai/tasks/feature/review-pull-request/task.md:231` "hands back `Status: blocked` with the reason".
2. The published head matched before the reviewers started, so a later difference is a real move, at `ai/tasks/feature/review-pull-request/task.md:228` "still gives the `HEAD` you recorded".
3. A head that is still wrong after an ordinary block is caught by the caller's own check before the repeat, at `ai/guidelines/harness-delegation.md:129` "**Account for the head first.**"

## Existing functionality

1. The blocked answer to extend, at `ai/tasks/feature/review-pull-request/service.md:114` "### A blocked request".
2. The caller's two outcomes, at `ai/guidelines/harness-delegation.md:133` "**A blocked answer** leaves the service running."

## Implementation steps

1. In `ai/tasks/feature/review-pull-request/service.md`, define the reason and when to use it under "A blocked request". Run `$janissary/scripts/run.mjs check-diff`.
2. In `ai/guidelines/harness-delegation.md`, match that reason under "A blocked answer" in place of the described cases. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/pull-request-review.md`, describe the fixed reason under "Review service". Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is playbook, guideline, and spec text only, and is verified by reading it.

## Out of scope

- A foreign commit that a review rebases onto while it pushes its findings, which is its own backlog entry.
- The wording of a one-time review's blocked reason.
- The other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read "A blocked request" in `service.md` and "A blocked answer" in `ai/guidelines/harness-delegation.md`. The literal words must be identical. Follow three cases: a reviewer that pushed while the head looks right and a head that moved during the review must both end the build, and a slow GitHub update before the reviewers start must lead to one repeat. Any case that needs the caller to interpret the detail means the edit is incomplete.
3. Confirm that `ai/tasks/feature/review-pull-request/task.md` isn't in the diff.

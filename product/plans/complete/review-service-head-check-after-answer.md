# Check the branch's head after every review service answer

**Complexity: 1/10** — ~3 changed lines, 1 guideline file, 5 requirements (p=3.44)

## Goal

A build checks for commits it can't account for only before it requests a review. A commit that lands right after the review service pushes its findings is pulled into the build's checkout, and the next decline or repair makes it part of a head the build accepts. The build should make the same check when an answer arrives, before it takes in anything, so the commit ends the build and is reported.

## Requirements

1. The build checks the remote head after every review service answer, before it resynchronizes. Caller's guidance: "run the \"Account for the head first\" check after a service's answer too, before resynchronizing".
2. After an answer that pushed, the remote head must equal the answer's `Head SHA`. Caller's guidance: "the remote head must equal the answer's Head SHA".
3. After an answer that pushed nothing, the remote head must equal the request's head. Caller's guidance: "or the request's head when it pushed nothing".
4. Any other head ends the build, and the report names each unexplained commit, as before a request. Entry: "is taken into the build without being reported".
5. Every other delegated step stays as it is. Caller's guidance: "Keep the scope to the review service".

## Design decisions

- The rule stays in one paragraph, "Account for the head first". Its list of heads the build can account for already gives the right head after an answer, so the paragraph only gains the second moment and states the result for an answer ([Assumptions](#assumptions) 1). "Wait for the answer" points to it at the place where the build acts.
- The check covers an answer that a dead service hands in through its terminal event, because that report answers the request too. The case with no answer keeps its own rule.
- "Resynchronize your checkout" isn't changed, because every delegated step uses it ([Assumptions](#assumptions) 3).
- Neither build is edited, because both take the handling of an answer from the guideline ([Existing functionality](#existing-functionality) 3).

## Preserved behavior

None found

## Assumptions

1. An answer's `Head SHA` is the service's own push and reads `none` when it pushed nothing, at `ai/tasks/feature/review-pull-request/service.md:102` "describe this request's own push, and read `none` and `no` when it pushed nothing".
2. A resynchronization takes in whatever is on the branch, at `ai/guidelines/harness-delegation.md:94` "Run `git pull --ff-only origin <branch>`. When it succeeds, you're done."
3. The exceptions for a review service apply to no other step, at `ai/guidelines/harness-delegation.md:111` "to no other delegated step", from Requirement 25 at `product/plans/complete/pull-request-review-service-mode.md:35` "Every delegated step that is not a review still launches a fresh child".

## Existing functionality

1. The head check, at `ai/guidelines/harness-delegation.md:129` "**Account for the head first.**"
2. The handling of an answer, at `ai/guidelines/harness-delegation.md:131` "**Wait for the answer.**"
3. The builds' pointers to that section, at `ai/tasks/feature/build-a-feature.md:154` "judge its answer" and `ai/tasks/feature/build-a-complex-feature.md:11` "judge its answer".

## Implementation steps

1. In "Run a review service" of `ai/guidelines/harness-delegation.md`, extend "Account for the head first" to run after every answer, and have "Wait for the answer" call for it before the resynchronization. Run `$janissary/scripts/run.mjs check-diff`.
2. In the review service section of `product/specs/pull-request-review.md`, say that the workflow checks the branch after each answer too. Run `$janissary/scripts/run.mjs check-diff`.
3. After the push, correct the pull request description's paragraph that says the check runs only before every review request.

## Tests

None. The change is guideline and spec text only, and is verified by reading it.

## Out of scope

- The build's own push that is rejected because the branch advanced. It has its own backlog entry.
- A commit that lands after the check that follows an answer, while no review is running.
- The other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read "Run a review service" and follow three answers: one that pushed findings, with the remote head at its `Head SHA`; the same one with another commit on top; and one that pushed nothing, with a new commit on the branch. Only the first goes on to resynchronize. The other two end the build and name the commit. A path that pulls before the check means the edit is incomplete.
3. Confirm that "Resynchronize your checkout" and both builds are unchanged, so no other delegated step gets the check.

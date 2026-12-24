# Send a review once more when its service ends with a blocked answer

**Complexity: 1/10** — ~3 added lines, 1 guideline file, 3 requirements (p=3.15)

## Goal

A review service run can complete with `Status: blocked — <reason>` instead of answering through `progress`. The delegation guideline then treats the review as unanswered and allows three relaunches. It should count as a blocked answer, so the review is sent once more and a lasting blocker is reported with its real reason.

## Requirements

1. A run that completes with a blocked envelope has answered the request its caller is waiting for. Entry: "succeeded as a delegation and reports a blocker".
2. That review is sent once more, through a new service because the old one is gone. Entry: "instead of being sent once more".
3. A repeat that is blocked too ends in the reported blocker, whichever way either answer arrived. Entry: "can start up to three more services before it reports the blocker".

## Design decisions

- The rule is one new case under "A dead service" in the guideline, which sends the reader to "A blocked answer" for the retry limit ([Assumptions](#assumptions) 1). The limit stays stated there alone.
- The unanswered case then covers only a run that ended without either kind of answer.

## Preserved behavior

None found

## Assumptions

1. A blocked review is sent once more, at `ai/guidelines/harness-delegation.md:131` "Send the same review once more, with a new ID and the branch's current remote head".
2. A child can complete as blocked before it reads the service rules, at `ai/guidelines/harness-delegation.md:49` "complete at once with `Status: blocked — checkout is not at <SHA>`".

## Existing functionality

1. The cases to extend, at `ai/guidelines/harness-delegation.md:133` "**A dead service** is one whose terminal event arrives before you stopped it".

## Implementation steps

1. In `ai/guidelines/harness-delegation.md`, add the blocked case under "A dead service" and narrow the unanswered case. Run `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/pull-request-review.md`, say that a service that ends with a blocked answer is handled as a blocked review, and that only one that dies without answering is replaced up to three times. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is guideline and spec text only, and is verified by reading it.

## Out of scope

- The other entries in the pull request backlog, including which blocked reasons deserve a repeat and the copies of the policy in both feature builds.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read "Run a review service" in `ai/guidelines/harness-delegation.md` for a service that completes as blocked on its first request, and whose replacement does the same. The build must report the blocker after the second. A path that reaches "Recover from a failed delegation" means the edit is incomplete.

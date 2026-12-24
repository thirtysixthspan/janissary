# Accept a blocked review answer that has no request ID

**Complexity: 1/10** — ~2 added lines, 1 guideline file, 2 requirements (p=2.89)

## Goal

A review service that finds no usable ID in a request answers `Status: blocked` without a `Request:` line. The delegation guideline tells the caller to ignore any answer without the expected ID, so the build waits for an answer that never comes. The caller should take that answer as the blocked answer to the request it is waiting for.

## Requirements

1. A blocked answer from the service with no `Request:` line answers the request the caller is waiting for. Entry: "leaves the build waiting with no answer it will accept".
2. The caller handles it as any other blocked answer: one repeat under a new ID, then a reported blocker. Entry: "neither side has a step that ends the wait".

## Design decisions

- The rule is one exception where the caller matches answers by ID. It sends the reader to "A blocked answer" for the repeat limit, which stays stated there alone.
- The match is safe without an ID because only one request is ever waiting ([Assumptions](#assumptions) 1).
- The service's own text stays as it is. It can't echo an ID it couldn't read ([Assumptions](#assumptions) 2).

## Preserved behavior

None found

## Assumptions

1. Only one request waits at a time, at `ai/guidelines/harness-delegation.md:127` "Send one request at a time".
2. The service leaves the line out, at `ai/tasks/feature/review-pull-request/service.md:116` "When the message had no usable ID, leave out the `Request:` line."

## Existing functionality

1. The matching rule to extend, at `ai/guidelines/harness-delegation.md:129` "**Wait for the answer.**".
2. The repeat and its limit, at `ai/guidelines/harness-delegation.md:131` "**A blocked answer** leaves the service running."

## Implementation steps

1. In `ai/guidelines/harness-delegation.md`, add the exception to "Wait for the answer". Run `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/pull-request-review.md`, say under "Review service" that a blocked answer to a message without a usable ID carries none, and that the caller takes it as the answer it is waiting for. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is guideline and spec text only, and is verified by reading it.

## Out of scope

- A time limit on a single request.
- The other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read "Run a review service" in `ai/guidelines/harness-delegation.md` for a launch whose `context` leaves out the first request's ID. The blocked answer must lead to one repeat under a new ID, and a second one to a reported blocker. A path where the caller still ignores the answer means the edit is incomplete.

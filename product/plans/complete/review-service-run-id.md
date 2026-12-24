# Name the recipient's run ID in every message to a review service or its reviewers

**Complexity: 2/10** — ~8 added lines, 3 instruction files, 4 requirements (p=3.79)

## Goal

A review service and its reviewers answer through the `harness` tool, which needs their own run ID. They learn it once, from the run note on their first prompt, so a compacted conversation can lose it and leave the whole build waiting. The sender already holds that ID, so each later message should carry it.

## Requirements

1. Each later review request to the service names the service's run ID. Entry: "Neither carries the recipient's run ID, although the sender holds it."
2. The stop message names the service's run ID. Entry: "a stop needs the same ID for `complete`."
3. Each later message a service sends a reviewer names that reviewer's run ID. Entry: "A lost reviewer leaves its service waiting the same way."
4. A service or reviewer that no longer has its run note answers with the ID in the message. Entry: "has no stated way to recover its own run ID, which it needs to answer any later request."

## Design decisions

- The ID travels as a last field, `run: <run ID>`, on the one-line request and on the stop line. The request stays one short line and still never repeats the `execute` invocation. This adds a field to the line that Requirement 14 of `product/plans/complete/pull-request-review-service-mode.md` describes, "with a request ID and the expected head commit". That completed plan stays as it is, and this one records the addition.
- The first request carries no `run:` field, because its sender doesn't have the ID before the launch and the run note on the same prompt gives it ([Assumptions](#assumptions) 1).
- `service.md` says what the field means to the service, `shared.md` says what it means to a reviewer, and the delegation guideline says what the caller puts in it. Both builds only link to the guideline, so they don't change.
- `src/harness/delegation/` doesn't change.

## Preserved behavior

1. A follow-up prompt is delivered exactly as its sender wrote it. The server must never add the run note to it. Pinned by `src/harness/delegation/delivery.test.ts:105` "names the receipt run ID in the launched first prompt and queues follow-ups verbatim".

## Assumptions

1. The run note is added to the first prompt only, at `src/harness/delegation/delivery.ts:38` "The child is never told its run ID any other way" and `:74` `record.delivery.prompts.push(prompt)`.
2. A `progress` or `complete` call with no run ID is refused, at `src/harness/delegation/tool.ts:93` `if (!nonblank(args.runId)) return invalidArgs(HARNESS_ERROR.runId);`.
3. The caller keeps the service's run ID, at `ai/guidelines/harness-delegation.md:119` "Keep the run ID."
4. The service keeps each reviewer's run ID, at `ai/tasks/feature/review-pull-request/service.md:55` "Keep each reviewer's run ID."

## Existing functionality

1. The request line as the service reads it, at `ai/tasks/feature/review-pull-request/service.md:12` `review <PR number>`, and the stop line at `:18` "on a line of its own ends the service".
2. The request line as the caller sends it, at `ai/guidelines/harness-delegation.md:124` `review 232 scope: range 1a2b3c4..5d6e7f8`, and the stop line at `:142` "Send `service: stop`".
3. The list of what a later message to a reviewer holds, at `ai/tasks/feature/review-pull-request/service.md:65` "It holds the request's ID and `head:` SHA".
4. The reviewer's side of that message, at `ai/tasks/feature/review-pull-request/shared.md:31` "Each gives a request ID", and its answer rule at `:43` "Return every result with the `harness` tool's `progress` action."

## Implementation steps

1. In `ai/tasks/feature/review-pull-request/service.md`, add the field to the request line and the stop line, define it beside the other fields, and add the reviewer's run ID to "Send a later request". Run `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/review-pull-request/shared.md`, say under "Answer a later request" that each later prompt gives the reviewer's run ID, and that results go back under it. Run `$janissary/scripts/run.mjs check-diff`.
3. In `ai/guidelines/harness-delegation.md`, add the field to the example request and the stop message under "Run a review service", and say which ID it holds and why. Run `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/pull-request-review.md`, add the run ID to the request and stop messages under "Review service", and say what it is for. Run `$janissary/scripts/run.mjs check-diff`.
5. After the push, correct the pull request description: the request line in "What" and in the later-review example, the stop message, and each `service.md` line anchor that step 1 moved.

## Tests

None. The change is playbook, guideline, and spec text only, and is verified by reading it.

## Out of scope

- An agent that loses its run note while it still works on its first request. No later message has reached it by then.
- Any change to the run note or to follow-up delivery in `src/harness/delegation/`.
- A single definition of the message format for both sides, which is its own entry in the pull request backlog.
- The other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read "Requests" and "Stop" in `service.md` as a service that kept none of its first prompt and gets a review request, then a stop. Each message must hold the ID that its `progress` or `complete` call needs.
3. Read "Send a later request" in `service.md` with "Answer a later request" in `shared.md` as a reviewer in the same state. The message must hold the reviewer's own ID, not the service's.
4. Compare the request and stop lines in `service.md`, `harness-delegation.md`, and the pull request description. A field missing from one of them, or in a different order, means the edit is incomplete.

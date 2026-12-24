# Count a reviewer's result that has no Request line as an attempt

**Complexity: 1/10** — 1 changed line, 1 playbook file, 2 requirements, 4 scenarios (p=3.40)

## Goal

A review service ignores a reviewer's progress event that has no `Request:` line, so that a status note costs nothing. A real result that lacks the line is ignored too. The reviewer has ended its turn by then, so the service waits for it until the 24-hour deadline. This fix ignores only status notes, and lets a result without the line use one of the reviewer's attempts.

## Requirements

1. An event with no `Request:` line that holds a result is an incomplete result and uses one attempt. Work item: "the service waits for it until the 24-hour deadline instead of using one of its attempts".
2. A status note with no `Request:` line is still ignored and uses no attempt. Caller's guidance: "only a note is ignored".

## Design decisions

- A `Dimension:` or `End of analysis:` line shows that an event holds a result. Either one is enough, so a result cut off at one end still counts ([Existing functionality](#existing-functionality) 1).
- The rule only calls the result incomplete. The list of what uses an attempt already covers an incomplete result, so it doesn't change ([Existing functionality](#existing-functionality) 2).
- The spec stays as it is, because its wording is still right ([Assumptions](#assumptions) 2).
- This narrows requirement 4 of `review-service-eight-minor-points.md`. That plan stays as it is, as a record of its time.

## Preserved behavior

None found

## Assumptions

1. A reviewer ends its turn after it returns a result, so nothing more comes from it, at `ai/tasks/feature/review-pull-request/shared.md:43` "Then end your turn and wait."
2. The spec already separates the two cases, at `product/specs/pull-request-review.md:35` "One that fails, or returns an incomplete result, is replaced by a fresh one" and "A status note from a reviewer isn't a result and uses no attempt."

## Existing functionality

1. The first and last lines of every result, at `ai/tasks/feature/review-pull-request/shared.md:157` "Dimension: <your task's file name without .md>" and `ai/tasks/feature/review-pull-request/shared.md:168` "End of analysis: <your task's file name without .md>".
2. The attempt an incomplete result uses, at `ai/tasks/feature/review-pull-request/service.md:75` "its result is incomplete", and the relaunch that follows, at `ai/tasks/feature/review-pull-request/service.md:77` "then launch the reviewer fresh for this request".

## Implementation steps

1. In the second paragraph of “Accept or relaunch” in `ai/tasks/feature/review-pull-request/service.md`, define a status note as an event with none of the lines that mark a result or a blocked answer, and say that a result without its `Request:` line is incomplete. Keep it one paragraph, so no line anchor moves. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is playbook text and is verified by reading it.

## Out of scope

- A time limit for each request, which the pull request's own plan leaves out on purpose.
- The reviewer's own rules in `shared.md`, which already require the `Request:` line.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read “Accept or relaunch” in `service.md` for four events with no `Request:` line. "Halfway through the files" is ignored. A full result, and one cut off before its `End of analysis:` line, each use one attempt and lead to a relaunch. `Status: blocked — <reason>` uses one attempt, as before. A result that is still ignored means the fix is incomplete.

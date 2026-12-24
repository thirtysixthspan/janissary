# Correct eight minor points in the review service text

**Complexity: 2/10** — ~5 added lines, 3 playbook files, 9 requirements (p=4.19)

## Goal

The review service text has eight small faults that can mislead an agent or a reviewer. The worst costs a healthy reviewer its run when it sends a status note, and another tells a build never to launch a new service when the old one is gone. This fix corrects the files and brings the pull request description in line with them.

## Requirements

1. The description says that a review whose findings can't be pushed is blocked, and that the findings travel in the answer and the final report. Entry: "the description omits the blocked answer for findings that can't be pushed".
2. The description says that a compacted service can lose its feature-map facts, goes on without them, and says so in its answer. Entry: "the description omits feature-map facts lost to compaction".
3. A service reviewer is told to send no interim progress. Entry: "a reviewer isn't told to send no interim progress".
4. A service ignores a reviewer's progress event that has no `Request:` line and isn't blocked, and it uses no attempt. Caller's guidance: "rather than counting it as a failed attempt".
5. The single-feature build no longer forbids a new launch for a follow-up review, and leaves a dead service to the guideline. Caller's guidance: "drop the ban and let the item defer to the guideline's dead-service rule".
6. The spec gives the one-hour limit to a one-time delegated review only. Entry: "the spec still gives delegated reviews a one-hour limit".
7. The service file gives the main task its full path at every mention. Entry: "the service file names the main task by its bare file name".
8. The section with a service reviewer's rules has a title that covers its first request too. Entry: "the section “Answer a later request” also governs the first request".
9. The five named fix plans have a `path:line` anchor for every assumption and existing mechanism. Entry: "five fix plans lack line anchors".

## Design decisions

- The section in `shared.md` becomes "Work as a service reviewer". Implementation step 3 of the pull request's own plan names the old title, at `product/plans/complete/pull-request-review-service-mode.md:131` "Add a section, `Answer a later request`". That plan and the fix plans that quote the old title, `review-service-nine-minor-points.md` and `review-service-run-id.md`, stay as they are, as records of their time. This plan records the new name, and it replaces the decision in `review-service-nine-minor-points.md` to keep the old one.
- The reviewer's rule goes beside its other rules for returning a result, and the service's rule beside the other results it ignores. A blocked answer without a `Request:` line still uses an attempt, because the reviewer has stopped.
- The build's item points to "Run a review service" and doesn't restate when a new service starts ([Existing functionality](#existing-functionality) 3).
- The existing line anchors in the five plans are refreshed along with the missing ones, because a plan with some lines from an older text and some from the current one would mislead.
- The description is corrected after the push, so it never describes text that isn't on the branch.

## Preserved behavior

None found

## Assumptions

1. The run note invites a status note, at `src/harness/delegation/delivery.ts:41` "Report progress with the janissary harness tool's".
2. A one-time delegated review still has one hour, at `ai/tasks/feature/review-pull-request/task.md:205` "A delegated review has one hour itself, counted from its own launch."
3. A mention of `task.md` always needs its full path, at `ai/guidelines/task-modules.md:20` "Always give `task.md` its full path".

## Existing functionality

1. The rule for a push of findings that fails, at `ai/tasks/feature/review-pull-request/service.md:97` "makes the request blocked, never `complete`", and the caller's side, at `ai/guidelines/harness-delegation.md:133` "Put each one that never reaches the pull request backlog in your final report, in full."
2. The rule for lost feature-map facts, at `ai/tasks/feature/review-pull-request/service.md:37` "go on without them and never export the map again".
3. The rule for a dead service, at `ai/guidelines/harness-delegation.md:140` "Start a new service at the next review."
4. The results a service ignores, at `ai/tasks/feature/review-pull-request/service.md:69` "Ignore a result with an earlier request's ID".

## Implementation steps

1. In `ai/tasks/feature/review-pull-request/shared.md`, rename the section, update the link to it, and add the rule against interim progress. In `ai/tasks/feature/review-pull-request/service.md`, update both mentions of the section, ignore a status note under "Accept or relaunch", and give `task.md` its full path throughout. Run `$janissary/scripts/run.mjs check-diff`.
2. In Step 8 item 3 of `ai/tasks/feature/build-a-feature.md`, replace the ban on a new launch with a pointer to the guideline. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/pull-request-review.md`, correct the one-hour statement under "Unreviewed dimensions", and say under "Review service" that a status note uses no attempt. Run `$janissary/scripts/run.mjs check-diff`.
4. Add and refresh the anchors in the five fix plans. Run `$janissary/scripts/run.mjs check-diff`.
5. After the push, correct the description: the two omissions, the section's title, and the verification steps they touch. Recheck every line anchor in it. This step changes no file, but `$janissary/scripts/run.mjs check-diff` must already be green.

## Tests

None. The change is playbook, spec, and plan text and a description, and is verified by reading it.

## Out of scope

- The run note's own text, which every delegated child gets.
- Any change to a one-time review.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Search `ai/`, `product/specs/`, and the description for "Answer a later request", and `service.md` for `task.md` without its folder. Finding either means a mention was missed.
3. Read "Accept or relaunch" in `service.md` for a reviewer that sends "halfway through the files" and then its result. The note must use no attempt and cancel nothing.
4. Read Step 8 item 3 of `build-a-feature.md` for a service that died after its last answer. It must lead to a new service, not to a message sent to the ended run.
5. Open each anchor in the five fix plans. The quoted text must be on the named line.

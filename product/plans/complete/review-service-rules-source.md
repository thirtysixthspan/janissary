# Tell a compacted review service where its rules come from in every later request

**Complexity: 2/10** — ~4 added lines, 3 instruction files, 3 requirements (p=3.50)

## Goal

A review service takes its rules from `master`, but it is told so only at launch and in the rules themselves. A compaction can drop both, and the service's checkout then holds the reviewed branch's own copy of those rules. Each later request should say where the rules come from, in words that make sense to an agent that remembers none of them.

## Requirements

1. Each later review request tells a service whose conversation was compacted to reread the review task from `master`, or from the installation when `master` has no copy, and never from its checkout. Entry: "names no rule file and no source for the rules."
2. A compacted service that follows the request reaches the service's own rules, not the one-time review. Caller's guidance: "check that a compacted agent following the field really gets there."
3. The request stays one line. Caller's guidance: "Keep the request one line".

## Design decisions

- The source travels as a last field, `rules:`, on the later request line. It adds a field to the line that Requirement 14 at `product/plans/complete/pull-request-review-service-mode.md:24` describes, "with a request ID and the expected head commit". The line still never repeats the `execute` invocation. That completed plan stays as it is, and this one records the addition.
- The field names `task.md`, not `service.md`, because `task.md` is the module's only entry point ([Assumptions](#assumptions) 1).
- The field also says that the agent is a delegated `service: start` run. The request line has no `service:` argument, so an agent that reread `task.md` without that fact would review once and finalize ([Assumptions](#assumptions) 2). Step 0 of `task.md` checks for the field before it checks for a `service:` argument, and doesn't ask for the run note, because a compaction can drop that too ([Assumptions](#assumptions) 3).
- The caller sends the field on every later request, because it can't tell whether the service was compacted.
- The field is defined only in "Run a review service" of the delegation guideline. `service.md` says only what the service does with it.
- The first request has no `rules:` field, because the launch `context` already gives the source ([Assumptions](#assumptions) 4).

## Preserved behavior

1. A follow-up prompt is delivered exactly as its sender wrote it. The server must never add to it or cut the new field from it. Pinned by `src/harness/delegation/delivery.test.ts:105` "names the receipt run ID in the launched first prompt and queues follow-ups verbatim".

## Assumptions

1. No guideline outside a module sends an agent to another of its files, at `ai/guidelines/task-modules.md:14` "`task.md` is the only entry point, and the rest of the module is private to it."
2. A run with no `service:` argument is a one-time review, at `ai/tasks/feature/review-pull-request/task.md:54` "With no `service:` argument, go on."
3. A delegated run is recognized by its first prompt alone, at `ai/tasks/feature/review-pull-request/task.md:57` "It is one only when its first prompt carries the run note".
4. The launch already carries the source, at `ai/guidelines/harness-delegation.md:55` "so the `context` carries the switch as well".
5. A later request puts the reviewed branch in the service's checkout, at `ai/tasks/feature/review-pull-request/service.md:29` "`git reset --hard '<head>'`".

## Existing functionality

1. The one definition of the request line, at `ai/guidelines/harness-delegation.md:124` "`review <PR number>`", with its fields explained at `:127` "`run:` is the run ID you kept from the launch."
2. The service's side of each field, at `ai/tasks/feature/review-pull-request/service.md:14` "Take it from here when your conversation was compacted".
3. The full reread after a compaction, at `ai/tasks/feature/review-pull-request/service.md:40` "reread all of them, whether or not `master` moved".
4. The switch to `master`'s copy with its fallback, at `ai/tasks/feature/review-pull-request/task.md:9` "This file comes first."

## Implementation steps

1. In "Run a review service" of `ai/guidelines/harness-delegation.md`, add the `rules:` field to the request line and explain it beside the other fields. Run `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/review-pull-request/service.md`, add a `rules:` bullet under "Requests" that says what the service does with the field. Run `$janissary/scripts/run.mjs check-diff`.
3. In Step 0 item 5 of `ai/tasks/feature/review-pull-request/task.md`, send an agent whose request has the field straight to the case that opens `service.md`, ahead of the sentence for a run with no `service:` argument. Run `$janissary/scripts/run.mjs check-diff`.
4. In "Review service" of `product/specs/pull-request-review.md`, add the source of the rules to the later request, and say what it is for. Run `$janissary/scripts/run.mjs check-diff`.
5. After the push, correct the pull request description: the request line in "What" and in the later-review example, and each `service.md` line anchor that step 2 moved.

## Tests

None. The change is playbook, guideline, and spec text only, and is verified by reading it.

## Out of scope

- The stop line. A service that gets it reads no rules and reviews nothing, so a wrong copy can't change a result.
- The messages a service sends its reviewers, which already carry the whole launch prompt.
- The other entry in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read the request line in `harness-delegation.md` as a service that remembers nothing. It must name the file, the `master` source, the fallback, and the copy to avoid. Then follow `task.md` from its top through Step 0 item 5. It must end at `service.md`, and "Requests" there must lead to "For every later request". Ending in a one-time review, or in a new launch, means the edit is incomplete.
3. Compare the request line in `harness-delegation.md` with the example in the pull request description. A field missing from one of them, or in a different order, means the edit is incomplete.

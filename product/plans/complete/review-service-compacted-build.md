# Let a compacted feature build recover its review service state

**Complexity: 2/10** — ~2 added playbook lines, 1 playbook file, 5 requirements (p=4.10)

## Goal

A feature build keeps the review service's run ID, the next request number, and the last head it can account for only in its conversation. A compaction can lose all three. The build could then start a second service, end a healthy build, or accept a stranger's commit. This fix says how to get each one back from what already exists, and when to stop.

## Requirements

1. A compacted build may call `list` and `result` to look up what it lost. Caller's guidance: "say that this lookup is allowed".
2. It recovers the service's run ID from `list`. Caller's guidance: "Prefer recovery from what already exists".
3. When it can't, it cancels the live service and replaces it. Caller's guidance: "cancel the live review service and start a new one at the next review".
4. A lost request number is replaced by an ID that can't have been used. Caller's guidance: "allow a fresh one that can't collide".
5. It rebuilds the last accounted head from reported heads and its own commits, and a head it can't rebuild is a blocker. Caller's guidance: "the build must not guess".

## Design decisions

- The rule is one paragraph at the end of “Run a review service”. That keeps the line anchors in the pull request description in place.
- The service is the live run whose latest progress starts with `Request:`, because only a review service's answers open that way and `list` gives no command or label ([Assumptions](#assumptions) 1 and 3).
- When no live run matches, every live run is cancelled, because a service that hasn't answered can't be told apart from another child. The dead-service rules then cover findings it had already pushed ([Assumptions](#assumptions) 4).
- The new request ID is a UTC timestamp, which can't match a `review-<n>` ID.
- Reported heads are ordered by ancestry, not by `updatedAt`, because `updatedAt` belongs to the run and not to its last answer.
- The checkout's `HEAD` counts only when every commit after the reported head is a `commit` entry in the reflog. A stranger's commit taken in by a pull shows as a `pull` entry, so it isn't accepted.

## Preserved behavior

None found

## Assumptions

1. `list` returns each owned run's ID, status, and latest progress, at `src/harness/delegation/run-status.ts:38` "runId: record.runId", `src/harness/delegation/run-status.ts:43` "progress: record.progress", and `src/harness/delegation/run-status.ts:59` "projectRunList".
2. `result` adds a settled run's answer, at `src/harness/delegation/run-status.ts:55` "answer: record.answer". A run stays listed after its tab closes, at `src/harness/delegation/run-registry.ts:78` "never removes the record".
3. A service's answer opens with its request's ID, at `ai/guidelines/harness-delegation.md:131` "whose text starts with `Request: <ID>`".
4. A dead service's unreported push is accepted only when it changes the backlog alone, at `ai/guidelines/harness-delegation.md:139` "changes `product/backlog/pull-request.md` and nothing else".

## Existing functionality

1. The check that uses the recovered head, at `ai/guidelines/harness-delegation.md:129` "Account for the head first".
2. The rule against polling, which stays as it is, at `ai/guidelines/harness-delegation.md:76` "Never call `status` or `result`".
3. The service's own recovery, which this mirrors, at `ai/tasks/feature/review-pull-request/service.md:105` "If your conversation was compacted".

## Implementation steps

1. Add the paragraph “If your conversation was compacted” at the end of “Run a review service” in `ai/guidelines/harness-delegation.md`. Run `$janissary/scripts/run.mjs check-diff`.
2. Describe the recovery in “Review service” in `product/specs/pull-request-review.md`, in the paragraph on a service whose run ends. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is guideline and spec text and is verified by reading it.

## Out of scope

- Any change under `src/`. The pull request's own plan rules that out.
- A running service's report that has no request ID line, which is a separate backlog entry.
- Rebuilding a head taken over from a failed child that reported none. The build stops as blocked instead.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read the paragraph as a build compacted at four points: during the first review, during a repair, after its own decline push, and after a pull that took in a stranger's commit. The first three must give one next action, and the last must not account for the stranger's commit. A case that takes the remote head on trust means the fix is wrong.
3. Confirm that no line the pull request description cites in the guideline has moved.

# Let a compacted review service recover its reviewers and its request

**Complexity: 3/10** — ~26 changed playbook lines, 2 playbook files, 6 requirements (p=4.80)

## Goal

A review service keeps its reviewers' run IDs and the state of the open request only in its conversation. A compaction can lose both, and a reviewer's event may be the only thing the service sees next. The service could then launch a second set of reviewers, or wait until its 24-hour deadline. This fix gives it a way back to its rules and a safe restart that needs no saved state.

## Requirements

1. A compacted service that sees only a reviewer's result learns its own run ID and where to reread its rules. Caller's guidance: "say how it gets back to its rules then".
2. A service that lost its reviewers or a request's state cancels every live run it owns. Caller's guidance: "cancel the reviewers the service still owns".
3. It then starts the open request again from its beginning with fresh reviewers. Caller's guidance: "start the current request again from its beginning with fresh reviewers".
4. With no request open, it launches fresh reviewers at the next request. Caller's guidance: "between requests, launch fresh ones at the next request".
5. A service that no longer knows the request's line answers blocked. Caller's guidance: "If it doesn't, it answers blocked, and the caller repeats the review once".
6. A service that had already pushed the request's findings answers blocked and reports that push, so its caller doesn't take the commit for an unexplained push.

## Design decisions

- The service gives each reviewer a fixed `Caller:` line, and the reviewer copies it into its result. The event and `list` carry only text a run reported, so a reviewer has to bring the pointer back ([Assumptions](#assumptions) 1 and 2).
- The line and all recovery rules live in one new section at the end of `service.md`. `shared.md` only tells the reviewer where to put the line. The end of the file keeps the line anchors in the pull request description in place.
- The service cancels and restarts instead of matching runs to dimensions, because `list` doesn't name a run's dimension ([Assumptions](#assumptions) 1).
- A restart follows the steps for a later request, even for the first one, because those steps reset the clone.
- The service recognizes its own push by its clone's reflog. It never pulls after a request's head is confirmed, and each later request starts with a reset, so a `commit` entry on top is its own ([Assumptions](#assumptions) 3).

## Preserved behavior

None found

## Assumptions

1. `list` returns each owned run's ID, status, and latest progress, but no dimension or command, at `src/harness/delegation/run-status.ts:38` "runId: record.runId" and `src/harness/delegation/run-status.ts:59` "projectRunList".
2. A progress event holds only that status view, at `src/harness/delegation/tool.ts:137` "projectRunEvent".
3. A later request resets the clone, at `ai/tasks/feature/review-pull-request/service.md:30` "git reset --hard '<head>'". `git reset --hard` adds a reflog entry even when `HEAD` doesn't move, which a scratch repository confirmed.
4. After an answer, the caller expects the branch at the answer's `Head SHA`, at `ai/guidelines/harness-delegation.md:129` "it must be the answer's `Head SHA`".
5. The caller takes a blocked answer with no `Request:` line as the answer it is waiting for, at `ai/guidelines/harness-delegation.md:131` "it found no usable ID in your message".

## Existing functionality

1. The `rules:` field gives a compacted service its rules when a new request arrives, at `ai/guidelines/harness-delegation.md:124` "if your conversation was compacted, first reread".
2. The full reread after a compaction, at `ai/tasks/feature/review-pull-request/service.md:41` "reread all of them, whether or not `master` moved".
3. The caller's one repeat of a blocked review, at `ai/guidelines/harness-delegation.md:133` "send the same review once more".

## Implementation steps

1. In `ai/tasks/feature/review-pull-request/service.md`, add “If your conversation was compacted” at the end, with the `Caller:` line, the test for lost state, and the recovery cases. Add the line to what “Launch a reviewer” and “Send a later request” give a reviewer. Run `$janissary/scripts/run.mjs check-diff`.
2. In “Work as a service reviewer” in `ai/tasks/feature/review-pull-request/shared.md`, have the reviewer copy the line after the envelope. Run `$janissary/scripts/run.mjs check-diff`.
3. In “Review service” in `product/specs/pull-request-review.md`, describe the recovery. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is playbook and spec text and is verified by reading it.

## Out of scope

- Any change under `src/`, such as a label on each run in `list`. The pull request's own plan rules that out.
- Recovering a feature build's own state after a compaction, which is a separate backlog entry.
- A service that lost everything and gets only a terminal event from a failed reviewer. That event carries no `Caller:` line, so the service learns its rules from the next reviewer's result.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read `service.md` and `shared.md` as a service compacted at five points: with reviewers running, after its push but before its answer, between requests, after the stop line, and with the request's line lost. Each must lead to one case and one next action. A case that leaves old reviewers running, or reports `Pushed: no` after a push, means the fix is incomplete.
3. Confirm that the lines the pull request description cites in `service.md` haven't moved.

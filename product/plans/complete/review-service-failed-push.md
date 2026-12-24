# Answer a review whose findings can't be pushed as blocked

**Complexity: 1/10** — ~4 added lines, 2 playbook files, 3 requirements (p=3.38)

## Goal

A review service whose push of its findings fails has no defined answer status. It can answer `Status: complete` with `Pushed: no`, which is also the envelope of a clean review, so the build moves on. The next request then resets the clone and deletes the only copy of the findings. A failed push should be a blocked answer that carries the findings.

## Requirements

1. A service answers a request whose push finally failed with `Status: blocked — <reason>`, never `complete`. Entry: "Nothing says which `Status:` a failed push gets".
2. That answer holds every unpushed backlog entry in full. Entry: "The only copy is lost when the service resets its clone or is stopped".
3. The caller's final report holds each of those entries that never reached the pull request backlog. Entry: "nobody can recover them afterwards".

## Design decisions

- The status rule goes in "A blocked request" in the service file, because a failed push is a reported outcome in `task.md` and not a stop ([Assumptions](#assumptions) 1). `task.md` doesn't change, so a one-time review stays as it is.
- The caller repeats the review once, as after any other blocked answer. The guideline gains only what to do with the entries, and the retry rule stays stated there alone.

## Preserved behavior

None found

## Assumptions

1. A failed push is reported and doesn't stop the review, at Step 5 of `ai/tasks/feature/review-pull-request/task.md` "leave the local commit intact and report the failure".
2. The next request drops the local commit, at `ai/tasks/feature/review-pull-request/service.md:32` "`git reset --hard '<head>'`".

## Existing functionality

1. The blocked answer to extend, at `ai/tasks/feature/review-pull-request/service.md:114` "### A blocked request".
2. The caller's repeat and its limit, at `ai/guidelines/harness-delegation.md:133` "**A blocked answer** leaves the service running."

## Implementation steps

1. In `ai/tasks/feature/review-pull-request/service.md`, say under "A blocked request" that a push that finally failed is blocked too, and that the answer holds the unpushed entries. Run `$janissary/scripts/run.mjs check-diff`.
2. In `ai/guidelines/harness-delegation.md`, tell the caller under "A blocked answer" to report the entries that never reached the backlog. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/pull-request-review.md`, describe both under "Review service". Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is playbook, guideline, and spec text only, and is verified by reading it.

## Out of scope

- The status of a one-time delegated review whose push fails.
- The other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read Step 5 of `ai/tasks/feature/review-pull-request/task.md`, then "A blocked request" in `service.md` and "A blocked answer" in `ai/guidelines/harness-delegation.md`, for a service whose third push is rejected. The answer must be blocked and hold the entries, and the caller must repeat the review once. A path where the build goes on as if the review were clean, or where the entries are in no answer or report, means the edit is incomplete.
3. Confirm that `ai/tasks/feature/review-pull-request/task.md` isn't in the diff.

# State the missing time limit in the pull request description

**Complexity: 1/10** — description text only, 0 production lines and files, 3 requirements (p=2.56)

## Goal

The description of pull request 2723 explains what a build gains from keeping its review agents open and leaves out the main cost. No single review in a service has a time limit, so one stuck reviewer can hold up a build until the 24-hour deadline. A reader should learn this from the description, so that a long wait isn't taken for a fault.

## Requirements

1. The description says that a review request to a service has no time limit of its own. Backlog entry: "The pull request description never says that a service review has no time limit of its own".
2. The description says that the service and its reviewers each get 24 hours, and that the one-hour and twelve-minute limits now hold only for a one-time review. Backlog entry: "It doesn't say that the reviewers get that deadline too, that the shorter limits no longer apply in service mode".
3. The description says what happens when a review hangs. Backlog entry: "or what happens when a review hangs".

## Design decisions

- Only the description changes. The spec and the instruction files already state the deadlines correctly ([Assumptions](#assumptions) 1 to 3).
- No limit for a single request is added, because the original plan leaves it out on purpose ([Assumptions](#assumptions) 4).
- The new paragraph follows the one on what a service saves, so the cost stands beside the benefit.
- The description is edited after the push, so it never describes work that isn't on the branch.

## Preserved behavior

None found

## Assumptions

1. The service runs for up to 24 hours, at `ai/guidelines/harness-delegation.md:116` "`timeoutMs: 86400000`, the 24-hour maximum. No timer limits a single request."
2. Its reviewers get the same deadline, at `ai/tasks/feature/review-pull-request/service.md:59` "`timeoutMs: 86400000`, in place of the twelve minutes."
3. The spec says the same, at `product/specs/pull-request-review.md:33` "no single request has a time limit of its own".
4. The missing limit is deliberate, at `product/plans/complete/pull-request-review-service-mode.md:78` "goes unnoticed until that deadline" and `:148` "A time limit on a single review request."
5. A one-time review keeps the shorter limits, at `ai/tasks/feature/review-pull-request/task.md:205` "Set `timeoutMs: 720000`, twelve minutes" and "A delegated review has one hour itself".
6. A run that reaches its deadline ends, at `ai/guidelines/harness-delegation.md:40` "settles `timed_out`". The build then replaces the service, at `:139` "start a new service with that review as its first request".

## Existing functionality

1. The description's **What** section already covers the end of a dead service. Its rule is at `ai/guidelines/harness-delegation.md:135` "**A dead service** is one whose terminal event arrives before you stopped it".

## Implementation steps

1. Remove the resolved entry from `product/backlog/pull-request.md`, leave the other entries unchanged, and run `$janissary/scripts/run.mjs check-diff`. Commit and push.
2. Add one paragraph to **What** in the description, after the one that starts "A feature build reviews its pull request several times", that meets the three requirements. Leave the rest of the description as it is, and run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. No code changes, and the description is verified by reading it against the guideline and the spec.

## Out of scope

- A time limit on a single review request, or any other change to a deadline.
- The one-hour statement in the spec's "Unreviewed dimensions", which another backlog entry covers.
- The other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read the new paragraph beside `ai/guidelines/harness-delegation.md:116` and `ai/tasks/feature/review-pull-request/service.md:59`. A missing reviewer deadline, or a claim that a hung review is noticed earlier, means the edit is wrong.
3. Compare the description before and after the edit. A difference other than the one added paragraph is a mistake.

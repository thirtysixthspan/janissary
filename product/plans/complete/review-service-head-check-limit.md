# State the limit of the head check in the pull request description

**Complexity: 1/10** — description text only, 0 production lines and files, 2 requirements (p=2.35)

## Goal

The description of pull request 2723 says that a person who pushes to the branch between two reviews ends the whole build. The head check doesn't promise that. It accepts the last head a child reported, so a commit that a repair or another delegate builds on passes unnoticed. A reviewer should read what the check catches and what it misses.

## Requirements

1. The description no longer says that every push between two reviews ends the build. Backlog entry: "The pull request description says that a person who pushes to the branch between two reviews ends the whole build".
2. The description says that a commit which a repair or another delegate itself builds on is not caught. Backlog entry: "a push that a repair or another delegate builds on is accepted without being noticed".

## Design decisions

- Only the description changes. The guideline states the accepted heads correctly ([Assumptions](#assumptions) 1), and so does the spec ([Assumptions](#assumptions) 3).
- The limit is worded about delegates only, not about when the check runs. It stays true if the build later checks the head at more points.
- The description is edited after the push, so it never describes work that isn't on the branch.

## Preserved behavior

None found

## Assumptions

1. The check accepts a child's reported head, at `ai/guidelines/harness-delegation.md:129` "the last `Head SHA` a child reported".
2. A repair whose push is rejected takes in the new commit, at `ai/tasks/feature/work-pull-request-issue.md:143` "run `git pull --rebase`".
3. The spec accepts a delegate's head too, at `product/specs/pull-request-review.md:37` "that one of its delegates reported".

## Existing functionality

1. The description's **What** paragraph on the head check, which already lists the accepted heads. It describes the rule at `ai/guidelines/harness-delegation.md:129` "Account for the head first".

## Implementation steps

1. Remove the resolved entry from `product/backlog/pull-request.md`, leave the other entries unchanged, and run `$janissary/scripts/run.mjs check-diff`. Commit and push.
2. In the head-check paragraph of the description, replace the claim about a push between two reviews with what the check catches, and add the limit. Leave the rest of the description as it is, and run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. No code changes, and the description is verified by reading it against the guideline.

## Out of scope

- Any change to the head check, or to how a repair handles a rejected push.
- The other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read the head-check paragraph beside "Account for the head first" in `ai/guidelines/harness-delegation.md`. A sentence that says any push between two reviews ends the build means the edit is incomplete.
3. Compare the description before and after the edit. A difference outside that paragraph is a mistake.

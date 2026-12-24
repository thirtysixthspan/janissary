# Describe the head check in the review service pull request

**Complexity: 1/10** — description text only, 0 production lines and files, 4 requirements (p=2.71)

## Goal

Pull request 2723 makes a build check the branch's head before every review request and end on a commit it can't account for. The description ties that ending only to a review that is already blocked, and says without condition that a dead service is replaced. A reviewer should learn about the stopping condition from the description, because an ordinary push between two reviews now ends a whole build.

## Requirements

1. The description says that a build checks the branch's head before every review request. Backlog entry: "The pull request description never says that a build checks the branch's head before every review request".
2. The description says which heads the build accepts, and that any other head ends the build, including one pushed between two reviews. Backlog entry: "ends on any commit it can't account for".
3. The description says that a dead service's new commits are accepted only when they build on the last known head and change the review backlog alone, and that the build ends otherwise. Backlog entry: "including one left by a service that died".
4. Verification step 7 covers both outcomes of a service that dies with a review unanswered. Backlog entry: "Someone following verification step 7 would also miss the dead-service path that ends the build."

## Design decisions

- Only the description changes. The guideline and the spec already state both rules ([Assumptions](#assumptions) 1 to 3).
- The **What** section gets one paragraph on the head check, directly after the paragraph on blocked reviews. The sentence on replacing a dead service moves into it, because its condition depends on that check.
- The description is edited after the push, so it never describes work that isn't on the branch.

## Preserved behavior

None found

## Assumptions

1. The check runs before every request, at `ai/guidelines/harness-delegation.md:129` "before every request, the first one and a repeat included".
2. A dead service's new head is accepted on a condition, at `ai/guidelines/harness-delegation.md:139` "changes `product/backlog/pull-request.md` and nothing else".
3. The spec describes both rules, at `product/specs/pull-request-review.md:41` "Any other new commit ends the build as unexplained."

## Existing functionality

1. The description's paragraph on blocked reviews, which already introduces "a push the build can't account for", and its verification step 7, "A service that dies". The description is on GitHub and has no path, so the anchors are the rules it describes, at `ai/guidelines/harness-delegation.md:133` "**A blocked answer** leaves the service running." and `:135` "**A dead service** is one whose terminal event arrives before you stopped it".

## Implementation steps

1. Remove the resolved entry from `product/backlog/pull-request.md`, leave the other entries unchanged, and run `$janissary/scripts/run.mjs check-diff`. Commit and push.
2. Edit the **What** section and verification step 7 of the pull request description, leave every other paragraph as it is, and run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. No code changes, and the description is verified by reading it against the guideline.

## Out of scope

- The other entries in the pull request backlog, including the description omissions listed among the nine minor findings.
- Any change to the head check itself.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read the description's **What** section and step 7 beside "Account for the head first" and "A dead service" in `ai/guidelines/harness-delegation.md`. A sentence that says a dead service is always replaced, or that only a blocked review can end the build on a push, means the edit is incomplete.
3. Compare the description before and after the edit. A difference outside the **What** section and step 7 is a mistake.

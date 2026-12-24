# End the build when its own push meets a stranger's commit

**Complexity: 2/10** — ~3 changed lines, 2 playbook files, 4 requirements (p=3.49)

## Goal

After a review, a build can remove declined findings from the backlog and push that commit itself. When someone else's commit makes the push fail, the complex build rebases onto it and pushes again. The next head check then sees the build's own push and accepts the commit nobody accounted for. That rejection should end the build, as it already does when the review service's own push is rejected.

## Requirements

1. A build's own push that is rejected because the remote branch advanced is an unexplained push and ends the build. Entry: "a stranger's commit that makes that push fail is rebased onto and taken in as accounted for".
2. The build doesn't pull, rebase, or retry that push. Entry: "That rebases the build's commit onto the stranger's commit".
3. Both feature builds follow the rule. Entry: "says nothing about what to do when that push is rejected".
4. The report names the stranger's commit. Entry: "Any other commit is unexplained and ends the build at once, and the report names it".

## Design decisions

- The rule goes in "Account for the head first" in the delegation guideline, which already defines an unexplained push, what the build does about one, and what the report names. Both builds link to that section ([Existing functionality](#existing-functionality) 1 and 2).
- It applies from the first review request until the build stops the service, so it still holds when a service died and the next review hasn't started a new one.
- Step 5's push rules in the complex build yield to the guideline by a link and don't repeat the rule. Their retry stays for any push outside that time ([Assumptions](#assumptions) 1).
- `build-a-feature.md` doesn't change. It gives no retry of its own, and Step 8 sends the build to the guideline before its first review ([Assumptions](#assumptions) 2).

## Preserved behavior

None found

## Assumptions

1. The complex build's declines follow Step 5's push rules, at `ai/tasks/feature/build-a-complex-feature.md:122` "use the repository's bounded rebase-and-retry policy".
2. The simple build's decline names no retry, at `ai/tasks/feature/build-a-feature.md:159` "push it to the PR head as a new commit, never amending or force-pushing".
3. A build child has its own retry rule, at `ai/tasks/feature/build-a-complex-feature.md:98` "If the remote advanced, use the repository's bounded rebase-and-retry policy".

## Existing functionality

1. The unexplained push and its report, at `ai/guidelines/harness-delegation.md:129` "Any other head is an **unexplained push**, a blocker that ends the build at once".
2. The simple build's link to the section, at `ai/tasks/feature/build-a-feature.md:154` "[Run a review service]".
3. The service's side of the same rule, under "A blocked request" in `ai/tasks/feature/review-pull-request/service.md` "**Never pull, rebase, or push again after a push of your findings is rejected because the remote branch advanced.**"

## Implementation steps

1. In "Run a review service" of `ai/guidelines/harness-delegation.md`, extend "Account for the head first" with the rule for the build's own rejected push. Run `$janissary/scripts/run.mjs check-diff`.
2. In Step 5 of `ai/tasks/feature/build-a-complex-feature.md`, have the orchestrator's push rules yield to that section. Run `$janissary/scripts/run.mjs check-diff`.
3. In the review service section of `product/specs/pull-request-review.md`, describe the behavior. Run `$janissary/scripts/run.mjs check-diff`.
4. After the push, add the rejected push to the pull request description's paragraph on the build's head check.

## Tests

None. The change is playbook, guideline, and spec text only, and is verified by reading it.

## Out of scope

- The rebase and retry of a delegated child, such as a subplan build, a repair, or an update. The pull request's plan keeps other delegated steps as they are.
- The other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read Step 6 item 2 and Step 9 item 2 of `ai/tasks/feature/build-a-complex-feature.md`, then Step 5's push rules, then "Account for the head first" in `ai/guidelines/harness-delegation.md`. A decline whose push is rejected because the branch advanced must end the build and name the commit. Follow Step 8 item 2 of `ai/tasks/feature/build-a-feature.md` to the same end. A path that rebases onto the commit means the edit is incomplete.
3. Confirm that Step 4 override 2 and `ai/tasks/feature/work-pull-request-issue.md` are unchanged, so children keep their retry.

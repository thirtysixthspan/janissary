# Verify a rejected research push after the publication preflight

**Complexity: 1/10** — 4 requirements and 2 scenarios with zero production-code lines, files, or new units (p=3.12).

## Goal

Correct item 9 of PR 2534's “How to verify” verification so a rejected-push check reaches publication instead of stopping at the preflight. The unreachable-origin setup stays as a preflight case, and a separate case uses a disposable remote whose head can be read while its writes are refused, so the guarded research commit is created locally and the rejected push is reported with the remote head unchanged.

## Requirements

1. Keep the unreachable-origin case as a preflight check (“keep the unreachable-origin case as a preflight check”): with `origin` set to a nonexistent path in a clean scratch project, publication stops before a guarded research commit exists, `HEAD` is still the recorded base, and the saved report and backlog remain locally with no push-retry offered, per `ai/tasks/research-a-product-question.md:66` (“no research commit was created”).
2. Add a separate disposable-remote case whose head can be read and whose writes are refused (“add a separate disposable remote case whose head can be read and whose writes are refused”): `git ls-remote origin master` returns the recorded original head, which is also the recorded base, the pre-publication checks in `ai/tasks/research-a-product-question.md:64` pass, and guarded research mode creates the verified commit locally.
3. Verify the rejected push three ways (“Verify that the intended commit exists locally, the remote head is unchanged, and the conversation reports the rejected push”): `git rev-parse HEAD` equals the printed verified commit and its parent is the recorded base, `git ls-remote origin master` still returns the original head, and the conversation reports the rejected push with the branch, the verified commit now at `HEAD`, its parent base, the research report path, and why publication stopped, per `ai/tasks/research-a-product-question.md:68` (“preserve the local commit unchanged”).
4. Change only the rejected-push verification block in the pull request description, after the push, leaving the title and every other paragraph exactly as written and leaving every other entry in `product/backlog/pull-request.md` byte-for-byte unchanged, with only the resolved first entry removed.

## Design decisions

- Split the current item 9 into two items: an unreachable-origin preflight item and a rejected-push item, because the proposal asks for a separate disposable-remote case and the two setups have different expected stopping points.
- Refuse writes with an executable `pre-receive` hook that exits 1 in the disposable bare remote, because reads such as `git ls-remote origin master` still return the head while the push is rejected, and removing the hook lets the guarded retry publish the same verified commit.
- Word the preflight expectation against the pre-commit stop in `ai/tasks/research-a-product-question.md:66` and the rejected-push expectation against the post-commit stop in `ai/tasks/research-a-product-question.md:68` together with guarded mode in `ai/tasks/workspace/quick-commit.md:56`, because those are the transitions the proposal names as the expected outcomes.
- Apply the description correction only after the branch push, by reading the live body, replacing only the rejected-push block, diffing the result against the captured body, and applying it with `gh pr edit --body-file`, because the description must never claim work that is not yet on the branch.

## Preserved behavior

1. A guarded publication rejected by the remote leaves the verified commit at local `HEAD`, leaves the remote head at the base, and publishes that same commit once the remote accepts writes again, pinned by “retries a rejected publication with the same verified commit once the remote accepts writes” in `scripts/pr-commit-research.test.mjs:140`, which must keep passing; the regression it guards against is a rejected push displacing, rewriting, or losing the verified local commit.

## Assumptions

1. The preflight stop creates no research commit: `ai/tasks/research-a-product-question.md:66` (“no research commit was created”) and `ai/tasks/research-a-product-question.md:66` (“`HEAD` is still the recorded base”).
2. The post-commit stop preserves the verified commit: `ai/tasks/research-a-product-question.md:68` (“preserve the local commit unchanged”) and `ai/tasks/research-a-product-question.md:68` (“the full SHA of the verified commit now at `HEAD`”).
3. Guarded push publishes only the verified commit against the current remote tip: `ai/tasks/workspace/quick-commit.md:56` (“pushes the verified SHA only while its parent is the remote `master` tip”).

## Existing functionality

1. The publication preflight in `ai/tasks/research-a-product-question.md:64` (“confirm that `origin/master` already contains the recorded base”) is the stopping point for the unreachable-origin case.
2. Guarded research mode in `ai/tasks/workspace/quick-commit.md:39` (`--research`) creates the verified commit and prints it for the push step, and `ai/tasks/workspace/quick-commit.md:59` (`--push-research`) is the guarded retry after a refusal.
3. The remote-head read in `scripts/pr-commit-research.mjs:113` (`remoteHead`) uses `git ls-remote`, so a hook-refusing bare remote still reports its head while rejecting writes.
4. The hook refusal and same-commit retry are already exercised in `scripts/pr-commit-research.test.mjs:141` (`hooks/pre-receive`), so the corrected recipe reuses a pinned mechanism instead of inventing one.

## Implementation steps

1. Ground the two replacement items in `ai/tasks/research-a-product-question.md:64`, `ai/tasks/research-a-product-question.md:66`, `ai/tasks/research-a-product-question.md:68`, `ai/tasks/workspace/quick-commit.md:56`, and `scripts/pr-commit-research.test.mjs:140`, then run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) as the build command for this documentation-only step.
2. Promote this plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove only the resolved first entry from `product/backlog/pull-request.md` leaving the other entries byte-for-byte unchanged, and run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) as the build command.
3. Publish the plan and backlog removal to `feature/research-product-question` through the pull-request publication steps, and run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) after any rebase before retrying the push.
4. After the push succeeds, read the live pull request body, replace only the rejected-push block with the unreachable-origin preflight item and the separate readable-head, refused-writes case, write the full revised body to `./temp/pr-body.md`, apply it with `gh pr edit --body-file`, and confirm by diffing against the captured body that no other paragraph changed; `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) remains the build command for the committed change and the description edit itself is verified by that body diff.

## Tests

Documentation-only change: the committed artifacts are this plan and a backlog removal, and the other artifact is live prose in the pull request body, so no new automated tests are added and no playbook wording is asserted in code. The existing case “retries a rejected publication with the same verified commit once the remote accepts writes” in `scripts/pr-commit-research.test.mjs:140` pins requirement 3 and the preserved behavior above; verify the documents by reading them against that case and the two playbooks named in the requirements.

## Out of scope

- Any code, spec, or help change: the research playbook, Quick Commit, and the guarded publication scripts already produce the transitions the corrected items describe.
- The other recorded pull-request backlog entries, including scratch-run authority labeling and source anchoring for the examples, screenshot claim, and verification outcomes.
- Any other paragraph of the pull request description, its title, and merging or closing the pull request.
- Running the full scratch harness research conversation described by the corrected items; those items are the recipe a separately run verification follows.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`), then read `ai/tasks/research-a-product-question.md:64`, `ai/tasks/research-a-product-question.md:66`, `ai/tasks/research-a-product-question.md:68`, `ai/tasks/workspace/quick-commit.md:56`, and `scripts/pr-commit-research.test.mjs:140` and confirm the rewritten items name the preflight stop, the readable head, the refused writes, the locally preserved verified commit, the unchanged remote head, and the conversation's rejected-push report.
2. Diff the captured pull request body before the correction against `./temp/pr-body.md` and confirm the only changed lines are the rejected-push block becoming the two new items; confirm the pull request is still open, its title is unchanged, and its head matches the pushed branch head.

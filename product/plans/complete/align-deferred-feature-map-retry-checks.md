# Align deferred feature-map retry checks with the publication workflows

**Complexity: 2/10** — One workflow paragraph, four behavioral requirements, and three reading scenarios (p=3.67).

## Goal

Make the deferred-write reading check follow the retry each build workflow actually performs and verify a fact at the implementation commit that reached the pull request.

## Requirements

1. “Tie the standalone checkpoint to the successful implementation push” in the PR-opening task. Capture the implementation commit at that checkpoint, before any screenshot commit.
2. “Describe the retries actually performed” by the initial push helper. A successful transport retry publishes the same implementation commit.
3. “Perform no deferred write on an unpublished commit.” Stop standalone publication when its push retries are exhausted and report the skipped write when there are deferred candidates.
4. “Keep the rebased retry in complex Step 5.” Use the new implementation commit and its first parent after a successful rebased push to the existing PR branch.
5. “Update the deferred retry reading check” in the evidence-validation plan and “the corresponding example in the PR description” to cover both routes and exhausted standalone retries.

## Design decisions

- Capture the standalone implementation commit immediately after the PR-opening task's Step 4 push succeeds. Use the recorded commit later, after the PR exists, to check ancestry and verify evidence. [Assumptions 1 and 2](#assumptions).
- Leave rebased publication to the complex workflow's existing Step 5 and refer to its post-push evidence checkpoint in both reading checks. [Assumption 3](#assumptions).
- Use named step headings in the corrected PR example so the references survive line shifts. Keep the example's existing memory safety and reporting checks.

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/workspace/open-feature-pull-request.md:124` starts “Resolve the GitHub remote and push the branch.” Its Step 7 at line 166 is separate and can create a screenshot commit.
2. `scripts/pr-push-branch.sh:15` reports “applying HTTP transport mitigations” and retries the same `git push -u` up to three times before returning failure.
3. `ai/tasks/feature/build-a-complex-feature.md:102` says “Once the push succeeds, read the implementation commit SHA.” Its deferred checkpoint uses that commit and its first parent after a rebase.

## Existing functionality

1. `ai/tasks/feature/build-a-feature.md:140` uses `git merge-base --is-ancestor` after validating both IDs. Reuse it to confirm that the PR contains the captured implementation commit even if its head is a screenshot commit.
2. `ai/tasks/feature/build-a-feature.md:142` defines “Verify deferred feature-map evidence” for both routes. Preserve literal ref checks and the exact plan promotion verification.

## Implementation steps

1. In Step 7 of `ai/tasks/feature/build-a-feature.md`, link the implementation commit capture to Step 4 of `ai/tasks/workspace/open-feature-pull-request.md` and spell out the transport retry and exhausted push outcomes. Run `$janissary/scripts/run.mjs check-diff`.
2. Replace the retry scenario in `product/plans/complete/validate-feature-map-git-evidence-arguments.md` and update the deferred-write rule in `product/specs/agent-guidance.md` for the two publication routes. Run `$janissary/scripts/run.mjs check-diff`.
3. Publish the repair and then revise only the deferred-write reading check in the live PR description. Follow its references at the published head. Run `$janissary/scripts/run.mjs check-diff` before publication.

## Tests

This repair changes Markdown workflows and specs. Verify by tracing these reading cases without writing memory records or publishing a test PR.

- **Standalone transport retry** (1, 2, 5). The initial push fails and a transport retry succeeds. Record the implementation commit at the successful Step 4 push. Trace a later screenshot commit and verify that the evidence check uses the implementation commit contained in the PR head.
- **Standalone push exhausted** (2, 3, 5). The initial push and all three retries fail. Verify that the deferred write is skipped even when a branch with the same name already exists remotely.
- **Complex rebased retry** (4, 5). The existing PR head advances and a checked, rebased retry succeeds. Verify one valid and one invalid candidate at the new implementation commit. The published commit and its first parent supply the evidence and only the verified candidate can be reconciled.

## Out of scope

- Changes to the push helper, complex publication retry policy, or Git evidence validation rules.
- Other PR description findings and command help.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `git diff --check`. Read standalone Step 7, the PR opener's Steps 4 and 7, the push helper, and complex Step 5 against the three retry scenarios and the shared memory spec. Follow the same cases in the evidence-validation plan and the published PR example. A deferred write after exhausted standalone retries, a screenshot SHA used for implementation evidence, or a pre-rebase SHA used after the complex retry fails the reading check.

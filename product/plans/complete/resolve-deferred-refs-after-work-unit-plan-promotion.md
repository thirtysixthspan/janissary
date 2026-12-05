# Resolve deferred refs after work-unit plan promotion

**Complexity: 4/10** — 2 executable task files, 8 requirements, and 8 verification scenarios (p=5.03).

## Goal

Keep deferred feature-map facts usable when the work unit publishes its implementation and moves its own plan to completed plans. This resolves the first recorded finding on pull request 2315.

## Requirements

1. “Keep the selected plan’s original and completed paths through Step 6” when the builder moves its work unit.
2. “Use those paths from the actual work unit” when the complex orchestrator verifies deferred evidence.
3. “Check that the published commit removed the original path and added the paired completed path” before rewriting a ref to the moved plan.
4. “Account for legitimate plan edits made as part of the work unit” during move verification.
5. “Recheck the fact and section at the published commit and persist the verified completed path as the ref.”
6. Keep “the original map key” through promotion.
7. Apply the move only to an “exact deferred ref” to the moved plan, including after a successful rebased push.
8. Verify the existing source-plan historical read and the single-plan route “where the plan is already completed.”

## Design decisions

- Carry the exact path pair from the builder's successful move separately from candidate refs and the map key. The orchestrator matches that pair against the work unit it dispatched and its observed promotion. [Assumptions 1–2](#assumptions).
- Share one deferred evidence procedure across the builder and orchestrator. Use exact deletion and addition in the published implementation commit relative to its first parent, plus regular-file and section checks. The recorded move supplies the pairing even if edits change the plan substantially. [Assumptions 1 and 3](#assumptions).
- Keep the same anchor when resolving the completed path. Verify every other candidate ref at its own path. The existing initial-export, fresh-export, and record ownership checks still govern writes. [Assumptions 3–4](#assumptions).

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/build-a-feature.md:127` uses “git mv” to promote the selected plan.
2. `ai/tasks/feature/build-a-complex-feature.md:79` dispatches the “exact ready-plan path,” and line 90 leaves the single work unit at its “recorded `complete/` path.”
3. `ai/tasks/feature/create-a-feature-map.md:42` requires “an exact regular file entry at the verified commit.”
4. `ai/tasks/feature/build-a-complex-feature.md:104` reconciles records using the “unchanged source-plan key.”

## Existing functionality

1. `ai/tasks/feature/build-a-feature.md:138` already verifies “the successfully published implementation commit” before verifying deferred evidence.
2. `ai/tasks/feature/build-a-complex-feature.md:98` reads the implementation SHA “once the push succeeds.” Reuse that checkpoint after a rebase and retry.
3. `ai/tasks/workspace/open-feature-pull-request.md:109` commits the implementation as “one commit,” and line 189 can add screenshots “as a second commit.” Capture the published implementation SHA at the earlier push.
4. `ai/tasks/feature/build-a-feature.md:65` uses the “verified completed path and promotion SHA” to read historical source-plan evidence before implementation. Preserve that existing check.

## Implementation steps

1. Extend builder Steps 6 and 7 in `ai/tasks/feature/build-a-feature.md`. Record the selected plan's successful promotion with both paths and use the SHA from the implementation push for standalone verification. Extract the deferred verification instructions into a subsection that both workflows can follow. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/build-a-complex-feature.md` Steps 4 and 5, retain the dispatch-matched pair and use the shared instructions at the successful implementation push. The single-plan route verifies deferred refs at their cited paths because the work unit was already completed. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Describe the evidence and map-key behavior in the shared memory section of `product/specs/agent-guidance.md`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

This changes Markdown workflow instructions and a spec. Walk each scenario by reading the work unit handoff and publication steps, and verify the Git evidence reads with a scratch history.

- **Standalone promotion with edits and a later screenshot** (1, 3–6). A deferred ref to a section under the ready path uses the anchor on the completed path and the implementation SHA, even when the plan was edited and a screenshot commit becomes PR head.
- **Decomposed work unit** (2–6). A subplan's exact ref resolves to its completed path while the feature map retains the original source plan key.
- **Successful rebased push** (3, 5, 7). The verification uses the new implementation SHA and its parent.
- **Missing anchor** (5). A candidate that loses its anchor is skipped and a second valid candidate can proceed.
- **Unrelated plan** (7). A ref to a different, similarly named ready plan is checked as written even if it has the same anchor.
- **Unverified promotion** (3, 7). If the pair is missing from the implementation commit, no ref can be rewritten using it.
- **Historical source-plan lookup** (8). The builder can still use the promotion, parent, and current published evidence to read a previously seeded fact.
- **Already completed work unit** (8). The sole work unit verifies a deferred ref to its completed plan directly without a new move.

## Out of scope

Changing initial map lookup, the memory schema, direct feature-map seeding, create counts, or the PR description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read both build playbooks and the shared agent memory spec together, including the source-plan history instructions. Walk the scenarios above and check both paths against the published implementation and its parent. A write with an unresolved anchor, substituted unrelated path, or changed map key fails the check.

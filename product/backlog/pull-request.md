<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Validate Git arguments derived from feature-map evidence before using them in repository commands.

Existing Issue: The new evidence checks in the builder and seeder put a memory-supplied revision or a plan-derived path or symbol into Git command templates without requiring validated literal arguments. Severity: 7/10

Existing Risk: 6/10 - A malformed note or plan value can change how the shell or Git interprets a verification command, which undermines the evidence check and can cause actions outside the intended read.

Proposal Risk: 2/10 - Strict revision and path validation confines the reads to the intended evidence, with unusual but valid paths still depending on correct argument handling.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "validate feature-map Git evidence arguments". In Step 2a of ai/tasks/feature/build-a-feature.md and Verify the facts and Reconcile the map in ai/tasks/feature/create-a-feature-map.md, require a stored SHA to be exactly one full object ID for this repository and verify it resolves to a commit before using it for ancestry or content checks. Split refs into their checkout-relative path and anchor, reject invalid or escaping paths, and pass all data as literal argument values with proper argument boundaries and Git pathspec handling. Apply the same rule to deferred refs when they are rechecked in builder Step 7 and complex Step 5 in ai/tasks/feature/build-a-complex-feature.md. Use the validated SHA and exact-path checks in ai/tasks/feature/review-pull-request.md as the local precedent. Walk the cases of a malformed revision, a path with spaces, a symbol with punctuation, and an ordinary historical source-plan ref. Preserve committed evidence requirements and continue past an invalid fact. The existing src/memory/actions.test.ts tests pin the export behavior, while these workflows use reading checks for their argument handling.


* Preserve deferred facts that cite the work unit’s plan when publication moves that plan to completed plans.

Existing Issue: The standalone Step 7 and complex Step 5 deferred write checkpoints require refs at the published commit, but neither carries the exact selected work-unit plan move from the ready path a builder can cite while collecting a fact. Severity: 5/10

Existing Risk: 5/10 - A verified fact about an implementation plan’s new or corrected requirement can be dropped after a successful push because the cited ready path disappeared in the same commit.

Proposal Risk: 2/10 - An exact verified move and a fresh check of the completed anchor limit remapping to evidence that really survived publication.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "resolve deferred refs after work-unit plan promotion". In ai/tasks/feature/build-a-feature.md, keep the selected plan’s original and completed paths through Step 6 and carry them with the deferred handoff or into standalone Step 7. In ai/tasks/feature/build-a-complex-feature.md Step 5, use those paths from the actual work unit. Check that the published commit removed the original path and added the paired completed path as part of the recorded promotion before resolving an exact deferred ref to its completed path. Recheck the fact and section at the published commit and persist the verified completed path as the ref while preserving the original map key. Account for legitimate plan edits made as part of the work unit, for which a mandatory byte-for-byte rename would reject valid evidence. Update product/specs/agent-guidance.md and walk a standalone build and a decomposed work unit with a deferred fact citing a section in the promoted plan, a successful rebased push, a missing anchor, and a ref to an unrelated plan. The existing source-plan historical read in builder Step 2a and the single-plan complex route where the plan is already completed should still work.


* Count the feature-map records created by the complex orchestrator when it publishes deferred facts.

Existing Issue: The completed deferred-export repair requires preserving confirmed creates and their count after a later failure, but the complex workflow captures only the builder’s earlier count and gives the parent’s deferred batch no counter or report field. Severity: 4/10

Existing Risk: 4/10 - A parent can publish some deferred facts and then fail another write while the report accounts only for the builder’s creates, making a partial batch hard to reconcile.

Proposal Risk: 1/10 - Explicit counting at the successful record response keeps partial batches visible, and a reading check can catch double-counted worker reports.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "report confirmed deferred feature-map creates". In Steps 4, 5, and 10 of ai/tasks/feature/build-a-complex-feature.md, distinguish the builder’s confirmed count from the parent’s deferred create count, increment the latter only after each successful record response, and report it with the relevant work unit’s memory outcome. Preserve both counts on later failure. Document the reporting in product/specs/agent-guidance.md and walk the later-write-failure case in product/plans/complete/require-a-successful-builder-export-for-deferred-feature-map-writes.md with one builder create, one parent create, a parent update, and a later failed record. Confirm the counts stay one each and an unavailable initial export never triggers parent reconciliation.


* Repair the pull request description’s citations to the current workflow steps and report fields.

Existing Issue: Several existing description anchors point to older line numbers, so the missing-store example, the deferred push and retry instructions, and the screenshots explanation do not cite the workflow text that proves them. Severity: 3/10

Existing Risk: 3/10 - A reviewer following those references can reach an unrelated step or miss a requirement and report a false mismatch.

Proposal Risk: 1/10 - Verifying anchors against the published head makes the reading checks reproducible, with later edits still able to shift line numbers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "repair stale PR description reading-check anchors". Read the GitHub body against the published versions of ai/tasks/feature/build-a-feature.md and ai/tasks/feature/build-a-complex-feature.md. Correct stale line citations throughout What, Behavior examples, Screenshots, and the Do and Expect instructions, including the post-publication checkpoints and the actual missing-store and create-count report lines. Keep accurate standalone-seeder and ambiguous-ownership anchors and preserve unrelated body text. Reread the published body and follow each revised citation to its specific step or report text.

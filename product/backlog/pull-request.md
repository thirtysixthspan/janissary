<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Repair the pull request description’s citations to the current workflow steps and report fields.

Existing Issue: Several existing description anchors point to older line numbers, so the missing-store example, the deferred push and retry instructions, and the screenshots explanation do not cite the workflow text that proves them. Severity: 3/10

Existing Risk: 3/10 - A reviewer following those references can reach an unrelated step or miss a requirement and report a false mismatch.

Proposal Risk: 1/10 - Verifying anchors against the published head makes the reading checks reproducible, with later edits still able to shift line numbers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2315 "repair stale PR description reading-check anchors". Read the GitHub body against the published versions of ai/tasks/feature/build-a-feature.md and ai/tasks/feature/build-a-complex-feature.md. Correct stale line citations throughout What, Behavior examples, Screenshots, and the Do and Expect instructions, including the post-publication checkpoints and the actual missing-store and create-count report lines. Keep accurate standalone-seeder and ambiguous-ownership anchors and preserve unrelated body text. Reread the published body and follow each revised citation to its specific step or report text.

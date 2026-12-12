# Correct possibly-related band wording to allow band-then-join merging

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 3 scenarios (p=3.07)

### Goal

Correct the `duplicate-block-across-files` wording in the spec and the agent-lint README so it matches the clustering behavior the code and tests already pin: a variant in the 0.35 band is recorded as possibly related on the first band cluster and is not merged into that cluster, while the same variant may still merge into the best qualifying cluster whose representative it scores at least 0.55 against. The backlog entry that asks for this quotes the problem directly: "Correct the spec and README wording that possibly-related variants are not merged, which the pinned band-then-join case contradicts."

### Requirements

1. The Duplicate blocks across files section of `product/specs/agent-lint.md` must not say a band variant is listed as possibly related rather than merged without qualification. It must say the variant is not merged into the first band cluster, counts in neither of that cluster's file or occurrence totals, and may still merge into the best qualifying cluster when it scores at least 0.55 against that cluster's representative with the distinct shared 3-gram gate met.
2. The `duplicate-block-across-files` entry of `agent-lint/README.md` must carry the same qualification in its band sentence: listed under `Possibly related:` instead of being merged into that first band cluster, counting in neither of that cluster's totals, while still able to merge into the best qualifying cluster.
3. The band-only boundary must stay described correctly: a variant scoring from 0.35 up to but not including 0.55 against a representative, with no qualifying cluster, is listed as possibly related and not merged, and a heavily paraphrased copy below the band is not reported. No code, threshold, or test changes are made, and the existing clustering and rule tests pass unchanged.

### Design decisions

- Reword only the two band sentences, one in the spec and one in the README, because those are the two places the backlog entry names and both currently state the unqualified "rather than merged" claim.
- Phrase the correction per cluster ("that first band cluster", "that cluster's totals") rather than per variant, because placement is scored against each existing cluster's frozen representative and the possibly-related entry attaches to the first band cluster while any merge goes to the best qualifying cluster. This follows Assumption 1.
- Keep the existing gates and totals language otherwise intact, including the spec's distinct shared 3-gram wording and the README's file and occurrence totals wording, because the entry asks only for the merging qualification and the other backlog entries on distinct-trigram and ignored-file wording are separate work.
- Change no code, thresholds, or tests, because the placement logic and the band-then-join case already implement and pin the behavior the corrected prose describes.

### Preserved behavior

1. A variant that scores in the band against the first cluster and at least 0.55 against a later qualifying cluster stays possibly related on the first cluster and merges into the later one; the regression that must never occur is the prose (or a future change following it) forbidding that double outcome. The representative existing test is `joins the later qualifying cluster while staying possibly related to the first band cluster` in `agent-lint/src/rules/duplicate-block-clustering.test.ts:114`.
2. A single-file variant scoring only in the band is listed as possibly related without merging and counts in neither total of the band cluster; the regression that must never occur is counting possibly-related representatives in the merged cluster's file or occurrence totals. The representative existing test is `lists a single-file variant in the band as possibly related without merging it` in `agent-lint/src/rules/duplicate-block-across-files.test.ts:142`.
3. The message counts distinct files and occurrences from merged variants only, with possibly-related entries listed separately; the regression that must never occur is a wording change that implies possibly-related occurrences join the merged counts of the band cluster. The representative existing test is `counts distinct files and total occurrences when one file repeats a block also in another file` in `agent-lint/src/rules/duplicate-block-across-files.test.ts:180`.

### Assumptions

1. `agent-lint/src/rules/duplicate-block-clustering.ts:159` records `firstBandCluster` for a score at or above `RELATED_THRESHOLD` (0.35) and below `MERGE_THRESHOLD` (0.55), `agent-lint/src/rules/duplicate-block-clustering.ts:171` pushes that variant onto the first band cluster's `possiblyRelated`, and `agent-lint/src/rules/duplicate-block-clustering.ts:177` independently pushes the same variant into `bestCluster` when one qualifies, so both outcomes can hold for one variant.
2. `agent-lint/src/rules/duplicate-block-clustering.test.ts:114` pins the combined outcome in `joins the later qualifying cluster while staying possibly related to the first band cluster`, expecting the candidate in the first cluster's `possiblyRelated` at similarity 0.4 and in the second cluster's variants at similarity 0.6.
3. `product/specs/agent-lint.md:73` currently says variants in the band "are listed as possibly related rather than merged", and `agent-lint/README.md:264` currently says band variants "are listed in a `Possibly related:` sentence instead of being merged, and do not count toward the file or occurrence totals", which are the two sentences to reword.

### Existing functionality

1. `findPlacement` and `clusterBlocks` in `agent-lint/src/rules/duplicate-block-clustering.ts:142` already compute the first band cluster and the best qualifying cluster separately, so the corrected prose reuses that placement logic as its ground truth with no new mechanism.
2. `formatMessage` in `agent-lint/src/rules/duplicate-block-across-files.ts:64` already derives the file and occurrence totals from merged `variants` only and renders `possiblyRelated` as a separate sentence, so the totals clause in both documents can be qualified to "that cluster's totals" without any message change.

### Implementation steps

First, reword the band sentence in the Duplicate blocks across files section of `product/specs/agent-lint.md` (`product/specs/agent-lint.md:73`) so the band listing is tied to the first band cluster, the variant is not merged into that cluster and counts in neither of its totals, and the variant may still merge into the best qualifying cluster at or above 0.55 with the distinct shared 3-gram gate met, leaving the heavily-paraphrased-below-the-band clause intact. Checkpoint with `$janissary/scripts/run.mjs check-diff`.

Second, reword the matching band sentence in the `duplicate-block-across-files` entry of `agent-lint/README.md` (`agent-lint/README.md:264`) with the same qualification, leaving the merge sentence, the totals wording, and every other entry unchanged. Checkpoint with `$janissary/scripts/run.mjs check-diff`.

Third, run the existing clustering and rule tests unchanged to confirm the documented behavior still matches the code, and confirm the working diff touches only the two band sentences besides the plan and backlog bookkeeping. Checkpoint with `$janissary/scripts/run.mjs check-diff`.

### Tests

This is a documentation-only wording correction with no code changes, so no new tests are written. The existing tests that pin the behavior and must pass unchanged are the band-then-join case in `agent-lint/src/rules/duplicate-block-clustering.test.ts:114` (Requirement 1), the band-only listing case in `agent-lint/src/rules/duplicate-block-across-files.test.ts:142` (Requirement 3), and the counts case in `agent-lint/src/rules/duplicate-block-across-files.test.ts:180` (Requirement 3). Verify the edited documents by reading them against the placement logic in `agent-lint/src/rules/duplicate-block-clustering.ts:142`.

### Out of scope

No changes to clustering code, thresholds (0.55, 0.35, 10 shared 3-grams, 30 words), message format, or tests. The README's distinct shared-trigram gate wording and its ignored-file bullet are separate backlog entries and are not touched here. The pull request description is not corrected, because the resolved entry names only the spec and README sentences.

### Verification

Run `$janissary/scripts/run.mjs check-diff`, then run the agent-lint clustering and rule test files (`duplicate-block-clustering.test.ts` and `duplicate-block-across-files.test.ts`) and confirm they pass unchanged. Read the Duplicate blocks across files section of `product/specs/agent-lint.md` and the `duplicate-block-across-files` entry of `agent-lint/README.md` and confirm each band sentence now says the variant is not merged into the first band cluster and counts in neither of that cluster's totals while it may still merge into the best qualifying cluster; the edit is incomplete if either sentence still reads as an unqualified "rather than merged" or if the diff touches any code, threshold, test, or other README entry.

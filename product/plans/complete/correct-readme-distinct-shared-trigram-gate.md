# Correct the README's distinct shared 3-gram gate wording

**Complexity: 1/10** — no production lines, files, or new units; 3 gate-phrase requirements and 2 pinned clustering scenarios (p=2.96)

## Goal

State the distinct shared 3-gram gate in the `duplicate-block-across-files` entry of `agent-lint/README.md`, so the README matches `product/specs/agent-lint.md` and the clustering code. The README currently phrases its three gate conditions as sharing at least or fewer than 10 word 3-grams without saying distinct, which reads as a count of trigram occurrences. A pair sharing 10 trigram occurrences but fewer than 10 distinct trigrams would then read as merging under the README while correctly not merging or listing under the code.

## Requirements

1. The merge condition in the README's `duplicate-block-across-files` entry states at least 10 distinct shared word 3-grams.
2. The possibly-related condition in that entry states at least 10 distinct shared word 3-grams.
3. The does-not-report condition in that entry states fewer than 10 distinct shared word 3-grams.
4. No code, spec, or test file changes; the spec and the clustering tests already state and pin the distinct gate.
5. Every other backlog entry in `product/backlog/pull-request.md` remains unchanged.

## Design decisions

- Replace the README's three gate phrases with wording that names distinct shared word 3-grams, matching the spec's gate, because the entry proposal names exactly those three phrases and no others.
- Change no code, spec, or tests, because the distinct gate already governs the behavior and the clustering tests already pin both sub-10-distinct cases.
- Remove only the resolved first backlog entry after the fix, because the named work item matches that recorded entry and the second entry stays for a later run.

## Preserved behavior

1. A high-ratio pair sharing fewer than 10 trigrams still neither merges nor lists as possibly related; the regression that must never occur is that repeated trigram occurrences alone clear the gate. The representative existing test is `neither merges nor lists a pair whose ratio is high but shared trigrams are fewer than 10` in `agent-lint/src/rules/duplicate-block-clustering.test.ts`, and it must keep passing unchanged.
2. A band pair sharing fewer than 10 distinct trigrams still neither merges nor lists as possibly related; the regression that must never occur is a possibly-related listing driven by repeated occurrences. The representative existing test is `neither merges nor lists a band pair sharing fewer than 10 distinct trigrams` in `agent-lint/src/rules/duplicate-block-clustering.test.ts`, and it must keep passing unchanged.

## Assumptions

1. `agent-lint/README.md:264` contains `subject to sharing at least 10 word 3-grams`, the merge phrase to correct.
2. `agent-lint/README.md:264` contains `with at least 10 shared 3-grams`, the possibly-related phrase to correct.
3. `agent-lint/README.md:270` contains `sharing fewer than 10 word 3-grams with it`, the does-not-report phrase to correct.
4. `product/specs/agent-lint.md:73` contains `at least 10 distinct shared word 3-grams`, the settled gate wording to match.
5. `agent-lint/src/rules/duplicate-block-clustering.ts:108` contains `trigramSet: new Set(sequence)`, settling that the gate counts the distinct set.
6. `agent-lint/src/rules/duplicate-block-clustering.ts:151` contains `score.sharedTrigrams < MINIMUM_SHARED_TRIGRAMS`, settling that the gate applies before both merge and possibly-related placement.
7. `agent-lint/src/rules/duplicate-block-clustering.test.ts:192` contains `fewer than 10 distinct trigrams`, settling that the tests already pin the distinct reading.

## Existing functionality

1. The spec's `Duplicate blocks across files` section at `product/specs/agent-lint.md:73` already states the distinct shared gate for both merging and possibly-related listing, so the README wording can mirror it without a spec change.
2. The clustering gate at `agent-lint/src/rules/duplicate-block-clustering.ts:65` (`sharedTrigramCount`) counts trigrams shared between two `Set<string>` values built from each variant's sequence, so the README wording can mirror that distinct-set count without a code change.
3. The clustering tests at `agent-lint/src/rules/duplicate-block-clustering.test.ts:173` and `agent-lint/src/rules/duplicate-block-clustering.test.ts:192` already pin both sub-10-distinct cases, so verification reruns them unchanged.

## Implementation steps

1. Edit the three gate phrases in the `duplicate-block-across-files` entry of `agent-lint/README.md` so each states distinct shared word 3-grams: the merge subject-to phrase, the possibly-related with-at-least phrase, and the does-not-report fewer-than phrase. No other sentence in the entry changes. The build command is `$janissary/scripts/run.mjs check-diff`.
2. Read the edited entry against `product/specs/agent-lint.md:73` and `agent-lint/src/rules/duplicate-block-clustering.ts:65` and confirm all three phrases now state the distinct gate and no occurrence wording remains. The build command is `$janissary/scripts/run.mjs check-diff`.
3. Confirm the diff touches only `agent-lint/README.md` for the fix itself, with no code, spec, or test change. The build command is `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only change with no new tests. Verify by reading `agent-lint/README.md` against `product/specs/agent-lint.md` and the clustering gate, and by running the existing clustering tests unchanged: `neither merges nor lists a pair whose ratio is high but shared trigrams are fewer than 10` and `neither merges nor lists a band pair sharing fewer than 10 distinct trigrams` in `agent-lint/src/rules/duplicate-block-clustering.test.ts` must pass, pinning that sub-10-distinct pairs still neither merge nor list.

## Out of scope

- No change to clustering code, thresholds, or similarity bands.
- No change to `product/specs/agent-lint.md`, which already states the distinct gate.
- No change to any clustering test.
- No change to the second backlog entry about ignored files named with the file argument.
- No change to `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then read the three edited phrases in `agent-lint/README.md` against `product/specs/agent-lint.md:73` and `agent-lint/src/rules/duplicate-block-clustering.ts:65`: each phrase must state distinct shared word 3-grams, and the two pinned clustering tests named under Tests must pass unchanged. The edit is incomplete if any gate phrase still lacks distinct, if a code, spec, or test file changed, or if the second backlog entry moved.

# test(agent-lint): pin duplicate-block message counts for a within-file repeat

**Complexity: 2/10** — 6 requirements (p=3.74)

## Goal

Pin the `duplicate-block-across-files` message counts when one file repeats a block that also appears in another file, so the distinct-file total and the occurrence total are observed taking different values. Every existing exact-message case for this rule has those two totals equal, so a future change to variant grouping or message formatting could count files as occurrences or occurrences as files while the whole suite stayed green.

## Requirements

1. Add one direct whole-run case in which the same block of at least thirty words appears twice in the first file, separated by a blank line, and once in a second file, producing exactly one report. (Proposal)
2. The single report is anchored at the first file's first occurrence. (Proposal)
3. The report message names two files and three occurrences. (Proposal)
4. The report message lists both occurrences from the first file and the occurrence from the second file, each at similarity 1.00, and ends with the existing extraction instruction. (Proposal)
5. Every existing case in the rule's test file stays untouched and keeps passing. (Proposal)
6. If the new expectation fails, fix the counting in the rule so the file total counts distinct paths among the merged occurrences while the occurrence total counts every merged occurrence, then rerun the single test file until the new case and all existing exact-message cases pass. (Proposal)

## Design decisions

- Add the case to `agent-lint/src/rules/duplicate-block-across-files.test.ts` as one direct whole-run `checkAll` case, reusing the existing synthetic block helpers, and leave every existing case untouched.
- Build the repeated block with the existing `seg` and `textOf` helpers at a word count above the thirty-word gate, matching the neighbouring within-one-file case, and place the two same-file copies in one file text separated by a blank line.
- Construct the expected message in the same exact-message style as the neighbouring cases, naming both first-file occurrences and the second-file occurrence at similarity 1.00 and ending with the existing extraction instruction constant.
- Edit `agent-lint/src/rules/duplicate-block-across-files.ts` only if the new expectation fails, changing only the two totals in the formatted message: the file total over distinct occurrence paths and the occurrence total over every merged occurrence.
- Check `product/specs/agent-lint.md` under Duplicate blocks across files, which already states that the message names the number of distinct files and occurrences in the merged cluster; add no spec text unless the investigation shows that statement is wrong or incomplete for this case.

## Preserved behavior

1. An exact block in two files still reports once through the registry at warn with the seven NDJSON fields and a message naming two files and two occurrences; the regression that must never occur is the counting change altering that established message. The representative existing test is `reports an exact block in two files once through the registry at warn with the seven NDJSON fields` in `agent-lint/src/rules/duplicate-block-across-files.test.ts`.
2. Merged canonical, medium, short, and one-off variants still merge into one warning listing every occurrence with per-variant similarities; the regression that must never occur is a counting fix flattening variant grouping or changing listed similarities. The representative existing test is `merges canonical, medium, short, and one-off variants into one warning listing every occurrence` in `agent-lint/src/rules/duplicate-block-across-files.test.ts`.
3. A block repeated only within one file still reports nothing; the regression that must never occur is a within-file repeat alone becoming reportable. The representative existing test is `reports nothing for a block repeated only within one file` in `agent-lint/src/rules/duplicate-block-across-files.test.ts`.

## Assumptions

1. The rule already derives the file total from distinct occurrence paths: `agent-lint/src/rules/duplicate-block-across-files.ts:67` reads `new Set(occurrences.map((occurrence) => occurrence.path)).size`.
2. The rule already derives the occurrence total from the flattened merged occurrences: `agent-lint/src/rules/duplicate-block-across-files.ts:66` reads `cluster.variants.flatMap((variant) => variant.occurrences)`, and line 73 interpolates `occurrences.length`.
3. The direct whole-run harness already exists beside the new case: `agent-lint/src/rules/duplicate-block-across-files.test.ts:74` reads `function runCheckAll(files: LintFile[]): WholeRunFinding[]`.
4. The synthetic block helpers already exist beside the new case: `agent-lint/src/rules/duplicate-block-across-files.test.ts:87` reads `function seg(prefix: string, count: number): string[]` and line 95 reads `function textOf(words: string[]): string`.

## Existing functionality

1. The direct `checkAll` harness `runCheckAll` at `agent-lint/src/rules/duplicate-block-across-files.test.ts:74` captures whole-run reports as file, line, column, and message values, reusable for the new case without new infrastructure.
2. The synthetic helpers `lintFile` at `agent-lint/src/rules/duplicate-block-across-files.test.ts:65`, `seg` at line 87, and `textOf` at line 95 build the in-memory files and block texts the neighbouring whole-run cases use.
3. The existing extraction instruction text at `agent-lint/src/rules/duplicate-block-across-files.test.ts:18` (`const extractionInstruction =`) is the exact instruction the rule emits and the new expected message must end with.

## Implementation steps

1. Add the one direct whole-run case to `agent-lint/src/rules/duplicate-block-across-files.test.ts` after the existing whole-run cases, keeping every existing case untouched: a block above the thirty-word gate appears twice in the first file separated by a blank line and once in the second file, expecting exactly one report at the first file's first occurrence naming two files and three occurrences, listing all three occurrences at similarity 1.00, and ending with the existing extraction instruction. Run `$janissary/scripts/run.mjs check-diff` and the single rule test file under `agent-lint` as the build commands for this step.
2. Only if the new expectation fails, fix the two totals in `formatMessage` in `agent-lint/src/rules/duplicate-block-across-files.ts` so the file total counts distinct paths among the merged occurrences while the occurrence total counts every merged occurrence, leaving grouping, ordering, similarities, and the extraction instruction unchanged. Rerun `$janissary/scripts/run.mjs check-diff` and the single rule test file under `agent-lint` as the build commands for this step.
3. Verify `product/specs/agent-lint.md` Duplicate blocks across files against the observed message and update it only if it does not already state the distinct-file and occurrence counting this case pins. Run `$janissary/scripts/run.mjs check-diff` as the build command for this step.

## Tests

- `agent-lint/src/rules/duplicate-block-across-files.test.ts` — add one direct whole-run case tied to Requirements 1 to 4: the same block of at least thirty words twice in the first file, separated by a blank line, and once in a second file, expecting exactly one report at the first file's first occurrence whose message names two files and three occurrences and lists both first-file occurrences and the second-file occurrence at similarity 1.00 with the existing extraction instruction. Requirements 5 and 6 are covered by rerunning this file and confirming every existing exact-message case still passes.

## Out of scope

- Any change to variant grouping, clustering thresholds, similarity scoring, occurrence ordering, or the extraction instruction text.
- Any new fixture, registry, configuration, or CLI case; the proposal asks for one direct whole-run case reusing the existing helpers.
- User or developer documentation under `documentation/` and help pages under `help/`, which this work does not change.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` after each implementation step, and run the single rule test file under `agent-lint` (its dependencies installed separately with an audited `npm ci --prefix agent-lint`) to confirm the new case and all existing exact-message cases pass; never `npm run check`.
- Manual check: read the new case's expected message against a run of the single test file and confirm it names two files and three occurrences where the file and occurrence totals differ. Failure looks like the new case passing with equal totals, more than one report, a report anchored elsewhere, or any existing exact-message case failing.

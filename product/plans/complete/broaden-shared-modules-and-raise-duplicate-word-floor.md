# Broaden shared-guidance modules and raise the duplicate-block word floor to 50

**Complexity: 3/10** — 3 added production lines, 3 production files, 8 requirements (p=4.74)

## Goal

Two related clean-ups to the agent linter's cross-file duplicate handling: the warning-fix playbook should extract a common core into fewer, broader shared modules (such as `git`, `plans`, `documentation`, `agents`, and `specs`) instead of minting a narrow topic file per extraction, and the duplicate-block rule should only report blocks of at least 50 words by default instead of 30. The playbook change keeps `ai/shared/` from fragmenting into many single-purpose files, and the higher floor keeps shorter repeated passages, whose copies are cheap to keep in place and risky to extract, out of the warning list.

## Requirements

1. The `duplicate-block-across-files` recipe in `ai/tasks/fix-agent-linter-warnings.md` groups extracted cores into broad modules under `ai/shared/`; the specific subject of a core lives in its `##` section heading inside the broad module file, not in a per-extraction file name.
2. The recipe prefers an existing broad module, and an existing file under `ai/shared/` whose broad area covers the core is the place a new section is appended; a new broad module file is created only when no existing broad module genuinely covers the core, and its name is a broad area, never a name taken from the extraction itself.
3. The recipe's other mentions of the instruction file (the guardrail, the restoration note, and the final diff check) agree with the broad-module grouping, so no text still tells the executor to pick a two-to-five-word topic name or to start a new file per topic.
4. With no `minimum_words` configured, the duplicate-block rule considers only blocks of at least 50 words: a 49-word block repeated across enough files reports nothing by default, and a 50-word block does.
5. The segmentation default used when a caller supplies no floor is also 50 words, so the two defaults cannot drift apart.
6. The root `agent-lint.config.json` sets `minimum_words` to 50 for `duplicate-block-across-files`.
7. The live documentation of the default agrees everywhere it is stated: `product/specs/agent-lint.md` and `agent-lint/README.md` say 50, and neither still states a 30-word default.
8. An explicitly configured `minimum_words` behaves as before: values at or above the validation minimum of 3 are accepted, and a configured floor below or above 50 gates reporting at that floor.

## Design decisions

- The broad areas named in the request (`git`, `plans`, `documentation`, `agents`, `specs`) are the preferred modules and are stated as examples to roll specific subjects up into, not as a closed enum. A core about push rejection or branch naming belongs in `git.md`; one about plan writing or plan complexity in `plans.md`; one about help pages or writing style in `documentation.md`; one about harness, agent, or linter execution in `agents.md`; and one about spec shape in `specs.md`. The section heading inside the file still names the core's specific subject, so a reader finds the exact guidance without scanning unrelated sections.
- A new broad module is created only after searching `ai/shared/*.md` and finding no broad area that genuinely covers the core. The new file name is the broad area in kebab case (one broad concept, such as a single area word), never the specific subject of the first core placed in it; later cores on narrower subjects within that area join it as further sections.
- The word floor changes in both places a default lives: `DEFAULT_MINIMUM_WORDS` in clustering, which the rule uses when `minimum_words` is omitted, and `MINIMUM_WORDS` in `segment-blocks.ts`, which `segmentBlocks` uses when its caller passes no floor. The rule always passes its configured or default floor explicitly, so aligning the segmentation default only removes a second, divergent default for direct callers and tests.
- Tests that pin clustering similarity, ordering, or threshold behaviour with blocks under 50 words pass the floor they were written against explicitly (30 words), so their hand-computed similarities stay valid and the change does not force re-deriving every fixture. Tests that exist to pin the default itself move to the new boundary: 49 words reports nothing by default and 50 words does. The CLI fixture block is lengthened past 50 words instead of adding `minimum_words` to its fixture config, so that test keeps exercising the default.
- Completed plans under `product/plans/complete/` that mention the old 30-word default are historical records of landed work and are not edited.

## Preserved behavior

1. A pair scoring exactly the merge threshold with enough shared trigrams still merges into one cluster. Representative test: `merges a pair scoring exactly 0.55 with at least 10 shared trigrams` in `agent-lint/src/rules/duplicate-block-across-files/clustering.test.ts`, which keeps passing with its floor stated explicitly.
2. An explicitly configured `minimum_words` still gates reporting at that floor in the rule. Representative test: `honours minimum_words in checkAll at non-default values` in `agent-lint/src/rules/duplicate-block-across-files/rule.test.ts`.
3. `segmentBlocks` still honours a lowered explicit floor below the default. Representative test: `returns a 29-word block when the minimum-words floor is lowered to 29` in `agent-lint/src/markdown/segment-blocks.test.ts`.
4. Option validation bounds are unchanged: `minimum_words` below 3 is still a config error and at least 3 is still accepted. Representative test: `accepts each option at its boundary and default and rejects unknown options in validateOptions` in `agent-lint/src/rules/duplicate-block-across-files/rule.test.ts`.

## Assumptions

1. The rule's word floor when `minimum_words` is omitted comes from `DEFAULT_MINIMUM_WORDS` at `agent-lint/src/rules/duplicate-block-across-files/clustering.ts:29`, currently `export const DEFAULT_MINIMUM_WORDS = 30;`.
2. The segmentation default when no floor is passed comes from `const MINIMUM_WORDS = 30;` at `agent-lint/src/markdown/segment-blocks.ts:27`, used as the parameter default at `agent-lint/src/markdown/segment-blocks.ts:33`.
3. The root lint configuration is `agent-lint.config.json` at the repository root, which sets `"minimum_words": 30` at `agent-lint.config.json:15` and is what `lint:agents` runs, per `package.json:28`.
4. No `ai/shared/` directory exists yet, so the playbook's grouping rule governs files the recipe creates from now on; there are no existing shared modules to migrate or rename.
5. The CLI fixture's shared block is 44 words, below the new floor, in `agent-lint/src/rules/duplicate-block-across-files/fixtures/main.md:3` and `other.md:3`, so it must grow rather than stay as-is.

## Existing functionality

1. The rule resolves its floor as the configured `minimum_words` or `DEFAULT_MINIMUM_WORDS` at `agent-lint/src/rules/duplicate-block-across-files/rule.ts:133` and passes it to both `segmentBlocks` and `clusterBlocks`; raising the constant raises the omission default everywhere the rule runs, with no rule-code change beyond the constant.
2. Clustering applies its floor when grouping variants at `agent-lint/src/rules/duplicate-block-across-files/clustering.ts:103` (`occurrence.words.length < minimumWords`), and segmentation applies its floor when closing a block at `agent-lint/src/markdown/segment-blocks.ts:40`, so both layers already honour any floor they are given.
3. The playbook's extraction recipe, its guardrail, its restoration note, and its final diff check already route every extraction through one instruction file under `ai/shared/` with a named `##` section; only the file-selection rule at `ai/tasks/fix-agent-linter-warnings.md:173` changes from per-topic files to broad modules.
4. The root config already carries all five rule options explicitly at their defaults, so updating the root lint is changing the one `minimum_words` value there to match the new default.

## Implementation steps

1. Raise the defaults: set `DEFAULT_MINIMUM_WORDS` to 50 in `clustering.ts` and `MINIMUM_WORDS` to 50 in `segment-blocks.ts`. Run `$janissary/scripts/run.mjs check-diff` after this step.
2. Update the root lint: set `"minimum_words": 50` in the root `agent-lint.config.json`. Run `$janissary/scripts/run.mjs check-diff` after this step.
3. Rework the grouping rule in `ai/tasks/fix-agent-linter-warnings.md`: rewrite the recipe step that picks the instruction file so it selects a broad module (the preferred areas `git`, `plans`, `documentation`, `agents`, and `specs`, with specific subjects rolled up into the broadly covering module and named in the section heading), searches existing `ai/shared/*.md` files for a covering broad module before creating anything, creates a new file only for a broad area no existing module covers, and keeps the scope sentence, the append-as-a-new-section behaviour, and the do-not-duplicate-an-existing-core behaviour. Bring the guardrail line, the restoration note, and the final diff check into agreement with the broad-module wording. Run `$janissary/scripts/run.mjs check-diff` after this step.
4. Update the live documentation of the default: `product/specs/agent-lint.md` (the configuration defaults and the duplicate-blocks section) and `agent-lint/README.md` (the configuration example and every stated words default) say 50. Run `$janissary/scripts/run.mjs check-diff` after this step.
5. Bring the tests in line as described under Design decisions and Tests, then run `$janissary/scripts/run.mjs check-diff` and the agent-lint suite (`npm --prefix agent-lint test`) after this step.

## Tests

- `agent-lint/src/markdown/segment-blocks.test.ts`: segmentation cases that use 30-word blocks pass the floor 30 explicitly so they keep testing segmentation rather than the default; the boundary case becomes 49 words returning nothing and 50 words returning a block by default (Requirement 4, 5). The lowered-floor case at 29 is unchanged (Preserved behavior 3).
- `agent-lint/src/rules/duplicate-block-across-files/clustering.test.ts`: the `clusterWithMinimumFiles` helper and the direct calls whose fixtures are under 50 words state `minimumWords: 30` explicitly so the similarity, band, ordering, and tie-break cases are untouched (Preserved behavior 1); the under-floor case becomes a 49-word block yielding nothing by default and the `minimumWords` option case moves to the 49/50 boundary with a 50-word block reporting under the default (Requirement 4).
- `agent-lint/src/rules/duplicate-block-across-files/rule.test.ts` and its fixtures: the fixture block in `main.md` and `other.md` grows past 50 words and the `blockText` constant matches it word for word, so the registry CLI case still exercises the default (Requirement 4); cases whose blocks are under 50 words pass `minimum_words` explicitly; the under-word case becomes 49 words reporting nothing by default; the default-files cases use blocks of at least 50 words; the `minimum_words` option cases gate at 49/50 and above; validation cases keep their bounds, with the stated default value updated to 50 (Requirements 4, 7, 8; Preserved behavior 2 and 4).
- No test asserts the wording of `ai/tasks/fix-agent-linter-warnings.md`, per the testing guideline against covering the `ai/` tree; the playbook edit is verified by reading it.

## Out of scope

- Migrating or renaming any existing file under `ai/shared/`: none exists yet.
- Changing `minimum_files`, `minimum_shared_trigrams`, `merge_threshold`, or `related_threshold` defaults or validation bounds.
- Editing completed plans or other historical records that mention the old default.
- Extracting any currently reported duplicate block; this change alters the reporting floor and the playbook's grouping rule, not the corpus.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes after each implementation step, and `npm --prefix agent-lint test` passes with the updated suites.
- Run `npm run lint:agents` and confirm it exits 0 with no error-severity line; duplicate-block warnings for blocks under 50 words that the old floor reported are gone, and any remaining duplicate-block warning names a block of at least 50 words.
- Read the edited recipe in `ai/tasks/fix-agent-linter-warnings.md` end to end and confirm the grouping rule, the guardrail, the restoration note, and the final diff check all describe broad modules the same way, with no surviving two-to-five-word topic-file instruction; grep the live spec and README for a stated 30-word default and find none.

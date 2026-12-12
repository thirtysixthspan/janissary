# refactor(agent-lint): name files in rule directories for their contained code, not the rule name

**Complexity: 2/10** — ~5 added production lines in 3 files, 4 requirements, 4 scenarios (p=4.29)

## Goal

Files inside a rule directory must not be named with the rule's name; each is named for the code it contains. The named work item reads: "files in rule directorities must not be named with the rule name, each should be named for the code the file contains." Round 4 renamed files that duplicated their whole directory name (`duplicate-block-across-files/duplicate-block-across-files.ts` became `duplicate-block-rule.ts`), but every file inside the two rule directories still carries the rule's name as a prefix or suffix, so the directory already says which rule it is while the filename repeats it. Naming each file for its contents — `rule.ts` for the file exporting the `Rule`, `clustering.ts` for the clustering engine, `patterns.ts` for the pattern list — makes the directory-plus-file path say both things once: `duplicate-block-across-files/clustering.ts`, `hardcoded-secret/patterns.ts`.

## Requirements

1. No file inside a rule directory under `agent-lint/src/rules/` has the rule's name in its filename: in `duplicate-block-across-files/` and in `hardcoded-secret/`, no basename contains `duplicate-block-across-files`, `duplicate-block`, or `hardcoded-secret`.
2. Each renamed file is named for the code it contains, and its test file follows the same name: the file exporting the rule's `Rule` is `rule.ts`, the clustering types, defaults, and engine are `clustering.ts`, and the secret patterns are `patterns.ts`, with `rule.test.ts` and `clustering.test.ts` beside their sources.
3. Only files inside rule directories are renamed. Single-file rules at `agent-lint/src/rules/<rule-id>.ts` keep their rule-named files, per the organization round 1 established, and no directory is renamed.
4. All imports are repointed at the new paths, no file outside the renamed set and its importers changes content, rule ids and exports are unchanged, and no stale pre-rename path remains referenced from `agent-lint/src/`, `agent-lint/README.md`, or `product/specs/agent-lint.md` (historical complete plans keep their paths as records).

## Design decisions

- Name each file for its exported code, read from the file itself: `duplicate-block-rule.ts:127` exports `duplicateBlockAcrossFiles: Rule` and `hardcoded-secret-rule.ts:5` exports `hardcodedSecret: Rule`, so both become `rule.ts` in their own directories; `duplicate-block-clustering.ts` exports the cluster types, the threshold defaults at line 29, and `clusterBlocks`, so it becomes `clustering.ts`; `hardcoded-secret-patterns.ts:1` exports `hardcodedSecretPatterns`, so it becomes `patterns.ts`.
- Rename with `git mv` so history follows each file and contents stay byte-identical; the only content edits are the import specifiers in `agent-lint/src/rule-registry.ts` and inside the renamed files that import each other.
- Leave single-file rules untouched: a file that is the rule's only file is correctly named after the rule, which is the round-1 convention this item does not revisit.

## Preserved behavior

1. Both directory rules keep their ids, explanations, severities, options, and findings exactly. Regression never allowed: a rename that changes which rule the registry loads or what it reports. Pinning tests: the full agent-lint suite, including the relocated `rule.test.ts` and `clustering.test.ts` suites and the fixture CLI cases, passing with unchanged expectations.
2. The clustering engine's behaviour and defaults are unchanged. Regression never allowed: a content edit beyond import paths smuggled into a rename. Pinning test: `clustering.test.ts` (formerly `duplicate-block-clustering.test.ts`) passing unmodified apart from its self-import.

## Assumptions

1. The only rule directories are `agent-lint/src/rules/duplicate-block-across-files/` and `agent-lint/src/rules/hardcoded-secret/`; every other rule is a single file named after its rule id directly under `agent-lint/src/rules/`.
2. References to the current filenames outside the directories are the two registry imports at `agent-lint/src/rule-registry.ts:2` and `agent-lint/src/rule-registry.ts:7`, the self-imports in the two rule test files, the clustering import inside the duplicate-block rule file, and the patterns import inside the hardcoded-secret rule file; `agent-lint/README.md` and `product/specs/agent-lint.md` contain no `.ts` path references to these files (round 4 checked the same surface).
3. Dependencies for this workspace were already prepared for the preceding changes on this branch (lockfile unchanged), so Step 0's install steps are not repeated; verification still runs the package's own test, typecheck, and lint commands beside `$janissary/scripts/run.mjs check-diff`.

## Existing functionality

1. The registry in `agent-lint/src/rule-registry.ts` is the single production importer of both rule files, so repointing its two imports plus the intra-directory imports covers every production reference.
2. Round 4's rename (`meaningful-names-for-rule-directory-files.md`) established the `git mv` plus import-repointing procedure and verified no README or spec path references exist; this plan repeats that procedure with the stricter naming rule.

## Implementation steps

1. Rename the eight files with `git mv`: `duplicate-block-rule.ts` to `rule.ts` and its test to `rule.test.ts`, `duplicate-block-clustering.ts` to `clustering.ts` and its test to `clustering.test.ts`, `hardcoded-secret-rule.ts` to `rule.ts` and its test to `rule.test.ts`, and `hardcoded-secret-patterns.ts` to `patterns.ts`, all within their existing directories. Repoint the imports: `rule-registry.ts` (both rule imports), each renamed test's self-import, the clustering import inside the duplicate-block `rule.ts`, and the patterns import inside the hardcoded-secret `rule.ts`. Observable example: the registry imports `duplicateBlockAcrossFiles` from `./rules/duplicate-block-across-files/rule.js`. After this step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run test`, `npm --prefix agent-lint run typecheck`, and `npm --prefix agent-lint run lint`, fixing failures before proceeding.
2. Verify no stale references: search `agent-lint/src/`, `agent-lint/README.md`, and `product/specs/agent-lint.md` for the old basenames and confirm only historical complete plans still mention them; confirm no basename inside a rule directory contains its rule's name. Build agent-lint and run the duplicate-block fixture configuration and `npm run lint:agents`, expecting the same warn findings and exit 0 as before the rename. After this step run `$janissary/scripts/run.mjs check-diff` once more.

## Tests

- No new tests: the change is rename-only, so the relocated suites are the regression proof — `rule.test.ts` and `clustering.test.ts` in the duplicate-block directory, `rule.test.ts` in the hardcoded-secret directory, and the full agent-lint suite (362 tests at the preceding commit) passing with unchanged expectations.
- Manual verification: the fixture CLI run and `npm run lint:agents` print the same findings as before the rename, and a filename search confirms requirement 1.

## Out of scope

- Renaming single-file rules, rule directories, rule ids, exports, or any file outside the two rule directories.
- Content changes beyond import specifiers, and editing historical complete plans that reference the old paths.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or any `help/` page; no help page describes agent-lint internals.

## Verification

After each implementation step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run test`, `npm --prefix agent-lint run typecheck`, and `npm --prefix agent-lint run lint`, fixing failures before moving on; never `npm run check`. Finally confirm with a directory listing and reference search that requirements 1 and 4 hold, run the duplicate-block fixture CLI and `npm run lint:agents` for unchanged findings, and confirm the PR is still open on the same head branch before publishing.

# refactor(agent-lint): group each multi-file rule's modules under a rule-named directory

**Complexity: 5/10** — ~318 production lines relocated across 4 edited files and 5 requirements (p=5.44)

## Goal

Organize the code for each lint rule so that every rule's code lives in a single file named after the rule when all of it fits in one file, and in a directory named after the rule when the rule needs multiple files. Today most rules already satisfy the single-file form, but two rules keep a companion module flat beside the rule files in `agent-lint/src/rules/` with no grouping: `duplicate-block-across-files` has `duplicate-block-clustering.ts`, and `hardcoded-secret` has `hardcoded-secret-patterns.ts`. Grouping each multi-file rule's modules under a directory named after the rule makes the rule inventory readable at a glance and keeps a rule's companion files from reading as separate rules. This is an organization-only refactor: no lint behavior, message, severity, or configuration changes.

## Requirements

1. Every rule whose code fits in a single file stays in its own file named after the rule under `agent-lint/src/rules/` (entry text: "organize the code for each rule in its own file when all the code fits in a single file"). The eight single-file rules — `broken-relative-link`, `duplicate-instruction`, `empty-link-destination`, `filler-phrase`, `generic-instruction`, `invisible-unicode`, `placeholder-marker`, `unclosed-code-fence` — do not move.
2. Every rule whose code needs multiple files under `agent-lint/src/rules/` lives in a directory named after the rule (entry text: "otherwise in a directory when there are multiple files. the file or directory should be named after the rule."). Concretely: `duplicate-block-across-files.ts` and `duplicate-block-clustering.ts` move under `agent-lint/src/rules/duplicate-block-across-files/`, and `hardcoded-secret.ts` and `hardcoded-secret-patterns.ts` move under `agent-lint/src/rules/hardcoded-secret/`. File names inside each directory keep their existing names, so the rule entry file is still named after the rule.
3. Rule registration resolves exactly as before: `agent-lint/src/rule-registry.ts` imports the two moved rule entry files from their new locations, with rule ids, explanations, and default severities unchanged.
4. No behavior changes. Exported symbols keep their names and defining files move with their importers updated in the same change, with no forwarding re-exports or barrels left behind (imports guideline: "Import each symbol from the file that defines it... leave no forwarding re-export").
5. Colocated tests move with their source: `duplicate-block-across-files.test.ts`, `duplicate-block-clustering.test.ts`, and `hardcoded-secret.test.ts` move into the same rule-named directories as the files they test, with their assertions unchanged.

## Design decisions

- Only modules under `agent-lint/src/rules/` are reorganized. Shared domain helpers in `agent-lint/src/markdown/`, `agent-lint/src/fs/`, and the engine modules beside them stay where they are: they are utilities grouped by domain, not code belonging to one rule's module set, and moving single-caller helpers such as `segment-blocks` or `exact-path` into rule directories would dissolve the shared `markdown/` and `fs/` namespaces this entry does not name.
- Keep existing file names inside the new directories instead of shortening `duplicate-block-clustering.ts` to `clustering.ts` or `hardcoded-secret-patterns.ts` to `patterns.ts`. The directory carries the rule name, inner names already say what each file holds, and keeping them leaves same-directory imports (`./duplicate-block-clustering.js`, `./hardcoded-secret-patterns.js`) byte-for-byte unchanged; only out-of-directory imports and the two fixture-relative path resolutions in the moved tests deepen by one level.
- Update only the import depth that the move changes: imports reaching out of the new directories (`../rule.js`, `../talisman-overlap.js`, `../markdown/…`) gain one more `../`, and the two registry imports gain the directory segment. No import is repointed at a barrel, because none is added (imports guideline: never add a barrel whose only job is re-exporting).
- Use plain moves of the tracked files so git records renames, and make no code edits beyond the import paths above. Each moved production file stays well under the 200-line limit, so no extraction is triggered (`ai/guidelines/code-guidelines.md` file-size rule).

## Preserved behavior

1. `duplicate-block-across-files` reports the same clusters with the same message shape. Regression never allowed: any change to clustering thresholds, message wording, counts, or report ordering caused by the move. Pinning test: `agent-lint/src/rules/duplicate-block-across-files.test.ts` "reports the exact duplicate block across two files" (the fixture case asserting the complete NDJSON line), which must keep passing with unchanged assertions at its new location.
2. Clustering results are identical for identical input. Regression never allowed: `clusterBlocks` output changing because its module moved. Pinning test: `agent-lint/src/rules/duplicate-block-clustering.test.ts` "merges near copies into the canonical cluster", which must keep passing unmodified.
3. `hardcoded-secret` reports the same provider shapes at the same positions with the same message. Regression never allowed: a pattern being dropped or altered in the move. Pinning test: `agent-lint/src/rules/hardcoded-secret.test.ts` covering each provider shape, which must keep passing unmodified.
4. The registry still exposes all ten rules with the same ids and default severities, and a run through the CLI still finds the moved rules. Regression never allowed: a moved rule silently unregistering because its registry import broke. Pinning test: the full `agent-lint` suite, including `agent-lint/src/run-cli.test.ts` cases that run the real registry, plus the fixture CLI case in preserved behavior 1.

## Assumptions

1. The rule inventory is the ten modules registered in `agent-lint/src/rule-registry.ts:13` `ruleRegistry`; a rule's "code" for this entry means the modules under `agent-lint/src/rules/` implementing it.
2. `duplicate-block-across-files` needs two files under `agent-lint/src/rules/`: the rule module at `agent-lint/src/rules/duplicate-block-across-files.ts:79` `duplicateBlockAcrossFiles` imports `clusterBlocks` from `./duplicate-block-clustering.js` at `agent-lint/src/rules/duplicate-block-across-files.ts:4`.
3. `hardcoded-secret` needs two files under `agent-lint/src/rules/`: `agent-lint/src/rules/hardcoded-secret.ts:3` imports `hardcodedSecretPatterns` from `./hardcoded-secret-patterns.js`.
4. Every other registered rule is a single file under `agent-lint/src/rules/` named after its rule id, so requirement 1 is already satisfied for them and they stay put.
5. `agent-lint/src/markdown/segment-blocks.ts` and the other `markdown/` and `fs/` helpers are shared domain utilities (for example `line-normalization` is used by both `duplicate-instruction` and `segment-blocks`), so they remain outside the per-rule directories per the design decision above.
6. The package typechecks everything under `agent-lint/src/**/*.ts` (`agent-lint/tsconfig.json` `include`), so moving files one directory deeper needs no configuration change; only relative import paths change.

## Existing functionality

1. The rule registry imports each rule entry from its file under `agent-lint/src/rules/` and lists ids and default severities (`agent-lint/src/rule-registry.ts:1`); the two moved entries are repointed there.
2. Colocated-test convention: tests sit beside the source they test (`agent-lint/src/rules/duplicate-block-clustering.test.ts:3` imports `./duplicate-block-clustering.js`), and the testing guidelines say to move colocated tests with their source during a namespace move and update import paths — here the same-directory imports stay valid unchanged because file names are kept, while out-of-directory imports and fixture-relative resolves deepen by one level.
3. The whole-run `checkAll` contract the moved `duplicate-block-across-files` rule implements (`agent-lint/src/rules/duplicate-block-across-files.ts:83`) is untouched; only its location changes.

## Implementation steps

1. Create `agent-lint/src/rules/duplicate-block-across-files/` and `agent-lint/src/rules/hardcoded-secret/`. Move `duplicate-block-across-files.ts`, `duplicate-block-clustering.ts`, `duplicate-block-across-files.test.ts`, and `duplicate-block-clustering.test.ts` into the first directory, and `hardcoded-secret.ts`, `hardcoded-secret-patterns.ts`, and `hardcoded-secret.test.ts` into the second. In the moved rule and clustering files, deepen out-of-directory imports by one `../` (`../rule.js`, `../markdown/segment-blocks.js`, `../talisman-overlap.js` become `../../…`); same-directory imports stay unchanged, while out-of-directory imports in the moved tests and their fixture-relative path resolutions (`fixtureDir` in the duplicate-block test, `configDir` in the hardcoded-secret test) deepen by one level. Observable example: `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-across-files.ts` still exports `duplicateBlockAcrossFiles` with the same `checkAll` behavior. After this step run `$janissary/scripts/run.mjs check-diff` — note the root diff check does not run the `agent-lint` package's own tests, so also run `npm --prefix agent-lint run test` and `npm --prefix agent-lint run typecheck` to confirm the moved modules still resolve.
2. Repoint the two registry imports in `agent-lint/src/rule-registry.ts` at the new directory locations (`./rules/duplicate-block-across-files/duplicate-block-across-files.js` and `./rules/hardcoded-secret/hardcoded-secret.js`). Observable example: a fixture run of the built CLI over `agent-lint/test-fixtures/duplicate-block-across-files/` still prints the one `warn` cluster line for `main.md` and `other.md`. After this step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run test`, and `npm --prefix agent-lint run typecheck`.
3. Confirm no stale path references remain: search the tree (excluding `node_modules`, `dist`, and historical complete plans) for `rules/duplicate-block-clustering`, `rules/hardcoded-secret-patterns`, and the old flat rule paths, and confirm the only hits are the new directory paths. The functional spec `product/specs/agent-lint.md` describes rule behavior without file layout and `agent-lint/README.md` names no source paths for these modules, so neither changes; no `help/` page describes source layout, so help is untouched. After this step run `$janissary/scripts/run.mjs check-diff` once more.

## Tests

No new tests: the behavior under test is unchanged, and the relocated suites are the regression proof (testing practices for refactors: verify the tests still pass after the change). The moved test files keep every assertion:

- `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-across-files.test.ts` — fixture CLI report through the real registry, merged variants, possibly-related band, counts, and negative cases (requirements 3 and 5; preserved behavior 1 and 4).
- `agent-lint/src/rules/duplicate-block-across-files/duplicate-block-clustering.test.ts` — pure clustering thresholds and placement (requirement 5; preserved behavior 2).
- `agent-lint/src/rules/hardcoded-secret/hardcoded-secret.test.ts` — every provider shape and reporting order (requirement 5; preserved behavior 3).
- The rest of the `agent-lint` suite (21 files, 309 tests at baseline) runs unmodified, including `run-cli.test.ts` against the real registry (preserved behavior 4).

## Out of scope

- Shared helpers outside `agent-lint/src/rules/` (`markdown/`, `fs/`, `talisman-overlap`, engine modules) keep their locations and names.
- Entries 2 and 3 of the branch backlog also touch the `duplicate-block-across-files` rule (a `minimum_files` configuration and configurable clustering parameters). They overlap each other, not this entry: this plan changes no thresholds, constants, or configuration, and leaves those behaviors for the run that picks them.
- No spec, README, or help changes: none of them states the source layout being reorganized, and behavior is unchanged.
- Historical complete plans keep their original path citations; they are records of completed work, not live references.

## Verification

1. `$janissary/scripts/run.mjs check-diff` after each implementation step, plus `npm --prefix agent-lint run test` and `npm --prefix agent-lint run typecheck` (the root diff check does not select the `agent-lint` package's tests).
2. Manual check: build the package (`npm run build:agent-lint` from the repository root, or `npm --prefix agent-lint run build`) and run `node agent-lint/dist/cli.js --config agent-lint/test-fixtures/duplicate-block-across-files/agent-lint.config.json`. Expect exit 0 and exactly one `duplicate-block-across-files` `warn` line naming `main.md` and `other.md` at similarity 1.00. Failure looks like a module-resolution error, no line, or a changed message.
3. Read the final `agent-lint/src/rules/` tree: eight rule-named files and two rule-named directories (`duplicate-block-across-files/`, `hardcoded-secret/`), each multi-file rule's modules and colocated tests inside its directory, and no other layout change.

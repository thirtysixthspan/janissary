# refactor(agent-lint): colocate each rule's fixtures in a fixtures directory inside its rule directory

**Complexity: 4/10** — ~15 added production lines in 8 files, 5 requirements, 5 scenarios (p=5.05)

## Goal

Move the on-disk text fixtures for every rule that has them into a `fixtures/` directory inside that rule's own directory, creating a directory for each rule that requires fixtures. The named work item reads: "move relevant text fixtures into a fixtures directory within each rule directory", clarified by: "create a directory for each rule that requires fixtures". Eight rules have per-rule fixture sets under `agent-lint/test-fixtures/<rule-id>/` today: `broken-relative-link`, `duplicate-block-across-files`, `duplicate-instruction`, `empty-link-destination`, `filler-phrase`, `generic-instruction`, `placeholder-marker`, and `unclosed-code-fence`. Only `duplicate-block-across-files` already has a rule directory; the other seven rules are single files at `agent-lint/src/rules/<rule-id>.ts`. Each of those rules therefore gets a directory `agent-lint/src/rules/<rule-id>/` holding its code as `rule.ts`, its test as `rule.test.ts` (the naming the preceding changes established for files inside rule directories), and its fixtures under `fixtures/`, so everything belonging to a rule sits in one directory. `agent-lint/test-fixtures/` is left holding only the engine fixtures, which belong to no rule.

## Requirements

1. Each of the eight fixture-requiring rules has a directory `agent-lint/src/rules/<rule-id>/` containing a `fixtures/` directory, and every file formerly under `agent-lint/test-fixtures/<rule-id>/` — the Markdown text fixtures, their `agent-lint.config.json`, and any variant configs (`off.json`, `warn.json`) — now lives under that rule's `fixtures/`, byte-identical, with nothing left under `agent-lint/test-fixtures/<rule-id>/`.
2. The seven single-file rules move their code and tests into their new directories as `rule.ts` and `rule.test.ts`; `duplicate-block-across-files` keeps its existing `rule.ts`, `clustering.ts`, and tests, gaining only the `fixtures/` directory. Rules that require no on-disk fixtures are untouched: `hardcoded-secret` keeps its directory and inline temporary test files, and `invisible-unicode` stays a single file.
3. All imports are repointed: the registry imports each moved rule from `./rules/<rule-id>/rule.js`, moved sources import shared modules one level deeper (`../../`), and each moved test imports its rule from `./rule.js`, shared modules from `../../`, and resolves its fixtures as `path.resolve(import.meta.dirname, 'fixtures')`. No reference to `test-fixtures/<rule-id>` remains in `agent-lint/src/`, `agent-lint/README.md`, or `product/specs/agent-lint.md` (historical complete plans keep theirs).
4. The engine fixtures stay where they are: `agent-lint/test-fixtures/engine/` and its consumers in `agent-lint/src/run-cli.test.ts` and `agent-lint/src/files.test.ts` are unchanged, leaving `engine/` as the only entry under `agent-lint/test-fixtures/`.
5. Behaviour is unchanged: rule ids, exports, severities, options, fixture contents, and every test expectation stay as they are; only locations and import paths move.

## Design decisions

- Give each fixture-requiring rule a full directory — `rule.ts`, `rule.test.ts`, and `fixtures/` — rather than a directory holding only fixtures beside the existing single file. A fixtures-only directory next to `<rule-id>.ts` would split one rule across a file and a same-named directory; the directory holding the rule's code, test, and fixtures is the colocation the preceding rename established (`duplicate-block-across-files/rule.ts`, `hardcoded-secret/rule.ts`), now extended to every rule that requires fixtures.
- Move files with `git mv` so contents stay byte-identical and history follows; the only content edits are relative import specifiers (one level deeper for shared modules) and each test's `fixtureDir` resolution.
- Move each fixture set whole, including its config JSON and subdirectories (`Docs/`, `sub/`, `target-dir/` for `broken-relative-link`), because the fixture configs name their files relative to the config's directory and the tests run the CLI against the fixture directory.
- Leave `hardcoded-secret` and `invisible-unicode` alone: neither has on-disk text fixtures (their tests write temporary files), so neither requires a fixtures directory under this item's criterion.

## Preserved behavior

1. Every rule's findings, messages, and severities are unchanged, including through the fixture CLI runs. Regression never allowed: a moved fixture or import silently changing what a test loads. Pinning tests: the eight relocated rule suites and their fixture CLI cases, passing with unchanged expectations.
2. The engine and CLI behaviour over `agent-lint/test-fixtures/engine/` is unchanged. Regression never allowed: the engine fixtures moving or their consumers breaking. Pinning tests: `agent-lint/src/run-cli.test.ts` and `agent-lint/src/files.test.ts`, unmodified.
3. Clustering, thresholds, and the duplicate-block fixture report are unchanged. Regression never allowed: a content change to a moved fixture file. Pinning test: `agent-lint/src/rules/duplicate-block-across-files/rule.test.ts` fixture cases, passing unmodified apart from the fixture path.

## Assumptions

1. The eight fixture-requiring rules are exactly those with a directory under `agent-lint/test-fixtures/` other than `engine/`; `hardcoded-secret` and `invisible-unicode` tests write their Markdown to temporary directories inline (`hardcoded-secret-rule.test.ts` and `invisible-unicode.test.ts`).
2. Each single-file rule's imports are only from shared modules one level up (`../rule.js`, `../markdown/...`, `../fs/...` in sources; `../rule-registry.js`, `../run-cli.js`, `../rule.js` in tests) plus the self-import `./<rule-id>.js`; the registry at `agent-lint/src/rule-registry.ts:1` is the only production importer of each.
3. Each affected test resolves fixtures through a single `fixtureDir` constant built from `import.meta.dirname` with `'test-fixtures'` and the rule id, in either one-line or multi-line form.
4. No `README.md` or spec text references the per-rule fixture paths (checked for the duplicate-block fixture in the preceding rename; the same search is repeated in step 2).
5. `agent-lint` is its own package whose tests the root diff check does not select (preceding rounds' precedent), so verification runs the package's own test, typecheck, and lint commands beside `$janissary/scripts/run.mjs check-diff`.

## Existing functionality

1. `git mv` preserved byte-identical contents and history through the preceding two renames (`duplicate-block-rule.ts` to `rule.ts`, `hardcoded-secret-patterns.ts` to `patterns.ts`); the same procedure moves the fixture sets and the seven rule/test pairs.
2. Each test's `runCli(['--config', ...], fixtureDir, ruleRegistry, io)` harness runs the real registry against its fixture directory, so relocating the directory and the `fixtureDir` constant exercises the whole path with no new harness.
3. The registry's import list is the single place production code names each rule file, so repointing seven imports there plus the moved files' own relative imports covers every reference.

## Implementation steps

1. For the seven single-file rules (`broken-relative-link`, `duplicate-instruction`, `empty-link-destination`, `filler-phrase`, `generic-instruction`, `placeholder-marker`, `unclosed-code-fence`): create `agent-lint/src/rules/<rule-id>/fixtures/`, `git mv` each entry of `agent-lint/test-fixtures/<rule-id>/` into it, and `git mv` `agent-lint/src/rules/<rule-id>.ts` to `agent-lint/src/rules/<rule-id>/rule.ts` and its test to `rule.test.ts`. For `duplicate-block-across-files`: create its `fixtures/` directory and `git mv` the contents of `agent-lint/test-fixtures/duplicate-block-across-files/` into it. Repoint imports: the seven registry imports to `./rules/<rule-id>/rule.js`; in each moved source, `../` shared imports to `../../`; in each moved test, shared imports to `../../`, the self-import to `./rule.js`, and `fixtureDir` to `path.resolve(import.meta.dirname, 'fixtures')`; and in the duplicate-block `rule.test.ts`, `fixtureDir` likewise. Observable example: `broken-relative-link`'s test resolves fixtures at `agent-lint/src/rules/broken-relative-link/fixtures` and imports its rule from `./rule.js`. After this step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run test`, `npm --prefix agent-lint run typecheck`, and `npm --prefix agent-lint run lint`, fixing failures before proceeding.
2. Verify the move is complete and clean: list `agent-lint/test-fixtures/` (only `engine/` remains), search `agent-lint/src/`, `agent-lint/README.md`, and `product/specs/agent-lint.md` for `test-fixtures/<rule-id>` references to the moved rules (none should remain), and confirm `git diff` shows pure renames plus import-path edits with no fixture content changes. Run `npm run lint:agents` and the duplicate-block fixture CLI from its new location, expecting the same findings and exit 0. After this step run `$janissary/scripts/run.mjs check-diff` once more.

## Tests

- No new tests: the change is relocation-only, so the relocated suites are the regression proof — the eight moved or fixture-relocated rule suites (including every per-rule fixture CLI case) passing with unchanged expectations, and the full agent-lint suite (362 tests at the preceding commit) green.
- Manual verification: directory listings confirm each `fixtures/` directory holds its rule's former fixture set byte-identical (`git mv` renames at 100% similarity), `agent-lint/test-fixtures/` contains only `engine/`, the duplicate-block fixture CLI run from its new location prints the same warn line, and `npm run lint:agents` exits 0.

## Out of scope

- Moving the engine fixtures, or creating fixtures directories for `hardcoded-secret` or `invisible-unicode`, whose tests use inline temporary files.
- Renaming any rule directory, changing fixture contents, configs, rule ids, or exports, or editing historical complete plans and the PR description's fixture path references.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or any `help/` page.

## Verification

After each implementation step run `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run test`, `npm --prefix agent-lint run typecheck`, and `npm --prefix agent-lint run lint`, fixing failures before moving on; never `npm run check`. Finally confirm requirements 1–4 by listing, a reference search, and `git status` rename detection, run `npm run lint:agents` and the relocated duplicate-block fixture CLI for unchanged findings, and confirm the PR is still open on the same head branch before publishing.

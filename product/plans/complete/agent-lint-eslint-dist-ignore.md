# fix(agent-lint): ignore build output in the package ESLint config

**Complexity: 2/10** — ~3 added production lines, 1 edited file, 5 requirements, 3 scenarios (p=3.95)

## Goal

Make the `agent-lint` package lint deterministic by ignoring its generated build output, so a lint run reports the same source findings whether or not a build ran first. This resolves the recorded pull-request backlog entry "Ignore build output in the package ESLint configuration so lint results do not depend on generated files" on PR 2522.

## Requirements

1. `agent-lint/eslint.config.mjs` gains a global ESLint ignores block listing `dist/`, following the ignore block shape in the root `eslint.config.mjs`, and nothing else in that file changes (backlog proposal).
2. Running the package build script and then the package lint script, so the generated `dist/` tree exists during the lint pass, reports only source files; the lint result no longer depends on whether the build ran first (backlog issue).
3. The root ESLint ignore for `agent-lint/` is unchanged, so root lint still skips the whole package (backlog proposal).
4. The package build configuration is untouched: the package typecheck script still passes and `agent-lint/tsconfig.json` does not change (backlog proposal).
5. An automated root test pins requirement 1 so the global ignore cannot silently disappear, in the style of the existing root tests that pin package configuration.

## Design decisions

- Add one global ignores block listing only `dist/` as the final argument to the package `ts.config(...)` call, mirroring the root config's global ignores block shape at `eslint.config.mjs:210`; a config object containing only `ignores` applies globally in flat config, which is what keeps the build output out of every rule block at once (backlog proposal; Assumption 1).
- Ignore exactly `dist/`, the tree `agent-lint/tsconfig.json` fixes as `outDir`, rather than a broader pattern: the ignored tree is then exactly the generated one, and source under `src/` is never hidden (Assumptions 2 and 3).

## Preserved behavior

None found. This subplan adds a global ignore for generated output only; no existing source-file lint behavior changes, and requirements 2 to 4 pin the lint and typecheck outcomes that must hold after the change.

## Assumptions

1. `agent-lint/eslint.config.mjs:5` "`export default ts.config(`" starts a flat config with no global ignores block: the only `ignores` entries in the file are the per-block test exclusions at lines 14, 30 and 38.
2. `agent-lint/package.json:7` "`\"build\": \"tsc -p tsconfig.json\"`" and `agent-lint/package.json:10` "`\"lint\": \"eslint .\"`" build into the package and lint the whole package directory, so generated files are traversed whenever they exist.
3. `agent-lint/tsconfig.json:11` "`\"outDir\": \"dist\"`" fixes the build output tree to `dist/` relative to the package.

## Existing functionality

1. `eslint.config.mjs:210` "`ignores: ['dist/', 'temp/', 'web/dist/', 'node_modules/', '**/.janissary/', '**/coverage/', 'scripts/docs-screenshots/fixtures/', 'documentation/.vitepress/', 'chrome-extension/', 'agent-lint/'],`" is the root global ignores block whose shape requirement 1 follows, and whose `'agent-lint/'` entry requirement 3 leaves unchanged.
2. `agent-lint/tsconfig.json:11` "`\"outDir\": \"dist\"`" is the existing build configuration that defines exactly the tree requirement 1 ignores; requirement 4 leaves it unchanged.
3. `agent-lint/package.json:7` "`\"build\": \"tsc -p tsconfig.json\"`", `agent-lint/package.json:9` "`\"typecheck\": \"tsc --noEmit -p tsconfig.json\"`" and `agent-lint/package.json:10` "`\"lint\": \"eslint .\"`" are the existing package scripts verification runs unchanged.

## Implementation steps

1. Add the global ignores block listing `dist/` to `agent-lint/eslint.config.mjs` per requirement 1, changing nothing else in that file and leaving the root `eslint.config.mjs` unchanged per requirement 3. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add `scripts/agent-lint-eslint-config.test.mjs`, a root server-project test in the style of `scripts/agent-lint-dependencies.test.mjs` and `scripts/ci-workflow.test.mjs`, asserting that the package ESLint config carries a global ignores block listing `dist/` (requirement 5). Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/testing.md` with a short subsection stating that the `agent-lint` package lint ignores its `dist/` build output so its results do not depend on a prior build, and that the root lint still ignores `agent-lint/` entirely. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/agent-lint-eslint-config.test.mjs` (new): reads `agent-lint/eslint.config.mjs` and pins a global ignores block listing `dist/` (requirement 1), so removing the block fails this test.
- Manual package verification named in the backlog proposal, not new automated tests: run `npm --prefix agent-lint run build` and then `npm --prefix agent-lint run lint` so the generated `dist/` tree exists during the lint pass, confirming lint reports only source files (requirement 2); run `npm --prefix agent-lint run typecheck` confirming the build configuration is untouched (requirement 4). The package must be installed first with `npm ci --prefix agent-lint` if `agent-lint/node_modules/` is absent.
- Existing root tests that pin neighbouring configuration, such as `scripts/agent-lint-dependencies.test.mjs`, must keep passing unchanged.

## Out of scope

- Any other change to `agent-lint/eslint.config.mjs` beyond the one global ignores block, and any change to the root ESLint config, the package `tsconfig.json`, or the package scripts.
- Adding a `vitest.config.ts` or any test-exclusion change for `dist/` under `agent-lint/`; the backlog entry covers ESLint only.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`, which is owned by `update-documentation.md`.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each implementation step.
2. `npm --prefix agent-lint run build` followed by `npm --prefix agent-lint run lint` passes with `agent-lint/dist/` present, and no finding names a file under `dist/`; running lint before any build gives the same result. A finding under `dist/` is the failure this check exists to catch.
3. `npm --prefix agent-lint run typecheck` passes, and `git diff` shows no change to `agent-lint/tsconfig.json`, `agent-lint/package.json` or the root `eslint.config.mjs` (requirements 3 and 4).
4. Read `agent-lint/eslint.config.mjs` beside the root block at `eslint.config.mjs:210`: the package file gains only the global ignores block listing `dist/`, with every rule block byte-for-byte otherwise unchanged (requirement 1).

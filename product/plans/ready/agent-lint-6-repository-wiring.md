# feat(agent-lint): wire agent-lint into the root config, scripts, CI and spec

**Complexity: 4/10** — ~22 added production lines, 2 edited production files, 10 requirements (p=5.19)

## Goal

Wire the finished linter from agent-lint-5-broken-relative-link-rule.md into this repository, per `./product/plans/complete/agent-lint.md`: a root config over `ai/**/*.md` and `AGENTS.md`, the one real broken link fixed, root `build:agent-lint` and `lint:agents` scripts, a separate `agent-lint` CI job, root tests pinning all of it, and the testing spec updated. This subplan depends on agent-lint-5-broken-relative-link-rule.md, through which it depends on agent-lint-4-parsing-and-path-helpers.md, agent-lint-3-engine-cli.md, agent-lint-2-config-and-files.md and agent-lint-1-scaffold-package.md. Everything lands in one commit so the run is green from its first CI appearance: the new job calls the root scripts over a tree whose root config and fixed link are already present in that same commit.

## Requirements

1. The root `agent-lint.config.json` has `files` exactly `["ai/**/*.md", "AGENTS.md"]`, `ignores` exactly `["ai/AGENTS_TEMPLATE.md"]`, and `rules` exactly setting `broken-relative-link` to `"error"`. The template is ignored because its links are written relative to the repository it is copied into (source requirement 27).
2. The link `../../AGENTS.md` at `ai/tasks/workspace/prepare-workspace.md:14` is corrected to `../../../AGENTS.md`, so a run over the root config reports no violations and exits 0 (source requirement 28).
3. The root `package.json` gains exactly two scripts: `"build:agent-lint": "npm --prefix agent-lint run build"`, which compiles agent-lint to `agent-lint/dist/` through the package's own build, and `"lint:agents": "npm run build:agent-lint && node agent-lint/dist/cli.js"` (source requirement 29).
4. `.github/workflows/ci.yml` gains a separate `agent-lint` job after the `build` job, with `name: agent-lint` and `runs-on: ubuntu-latest`. Its steps, in order, check out with `actions/checkout@v7`, set up Node 24 with `actions/setup-node@v7`, `cache: npm` and `cache-dependency-path: agent-lint/package-lock.json`, install agent-lint's dependencies with `npm ci --prefix agent-lint`, and run `npm run lint:agents`. It has no step running agent-lint's own tests, typecheck or ESLint (source requirement 30).
5. The linter run is not added to the root `build`, `lint`, `test`, `check`, `check:full` or `check-diff` scripts, and no existing root script value changes (source requirement 31).
6. The root ESLint, TypeScript, vitest and knip configurations still do not lint, compile, test or scan anything under `agent-lint/` after this subplan: the ESLint ignore from agent-lint-1-scaffold-package.md stays, and this subplan changes none of those configurations (source requirement 32, shared with agent-lint-1-scaffold-package.md).
7. A new test in `scripts/ci-workflow.test.mjs` pins the root `package.json` `build` script as exactly `tsc && npm run build:web`. No existing test covers it (source requirement 33).
8. `scripts/ci-workflow.test.mjs` fails when the `agent-lint` job, its `node-version: 24` or `cache-dependency-path: agent-lint/package-lock.json` step lines, its `npm ci --prefix agent-lint` install, or its `npm run lint:agents` run goes missing or out of order, or when that job gains a step running agent-lint's tests, typecheck or ESLint (source requirements 30 and 34).
9. `scripts/ci-workflow.test.mjs` also fails when any root `build`, `lint`, `test`, `check` or `check:full` script value mentions `agent-lint` or `lint:agents`. The new `build:agent-lint` and `lint:agents` keys themselves are not counted, and `check-diff` is not in this list because preserved behavior 2 pins it separately (source requirement 31).
10. The "Pull request CI" section of `product/specs/testing.md` describes the fifth job, `agent-lint`: five jobs, with `agent-lint` installing with `npm ci --prefix agent-lint` and running `npm run lint:agents`, and the other four unchanged (source requirement 36).

## Design decisions

- agent-lint is compiled with its own `tsc` into the gitignored `agent-lint/dist/` and run as plain JavaScript with `node`, never through `tsx` or Node's type stripping, so `lint:agents` exercises exactly what CI will run; the root `build:agent-lint` script delegates to the package build rather than naming its own compiler flags (design decision in the source plan).
- The name agent-lint is used for the directory, the config file and the CI job, with `lint:agents` as the root package script (design decision in the source plan).
- The new CI job's Node setup keys the npm cache on `agent-lint/package-lock.json` through `cache-dependency-path` rather than the root lockfile the existing jobs default to, because the job installs only the package's dependencies (Assumption 1; source requirement 30).
- All six files in this subplan land in one commit — `agent-lint.config.json`, `ai/tasks/workspace/prepare-workspace.md`, `package.json`, `.github/workflows/ci.yml`, `scripts/ci-workflow.test.mjs` and `product/specs/testing.md` — so the `agent-lint` job never runs against a tree without the root scripts and config it calls or with the unfixed link it would report. The implementation steps below are the editing order inside that one commit, not separate commits.

## Preserved behavior

1. The existing CI jobs `typescript`, `lint`, `tests` and `build` still each run `npm ci` and then `npm run typecheck`, `npm run lint`, `npm run test` and `npm run build` respectively. Regression that must never occur: the agent-lint run is added as a step inside one of these jobs, or one of their commands changes. Pinned by `scripts/ci-workflow.test.mjs:30` "has a %s job that installs dependencies and runs %s", whose four existing cases must keep passing unchanged for the existing jobs even though new `agent-lint` cases are added beside them.
2. `check-diff` selects exactly the checks it selects today and never runs `lint:agents`. Regression that must never occur: `selectChecks` at `scripts/diff-checks.mjs:43` "`export function selectChecks(files, base, quiet = false)`" gains an agent-lint check. Pinned by `scripts/diff-checks.test.mjs:9` "runs today's commands without a base", which must keep passing with that test file unchanged.

## Assumptions

1. The existing CI jobs set up Node 24 with the npm cache and install with `npm ci`: `.github/workflows/ci.yml:20` "`node-version: 24`", `.github/workflows/ci.yml:21` "`cache: npm`", `.github/workflows/ci.yml:58` "`- run: npm ci`", followed by `.github/workflows/ci.yml:59` "`- run: npm run build`" in the last, `build`, job. The new job copies this shape except for its cache key, install and run commands.
2. The broken link is the only real violation in the files the root config covers: `ai/tasks/workspace/prepare-workspace.md:14` "`[`AGENTS.md`](../../AGENTS.md)`" is the link requirement 2 fixes.
3. The remaining violations a root-config scan would find are the template-relative links the config ignores: `ai/AGENTS_TEMPLATE.md:9` "`(ai/guidelines/)`", `ai/AGENTS_TEMPLATE.md:13` "`(ai/tasks/)`" and `ai/AGENTS_TEMPLATE.md:36` "`(ai/guidelines/conventional-commits.md)`", each written as if from the root of the repository the template is copied into.
4. CI and local development run Node 24: `.nvmrc:1` "`24`"; `.github/workflows/ci.yml:20` "`node-version: 24`".

## Existing functionality

1. `scripts/ci-workflow.test.mjs:7` "`function jobBlocks() {`" parses `ci.yml` into job blocks keyed on two-space job names, with trimmed step lines, and `scripts/ci-workflow.test.mjs:24` "`describe('pull request CI workflow'`" pins each existing job's install and run steps; the new `agent-lint` assertions reuse `jobBlocks()` and its trimmed-line shape, so the new job key is `agent-lint:` at two-space indent under `jobs:`.
2. `product/specs/testing.md:27` "`### Pull request CI`" and `product/specs/testing.md:29` "Every pull request against `master` runs four checks in `.github/workflows/ci.yml`" state the current four-job behaviour; requirement 10 extends that paragraph to five.
3. `package.json:9` "`\"build\": \"tsc && npm run build:web\"`" is the script value requirement 7 pins.
4. `scripts/ci-workflow.test.mjs:5` "`const WORKFLOW_FILE = path.resolve('.github/workflows/ci.yml');`" is the pattern for resolving a repository file from the test's working directory, using the `readFileSync` import at `scripts/ci-workflow.test.mjs:1` "`import { readFileSync } from 'node:fs';`" and the `path` import at `scripts/ci-workflow.test.mjs:2` "`import path from 'node:path';`"; the new `package.json` reading reuses that pattern.
5. `tsconfig.json:14` "`\"include\": [\"src/**/*.ts\"]`" is why root TypeScript compiles nothing under `agent-lint/`; requirement 6 leaves it unchanged.
6. `vitest.config.ts:14` "`include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']`" is why root vitest tests nothing under `agent-lint/`; requirement 6 leaves it unchanged.
7. `knip.json:3` "`\"project\": [\"src/**/*.{ts,tsx}\", \"web/src/**/*.{ts,tsx}\"]`" is why root knip scans nothing under `agent-lint/`; requirement 6 leaves it unchanged.

## Implementation steps

Land all four steps in the one commit named in the design decisions; do not commit or push until step 4's checks pass, because the committed `agent-lint` job is the first CI run of `lint:agents`.

1. Add the root `agent-lint.config.json` from requirement 1 and fix `ai/tasks/workspace/prepare-workspace.md:14` per requirement 2. Build command: `$janissary/scripts/run.mjs check-diff`. `lint:agents` does not exist yet, so this step does not claim its output; step 2 proves this step.
2. Add the root `build:agent-lint` and `lint:agents` scripts per requirement 3, changing no other root script (requirement 5). Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run lint:agents`, which must print no violation line and exit 0; if `agent-lint/node_modules/` is absent, run `npm ci --prefix agent-lint` first, exactly as the CI job in step 3 does.
3. Add the `agent-lint` job to `.github/workflows/ci.yml` after `build`, per requirement 4, without touching the four existing jobs (preserved behavior 1). Build command: `$janissary/scripts/run.mjs check-diff`.
4. Extend `scripts/ci-workflow.test.mjs` with the `agent-lint` job assertions, the root-script exclusions and the `build` pin per requirements 7, 8 and 9, reusing `jobBlocks()` and the `package.json` reading pattern in Existing functionality 4, and update `product/specs/testing.md`'s "Pull request CI" section per requirement 10. Build command: `$janissary/scripts/run.mjs check-diff`, then `npm --silent run lint:agents`, which must print nothing and exit 0.

## UI design

1. **Command line.** The user-facing surface is `npm run lint:agents` from the repository root: the linter itself prints nothing on a clean run and exits 0 (the `--silent` form in Verification suppresses npm's own banner), and violations stream as NDJSON lines exactly as agent-lint-5-broken-relative-link-rule.md defines them.
2. **CI checks list.** The pull request's checks list shows a new check named `agent-lint` beside `typescript`, `lint`, `tests` and `build`. Its log shows the violation lines.

## Tests

Root suite (`npm test`):

- `scripts/ci-workflow.test.mjs`: new — the `agent-lint` job exists in `jobBlocks()`, its block contains the trimmed `node-version: 24` and `cache-dependency-path: agent-lint/package-lock.json` lines, `npm ci --prefix agent-lint` comes before `npm run lint:agents`, and no step in the block runs agent-lint's test, typecheck or lint scripts (requirements 4 and 8); new — the root `build` script is exactly `tsc && npm run build:web` (requirement 7); new — no root `build`, `lint`, `test`, `check` or `check:full` script value mentions `agent-lint` or `lint:agents` (requirements 5 and 9). The existing four-job cases must keep passing (preserved behavior 1).
- `scripts/diff-checks.test.mjs` "runs today's commands without a base" must keep passing unchanged (preserved behavior 2).

## Out of scope

- Running agent-lint's own tests, typecheck or ESLint in CI (source plan out of scope).
- Running the linter as part of root `build`, `lint`, `test`, `check`, `check:full` or `check-diff` (source plan out of scope).
- Widening the root ESLint, TypeScript, vitest or knip configurations to cover `agent-lint/` (requirement 6).
- Writing `agent-lint/README.md` (agent-lint-7-readme.md).

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. `npm --silent run lint:agents` from the repository root prints nothing and exits 0; if `agent-lint/node_modules/` is absent, `npm ci --prefix agent-lint` runs first.
3. Temporarily change the fixed link in `ai/tasks/workspace/prepare-workspace.md` back to `../../AGENTS.md` and rerun `npm --silent run lint:agents`. Expect exactly one stdout line, the example in agent-lint-5-broken-relative-link-rule.md step 1, and exit code 1. Revert the change.
4. Temporarily set `broken-relative-link` to `"nope"` in `agent-lint.config.json` and rerun `npm --silent run lint:agents`. Expect a single stderr line, `{"error":"config","message":...}` naming the bad severity, nothing on stdout, and exit code 2. Revert.
5. Read `product/specs/testing.md:27` "Pull request CI" and `.github/workflows/ci.yml` together: the spec names the same five jobs the workflow runs, describes `agent-lint` as installing with `npm ci --prefix agent-lint` rather than the root `npm ci`, and leaves the other four jobs' descriptions unchanged.

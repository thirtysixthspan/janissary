# feat(agent-lint): add talisman dependency, declaration shim, and overlap wrapper

**Complexity: 3/10** — ~20 added lines, 1 edited file, 8 requirements (p=4.78)

## Goal

Land agent-lint's first runtime dependency and the only import site for its one used submodule, with no behavior change, so later subplans can score near-duplicate blocks through a typed wrapper instead of importing talisman directly. This is subplan 1 of the cross-file shared-block detector. Source plan: `product/plans/complete/add-a-cross-file-shared-block-detector.md`. This subplan depends on no earlier subplan. No rule code uses the wrapper yet; this subplan only gates, installs, declares, and wraps the dependency, and proves the interop both typechecks and resolves at runtime.

## Requirements

1. Talisman is added to `agent-lint/package.json` as an exact pin `"talisman": "1.1.6"` under a new `dependencies` object, with no version range. (Source Requirement 10)
2. Before the dependency is installed, `talisman@1.1.6` passes `$janissary/scripts/run.mjs check-malicious-package talisman@1.1.6` with exit 0; any non-zero exit (blocked, quarantined, or check error) stops the install. (Source Requirement 10)
3. The same change updates `agent-lint/package-lock.json`, including talisman's transitive dependencies as resolved there under the existing overrides, and does not touch the root `package-lock.json`. (Source Requirement 10; Source Design decisions, dependency bullet)
4. After install and before anything relies on talisman, the updated agent-lint lockfile is audited with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json` and the audit passes; quarantined locked versions are reported but do not fail the audit, while an exact known-malicious version or an unreadable lockfile (a non-zero exit) blocks reliance on the dependency. (Source Requirement 10)
5. The existing cache-family `overrides` in `agent-lint/package.json` stay exactly as they are. (Source Design decisions, dependency bullet)
6. A local declaration shim at `agent-lint/src/talisman-overlap-shim.d.ts` declares module `talisman/metrics/overlap.js` with a default export of type `(first: string[], second: string[]) => number`, emits no JavaScript, and types the submodule for strict NodeNext compilation. (Source Requirement 10; Source Design decisions, similarity bullet)
7. Exactly one wrapper module at `agent-lint/src/talisman-overlap.ts` default-imports `talisman/metrics/overlap.js` and named-exports one function `talismanOverlap(first, second)` that returns the submodule default export applied pass-through to its two string-array arguments (no copying, deduplication, normalization, or empty-input guard in the wrapper) and returns a number. (Source Design decisions, similarity bullet)
8. No other production file imports talisman — the specifier occurs only in the wrapper import and the shim declaration — and the clustering and rule code in later subplans scores only through this wrapper. (Source Requirement 10)

## Design decisions

- The shim is an ambient declaration file at `agent-lint/src/talisman-overlap-shim.d.ts` declaring module `talisman/metrics/overlap.js` with a default export of type `(first: string[], second: string[]) => number`; it emits no JavaScript and exists only so the strict compiler accepts the submodule import. Its basename deliberately differs from the wrapper's: a `.d.ts` sharing the wrapper's basename is not a separate program file under the existing include and the import then fails to typecheck, whereas a distinct-basename `.d.ts` under `src/` is included by `"include": ["src/**/*.ts"]` (Assumptions 4, 5, 7). It sits beside the wrapper so the one import site and its declaration are found together, and no `tsconfig.json` change is needed or permitted in this subplan.
- The import specifier is `talisman/metrics/overlap.js`, with the `.js` file extension, in both the shim declaration and the wrapper import. Talisman 1.1.6's published package has no `exports` map and its submodule file is `metrics/overlap.js` (the registry and published-build research in the source similarity bullet), and agent-lint runs as ESM under NodeNext (Assumptions 1, 2, 8), so the extensionless subpath would typecheck through the ambient shim yet fail at runtime with `ERR_MODULE_NOT_FOUND`; the `.js` form names the same submodule and is the form NodeNext ESM resolves. (Source Design decisions, similarity bullet)
- The wrapper is `agent-lint/src/talisman-overlap.ts`, named-exporting one function `talismanOverlap(first, second)` that returns the submodule default export applied to its two arguments and nothing else — no copying, deduplication, normalization, or empty-input guard, since talisman builds the compared sets itself and later subplans only ever pass non-empty 3-gram sequences from blocks that cleared the 30-word gate; the CommonJS import shape lives in this file alone. (Source Design decisions, similarity bullet)
- The dependency is installed by hand-adding the exact pin to `agent-lint/package.json` and then running agent-lint's own install with no package argument (`npm install --prefix agent-lint` from the repository root), so the pin is not rewritten as a caret range and only `agent-lint/package.json` and `agent-lint/package-lock.json` change; running the repository root install, or `npm install` with a package argument and no exact-version flag, is not the path. (Assumption 9; Source Design decisions, dependency bullet)
- File scope is exactly those two package files plus the shim and the wrapper: no other existing production file, and no `tsconfig.json` or ESLint config, changes in this subplan. Both new files are a few lines, far under agent-lint's 200-line maximum at `agent-lint/eslint.config.mjs:9` (`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`), so no extraction is planned.

## Preserved behavior

None found. This subplan adds an unused wrapper and a runtime dependency that no existing module imports yet, and changes no existing production file's behavior; rule behavior arrives in later subplans.

## Assumptions

1. Agent-lint compiles with `"module": "NodeNext"` at `agent-lint/tsconfig.json:5`.
2. Agent-lint resolves modules with `"moduleResolution": "NodeNext"` at `agent-lint/tsconfig.json:6`.
3. Agent-lint compiles strictly, with `"strict": true` at `agent-lint/tsconfig.json:7`, which is why the untyped submodule import needs the local shim to typecheck. (Source Assumption 10)
4. The compiler program is the TypeScript files under `src/`, from `"include": ["src/**/*.ts"]` at `agent-lint/tsconfig.json:14`, so a distinct-basename `.d.ts` file under `src/` is part of the program.
5. Sources emit relative to `"rootDir": "src"` at `agent-lint/tsconfig.json:10`; a declaration file contributes no emitted JavaScript.
6. Sources emit to `"outDir": "dist"` at `agent-lint/tsconfig.json:11`, so the built wrapper is `agent-lint/dist/talisman-overlap.js`.
7. Only the Node types are auto-included, from `"types": ["node"]` at `agent-lint/tsconfig.json:12`, so the talisman shim must be an included source file rather than an auto-included `@types` package.
8. Agent-lint runs as ESM, from `"type": "module"` at `agent-lint/package.json:5`, so Node ESM resolution applies to the wrapper's import at runtime.
9. Agent-lint has no runtime dependency today: the dependency-bearing keys in `agent-lint/package.json` are `"overrides": {` at line 12 and `"devDependencies": {` at line 19, with no `"dependencies"` key, so the new `dependencies` object is new. (Source Assumption 7)

## Existing functionality

1. The malicious-package gate at `scripts/check-malicious-package.mjs:26` (`const EXIT = { CLEAN: 0, ERROR: 1, BLOCKED: 2, QUARANTINED: 3 };`) — run through `$janissary/scripts/run.mjs check-malicious-package` for the version gate and the lockfile audit, following the `AGENTS.md` Package updates policy; a named audit lockfile resolves against the working directory at `scripts/check-malicious-package.mjs:183` (`path.resolve(process.cwd(), named)`), which is why the audit argument names `./agent-lint/package-lock.json` from the repository root.
2. Agent-lint's separate install and build — the root `package.json:10` reads `"build:agent-lint": "npm --prefix agent-lint run build"` and `package.json:28` reads `"lint:agents": "npm run build:agent-lint && node agent-lint/dist/cli.js"`, so the package installs and builds under its own prefix and its own lockfile is the one this subplan updates.
3. The existing compiler include at `agent-lint/tsconfig.json:14` (`"include": ["src/**/*.ts"]`) — the shim reuses this program membership with a distinct basename and no `tsconfig.json` edit (Assumption 4).

## Implementation steps

Files touched, in landing order: `agent-lint/package.json` and `agent-lint/package-lock.json` in step 1, then `agent-lint/src/talisman-overlap-shim.d.ts` and `agent-lint/src/talisman-overlap.ts` in step 2; no other file changes in this subplan.

1. Gate, then install, then audit. Run `$janissary/scripts/run.mjs check-malicious-package talisman@1.1.6` and stop if it does not exit 0. Hand-add the exact pin under a new `dependencies` object in `agent-lint/package.json` (no range, and not via a package-argument install without an exact-version flag, which would write a caret range), then run `npm install --prefix agent-lint` with no package argument from the repository root so `agent-lint/package-lock.json` updates and the root lockfile does not, leaving the existing `overrides` unchanged. Audit the updated lockfile with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json` and stop — step 2 must not proceed — if the audit does not pass. Finish green under `$janissary/scripts/run.mjs check-diff` for the package files touched, plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint test`, and `npm --prefix agent-lint run lint`.
2. Add the shim and the wrapper at the paths, specifier, and named export named in Design decisions, with the wrapper exposing only the one pass-through function, and prove the runtime import as part of this step: after `npm --prefix agent-lint run build`, import the built wrapper and confirm it returns 1 for two identical string arrays and 0 for two disjoint ones, because the ambient shim alone can make the typecheck pass for a specifier that Node ESM then fails to resolve. Finish green under `$janissary/scripts/run.mjs check-diff`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint test`, and `npm --prefix agent-lint run lint`.

## Tests

No new test file in this subplan. The wrapper is proven in two parts before any rule code uses it (source Implementation step 1): the strict typecheck fails if the shim and the default-import shape disagree (Requirements 6, 7), and the built-wrapper runtime calls in step 2 prove the specifier resolves under Node ESM and returns talisman's result — 1 for identical arrays, 0 for disjoint ones (Requirement 7); the typecheck alone cannot prove the second part because the ambient shim masks runtime resolution. The gate and audit outcomes (Requirements 2, 4) are step stop/go checks, not unit tests. Talisman's scoring behavior itself is covered later, through the clustering unit tests in `add-a-cross-file-shared-block-detector-5-cross-file-block-clustering.md`, which exercise this wrapper. No existing test file is modified in this subplan; running the existing agent-lint suite in Verification is the regression gate for the install step.

## Out of scope

- Any rule, segmentation, clustering, engine, registry, configuration, spec, or README change — including the README and spec sentences that describe the runtime dependency; those land in later subplans.
- Replacing talisman with a local overlap implementation, and any other talisman submodule; only the `talisman/metrics/overlap.js` submodule file is imported. (Source Out of scope)
- Updating the root package or its lockfile.
- Changing `agent-lint/tsconfig.json` or `agent-lint/eslint.config.mjs`, editing any existing `agent-lint/src` file, or adding a wrapper test file in this subplan.

## Verification

- `$janissary/scripts/run.mjs check-diff` green for the touched paths, plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint test`, and `npm --prefix agent-lint run lint` green; never `npm run check`. The gate prints `OK talisman@1.1.6` with exit 0 before install, and the lockfile audit prints `AUDIT PASSED` after install.
- Manual check: after `npm --prefix agent-lint run build`, importing the built wrapper module (`agent-lint/dist/talisman-overlap.js`, Assumption 6) with node and calling it on two identical 3-gram arrays returns 1, and on two disjoint arrays returns 0. Failure looks like a typecheck error that the submodule cannot be found (the shim is not in the program — check its basename differs from the wrapper's), a runtime `ERR_MODULE_NOT_FOUND` for the talisman subpath (the `.js` extension is missing), a lockfile audit that does not pass, or a second talisman import site: searching `agent-lint/src` for `talisman/metrics` must find exactly the wrapper import and the shim declaration and nothing else. The changed paths are only the four files named under Implementation steps.

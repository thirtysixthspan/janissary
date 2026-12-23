# Relint cached test files when the test-lint wrapper changes

**Complexity: 2/10** — ~9 added lines, 1 production file, 3 requirements (p=3.76)

## Goal

Resolve a review finding on pull request 2688: "Changing the test-lint wrapper around the Vitest plugin does not invalidate ESLint's cache, so local lint can replay reports made under the old wrapper." Someone who edits the wrapper should see its effect in the next `npm run lint`, without having to know about the cache.

The finding was read from ESLint's source, so it was reproduced first. `src/bus.test.ts` was linted into a scratch cache, and `isNotCalledOnce` was then changed to keep the reports it normally drops. A second run with the same cache exited 0 with no reports. A run without the cache reported 12 `vitest/prefer-called-with` errors.

## Requirements

1. Any edit to `eslint.test-lint.mjs` changes the cache key of test files ("A change to the wrapper or the predicate therefore leaves the key of every test file unchanged").
2. An update of the Vitest plugin still changes the key.
3. An unchanged module gives the same key on every run, so the cache keeps working.

## Design decisions

- Give `vitestWithoutFixes` its own `meta`, with the plugin's name and a version made of the plugin's version, a `+`, and a short hash of the module's source. ESLint puts that version in the key (see Assumption 1).
- Hash the whole file, not the wrapper functions. Nobody then has to add a new helper to a list, and the cost is one relint of test files after an edit that changes only a comment.
- Keep `--cache` in every script.

## Preserved behavior

1. Rule ids stay `vitest/...`, because they come from the key in `plugins` and not from `meta`. Regression to prevent: renamed ids that no longer match `eslint-suppressions.json`. Pinned by `src/eslint-test-lint.test.ts` "applies the Vitest preset to %s".
2. Vitest rules still report without a fix. Pinned by `src/eslint-test-lint.test.ts` "reports %s without rewriting it".

## Assumptions

1. ESLint writes a plugin into the serialized config as its namespace, name, and version: `node_modules/eslint/lib/config/config.js:585` `` return `${namespace}:${pluginId}`; ``.
2. The cache key is a hash of that serialized config: `node_modules/eslint/lib/cli-engine/lint-result-cache.js:56` `` hash(`${pkg.version}_${nodeVersion}_${stringify(config)}`) ``.
3. The rule options in the module are plain values and are already in the key. Only the functions are missing from it.

## Existing functionality

1. The wrapped plugin, which spreads the original and so keeps its `meta`: `eslint.test-lint.mjs` `const vitestWithoutFixes = {`.

## Implementation steps

1. In `eslint.test-lint.mjs`, compute the hash from the module's own file and set `meta` on `vitestWithoutFixes`, with a comment saying why. Add the case to `src/eslint-test-lint.test.ts`. The serialized plugin then reads like `vitest:vitest@1.6.28+0123456789ab` instead of `vitest:vitest@1.6.28`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/testing.md`, say that an edit to the test lint takes effect in the next cached run.

## Tests

In `src/eslint-test-lint.test.ts`, "puts the test-lint source in the cache key" reads the serialized config of a test file and expects the plugin's version followed by the hash of the module on disk (requirements 1 to 3). It fails without the change and needs no lint run.

## Out of scope

- The other findings recorded in `product/backlog/pull-request.md`, including the line reference in the pull request description.
- `eslint-suppressions.json`, which doesn't change.
- Other local config modules. They hold plain options, which are already in the key.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then repeat the reproduction: lint `src/bus.test.ts` with `--cache` and a scratch `--cache-location`, make `isNotCalledOnce` always return true, and lint again with the same cache. Expect 12 `vitest/prefer-called-with` errors. Exit 0 would mean that the stale result was replayed.

# Keep ESLint's --fix from rewriting test assertions

**Complexity: 3/10** — ~14 added lines, 1 file, 4 requirements, 10 test scenarios (p=4.50)

## Goal

Resolve the recorded review finding on pull request 2688: "The existing `lint:fix` script now rewrites the bare call assertions across the test suite into assertions that the mock was called with no arguments." ESLint applies fixes before it applies the baseline, so `--fix` edits recorded violations as well as new ones. A whole-tree dry run on this branch rewrites 310 test files. After this change, the Vitest rules report exactly what they report today and never edit a file.

## Requirements

1. Running ESLint with fixes on leaves `toHaveBeenCalled()`, `toBeCalled()`, and `toHaveBeenCalledOnce()` as written, and `vitest/prefer-called-with` still reports each one as an error ("rewrites the bare call assertions across the test suite").
2. The same holds for every other fixable Vitest rule the test lint enables ("check whether any of them changes what a test asserts").
3. Fixes from rules outside the Vitest plugin still apply to test files ("Before this pull request both were safe to run on test files").
4. The "Test lint baseline" section of `product/specs/testing.md` describes the fixed behavior instead of a known limit.

## Design decisions

- Drop the fix where the plugin is registered, in `eslint.test-lint.mjs`, so `lint:fix`, `lint-files --fix`, a direct `eslint --fix`, and an editor all behave the same. Patching one script would leave the others rewriting tests.
- Wrap each plugin rule so its `create` receives a context whose `report` omits `fix`. ESLint builds each rule's context by extending a shared one through its prototype, so the wrapper extends it the same way. The rule keeps its id, options, message, and location, so the baseline counts don't change.
- Cover every rule in the plugin, not a list of names. Besides `prefer-called-with`, the dry run shows `valid-expect` putting `await` before an assertion that is held in a variable until the test advances its timers, which makes the test wait on a promise nothing has settled yet. It shows `no-import-node-test` moving the `node:test` suite to Vitest, and `prefer-called-exactly-once-with` moving an assertion to an earlier line. The remaining fixes, such as trimming a title, are harmless but were not available before this pull request either, and a list would need checking on every plugin upgrade.

## Preserved behavior

1. `vitest/prefer-called-with` reports a positive bare call check and allows a negated one. Regression to prevent: the wrapper swallows the report along with the fix. Pinned by `src/eslint-test-lint.test.ts` "rejects a positive bare call check and allows a negated one".
2. Rule options still reach the wrapped rules. Regression to prevent: a title with a leading "should" stops being reported. Pinned by `src/eslint-test-lint.test.ts` "rejects a title with %s".

## Assumptions

1. The rule takes no options, so its fix can't be configured off: `node_modules/@vitest/eslint-plugin/dist/index.mjs:4188` `schema: []`.
2. A rule's context is extended through its prototype: `node_modules/eslint/lib/linter/file-context.js:84` `Object.assign(Object.create(this), extension)`.
3. The plugin's enabled rules offer no suggestions, so `fix` is the only edit a report carries: none sets `meta.hasSuggestions`.

## Existing functionality

1. The plugin is registered in one place: `eslint.test-lint.mjs:58` `plugins: { vitest },`.
2. Config tests lint source text through the `ESLint` class: `src/eslint-test-lint.test.ts:10` `const eslint = new ESLint({`.

## Implementation steps

1. In `src/eslint-test-lint.test.ts`, add the cases listed under Tests and confirm they fail. In `eslint.test-lint.mjs`, add a helper that wraps a rule so its reports carry no fix, and register the plugin with every rule wrapped. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/testing.md`, replace the autofix limit in "Test lint baseline" with the fixed behavior. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/eslint-test-lint.test.ts`, with an `ESLint` instance that has `fix: true`:
  - Requirements 1 and 2: one case per fixable rule or matcher. Each asserts that the rule still reports and that ESLint returns no rewritten text. The old behavior returns rewritten text and no report.
  - Requirement 3: a test file with a non-Vitest violation is still rewritten.

## Out of scope

- The three `unicorn/prefer-https` fixes and one `unicorn/prefer-export-from` fix that `--fix` would still make. They come from rules that predate this pull request.
- Fixing or pruning recorded violations.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `npx eslint . --fix-dry-run --format json --concurrency=auto`, which writes nothing. Its `output` fields must contain no Vitest rewrite, and it must not print "There are suppressions left that do not occur anymore". A `toHaveBeenCalledWith()` that replaces a `toHaveBeenCalled()` means a fix still gets through.

# Check missing paths with custom script extensions
**Complexity: 1/10** — No production edits, 2 requirements and 5 scenarios (p=3.01)

## Goal

The five extension cases currently pass when the rule ignores every path. Exercise each spelling through the CLI so a matcher that accepts the configuration but misses the script fails the test.

## Requirements

1. For each of `.d.ts`, `.ps1`, `.R`, `.my_ext` and `.x-y` configured alone, assert that a missing path produces one error at its first character with the full spelling. The review asks for “a finding naming the full path”. Expect exit 1 and empty standard error.
2. Keep the unlisted `missing/a.mjs` silent in each run. The feature plan says the list “replaces the default list”.

## Design decisions

- Supply Markdown to the existing temporary configuration helper. Keep its default input for invalid settings.
- Pair each extension with a literal path in the existing table. Put the unlisted path on line one and the matching path in inline code on line two so a single exact output assertion checks both.

## Preserved behavior

1. The default list must still select both default endings. “checks .mjs and .sh paths by default” catches a missing default.
2. A custom list must still leave runner name checks active. “checks only the configured extensions and still checks runner names” catches a skipped runner name.

## Assumptions

1. The option validator accepts the five spellings under `agent-lint/src/rules/missing-script-reference/rule.ts:15`, `EXTENSION_PART`.
2. Matching uses the literal extension in `agent-lint/src/markdown/referenced-paths.ts:46`, `run.indexOf(extension, from)`.

## Existing functionality

1. Reuse `agent-lint/src/rules/missing-script-reference/rule.test.ts:42`, `runWithRuleSetting`, for a fresh configuration and cleanup.
2. Use the `violation` helper at `agent-lint/src/rules/missing-script-reference/rule.test.ts:32` to specify the expected diagnostic.

## Implementation steps

1. Update the helper and five cases together in `agent-lint/src/rules/missing-script-reference/rule.test.ts`. Expect only `Script not found: missing/a.d.ts` at line 2, column 2 for the multipart case. Run `$janissary/scripts/run.mjs check-diff` and the focused package tests.
2. Clarify the examples in the missing script references section of `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, exercise the multipart, digit, capital, underscore and hyphen endings separately. Each run must report exactly the configured path and omit the default path (1 and 2). Retain the invalid configuration cases.

## Out of scope

Changes to the matcher, configuration grammar, CLI output and runner lookup.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

The five rows in `agent-lint/src/rules/missing-script-reference/rule.test.ts` pair `.d.ts`, `.ps1`, `.R`, `.my_ext` and `.x-y` with their full missing paths. Each row configures one extension and expects exit 1, empty standard error and one finding on line 2, column 2. The first line, `missing/a.mjs`, stays silent. Compare `extensionList` in `rule.ts` beside the test with the replacement rule in `product/specs/agent-lint.md`.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff` and `npm --prefix agent-lint run test -- src/rules/missing-script-reference/rule.test.ts`. Check the five table rows against the spec and confirm that the expected output names the second line's complete path. An empty result, a shortened suffix or an extra finding for the first line fails the check.

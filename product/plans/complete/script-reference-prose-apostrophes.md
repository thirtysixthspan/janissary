# Report missing scripts after apostrophes in prose
**Complexity: 2/10** — about 11 added lines across two production files and four test scenarios (p=3.67)

## Goal

A contraction can hide a missing script when the scanner pairs its apostrophe with a possessive inside a later double-quoted phrase. Keep the two phrases separate so the lint reports the missing script.

## Requirements

1. Report the separate quoted path in the review example, “Don't put "users' $dir" before "missing/x.sh"”, once at its first character.

## Design decisions

- Use the rule's existing code classification for the reference. In prose, an apostrophe immediately after a letter, number or underscore cannot open a single-quoted part. In code, a shell word can join an unquoted prefix to a single-quoted part.

## Preserved behavior

1. A double quote inside a single-quoted shell argument must never hide a later path. The test “reports a quoted path after a double quote held in single quotes” covers both a standalone argument and a quote joined to a flag.
2. A quoted option value must stay silent when joined by an equals sign. The test “does not report a quoted option value joined with an equals sign” covers both quote styles.
3. A path joined to a quoted directory containing a variable and a space must stay silent. The test “does not report a path joined to a quoted directory that holds a space” guards against splitting the directory.

## Assumptions

1. The extractor returns the path separately because both quotes delimit runs. See `agent-lint/src/markdown/referenced-paths.ts:11`, `RUN_DELIMITERS`.

## Existing functionality

1. Reuse `isCode` in `agent-lint/src/rules/missing-script-reference/rule.ts:72` to classify the reference.
2. Keep the existing closing quote check in `agent-lint/src/rules/missing-script-reference/joined-prefix.ts:11`, `singleQuotedEnd`.

## Implementation steps

1. Pass the code classification through `isCheckedAt` and `joinedPrefix` to `wordStartOnLine`. Guard the single-quote scan in prose. Run `$janissary/scripts/run.mjs check-diff` and the package checks.
2. Add the review sentence to the fixture and assert its finding in the CLI test. Run `$janissary/scripts/run.mjs check-diff` and the package checks.
3. Clarify the prose example in the missing script references section of `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing NDJSON error on standard output points to column 33 of the example. The CLI exits 1 for the missing script.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts` and `fixtures/main.md`, check the exact finding for requirement 1. Run the existing tests for the three preserved cases.

## Out of scope

Other review entries, runner parsing and shared path extraction.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

In `agent-lint/src/rules/missing-script-reference/joined-prefix.ts`, `singleQuotedEnd` skips a prose apostrophe after a word character. Compare `fixtures/main.md` line 109 with the contraction and possessive assertion in `rule.test.ts` beside `fixtures/`. It expects exactly `Script not found: missing/x.sh` at column 33. Lines 106–108 cover other prose quotes, a joined directory and separate spans.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff`, the agent-lint package's test, typecheck and lint scripts, and `npm run lint:agents`. From `agent-lint/src/rules/missing-script-reference/fixtures/` run `node ../../../../dist/cli.js --file main.md --rule missing-script-reference`. Expect exit 1 and exactly one finding on line 109 at column 33. A missing finding or a different column fails the check.

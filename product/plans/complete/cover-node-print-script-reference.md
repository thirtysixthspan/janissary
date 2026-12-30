# Cover missing imports in Node print commands
**Complexity: 1/10** — One requirement and one scenario with zero production edits (p=2.32).

## Goal

Protect the long form of Node's print flag from a regression that would hide missing scripts in command examples.

## Requirements

1. The review says “The command-line import test omits the long form of Node's print flag.” Check that the inline command `node --print "require('./missing/x.mjs')"` produces exactly one error at the path, with the message `Script not found: ./missing/x.mjs`.

## Design decisions

- Use a single inline example with the existing CLI test helper. This isolates the flag and avoids shifting the line numbers of other examples.

## Preserved behavior

1. The test “reports the path of an import passed to node on the command line” guards against losing findings for the three other flag spellings.
2. The test “does not report the path of an import in a fence with no language or in a code span” guards against reporting ordinary module imports.

## Assumptions

1. `agent-lint/src/rules/missing-script-reference/module-import.ts:3` already includes `--print` in `NODE_OR_FLAG`.
2. `product/specs/agent-lint.md:63` says an import with `--print` “is still checked” because Node resolves it from the working directory.

## Existing functionality

1. `agent-lint/src/rules/missing-script-reference/rule.test.ts:21` provides `run` with a custom reader for synthetic Markdown.
2. `agent-lint/src/rules/missing-script-reference/rule.test.ts:32` provides `violation` for the complete diagnostic.

## Implementation steps

1. Add the print case beside the existing evaluation cases in `agent-lint/src/rules/missing-script-reference/rule.test.ts`. Run `$janissary/scripts/run.mjs check-diff` and the agent lint tests.
2. Clarify the print example in `product/specs/agent-lint.md` and run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, check that the command in requirement 1 exits 1 with empty standard error and one finding in `main.md` at line 1, column 25. Removing the long flag from the matcher would yield an empty result.

## Out of scope

Changes to flag recognition or other review entries.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

The `node --print` case in `agent-lint/src/rules/missing-script-reference/rule.test.ts` includes the opening backtick in the column count. The assertion expects exit 1, empty standard error and only `Script not found: ./missing/x.mjs` at line 1, column 25. The `NODE_OR_FLAG` pattern in `module-import.ts` beside the test includes `print`.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff` and `npm --prefix agent-lint test`. Run `npm run lint:agents -- --file print-check.md --rule missing-script-reference` with the backtick-delimited inline command from requirement 1 as the only line of a scratch file at the project root. Expect exit 1 and the missing path at column 25. A clean exit or a different location signals a failure. Keep the file outside ignored directories so the missing path is eligible for reporting. Use a fresh file and delete it afterwards.

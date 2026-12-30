# Check assigned imports in same-line Node evaluations
**Complexity: 2/10** — ~18 added lines across 2 files and 3 requirements (p=4.18)

## Goal

The first review entry reports that a JavaScript assignment hides a missing script. In a shell fence, the linter skipped the path in `node -e "const x = require('./missing/x.mjs')"` and reported the same call without the assignment.

## Requirements

1. Report the literal path in an assigned `require` call at its first character, as in the review example.
2. Check an assigned dynamic import in a code span too. The module import plan promises “An import in code passed to `node -e`, `-p`, `--eval`, or `--print` on the same line is still reported”.
3. Keep a quoted option value after the evaluation argument silent. The review identifies the “shell-prefix filter” as the source of the error, so test the boundary with a separate shell word.

## Design decisions

- Use the existing import patterns to distinguish an evaluation from an ordinary module sample before treating an equals sign as a shell assignment.
- For a joined prefix containing an equals sign, require the quoted word to start directly after the evaluation flag. This confines the exception to the JavaScript argument.

## Preserved behavior

1. Ordinary module samples must never produce script findings for imports. The test “does not report the path of a module import in a fence” in `agent-lint/src/rules/missing-script-reference/rule.test.ts` covers assigned calls.
2. Quoted shell options must stay silent. The test “does not report a quoted option value joined with an equals sign” guards both quote styles.
3. Unassigned calls must still report. The test “reports the path of an import passed to node on the command line” pins all three existing findings.

## Assumptions

1. `agent-lint/src/rules/missing-script-reference/joined-prefix.ts:30` toggles `current.quoted` for double quotes, so an assignment inside the argument stays in the same word.
2. `agent-lint/src/rules/missing-script-reference/rule.ts:76` calls `isCheckedAt` before the import check.

## Existing functionality

1. Reuse `NODE_EVAL` in `agent-lint/src/rules/missing-script-reference/module-import.ts:3` for the supported flags.
2. Reuse `atLines` in `agent-lint/src/rules/missing-script-reference/rule.test.ts:36` for exact CLI findings.

## Implementation steps

1. In `rule.ts` and `module-import.ts`, combine the code path and joined prefix checks. Retain the literal and runner filters. Run $janissary/scripts/run.mjs check-diff and the agent-lint package checks.
2. Extend `fixtures/main.md` and `rule.test.ts` with the three cases below. Run $janissary/scripts/run.mjs check-diff and the package tests.
3. Clarify assigned imports in `product/specs/agent-lint.md`. Run $janissary/scripts/run.mjs check-diff.

## UI design

1. The existing CLI finding points to the first dot of the missing path. The example above produces `Script not found: ./missing/x.mjs` at column 29.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, assert the exact finding for the fenced review example and an assigned dynamic import in a span. Verify that a separate quoted option after Node produces no finding.

## Out of scope

Multiline evaluations, new flag spellings and other review entries.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

In `agent-lint/src/rules/missing-script-reference/fixtures/main.md`, compare lines 111, 112 and 114 with the three assigned import and option assertions in `rule.test.ts` beside `fixtures/`. The assigned `require` and dynamic `import` yield `./missing/x.mjs` and `./missing/y.mjs` at column 29. The separate `--log` word yields nothing. `isCheckedCodePath` in `module-import.ts` checks whether the assignment belongs to the evaluation argument.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff`, the agent-lint package tests, typecheck and lint, and `npm run lint:agents`. From `agent-lint/src/rules/missing-script-reference/fixtures/`, run `node ../../../../dist/cli.js --file main.md --rule missing-script-reference`. Expect exit 1. On lines 111–114, check only the assigned import cases and the option. Expect the two new findings at the paths and none for the shell option. A missing finding or a report for the option fails the check.

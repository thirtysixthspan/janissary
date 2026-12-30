# Recognize adjacent ampersands in script commands
**Complexity: 4/10** — 4 production files, 5 requirements and 8 scenarios (p=4.90)

## Goal

Resolve the first review finding in PR 2857. An ampersand touching the next command can hide a missing script or make a valid runner look missing.

## Requirements

1. “A single `&` has the same problem.” Read a bare runner immediately after a single ampersand and report a missing name at its first character.
2. “In `true&&./scripts/run.mjs check-diff`” resolve the runner and name from the written directory without a false finding.
3. “A missing runner name ... can escape detection.” Read a bare runner after two ampersands and report only its missing name.
4. “The same run also hides the second path.” Check both adjacent script paths independently in text order.
5. “A separate quoted path can escape detection.” Check a quoted path after an ampersand even when the earlier command contains an assignment.

## Design decisions

- Use one script delimiter predicate for the three scans because the command scanner already recognizes both operators.
- Keep the default Markdown delimiter set for the other rules because the missing task references spec lists its boundaries separately.

## Preserved behavior

1. A runner after a spaced pipe must still yield its name. The test “reads a name when the runner is run after a pipe” guards against losing that command.
2. A quoted option value joined to an equals sign must stay silent. The test “does not report a quoted option value joined with an equals sign” guards against breaking one shell word apart.
3. The default Markdown scanner must retain its listed delimiters. The test “bounds a run at each delimiter” guards against losing an existing boundary.

## Assumptions

1. `agent-lint/src/rules/missing-script-reference/command-position.ts:3` includes `[|&;("]` in the command break expression.
2. `agent-lint/src/markdown/referenced-paths.ts:10` defines `DEFAULT_EXTENSIONS` for Markdown paths.

## Existing functionality

1. Extend `isDelimiter` in `agent-lint/src/markdown/referenced-paths.ts:24` for script scans through a separate predicate.
2. Reuse `runStart` in `agent-lint/src/rules/missing-script-reference/runner-names.ts:28` to find the directory and offset.
3. Reuse `wordStartOnLine` in `agent-lint/src/rules/missing-script-reference/joined-prefix.ts:20` to reset the prefix outside quotes.

## Implementation steps

1. Let referencedPaths accept a delimiter predicate. Use isScriptDelimiter in scriptReferences in rule.ts, runStart and wordStartOnLine. Run `$janissary/scripts/run.mjs check-diff`. A valid runner after two ampersands should be silent.
2. Add the regression cases below and clarify the script boundary in the agent lint spec. Run `$janissary/scripts/run.mjs check-diff`. A missing name should appear once at its own column.

## UI design

1. The existing diagnostic line points to the script or name after the operator. A valid chain prints nothing.

## Tests

- In `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`, check the directory and both offsets for a bare runner after one ampersand and a relative runner after two.
- In `agent-lint/src/rules/missing-script-reference/rule.test.ts` and its main fixture, check a valid runner, missing names after both operators, two adjacent missing paths and a quoted path following an assignment.
- In `agent-lint/src/markdown/referenced-paths.test.ts`, check that an ampersand remains part of a default Markdown path.

## Out of scope

Shell parsing beyond these boundaries and other review entries.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

Compare `agent-lint/src/rules/missing-script-reference/fixtures/main.md` lines 116–120 with the assertions in `rule.test.ts` beside `fixtures/`. Line 116 is silent. Lines 117 and 118 report `gone` at columns 22 and 23. Line 119 reports `scripts/a.sh` and `scripts/b.sh` at columns 1 and 15. Line 120 reports `missing/x.sh` at column 9. `runner-names.test.ts` checks both offsets and the directory. `agent-lint/src/markdown/referenced-paths.test.ts` keeps the ampersand in `guides/a&b.md`.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff`, the agent lint package tests, typecheck and lint, then `npm run lint:agents`. From `agent-lint/src/rules/missing-script-reference/fixtures/` run `node ../../../../dist/cli.js --file main.md --rule missing-script-reference`. Inspect lines 116–120 for silence on the valid command and five findings at the written paths and names. An operator in a message, an extra runner finding or a missing second path signals failure.

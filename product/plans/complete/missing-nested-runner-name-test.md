# Check missing nested script names in runner commands
**Complexity: 1/10** — One requirement and one test scenario with no production edits (p=2.32)

## Goal

The review found that “The path-shaped runner name test would pass if the rule silently dropped every such name in code.” Exercise a missing nested name through the linter so a dropped or duplicate finding fails the test.

## Requirements

1. For the inline command `./scripts/run.mjs e2e/gone.mjs`, require “one `Script not found: e2e/gone.mjs` at the e” on line 1, column 20.

## Design decisions

- Use the existing CLI helper with a single synthetic line. Comparing the entire findings array catches both a missing report and a second report for the same argument.

## Preserved behavior

1. “checks a runner name shaped like a path only as a runner name” guards against a false positive for the existing nested script.
2. “does not check a path-shaped word after the runner in plain text” guards against reporting the same missing name in prose.

## Assumptions

1. The fixture enables errors through `agent-lint/src/rules/missing-script-reference/fixtures/agent-lint.config.json:3` with `"severity": "error"`. Its only ignore pattern is `ignored/` in `agent-lint/src/rules/missing-script-reference/fixtures/.gitignore:1`.

## Existing functionality

1. Reuse `run` in `agent-lint/src/rules/missing-script-reference/rule.test.ts:21` to supply inline Markdown and run the registered rule.
2. The `argumentOffsets` filter in `agent-lint/src/rules/missing-script-reference/rule.ts:78` suppresses the ordinary path check. The `pendingReport` function in `agent-lint/src/fs/missing-references.ts:138` checks the runner candidates.

## Implementation steps

1. Add the missing case beside the existing nested name test in `agent-lint/src/rules/missing-script-reference/rule.test.ts`. Use `run` and `violation` to check the sole finding. Run `$janissary/scripts/run.mjs check-diff` and the agent-lint tests.
2. Add the missing example to the runner paragraph in `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, check the exact finding for the missing nested name (1). A filter that rejects slashes would return an empty array.

## Out of scope

Changes to the rule, runner and other backlog entries.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --prefix agent-lint run test`. After `npm run build:agent-lint`, run `node agent-lint/dist/cli.js --file main.md --rule missing-script-reference` in a scratch project with a runner file and the inline command above as the only line of Markdown. Expect exit 1 and one finding at line 1, column 20. An empty result, duplicate or wrong position fails the check.

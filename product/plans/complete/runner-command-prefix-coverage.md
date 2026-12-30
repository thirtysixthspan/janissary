# Cover each missing shell prefix in runner name tests
**Complexity: 1/10** — One requirement across ten scenarios with no production edits (p=2.95)

## Goal

The review found that “The runner command-position tests leave several explicitly supported command prefixes untested.” A missing prefix can hide a misspelled script name. Exercise each gap independently.

## Requirements

1. For each of the ten leading words in the review, the scanner must return exactly `name` from the word followed by `scripts/run.mjs name`. The review gives `exec scripts/run.mjs name` as the example that “must yield `name`.”

## Design decisions

- List the ten words explicitly in the test so removing one from the scanner leaves its test in place.
- Place each word directly before the runner. A semicolon would discard the preceding words.

## Preserved behavior

1. The runner after `then` must still yield `name` after a semicolon. “reads a name when the runner is run after a shell keyword” guards against losing that name.
2. The runner after `xargs -0` must still yield `name` after a pipe. “reads a name when the runner is run after a pipe” guards against rejecting the flag.
3. A runner passed to `git add` must yield no name. “yields nothing when the runner is an operand after a subcommand” guards against treating a file operand as a command.

## Assumptions

1. `product/specs/agent-lint.md:73` lists “a shell word” among the accepted prefixes.
2. `agent-lint/src/rules/missing-script-reference/command-position.ts:51` uses “split(COMMAND_BREAK)” to isolate the current command.

## Existing functionality

1. `agent-lint/src/rules/missing-script-reference/runner-names.test.ts:180` uses “it.each” for direct calls to the scanner. Reuse that pattern.
2. `agent-lint/src/rules/missing-script-reference/command-position.ts:27` checks “LEADING_WORDS.has(word)” for each prefix.

## Implementation steps

1. Add a parameterized test to the runnerNames suite in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`. Check the exact list of names for each prefix. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.
2. Illustrate the existing command boundary in `product/specs/agent-lint.md` with the review’s `exec` example and the `then` case. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.

## Tests

In `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`, “reads a runner name directly after %s” uses each of `if`, `else`, `while`, `until`, `do`, `env`, `exec`, `time`, `!` and `{` before `scripts/run.mjs name`. Each case expects only `name` for requirement 1. No mocks are needed.

## Out of scope

Changes to the parser, script lookup order and other review findings.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

Compare the ten prefixes in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts` with `LEADING_WORDS` in `command-position.ts` beside it and the shell words in `product/specs/agent-lint.md`. Each row expects only `name`. The separate `sudo` case expects no name. The test for `then` follows a semicolon that starts a new command.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint test -- src/rules/missing-script-reference/runner-names.test.ts`. Check the ten cases against the shell words in the spec. In memory, omit each word from the scanner in turn and check that its input loses the name. A retained name would expose a case that bypasses the prefix check.

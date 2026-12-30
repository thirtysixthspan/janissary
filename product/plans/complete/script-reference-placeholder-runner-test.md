# test(agent-lint): cover a runner path that holds a placeholder

**Complexity: 1/10** — no production lines or files, 2 requirements, 2 test scenarios (p=2.76)

## Goal

Pin the promise that `missing-script-reference` reports no name after a runner whose own path holds a placeholder. The behavior is right today, but no test covers it. The `hasPlaceholder` half of `isLiteral` looks redundant, because the path extractor already drops placeholder tokens. Someone could delete it with every test still green, and `<checkout>/scripts/run.mjs check-diff` would then fail the lint in a correctly written example.

## Requirements

1. A test fails when a name after a runner path holding a placeholder is reported, as in `<checkout>/scripts/run.mjs check-dif`. Spec text: "neither does a name after a runner whose own path starts with `/`, holds a placeholder or a shell value, or is joined to one".
2. The same test shows that a missing path later in that command is still reported. Spec text: "A path later in the same command is still checked."

## Design decisions

- The case goes through the rule and its fixture, not `runnerNames`. The scanner returns every runner it finds, and the rule decides which ones to check, so only a rule test can fail when the filter goes away.
- The missing path later in the command makes the expected result non-empty. An empty result alone would also pass if the fixture line moved and the test read a line that isn't there.
- No production code changes. The rule already does what the spec says.

## Preserved behavior

1. A name after a runner path holding a shell variable reports nothing. It must never be reported as missing. Pinned by "does not report a name after a runner whose directory the shell fills in" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. Names after `./scripts/run.mjs` and `$janissary/scripts/run.mjs` are checked. A missing one must never become silent. Pinned by "reports a missing runner name in inline code and in a fence at the name" in the same file.

## Assumptions

1. The filter under test is the second half of `isLiteral`: `agent-lint/src/rules/missing-script-reference/rule.ts:38`, `!hasPlaceholder(rest)`.
2. `<` and `>` don't split a run, so the scanner reads the whole of `<checkout>/scripts/run.mjs` as the runner's path: `agent-lint/src/markdown/referenced-paths.ts:9`, `RUN_DELIMITERS`.

## Existing functionality

1. The helper that returns a fixture line's findings: `agent-lint/src/rules/missing-script-reference/rule.test.ts:36`, `function atLines`. Reuse it.
2. The fixture's closing lines, which already hold skipped runners: `agent-lint/src/rules/missing-script-reference/fixtures/main.md:56`, `have a runner outside the project`. Add the new line at the end, because the tests address the file by line number.

## Implementation steps

1. **Add the case.** Append one line to `fixtures/main.md` and one test to `rule.test.ts`, after the last runner case. Use `$janissary/scripts/run.mjs check-diff` as the build command. The root checks exclude agent-lint, so also run the package's own `test`, `typecheck` and `lint` scripts.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with a new line at the end of `fixtures/main.md`:

- `check-dif` after `<checkout>/scripts/run.mjs` reports nothing, and `missing/x.sh` later in the same command is reported at its own column (1, 2).

The `missing-task-reference` tests stay unedited.

## Out of scope

- Changing `isLiteral` or the scanner.
- The other entries in the pull request backlog.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

`scanRunners` in `runner-names.ts` records the name separately from the runner directory. In `rule.ts`, `isLiteral` rejects the placeholder in that directory before `nameReference` runs. The assertion for `fixtures/main.md` line 59 in `rule.test.ts` expects only `missing/x.sh` at column 39. An extra `check-dif` would break that assertion.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Remove `&& !hasPlaceholder(rest)` from `isLiteral` and run the package's tests. Only the new test fails, with an extra `Script not found: check-dif`. If every test passes, the case doesn't reach the filter. Restore the check afterwards.

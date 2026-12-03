# Forward the minimal reporter to direct quiet diff test checks

**Complexity: 3/10** — 1 production file, 8 requirements, 9 test scenarios (p=4.51)

## Goal

The quiet diff runner promises minimal Vitest output, but its direct checks (those without a base ref) append `--reporter=minimal` straight after the npm script name, so npm parses the flag as its own configuration and Vitest keeps its default reporter. An agent still pays the verbose output cost that quiet mode was added to remove. The fix passes the reporter through npm's argument separator in that one branch, keeps every other check's arguments and all displayed rerun commands exactly as they are, and covers the behavior with a unit assertion and a spawned integration test so npm cannot silently consume the flag again.

## Requirements

1. "Forward Vitest's minimal reporter to the direct quiet diff checks instead of letting npm consume the flag." In quiet mode with no base ref, the direct server and web checks pass the reporter through to Vitest.
2. "change `testCheck` so that when `quiet` is true and `base` is undefined the arguments become `['run', diffScript, '--', '--reporter=minimal']`." The direct quiet arguments contain the npm separator immediately before the reporter.
3. "matching the descriptor convention already used in scripts/quiet-npm.mjs and the existing base-scoped branch." The direct branch uses the same `['run', script, '--', ...]` shape those two paths already use.
4. "leave `display` exactly as it is so rerun commands stay detailed." Every check's `display` is byte-for-byte unchanged in both quiet and detailed mode.
5. "Update the quiet-mode argument assertion in scripts/diff-checks.test.mjs for `test:server` and `test:web` to expect the separator before `--reporter=minimal`." The pure argument builder test asserts the new shape for both direct checks.
6. "add an integration check in scripts/check-diff.test.mjs that a direct quiet run forwards the reporter to the child, for example by asserting the arguments recorded by the existing npm shim." A spawned quiet run proves the reporter reaches the child after the separator.
7. "detailed mode, the displayed rerun commands, and the base-scoped branches keep their current arguments." Detailed args, displays, base-scoped test args, help-test args, and typecheck args do not change.
8. "product/specs/testing.md already claims the minimal reporter is used, so keep that claim and do not weaken it." The existing spec statement stays accurate and unchanged.

## Design decisions

- The separator is added only in the no-base quiet branch. The base-scoped test branch already places `--` before its Vitest arguments, and the help check already places `--` before its test path, so appending the reporter after those separators needs no change. (Requirements 2 and 7)
- `display` is computed before the reporter is appended and is never touched: it names the detailed command a person would type, while the reporter is an execution detail. (Requirement 4, Assumption 2)
- The direct branch mirrors `makeDescriptor` in `scripts/quiet-npm.mjs`, which builds `['run', script, '--', ...selection, ...reporter]`, instead of introducing a new forwarding mechanism. (Requirement 3, Assumption 3)
- Coverage lives at two levels: the pure argument builder and a spawned runner with an npm shim, so a future change cannot consume the flag without a failing test. (Requirements 5 and 6)

## Preserved behavior

1. "the displayed rerun commands remain the detailed ones" in both quiet and detailed runs: every check keeps its current `display` string. Negative assertion: no `--` or `--reporter=minimal` is added to any display by this change. Pinning test: `scripts/diff-checks.test.mjs`'s "keeps every display unchanged".
2. "the base-scoped branches keep their current arguments": with a base ref, quiet test checks still build `['run', projectScript, '--', '--changed', base, '--reporter=minimal']`. Negative assertion: no second separator is inserted into the base-scoped arguments. Pinning test: `scripts/diff-checks.test.mjs`'s "appends the minimal reporter after server, web and help test arguments".
3. "detailed mode ... keep their current arguments": without quiet, direct args stay `['run', diffScript]` and no reporter appears. Negative assertion: the separator is not added to a detailed run. Pinning test: `scripts/diff-checks.test.mjs`'s "keeps the original arguments in verbose mode".
4. The help check keeps `['run', 'test:server', '--', 'src/commands.test.ts', '--reporter=minimal']` in quiet mode. Negative assertion: the help check does not gain a second separator. Pinning test: `scripts/diff-checks.test.mjs`'s "appends the minimal reporter after server, web and help test arguments".
5. "The detailed-reporting tests in scripts/check-diff.test.mjs ... cover the behavior that must not move": the detailed failure block and summary line stay as they are. Negative assertion: quiet-mode changes do not alter detailed report output. Pinning test: `scripts/check-diff.test.mjs`'s "prints the failure block and summary for a failing check without a retained log path".

## Assumptions

1. `testCheck` at `scripts/diff-checks.mjs:29` builds the direct arguments at line 31 and appends the reporter at line 36; adding a `'--'` push there for the no-base quiet case is the complete production change. See `scripts/diff-checks.mjs:36` (`if (quiet) args.push('--reporter=minimal');`).
2. `display` is computed at `scripts/diff-checks.mjs:33-35` before the reporter is appended, so changing only `args` leaves it untouched. See `makeCheck` at `scripts/diff-checks.mjs:13` (`display: display ?? [executable, ...args].join(' ')`).
3. `makeDescriptor` at `scripts/quiet-npm.mjs:15` (`args: ['run', script, '--', ...selection, ...reporter]`) is the established npm forwarding convention this branch should match.
4. The npm shim in `controlledRepo` at `scripts/check-diff.test.mjs:52` records `"$*"` of every npm invocation to `npm-started`, which is enough to assert direct reporter forwarding from a spawned quiet run.

## Existing functionality

1. `testCheck` at `scripts/diff-checks.mjs:29` owns the direct and base-scoped test arguments and the reporter append.
2. `makeCheck` at `scripts/diff-checks.mjs:13` records `args` and `display` on every descriptor without changing either.
3. The base-scoped branch at `scripts/diff-checks.mjs:32` already places `--` before Vitest arguments.
4. The help check at `scripts/diff-checks.mjs:58` already places `--` before its reporter.
5. `makeDescriptor` at `scripts/quiet-npm.mjs:15` is the existing `['run', script, '--', ...]` convention.
6. `controlledRepo` and its npm shim at `scripts/check-diff.test.mjs:47` provide the spawned-run integration fixture.
7. `argSets` at `scripts/diff-checks.test.mjs:6` is the existing helper for asserting check arguments.

## Implementation steps

1. In `scripts/diff-checks.mjs`, edit `testCheck`: keep the existing direct/base argument construction and `display` unchanged. In the `if (quiet)` append, push `'--'` before `'--reporter=minimal'` only when `base === undefined`; when a base is present, keep appending the reporter as today. This yields `['run', diffScript, '--', '--reporter=minimal']` for direct quiet checks and leaves every other argument list identical. Verify with `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/diff-checks.test.mjs`, update the direct expectations in "appends the minimal reporter after server, web and help test arguments" so `test:server` and `test:web` expect the separator before the reporter; leave `test:help` and all base-scoped expectations unchanged. Verify with `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/check-diff.test.mjs`, add a quiet-reporting test that runs a controlled repository with a passing lint shim, reads the `npm-started` file written by the npm shim, and asserts the direct `test:server` invocation is recorded as `run test:diff:server -- --reporter=minimal` with no reporter recorded without a separator. Verify with `$janissary/scripts/run.mjs check-diff`.
4. Read `product/specs/testing.md` and confirm its quiet-mode claim about the minimal reporter is still accurate; make no edit, because the claim already describes the corrected behavior. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. An agent running `check:diff --quiet` on changed server or web files gets Vitest's minimal output in the retained logs, not the default reporter.
2. The start line, one status line per check, and the `total:` line of a quiet run remain unchanged.
3. The commands shown for a human to rerun stay detailed and carry no reporter flag.
4. A detailed run produces exactly the output it produces today.

## Tests

1. In `scripts/diff-checks.test.mjs`, assert direct quiet `test:server` and `test:web` arguments include the separator before the reporter. Ties to requirements 1, 2, 3, and 5.
2. In `scripts/check-diff.test.mjs`, a spawned direct quiet run asserts the npm shim recorded `run test:diff:server -- --reporter=minimal` and no reporter without a separator. Ties to requirements 1 and 6.
3. Keep "keeps every display unchanged", "keeps the original arguments in verbose mode", "appends the minimal reporter after server, web and help test arguments" (base-scoped half), and "prints the failure block and summary for a failing check without a retained log path" passing unchanged. Ties to requirements 4, 7, and 8 and to preserved behaviors 1–5.

## Out of scope

- No change to `display` values, the base-scoped argument shape, the help check, the typecheck check, or the detailed reporting path.
- No change to `scripts/check-diff.mjs`, `scripts/check-process.mjs`, or `scripts/quiet-npm.mjs`.
- No edits to `product/specs/testing.md`, `help/`, `documentation/user-documentation/`, or `documentation/developer-documentation/`, and no work on the separate Ctrl+C exit-code backlog entry.
- No change to the pull request description or title.

## Verification

`$janissary/scripts/run.mjs check-diff`

In a disposable repository with a `.gitignore`, an untracked `src/a.ts`, an npm shim that appends `"$*"` to `npm-started` and exits 0, and an ESLint shim that exits 0, run `node <checkout>/scripts/check-diff.mjs --quiet` from that repository. Expect status 0 and a line `run test:diff:server -- --reporter=minimal` in `npm-started`, with no `--reporter=minimal` on any line lacking ` -- `. Running the same repository without `--quiet` expects `run test:diff:server` and no reporter at all. A reporter consumed by npm, a changed display string, or a changed detailed run fails the check.

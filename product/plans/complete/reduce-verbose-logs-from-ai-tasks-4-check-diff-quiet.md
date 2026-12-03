# Add a quiet mode to the diff-scoped check runner

**Complexity: 5/10** — ~75 added production lines across 2 existing files, 10 requirements, 12 test scenarios (p=5.62)

## Goal

Routine diff checks should give an agent one short line per check and a path to the saved log when something fails, while a user rerunning `check-diff` sees today's detailed report. This is one of six subplans decomposed from `./product/plans/complete/reduce-verbose-logs-from-ai-tasks.md`. This subplan wires `--quiet` into `check-diff` and `selectChecks`, keeps the parallel default and `--seq` fail-fast policy, and leaves the clean-diff, no-applicable-check, and bad-base lines and the base-ref scoping exactly as they are.

## Requirements

1. "Use `--quiet` on ... check-diff." The flag is opt-in on the existing command; without it, output is unchanged.
2. "Log full output to file." Each selected check's stdout and stderr go to its own retained log through the shared runner.
3. "On an error, allow agents to grep the output." A failing check's result names the saved file instead of an excerpt.
4. "Report the path to the failed check's log instead of providing excerpt." Quiet failure lines carry ` · log: <path>`.
5. "Keep the check's failure status." The command exits 1 when any selected check fails.
6. "Print a path only when the check fails." Passing checks show a status line with no log path.
7. "Cover 'keep parallel execution by default' with a test that the second diff check can start while the first is still running."
8. "Cover 'fail-fast behavior with --seq' with a test that checks scheduled after a failed diff check are skipped."
9. "Use Vitest's minimal reporter for every quiet test." Quiet selection adds the reporter to server, web, and help test checks; the base-ref argument construction stays as it is.
10. Preserve the clean-diff, no-applicable-check, and bad-base messages exactly, and produce no per-check log for those early exits.

## Design decisions

- This subplan depends on `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md` for the shared runner, on `reduce-verbose-logs-from-ai-tasks-3-lint-files-wrapper.md` for `lint-files --quiet`, and transitively on `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`, which that wrapper needs. It lands after those three and before `reduce-verbose-logs-from-ai-tasks-5-gate-and-rebase-quiet.md`, which forwards `--quiet` to this command.
- Reuse the child-process runner from `scripts/check-process.mjs`, extracted from `scripts/check-diff.mjs:60` (`runCheck`) by `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`. Reuse the `selectChecks` result from `scripts/diff-checks.mjs:29` (`selectChecks`). `selectChecks` gains an optional third `quiet` argument that defaults to false, so existing two-argument calls keep returning today's descriptors; its base-ref and help-test paths stay shared between verbose and quiet runs.
- The lint check built at `scripts/diff-checks.mjs:17` (`lintCheck`) passes `--quiet` to `lint-files` in quiet mode; its captured-output contract is delivered in `reduce-verbose-logs-from-ai-tasks-3-lint-files-wrapper.md`. The runner around each check writes the single retained log, so there is one log per check and the file holds the original command's complete output. Verbose lint arguments stay as pinned by `scripts/diff-checks.test.mjs`.
- Quiet tests add `--reporter=minimal` by appending it to the check's arguments after the existing selection or base-ref arguments, in `testCheck` at `scripts/diff-checks.mjs:24` (`testCheck`) and in the help-test descriptor at `scripts/diff-checks.mjs:47` (`makeCheck('test:help', ...)`). This command does not route through the `:quiet` npm aliases from `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`: those append the reporter for standalone calls, so using them here would add it twice. `display` stays the user-rerun command in both modes and never appears in a quiet line.
- The parallel default and the `--seq` fail-fast policy are properties of the caller at `scripts/check-diff.mjs:109` (`if (seq)`), not of the runner. A skipped check gets no timing and no log. Quiet mode prints its own status line instead of calling `summaryLine` at `scripts/check-diff.mjs:99` (`summaryLine`), which stays the verbose form.
- The early exits at `scripts/check-diff.mjs:16` (`baseError`), `scripts/check-diff.mjs:29` (`files.length === 0`), and `scripts/check-diff.mjs:37` (`checks.length === 0`) happen before a check is run or a log is reserved, so their lines stay verbatim.
- The checkout ignores `temp/`, so retained logs never appear as working-tree changes. (Assumption 1)

## Preserved behavior

1. "The default diff scope uses uncommitted changes. It excludes committed-only changes. Keep `scripts/check-diff.test.mjs`'s 'prints no changes on a clean tree without a base, even with committed branch changes' passing." Negative assertion: committed-only branch changes must not appear in the diff when no base was given. This entry and its pinning test are explicitly shared with `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`, which first extracts the runner from this file.
2. "An explicit base includes committed branch changes. Dropping those changes is a regression. Keep `scripts/check-diff.test.mjs`'s 'finds the branch's committed changes against the base' passing." Negative assertion: the base-scoped set must not drop committed branch changes. Explicitly shared with `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`.
3. "An unresolved base ref fails diff verification. Treating an invalid ref as an empty diff is a regression. Keep `scripts/check-diff.test.mjs`'s 'fails on a base git cannot resolve' passing." Negative assertion: an unresolvable ref must not be treated as an empty diff. Explicitly shared with `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`.

## Assumptions

1. "The checkout ignores the log directory. See `.gitignore:3` (`temp/`)."
2. "The server Vitest project runs script tests. See `vitest.config.ts:14` (`scripts/**/*.test.mjs`)."

## Existing functionality

1. "`scripts/check-diff.mjs:60` (`runCheck`) captures child stdout and stderr and resolves the check's exit outcome; the shared runner in `scripts/check-process.mjs` takes it over with `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`."
2. "`scripts/diff-checks.mjs:29` (`selectChecks`) chooses checks based on changed paths."
3. "`scripts/diff-checks.mjs:24` (`testCheck`) constructs the direct and base-ref test arguments."
4. "`scripts/diff-checks.mjs:17` (`lintCheck`) builds the lint descriptor that quiet mode gives `--quiet`."
5. "`scripts/diff-checks.mjs:47` (`makeCheck('test:help', ...)`) builds the help-test descriptor that quiet mode gives the reporter."
6. "`scripts/diff-checks.mjs:13` (`makeCheck`) builds the `{ name, executable, args, display }` descriptor the shared runner accepts."
7. "`scripts/check-diff.mjs:20` (`const seq = options.includes('--seq')`) shows where the command reads flags from the `rest` that `parseBaseRef` returns."
8. "`scripts/base-ref.mjs:4` (`parseBaseRef`) consumes an optional Git base without forwarding it to the lint tool."

## Implementation steps

Add `--quiet` parsing to `scripts/check-diff.mjs` from the `rest` that `parseBaseRef` returns, alongside `const seq = options.includes('--seq')` at `scripts/check-diff.mjs:20`; leave `--seq` and `--base` handling as they are. Treat `--quiet` as a flag of this command, not as an argument to forward: `selectChecks` decides which children receive quiet arguments. Pass `true` as the optional third argument of `selectChecks`. Run every selected check through the shared `runCheck` from `scripts/check-process.mjs` in quiet mode, then print the existing start line, one quiet status line per result in selection order, a blank line before the summary, and `total: <milliseconds>ms`; do not call `printFailure` or `summaryLine` on the quiet path, and set the exit code from any failure. Keep the early exits at `scripts/check-diff.mjs:16`, `scripts/check-diff.mjs:29`, and `scripts/check-diff.mjs:37` verbatim and allocate no log before them. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Extend `scripts/diff-checks.mjs` so `selectChecks(files, base, quiet = false)` builds quiet arguments only when `quiet` is true. In `lintCheck` at `scripts/diff-checks.mjs:17`, append `--quiet` to both the direct and base-ref descriptor arguments. In `testCheck` at `scripts/diff-checks.mjs:24` and in the help-test descriptor at `scripts/diff-checks.mjs:47`, append `--reporter=minimal` after the existing selection or base-ref arguments, keeping those original arguments themselves unchanged. Leave every `display` string and the verbose path exactly as pinned by `scripts/diff-checks.test.mjs`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Keep the run policy in `scripts/check-diff.mjs`: by default start all selected checks concurrently; with `--seq`, run them one at a time and stop at the first failure, marking later checks as skipped with the `<check> - skipped` line and no log. A check that fails to start or exits by a signal uses the existing cause text in the quiet failure line; when that cause is `exit SIGINT` after a terminal interruption, the quiet run exits 130 instead of 1. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Extend `scripts/check-diff.test.mjs` and `scripts/diff-checks.test.mjs`. Following the controlled-child approach in `scripts/check-process.test.mjs` from `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`, cover parallel starts, `--seq` skipping after a failure, unchanged scope for clean trees and base refs, and reporter flags on quiet server, web, and help checks. Assert that a failing check's result names its retained log with no captured output, that the log holds the check's original stdout and stderr, that a passing check prints no path, that the three early-exit lines stay exact with no log reserved, and that a failed quiet run exits 1. Keep the three preserved-behavior cases in `scripts/check-diff.test.mjs`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

The quiet route, its argument construction, and its tests land together, so the command is complete at this commit. It depends on `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`, `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`, and `reduce-verbose-logs-from-ai-tasks-3-lint-files-wrapper.md`, all of which must already be present; `reduce-verbose-logs-from-ai-tasks-5-gate-and-rebase-quiet.md` forwards `--quiet` to this command later, so no later subplan is needed to make this one work. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The surface is terminal command output. Quiet mode keeps the existing `check:diff: running <checks>` start line and `total: <milliseconds>ms` ending. It prints one status per check in selection order: `<check> ✓ (<milliseconds>ms)` for a pass, `<check> ✗ (<milliseconds>ms) <cause> · log: <path>` for a failure, and `<check> - skipped` for a check that never ran. The path is the retained log path returned by the shared runner. Standalone use prints a single status. All status lines go to stdout.
2. Direct task calls currently print tool output; the quiet route replaces that with one status line per check and nothing from the child processes.
3. The clean-diff, no-applicable-check, and bad-base lines are unchanged and produce no per-check log.
4. Ctrl+C leaves interrupted checks with a partial log and `exit SIGINT` in their failure line, and the command exits 130; checks that never started print as skipped.
5. A log-open failure uses `<check> ✗ (<milliseconds>ms) could not open log (<reason>)`; a mid-run write failure uses `<check> ✗ (<milliseconds>ms) could not write log (<reason>) · log: <path>` when a partial log exists. `check-diff` uses the cause and path from the shared runner and adds no wording of its own.

## Tests

1. `scripts/check-diff.test.mjs` and `scripts/diff-checks.test.mjs`: cover parallel starts, `--seq` skipping after failure, unchanged scope for clean trees and base refs, and reporter flags on quiet server, web, and help checks. Use controlled children for the start and skip cases, following `scripts/check-process.test.mjs` delivered by `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`. Ties to requirements 1, 7, 9 and UI design item 1.
2. `scripts/check-diff.test.mjs`: a failing check reports a retained log path with no captured output in the result, a passing check reports no path, and the failing check's retained log holds its original stdout and stderr. Ties to requirements 2–6.
3. `scripts/check-diff.test.mjs`: interrupted and never-started checks use the formats in UI design items 4–5; log-open and mid-run write failures use the formats the shared runner returns. Ties to requirements 4–5.
4. `scripts/check-diff.test.mjs`: the clean-diff, no-applicable-check, and bad-base lines stay exact and no log is reserved before those early exits. Ties to requirement 10 and preserved behavior 1–3.
5. `scripts/check-diff.test.mjs`: a quiet run exits 1 when a selected check fails. Ties to requirement 5.
6. The three preserved-behavior cases in `scripts/check-diff.test.mjs` keep passing and pin preserved behavior 1–3.

## Out of scope

- No change to full human or CI commands, and no change to verbose `check-diff` output.
- No warning summaries on successful lint runs, no quiet coverage or quality commands, and no quiet web-only builds in screenshot tasks.
- No change to the gate or rebase scripts; their quiet opt-in is in `reduce-verbose-logs-from-ai-tasks-5-gate-and-rebase-quiet.md`.

## Verification

`$janissary/scripts/run.mjs check-diff`

In a disposable checkout with dependencies installed, introduce a temporary lint error in a tracked script, run `npm --silent run check:diff -- --quiet`, and confirm output that opens with `check:diff: running ...`, gives one line per selected check in selection order, shows the failing check with a `log:` path under `temp/quiet-checks/` and no pasted lint output, ends with `total: Nms`, and exits nonzero. Run `rg -n` against that path and confirm the original diagnostic is searchable; confirm a passing check's line has no `log:` path. Re-run with `npm --silent run check:diff -- --quiet --seq` and confirm checks after the failure print as skipped. Restore the temporary edit. Missing logs, pasted excerpts, extra status lines, or a wrong exit status fails the check.

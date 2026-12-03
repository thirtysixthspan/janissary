# Exit 130 on quiet diff runner cancellation even when the interrupted check passes

**Complexity: 2/10** — 4 production lines added in 1 file, 6 requirements and 6 test scenarios (p=4.31); a localized exit-precedence and loop-guard repair.

## Goal

A supervisor that interrupts `check:diff --quiet` must get an unambiguous cancellation result even when the child it interrupted still exits successfully. Today the runner's exit rule consults the cancellation flag only after an all-pass shortcut, and its sequential loop treats a cancelled-but-passing result as an ordinary pass, so cancellation can be reported as a green gate while later checks keep running. This fix makes cancellation win in both places while leaving ordinary failures and check-level signal handling alone.

## Requirements

1. A quiet run whose completed results carry the cancellation flag returns 130 even when every check passed: "give the cancellation result precedence over the all-pass shortcut in main".
2. A sequential run stops scheduling checks as soon as a completed result carries the cancellation flag: "skip scheduling further checks in the sequential loop as soon as a completed result carries the cancellation flag".
3. Checks after a cancelled result are reported as skipped without being started, using the existing skipped status-line wording: "checks that never started" print as skipped lines.
4. A failed check without runner cancellation still exits 1 and preserves the fail-fast skips: "keep ordinary failures distinct so a failed check without runner cancellation still exits 1 with the fail-fast skip lines".
5. A CLI test covers runner-only SIGINT with a passing child: "signals only the check-diff process during a quiet sequential run whose blocking shim exits 0 after release".
6. That test verifies the observable contract: "assert exit 130, the start and total lines, the interrupted check's retained log, and skipped lines for checks that never started".

## Design decisions

- The cancellation signal remains a per-result flag produced by the existing quiet capture; no new state channel is introduced.
- The cancellation branch moves ahead of the all-pass return in `main()`, so it cannot be shadowed by a successful child exit.
- Cancellation affects the exit code only in quiet mode, because the flag is only set by quiet capture.
- The sequential loop uses one stop condition, failed or cancelled, so a cancelled result produces the same skipped results a failure would without changing their shape.
- `scripts/check-process.mjs` is not edited: a child's own signal, log writing, and partial-log flush keep their current behavior.
- No new module is added; the change is confined to existing runner logic and its test.

## Preserved behavior

1. A runner interrupted while a check fails still exits 130 with the start, status, and total lines and the interrupted check's retained log; it must not fall back to exit 1 or lose the log. Pinned by `exits 130 with a full quiet report when the runner is interrupted`.
2. An ordinary failing check without runner cancellation still exits 1 and reports later checks as skipped; it must not be promoted to 130. Pinned by `skips checks scheduled after a failed check with --seq`.
3. A child that signals itself still fails with exit 1 and keeps its partial log; it must not be treated as runner cancellation. Pinned by `names a signal interruption with the partial log kept for searching`.
4. Quiet parallel reporting still prints one status line per check with a log path only on failures; it must not paste child output into stdout. Pinned by `reports one status line per check, with the retained log only on the failing line`.
5. Clean-tree, no-check, and bad-base runs still print their exact lines with no reserved log and exit 0 or 1 as before; they must not print a cancellation result. Pinned by `keeps clean-tree, no-check and bad-base lines exact with no log reserved`.

## Assumptions

1. `scripts/check-process.mjs:73` — `let cancelled = false;` with the listener registered at `scripts/check-process.mjs:77` — `process.on('SIGINT', onSigint)` — marks the runner result, not the child's outcome.
2. `scripts/check-diff.mjs:115` — `return quiet && results.some((result) => result.cancelled) ? 130 : 1;` — is the existing cancellation exit rule and is currently unreachable when all checks pass.
3. `scripts/check-diff.mjs:101` — `if (result.status === 'fail') failed = true;` — is the only condition that triggers fail-fast skips in the sequential branch.
4. `scripts/check-diff.mjs:96` — `{ ...check, status: 'skipped', cause: null, output: '', time: 0 }` — is the existing synthesized skipped result and needs no child start.
5. `scripts/check-diff.test.mjs:15` — `function start(cwd, args, env = gitEnv)` — gives a CLI test a live child to signal with `SIGINT`.

## Existing functionality

1. `scripts/check-process.mjs:64` — `capture(check, start, log)` — already records runner interruption on the result via `quietResult(..., cancelled)`.
2. `scripts/check-diff.mjs:20` — `quietStatusLine(result)` — already renders the skipped line with no timing or log path.
3. `scripts/check-diff.test.mjs:47` — `controlledRepo(eslintBody, changed = [...])` — already builds a scratch repo with a controllable eslint shim.
4. `scripts/check-diff.test.mjs:29` — `waitFor(predicate, child)` — already waits for a shim marker before sending a signal.
5. `product/specs/testing.md:61` — "An interrupted check keeps its partial log and shows the signal" — is the existing spec statement this change extends.

## Implementation steps

1. In `main()` in `scripts/check-diff.mjs`, move the quiet-plus-cancelled exit check before the all-pass return so a cancelled result returns 130 first; leave the remaining all-pass return at 0 and the failure-only return at 1. The summary lines and `total: Nms` are printed before either return. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In the sequential branch of `main()`, extend the loop's stop condition so a completed result carrying the cancellation flag also marks the run as stopped, making each later check a synthesized skipped result without spawning it. Keep the ordinary failure path and its skip lines exactly as they are. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the CLI regression case in `scripts/check-diff.test.mjs` described in Tests, using the existing `controlledRepo`, `start`, `waitFor`, and `statusLines` helpers and a blocking shim that writes a marker and exits 0 after release. Assert the retained log by reading the log file from the scratch repo's `temp/quiet-checks/check-*` directory, since a passing check does not print a log path. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Extend the "Quiet diff-scoped checks" subsection of `product/specs/testing.md` with the cancellation-precedence and no-further-checks behavior in user-visible wording only. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Leave `scripts/check-process.mjs` and all existing test cases in `scripts/check-diff.test.mjs` byte-for-byte unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. The start line, the blank line before the summary, the one-line-per-check summary, the skipped wording, and the `total: Nms` ending are unchanged.
2. A sequential run interrupted by SIGINT reports the checks that never started as `tsc - skipped` and `test:server - skipped` with no timing and no log path.
3. A quiet interrupted run exits 130 regardless of whether the interrupted child exits 0 or fails; an ordinary failure with no runner cancellation still exits 1.
4. The interrupted check's full output stays in its retained log for later searching even when its status line is a pass with no printed log path.

## Tests

1. Requirement 5 and 6 — one new CLI case in `scripts/check-diff.test.mjs`: run `--quiet --seq` against a repo whose eslint shim blocks after writing a marker, send `SIGINT` only to the check-diff child, release the shim so it exits 0, then assert status 130, the exact start line, the blank line, the total line, `tsc - skipped`, `test:server - skipped`, and the marker in the retained log found under `temp/quiet-checks`.
2. Requirements 3 and 4 — the existing fail-fast, runner-interruption-with-failing-child, child-signal, and parallel quiet reporting cases stay unchanged and keep passing as listed in Preserved behavior.

## Out of scope

- Changes to `scripts/check-process.mjs`, including per-check cancellation, log reservation, and partial-log flush.
- Changes to the detailed report, the failure cause wording, or exit 1 for ordinary failures without runner cancellation.
- Changes to concurrent-mode scheduling; cancellation precedence applies to the final exit there.
- The separate status-line-formatter duplication item in the pull request backlog.
- Help pages, user and developer documentation trees, and the pull request description.

## Verification

`$janissary/scripts/run.mjs check-diff` must pass with no lint, typecheck, or test regressions. Manually, in a scratch repo with changed `bad.mjs` and `src/a.ts`, install an eslint shim that writes `lint-started`, waits for a `release` file, prints a marker, and exits 0; run `npm --silent run check:diff -- --quiet --seq` with that shim on `PATH`, send SIGINT to the check-diff process while `lint-started` exists, then create `release`. Expect exit 130, the unchanged start and total lines, a passing `lint` line, `tsc - skipped` and `test:server - skipped`, a `npm-started` file that was never written, and the marker in the log under `temp/quiet-checks/check-*`. Repeating with a shim that exits 1 and no SIGINT must still exit 1 with the same skipped lines.

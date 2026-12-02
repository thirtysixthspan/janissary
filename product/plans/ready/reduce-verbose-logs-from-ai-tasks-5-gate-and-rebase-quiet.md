# Add a quiet local PR gate and rebase opt-in

**Complexity: 5/10** — ~50 added production lines, 2 existing files, 10 requirements, 10 test scenarios (p=5.47)

## Goal

The full local PR gate is the pass/fail check agents run before shipping, and a rebase re-verifies with whichever gate that flow selects. This is one of six subplans decomposed from `./product/plans/complete/reduce-verbose-logs-from-ai-tasks.md`. Both should give an agent one short line per check with a log path on failure, while still trying every check in order and refusing to push on a red result. This subplan adds `--quiet` to the gate and forwards it through the rebase flow.

## Requirements

1. "Cover 'keep typecheck, lint, and tests in order' with a test that the full PR gate attempts all three even when the first fails."
2. "Cover 'fail the gate if any fails' with a test for nonzero full gate exit when an earlier failed check is followed by passing checks."
3. "For agent PR rebases, forward an explicit --quiet flag to the selected gate."
4. "Use `--quiet` on ... pr-check-gate." Without the flag the gate keeps its current console output and exit behavior.
5. "Make quiet output the default for agent playbooks' routine diff checks and full pass/fail gates such as the local PR gate." This subplan delivers the quiet gate; the playbook calls are migrated in `reduce-verbose-logs-from-ai-tasks-6-agent-guidance.md`.
6. "Share one child-process runner in `scripts/` ... Keep the full gate's sequential run-all policy." Each of the three checks runs through the shared runner and all three are attempted even after an ordinary failure.
7. "Let `pr-rebase --quiet` forward quiet mode to the full gate or diff gate selected by the existing rebase flow." With `--check-diff` it forwards to the quiet diff check from `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md`; otherwise to the quiet full gate.
8. Groups print `pr-check-gate: running <checks>` at startup, then each status in the `HARD` order and `total: <milliseconds>ms` on stdout. The shared status-line forms are `<check> ✓ (<milliseconds>ms)` for a pass and `<check> ✗ (<milliseconds>ms) <cause> · log: <path>` for a failure; `<check> - skipped` is the shared form for a check that never started and does not appear on an ordinary gate failure.
9. "Report the path to the failed check's log instead of providing excerpt" for each failed gate check.
10. "Keep the check's failure status": the gate exits 1 if any of its three checks fails, and the rebase stops before pushing when its selected gate is red.

## Design decisions

- The gate walks its `HARD` list at `scripts/pr-check-gate.sh:12` (`HARD=(typecheck lint test)`) and calls `scripts/quiet-npm.mjs` once per step with that step's npm script name. That is the single-script entry point delivered by `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`; each call runs through the shared child-process runner from `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`. No separate capture path is introduced here, and each status line leads with the `HARD` step name rather than the user-rerun command.
- The gate's sequential run-all policy is preserved: its `for step in "${HARD[@]}"` loop at `scripts/pr-check-gate.sh:16` continues after ordinary failures so every result is reported, then computes one combined exit status. The diff gate's parallel default and `--seq` fail-fast policy stay in the diff runner.
- `scripts/pr-rebase.sh:63` (`CHECK_DIFF`) already chooses between the full gate and the diff gate. `--quiet` is an additional flag forwarded to whichever branch is selected, not a new gate selection rule.
- The two quiet routes print the same status-line shape, so an agent sees one consistent format whether the rebase uses the full gate or the diff gate.
- The new gate test lives in `scripts/`, which the server Vitest project includes. (Assumption 2)
- This subplan depends on `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md` for the shared runner, on `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md` for `scripts/quiet-npm.mjs`, and on `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md` for `check-diff --quiet`; all three must already be present. `reduce-verbose-logs-from-ai-tasks-6-agent-guidance.md` migrates playbook calls to the quiet gate later and does not gate this checkpoint. The gate flag, the rebase forwarding, and their tests land together so this commit is green on its own.

## Preserved behavior

1. "The detailed full PR gate remains available to existing callers. Changing the default rebase path to the diff gate or hiding the failing gate output is a regression. Keep `scripts/pr-rebase.test.mjs`'s 'runs the full check gate without --check-diff' passing." Negative assertion: without `--check-diff`, the rebase must run `pr-check-gate.sh` and show its failing output, and it must not switch to `check-diff`.
2. "A red diff gate stops a rebase before pushing. Publishing a commit after that gate fails is a regression. Keep `scripts/pr-rebase.test.mjs`'s 'stops before pushing when check-diff is red' passing." Negative assertion: no push may happen after the selected gate reports failure.

## Assumptions

1. "The checkout ignores the log directory. See `.gitignore:3` (`temp/`)."
2. "The server Vitest project runs script tests. See `vitest.config.ts:14` (`scripts/**/*.test.mjs`)."

## Existing functionality

1. "`scripts/pr-check-gate.sh:12` (`HARD=(typecheck lint test)`) defines the full local PR gate's three checks."
2. "`scripts/pr-check-gate.sh:17` (`==> npm run $step`) and `scripts/pr-check-gate.sh:19` (`GATE FAILED: npm run $step`) show the verbose lines quiet mode leaves unchanged."
3. "`scripts/pr-rebase.sh:63` (`CHECK_DIFF`) selects the existing rebase gate."
4. "`scripts/run.mjs:13` (`args`) forwards script arguments from the installed runner."
5. "`scripts/check-diff.mjs:105` (`check:diff: running ${...}`) and `scripts/check-diff.mjs:129` (`total: ${...}ms`) show the group startup and summary lines the quiet gate mirrors."
6. "`scripts/quiet-npm.mjs`, delivered by `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`, runs one named npm script through the shared runner and prints its single status line; the gate calls it once per `HARD` step."

## Implementation steps

Add `--quiet` handling to `scripts/pr-check-gate.sh`. In quiet mode print the startup line `pr-check-gate: running typecheck, lint, test`, walk the existing `HARD` list and call `scripts/quiet-npm.mjs` once per step with that step's npm script name, and let each call's single status line lead with the step name. Gather the three results, print `total: <milliseconds>ms`, and exit 1 if any step failed. Continue after an ordinary failure so all three results appear. In verbose mode keep the current `==> npm run <step>`, `GATE FAILED: npm run <step>`, `Check gate: passed`, and `Check gate: FAILED (hard errors above)` lines and the exit status unchanged. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Add `--quiet` handling to `scripts/pr-rebase.sh` in the argument loop at `scripts/pr-rebase.sh:22` (`for arg in "$@"`), alongside the existing `--check-diff` flag, without treating it as a positional remote or branch. Forward the flag to `pr-check-gate.sh --quiet` on the full-gate branch and to `scripts/check-diff.mjs --quiet` on the diff branch at `scripts/pr-rebase.sh:63` (`CHECK_DIFF`), keeping the branch choice, the fetch and rebase steps, the conflict exit code 2, and the stop-before-push behavior exactly as they are. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Add `scripts/pr-check-gate.test.mjs` beside the other script tests in the server Vitest project. Using a stubbed `npm` on PATH that records its arguments and fails on selected steps, assert that all three checks are attempted in order when the first fails, that a later failure after earlier passes still produces a nonzero gate exit, that quiet mode prints one result line per check with a log path for failures and no pasted command output, and that a run without `--quiet` keeps the `==> npm run <step>` lines and the nonzero exit. Extend `scripts/pr-rebase.test.mjs` to cover forwarding `--quiet` to the full gate and to the diff gate and refusing to push on a failed check, keeping the two preserved-behavior cases in that file. Build and verify with `$janissary/scripts/run.mjs check-diff`.

The gate flag, the rebase forwarding, and their tests land together, so both scripts are complete at this commit and no later subplan is needed to keep the merge workflow green. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The surface is terminal command output. Quiet gate output starts with `pr-check-gate: running typecheck, lint, test` and ends with `total: Nms`. The gate prints those two lines itself; each check's status line comes from its `scripts/quiet-npm.mjs` call and appears in `HARD` order.
2. A passing check keeps its timing and check mark; a failing check carries its cause and ` · log: <path>` instead of the command's own output.
3. Because the gate runs all checks, there is no skipped state on an ordinary failure. A check left unstarted by a terminal interruption uses the shared `<check> - skipped` form; the diff runner's `--seq` path uses the same form for fail-fast skips.
4. The verbose gate keeps the `==> npm run <step>`, `GATE FAILED: npm run <step>`, `Check gate: passed`, and `Check gate: FAILED (hard errors above)` lines exactly as today.
5. Ctrl+C and write failures use the formats of the shared runner, so a quiet gate result reads the same as a quiet diff result.

## Tests

1. `scripts/pr-check-gate.test.mjs`: all three steps attempted in order when the first fails, successful and failed combined status, and a nonzero exit when an earlier failure is followed by passing checks. Ties to requirements 1–2 and 6.
2. `scripts/pr-check-gate.test.mjs`: quiet mode emits one result line per check and a retained log path for each failure, with no pasted command output. Ties to requirements 4, 8–9.
3. `scripts/pr-rebase.test.mjs`: forwarding `--quiet` to the full gate and to the diff gate, and refusing to push when the selected gate is red. Ties to requirements 3, 5, 7, 10.
4. The two preserved-behavior cases in `scripts/pr-rebase.test.mjs` keep passing and pin preserved behavior 1–2.
5. `scripts/pr-check-gate.test.mjs`: a run without `--quiet` keeps the `==> npm run <step>` lines, the `Check gate: passed` and `Check gate: FAILED (hard errors above)` summary, and the same nonzero exit as today. Ties to requirement 4 and UI design item 4.

## Out of scope

- No change to full human or CI commands, and no change to verbose gate or rebase output.
- No warning summaries on successful lint runs, no quiet coverage or quality commands, and no quiet web-only builds in screenshot tasks.
- No change to the rebase's conflict-marker handling or its `--force-with-lease` push.

## Verification

`$janissary/scripts/run.mjs check-diff`

In a disposable checkout with dependencies installed, put a stub `npm` on PATH that prints its arguments and fails only for `typecheck`, then run `$janissary/scripts/run.mjs pr-check-gate --quiet`. Expect the startup line naming all three checks, three result lines in `HARD` order with a log path on the failing one, no pasted check output, a `total: Nms` line, and a nonzero exit. Run the same gate without `--quiet` and confirm the `==> npm run <step>` lines and the nonzero exit are unchanged.

Set up a scratch remote with a branch one commit behind `master`, then run `$janissary/scripts/run.mjs pr-rebase origin feature --quiet` with the same stub. Expect the full gate's quiet lines, no `==> npm run <step>` line, and no push while the gate is red. Re-run with `$janissary/scripts/run.mjs pr-rebase origin feature --check-diff --quiet` against a branch whose changed script has a lint error; expect the quiet `check:diff: running ...` line, one status line per selected check with a log path on the failing one, no verbose `--- ... ✗ ... ---` failure block, and no push. A gate that stops after the first failure, a missing log path, a pasted command output, or a push after a red result fails the check.

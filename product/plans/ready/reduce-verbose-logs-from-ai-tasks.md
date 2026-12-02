# Reduce verbose logs from AI tasks

**Complexity: 7/10** — About 190 added production lines for the shared runner and quiet entry points, six existing production files, and 35 behavioral requirements (p=7.33).

## Goal

Agent tasks get concise results from routine lint, typecheck, test, and production build runs. When a check fails, the agent searches the saved log from that run. People and CI can keep using the detailed commands.

## Requirements

1. Reduce “verbose logs (for example vitest, tsc, eslint) called from ai tasks dumping unnecessary content into context on every run”.
2. Make the quiet variants “the default versions called bu ai agents”.
3. Keep “the more verbose calls currently used for users”.
4. Keep “the more verbose calls currently used for … ci jobs” visible in CI job output.
5. Make quiet output the default for agent playbooks’ “routine diff checks and full pass/fail gates such as the local PR gate.”
6. “Tasks that inspect warning details keep requesting those details.”
7. “Log full output to file.” Capture all stdout and stderr that the selected command emits. Quiet Vitest commands use the selected minimal reporter.
8. On an error, “allow agents to grep the output.”
9. Report the path to the failed check’s log “instead of providing excerpt.”
10. “Keep the check’s failure status.”
11. Cover the selected safeguard to “preserve explicit paths, fixes, and base-ref handling” by adding a test for forwarding `--fix` to the workspace ESLint.
12. Cover “keep typecheck, lint, and tests in order” with a test that the full PR gate attempts all three even when the first fails.
13. Cover “fail the gate if any fails” with a test for nonzero full gate exit when an earlier failed check is followed by passing checks.
14. Cover “keep parallel execution by default” with a test that the second diff check can start while the first is still running.
15. Cover “fail-fast behavior with --seq” with a test that checks scheduled after a failed diff check are skipped.
16. Cover “keep existing commands, reporting, and diagnostic consumers available” with a test that a direct detailed lint call still prints captured warning details on a successful exit.
17. Make the routine production build quiet for agent tasks. “The build should be quite as well.”
18. “Write each run to a unique file under temp/quiet-checks/.”
19. Keep every run’s log after it exits.
20. “Print a path only when the check fails.”
21. Provide “a :quiet version of each npm entry” used for the in-scope standalone checks and build.
22. Use “`--quiet` on lint-files, check-diff, and pr-check-gate.”
23. “If the log cannot open, the check stays unrun.”
24. “If a write fails mid-run, report the capture error and fail the quiet command.”
25. “Use Vitest’s minimal reporter for every quiet test.”
26. For agent PR rebases, “forward an explicit --quiet flag” to the selected gate.
27. Use “`lint-files --quiet`” for captured output and “`lint-files --eslint-quiet`” for ESLint’s existing warning-suppression behavior.
28. Cover the existing `lint-files: no lintable files to check.` result with a regression test that quiet mode exits successfully before allocating a log or spawning ESLint.

## Design decisions

- Follow the existing `check-diff` pattern for eligible quiet checks. Capture stdout and stderr from the original run and wait for the child to close before reporting the outcome. The original run supplies the log an agent can search, including when the failure is intermittent. [Node.js child process lifecycle](https://nodejs.org/api/child_process.html#event-close), [CTest failure output](https://cmake.org/cmake/help/latest/manual/ctest.1.html#cmdoption-ctest-output-on-failure), [Meson test output](https://mesonbuild.com/Unit-tests.html), [GNU Automake test logs](https://www.gnu.org/s/automake/manual/automake.pdf#page=149)
- Quiet failures point to the saved output of the original command.
- Share one child-process runner in `scripts/`, extracted from `scripts/check-diff.mjs`. It owns output capture and cancellation. Keep the full gate’s sequential run-all policy and the diff gate’s default parallel policy. The diff gate runs sequentially and stops at the first failure with `--seq`.
- Pass `--reporter=minimal` to every Vitest invocation in quiet mode. The saved file contains the reporter’s complete output, including failures. [Vitest reporter guide](https://vitest.dev/guide/reporters#minimal-reporter), [Vitest 5.0.3 reporter source](https://github.com/vitest-dev/vitest/blob/v5.0.3/packages/vitest/src/node/reporters/minimal.ts), [Independent usage report](https://github.com/hugoleborso/borso.fr/wiki/knowledge-vitest-hides-the-console-of-a-passing-test-from-an-agent)
- Let `pr-rebase --quiet` forward quiet mode to the full gate or diff gate selected by the existing rebase flow.
- `lint-files` currently forwards `--quiet` to ESLint. The wrapper now owns that spelling. `--eslint-quiet` requests the old ESLint behavior explicitly. Preserve the existing forwarding of paths, `--fix`, and other ESLint options.

## Preserved behavior

1. The default diff scope uses uncommitted changes. It excludes committed-only changes. Keep `scripts/check-diff.test.mjs`’s “prints no changes on a clean tree without a base, even with committed branch changes” passing.
2. An explicit base includes committed branch changes. Dropping those changes is a regression. Keep `scripts/check-diff.test.mjs`’s “finds the branch's committed changes against the base” passing.
3. An explicit lint path reaches the ESLint executable from the working project. Selecting the installation’s executable is a regression. Keep `scripts/lint-files.test.mjs`’s “lints with the working directory's own ESLint, not the one beside the script” passing.
4. Base-scoped lint selects committed files and consumes the base option itself. Forwarding the ref or its flag to ESLint is a regression. Keep `scripts/lint-files.test.mjs`’s “lints the branch's committed files with --base and never forwards it to ESLint” passing.
5. CI keeps its current full npm commands. Replacing their job steps with quiet variants is a regression. Keep `scripts/ci-workflow.test.mjs`’s “has a %s job that installs dependencies and runs %s” cases passing.
6. The detailed full PR gate remains available to existing callers. Changing the default rebase path to the diff gate or hiding the failing gate output is a regression. Keep `scripts/pr-rebase.test.mjs`’s “runs the full check gate without --check-diff” passing.
7. An unresolved base ref fails diff verification. Treating an invalid ref as an empty diff is a regression. Keep `scripts/check-diff.test.mjs`’s “fails on a base git cannot resolve” passing.
8. A red diff gate stops a rebase before pushing. Publishing a commit after that gate fails is a regression. Keep `scripts/pr-rebase.test.mjs`’s “stops before pushing when check-diff is red” passing.

## Assumptions

1. CI typechecks through the standard command. See `.github/workflows/ci.yml:23` (`npm run typecheck`).
2. Some task calls use the full diagnostic output as input. See `ai/tasks/hygiene/reduce-complexity.md:88` (`sonarjs/cognitive-complexity`).
3. The checkout ignores the log directory. See `.gitignore:3` (`temp/`).
4. The production build runs the server compiler followed by the web build. See `package.json:9` (`tsc && npm run build:web`).
5. CI lints through the standard command. See `.github/workflows/ci.yml:35` (`npm run lint`).
6. CI tests through the standard command. See `.github/workflows/ci.yml:47` (`npm run test`).
7. CI builds through the standard command. See `.github/workflows/ci.yml:59` (`npm run build`).
8. The server Vitest project runs script tests. See `vitest.config.ts:14` (`scripts/**/*.test.mjs`).

## Existing functionality

1. `scripts/check-diff.mjs:60` (`runCheck`) captures child stdout and stderr and resolves the check’s exit outcome.
2. `scripts/diff-checks.mjs:29` (`selectChecks`) chooses checks based on changed paths.
3. `scripts/lint-files.mjs:57` (`eslintBin`) resolves the working project's ESLint.
4. `package.json:45` (`typecheck:diff`) defines the incremental typecheck command.
5. `scripts/diff-checks.mjs:24` (`testCheck`) constructs the direct and base-ref test arguments.
6. `scripts/pr-check-gate.sh:12` (`HARD`) defines the full local PR gate's three checks.
7. `scripts/run.mjs:13` (`args`) forwards script arguments from the installed runner.
8. `scripts/pr-rebase.sh:63` (`CHECK_DIFF`) selects the existing rebase gate.
9. `scripts/base-ref.mjs:4` (`parseBaseRef`) consumes an optional Git base without forwarding it to the lint tool.
10. `scripts/docs-screenshots/scratch.mjs:20` (`mkdtempSync`) shows the existing pattern for reserving a unique scratch directory using Node’s filesystem library.

## Implementation steps

Extract `runCheck` from `scripts/check-diff.mjs` into `scripts/check-process.mjs`. Keep detailed reporting in the original caller. In quiet mode use Node’s `mkdtemp` under the working checkout’s `temp/quiet-checks/` to reserve a directory for the invocation. Open one file per selected check before spawning that check. Stream both child outputs into the file through Node’s writable stream and wait for child closure and stream completion before reporting. Keep each file after the run. On a write error, release the failed writer, drain remaining child output, and report the capture failure after the child closes. Keep tools in the foreground process group for normal terminal interruption. At Ctrl+C, stop scheduling pending work and wait for the interrupted checks to flush partial logs. Add the process tests in this step. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Add `scripts/quiet-npm.mjs` as the entry for quiet npm aliases in `package.json`. Provide `lint:quiet`, `lint:diff:quiet`, `typecheck:quiet`, `typecheck:diff:quiet`, `test:quiet`, `test:diff:quiet`, `test:diff:server:quiet`, `test:diff:web:quiet`, and `build:quiet`. Launch the existing npm script for each alias and pass selection arguments through npm’s `--` separator. Quiet tests use the minimal reporter. In `scripts/lint-files.mjs`, consume `--quiet` for file capture and translate `--eslint-quiet` to ESLint’s native option. An enclosing gate or alias that owns capture invokes the original lint script directly. Land alias and lint tests in this step. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Wire `check-diff --quiet` into the existing `selectChecks` result from `scripts/diff-checks.mjs`. Reuse its base-ref and help-test argument construction and add the minimal reporter only in quiet mode. Pass the existing `HARD` check list from `scripts/pr-check-gate.sh` to `scripts/quiet-npm.mjs` for the quiet sequential group. Continue after ordinary failures so every gate result is reported. Preserve the existing `check-diff --seq` fail-fast policy. Wire the opt-in through `scripts/pr-rebase.sh` to its chosen gate. Verify the verbose and quiet routes in the same checkpoint. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Switch pass/fail calls in `AGENTS.md` and the agent playbooks after the commands land. Migrate direct diff invocations, including the final checks in `ai/tasks/hygiene/improve-modularity.md` and `ai/tasks/hygiene/reduce-complexity.md`. Migrate the gate and build calls in `ai/tasks/workspace/fix-build.md`, `ai/tasks/workspace/start-application.md`, the PR-opening playbooks, and the complex-feature playbook. Migrate the rebase calls in `ai/tasks/workspace/merge-change-to-master.md` and `ai/tasks/workspace/resolve-conflicts.md`. Keep the discovered build or check commands for other projects. Keep direct diagnostic calls where a task consumes warnings or compares diagnostic counts. Use `npm --silent run <script>:quiet` so npm’s launch banner stays out of the task response. Teach failure steps to search the reported path with `rg -n` or read the original log. Update `product/specs/testing.md` and `product/specs/script-runner.md` with the exact command and output contracts. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The surface is terminal command output. `check-diff` already shows the checks selected, prints failure excerpts, and summarizes status and timing.
2. Direct task calls currently print tool output. Examples include `npm run typecheck:diff` and `npm run test:diff` in `ai/tasks/hygiene/reduce-complexity.md:184`.
3. Match the existing `check-diff` summary in quiet mode. Groups print `check:diff: running <checks>` or `pr-check-gate: running <checks>` at startup, then each status in selection order and `total: <milliseconds>ms`. Standalone commands print a single status. Use `<check> ✓ (<milliseconds>ms)` for a pass, `<check> ✗ (<milliseconds>ms) <cause> · log: <path>` for a failure with a log, and `<check> - skipped` for a skipped check. Status lines use stdout.
4. Preserve the existing clean-diff, no-applicable-check, bad-base, and empty lint messages. These early exits produce no per-check log. For a selected check that fails to start or exits by signal, put the existing cause in the quiet failure line.
5. Ctrl+C cancels the running checks. Keep their partial logs and show each interrupted check with its log path in the failure format using `exit SIGINT`. Return exit status 130. Show pending checks as skipped.
6. Format a log-open failure as `<check> ✗ (<milliseconds>ms) could not open log (<reason>)`. Format a mid-run write failure as `<check> ✗ (<milliseconds>ms) could not write log (<reason>) · log: <path>` when the partial log exists.

## Tests

1. In `scripts/check-process.test.mjs`, verify that success and failure each retain a unique log with stdout and stderr, including final chunks, without emitting the child output to the caller. Run more than one check at a time and confirm their files and results remain distinct (requirements 1, 7–10, 18–20).
2. In `scripts/check-process.test.mjs`, use controlled children to verify that an open error starts no child, a write error fails the invocation, and a child interrupted by a signal flushes its partial output and yields the expected status (requirements 10, 23–24 and UI design item 5). Exercise actual terminal interruption in manual verification.
3. In `scripts/quiet-npm.test.mjs`, check each alias’s original npm command, argument forwarding, build selection, and reporter handling. Cover ordinary and quiet test flags and the swallowed launch banner in task usage (requirements 2, 17, 21, 25).
4. In `scripts/lint-files.test.mjs`, cover `--fix`, the selected wrapper meaning of `--quiet`, `--eslint-quiet` reaching ESLint as `--quiet`, detailed direct lint output, and a quiet run with no lintable files (requirements 3, 6, 11, 16, 22, 27–28).
5. In `scripts/check-diff.test.mjs` and `scripts/diff-checks.test.mjs`, cover parallel starts, `--seq` skipping after failure, unchanged scope for clean trees and base refs, and reporter flags on quiet server, web, and help checks (requirements 5, 14–15, 22, 25).
6. In `scripts/pr-check-gate.test.mjs`, cover running all three steps in order, successful and failed combined status, and quiet mode’s single result line and log per check. In `scripts/pr-rebase.test.mjs`, cover forwarding `--quiet` to each gate and refusing to push on a failed check (requirements 5, 12–13, 22, 26).
7. In `scripts/agent-guidance.test.mjs`, cover the documented quiet commands and check that guidance mentions searching an existing log. The existing CI workflow cases continue to exercise the detailed GitHub job commands (requirements 2, 4–6, 17).

## Out of scope

- Changes to full human or CI commands. The one selected compatibility change is the spelling of the lint wrapper’s ESLint warning-suppression opt-in.
- Warning summaries on successful lint runs.
- Quiet coverage and quality commands.
- Quiet web-only builds in screenshot tasks.

## Verification

`$janissary/scripts/run.mjs check-diff`

In a disposable Janissary checkout with dependencies installed, run `npm --silent run build:quiet`. Expect one successful build result, a retained build log under `temp/quiet-checks/`, and `web/dist/index.html`. Create an untracked `scripts/quiet-check-probe.mjs` containing `const =`. Run `./scripts/run.mjs lint-files --quiet scripts/quiet-check-probe.mjs`. Expect a nonzero exit and a result containing a log path. Run `rg -n 'quiet-check-probe|Parsing error' <path>` against that file. Expect the file name and original ESLint diagnostic. Run `./scripts/run.mjs lint-files scripts/quiet-check-probe.mjs` and confirm the detailed diagnostic appears directly. An absent failure log, a diagnostic pasted into the quiet response, a successful lint exit for the bad input, or a missing build artifact fails the check. Remove the probe.

In an interactive terminal, start `npm --silent run build:quiet` again and press Ctrl+C while the compiler is running. Expect an interrupted build result naming the retained partial log and exit 130. A build that continues, a successful result, or no partial log path fails the check.

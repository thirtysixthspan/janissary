# Add a quiet npm entry with typecheck, test, and build aliases

**Complexity: 5/10** — ~70 added production lines, 10 requirements, 13 test scenarios (p=5.48)

## Goal

Agent tasks need short, single-result commands for routine typecheck, test, and build runs, while people and CI keep the full commands. This is one of six subplans decomposed from `./product/plans/complete/reduce-verbose-logs-from-ai-tasks.md`. This subplan adds `scripts/quiet-npm.mjs` and the `:quiet` npm aliases for typecheck, test, and build. Each alias runs the original npm script with its output captured by the shared runner, uses Vitest's minimal reporter for tests, and prints at most one status line with a log path on failure.

## Requirements

1. "Provide a :quiet version of each npm entry used for the in-scope standalone checks and build." This subplan delivers `typecheck:quiet`, `typecheck:diff:quiet`, `test:quiet`, `test:diff:quiet`, `test:diff:server:quiet`, `test:diff:web:quiet`, and `build:quiet`.
2. "Make the quiet variants the default versions called bu ai agents." The aliases exist so playbooks can call them; the playbook migration in `reduce-verbose-logs-from-ai-tasks-6-agent-guidance.md` selects them.
3. "Make the routine production build quiet for agent tasks. The build should quite as well." `build:quiet` runs the same server compiler followed by the web build and reports one result.
4. "Use Vitest's minimal reporter for every quiet test." The four test aliases add the minimal reporter; typecheck and build aliases add no reporter flag.
5. "Capture all stdout and stderr that the selected command emits" through the shared runner, so the saved file is the original command's complete output.
6. "Keep the check's failure status." An alias exits nonzero when the underlying command fails.
7. "Print a path only when the check fails." A successful alias prints a single status line with no log path.
8. "Launch the existing npm script for each alias and pass selection arguments through npm's -- separator." Arguments a caller supplies after the alias reach the underlying command unchanged.
9. "Use `npm --silent run <script>:quiet` so npm's launch banner stays out of the task response." That spelling belongs to the calling playbook, migrated in `reduce-verbose-logs-from-ai-tasks-6-agent-guidance.md`; the alias itself adds no npm banner and prints only its status line.
10. "Keep the more verbose calls currently used for users": the seven original npm entries stay byte-for-byte unchanged, and `scripts/quiet-npm.test.mjs` reads `package.json` to pin each original command string so a later edit can't silently rewire one.

## Design decisions

- `scripts/quiet-npm.mjs` is the single entry for the `:quiet` aliases. Each `package.json` alias names it with the original npm script as the only literal argument; remaining arguments are forwarded through npm's `--` separator. New aliases need no new code.
- The module has no flags of its own. The first argument is the original npm script name and every later argument is a selection argument, mirroring the argument forwarding at `scripts/run.mjs:13` (`args`). A missing script name produces one stderr usage line and a nonzero exit, with no child started and no log reserved.
- The module uses the child-process runner from `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md` for capture. It builds the same `{ name, executable, args, display }` descriptor shape as `makeCheck` at `scripts/diff-checks.mjs:13`, with `executable: 'npm'` and `args: ['run', <original>, '--', ...selection]`. Log placement, failure status, and interruption therefore match every other quiet command. That subplan lands first; nothing here waits on the later lint, `check-diff`, gate, or playbook subplans.
- The shared runner emits no status line of its own; it returns status, cause, timing, and the log path. The alias turns those fields into the standalone status-line form in UI design, with `display` set to the `npm --silent run <alias> [args]` command a user would type to rerun the check. On failure it exits nonzero; the runner reports a status and cause, not an exit number, so the alias does not claim to pass through the child's exact code.
- The production build command is unchanged: `tsc && npm run build:web`. Only the way its output reaches an agent changes. (Assumption 1)
- Four originals are Vitest runs: `test` (`package.json:20`), `test:diff:server` (`package.json:46`), `test:diff:web` (`package.json:47`), and `test:diff` (`package.json:48`). For those names the module appends `--reporter=minimal` after the forwarded arguments; typecheck and build names get no reporter. A forwarded `--reporter` is an override and suppresses the append, following the no-duplicate-flag precedent at `scripts/diff-checks.mjs:22`. Every other argument is passed unchanged. The saved log holds the reporter's complete output, including failures.
- The inner `npm run` keeps its normal spelling. The saved log is that command's complete output, npm banner included; only the alias's own response is quiet, and `--silent` stays at the call site. (Assumption 2)
- Relative imports under `scripts/` carry `.mjs`, as at `scripts/check-diff.mjs:11` (`from './base-ref.mjs'`). Files under `scripts/` are exempt from the 200-line `max-lines` rule, so module size doesn't force an extraction.

## Preserved behavior

1. "Keep the more verbose calls currently used for … ci jobs": the four jobs in `.github/workflows/ci.yml` still run the full `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` commands. Negative assertion: no job step may be rewritten to a `:quiet` alias, and none of those full command strings may leave the workflow. Pinning test: `scripts/ci-workflow.test.mjs`'s "has a %s job that installs dependencies and runs %s" cases.

## Assumptions

1. "The production build runs the server compiler followed by the web build. See `package.json:9` (`tsc && npm run build:web`)."
2. "The checkout ignores the log directory. See `.gitignore:3` (`temp/`)."

## Existing functionality

1. "`package.json:45` (`typecheck:diff`) defines the incremental typecheck command."
2. "`scripts/run.mjs:13` (`args`) forwards script arguments from the installed runner."
3. "`scripts/diff-checks.mjs:13` (`makeCheck`) builds the `{ name, executable, args, display }` descriptor shape the shared runner accepts."
4. "`scripts/script-listing.mjs:3` (`runnableScriptNames`) lists every `.mjs` or `.sh` under `scripts/` except `run.mjs` and `*.test.mjs`, so the new helper is listed and its test file is not."

## Implementation steps

Create `scripts/quiet-npm.mjs`. Take the original npm script name from the first argument; treat every later argument as a selection argument, because the module has no flags of its own. Build the descriptor shape from `makeCheck` at `scripts/diff-checks.mjs:13`, with `executable: 'npm'` and arguments `run`, the original script name, `--`, then the selection arguments. Append `--reporter=minimal` for `test`, `test:diff`, `test:diff:server`, and `test:diff:web` unless a forwarded `--reporter` is already present; typecheck and build get no reporter. Call the shared `runCheck` quiet entry from `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`, turn its status, cause, timing, and log path into the standalone status line in UI design, exit nonzero on a failed result, and print no log path on success. A missing script name writes one stderr usage line and exits nonzero without spawning a child or reserving a log. Use relative imports with `.mjs` extensions like `scripts/check-diff.mjs:11`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Add the aliases to `package.json` exactly as listed in requirement 1, each invoking `scripts/quiet-npm.mjs` with its original script name as the sole literal argument. Keep the original `typecheck`, `typecheck:diff`, `test`, `test:diff`, `test:diff:server`, `test:diff:web`, and `build` entries byte-for-byte unchanged; the aliases are additive and no consumer of the originals is rewired here. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Add `scripts/quiet-npm.test.mjs`. Drive the module with a stub `npm` on `PATH` that records its arguments and emits controlled output and an exit code, following the controlled-children approach used for `scripts/check-process.test.mjs`. Cover each alias's original npm command, argument forwarding through the `--` separator, build selection, minimal-reporter handling on the four test names, the reporter override, ordinary versus quiet test flags, the absence of an npm launch banner in the alias's own output, and the missing-name usage error. Read `package.json` in the same file and assert the seven original command strings are unchanged. Assert a failing underlying command leaves a nonzero alias exit and a retained log path on the single status line. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Every alias points at a script that exists in `package.json` at this commit, and no later subplan is required for these aliases to run: the shared runner comes from `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`, which lands first. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/testing.md`'s "Retained check logs" section with the standalone quiet-alias status-line contract. Build-a-feature Step 5 requires the functional spec to describe the new user-visible behavior, and this is the spec that already owns retained check logs.

## UI design

1. A quiet alias prints one status line on stdout and nothing else on success; on failure it adds ` · log: <path>` pointing at the retained file, in a unique subdirectory under `temp/quiet-checks/`.
2. The command a user would type to rerun the check is preserved as the descriptor's `display`, using `npm --silent run <alias> [args]`. The alias's own response carries no npm banner; the inner npm banner, tsc output, and Vitest output stay in the saved log.
3. A check killed by a signal, one that cannot open its log, or one that hits a mid-run write error uses the cause and log-path wording returned by the shared runner, in the status-line formats defined in `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`. An alias doesn't invent its own error text.
4. A missing npm script name prints one usage line on stderr and no status line, because no check ran.

## Tests

1. `scripts/quiet-npm.test.mjs`: each alias maps to its original npm command, arguments pass through the `--` separator unchanged, build gets no reporter, the four test names get `--reporter=minimal`, a forwarded reporter suppresses the append, the alias adds no banner of its own, and a missing name yields the usage error. Ties to requirements 1, 4, and 8–10.
2. `scripts/quiet-npm.test.mjs`: a stubbed failing command exits nonzero through the alias and reports a retained log path on the single status line; runner causes for open failure, write failure, and signal interruption appear in the shared formats. Ties to requirements 5–7 and UI design items 1 and 3.
3. `scripts/quiet-npm.test.mjs`: reading `package.json` shows the seven original command strings unchanged. Ties to requirement 10 and preserved behavior 1.
4. `scripts/ci-workflow.test.mjs` keeps passing: CI job steps still use the full commands. Ties to preserved behavior 1.
5. `scripts/script-listing.test.mjs` keeps passing: `runnableScriptNames` at `scripts/script-listing.mjs:3` includes the new helper module and no `.test.mjs` file is listed as runnable.

## Out of scope

- No change to full human or CI commands. The one compatibility change in the feature, the lint wrapper's ESLint warning-suppression spelling, is not in this subplan.
- No warning summaries on successful lint runs, no quiet coverage or quality commands, and no quiet web-only builds in screenshot tasks.
- The lint aliases are not added here; they belong with the `lint-files` wrapper change in `reduce-verbose-logs-from-ai-tasks-3-lint-files-wrapper.md`, because they depend on that flag.
- No `check-diff --quiet` flag, gate, rebase, or playbook edits; those land in `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md`, `reduce-verbose-logs-from-ai-tasks-5-gate-and-rebase-quiet.md`, and `reduce-verbose-logs-from-ai-tasks-6-agent-guidance.md`.

## Verification

`$janissary/scripts/run.mjs check-diff`

In a disposable checkout with dependencies installed, run `npm --silent run build:quiet`. Expect one successful build status line with no log path, a retained build log in a unique subdirectory under `temp/quiet-checks/` holding the original tsc and web-build output, and `web/dist/index.html`. An absent log, a missing build artifact, a second status line, a log path on success, or npm banner text in the response fails the check. This verifies the build half of the source plan's manual verification; the lint half is verified in `reduce-verbose-logs-from-ai-tasks-3-lint-files-wrapper.md` once `lint-files --quiet` exists.

In an interactive terminal, start `npm --silent run build:quiet` again and press Ctrl+C while the compiler is running. Expect an interrupted build result naming the retained partial log and exit 130, because cancellation is implemented by the shared runner. A build that continues, a successful result, or no partial log path fails the check. This is the source plan's second manual verification scenario, shared with `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`, which implements the interruption behavior.

# Automated testing

### Coverage of agent guidance

Review changes to shipped agent playbooks, guidelines, personas, and templates by reading the affected documents and following their references. The automated suite exercises task discovery, persona parsing, and sandbox file access with fixture input that can use the same directory layout. See [Testing practices](../../ai/guidelines/testing-practices.md).

### Server durable-history isolation

Running unrelated controller tests leaves existing project ACP history unchanged, including open sessions and expired records. Tests use isolated scratch projects and await shutdown before removing their storage. Tests that depend on the checkout's working directory preserve those directory semantics while isolating record storage.

Dedicated recorder and controller persistence tests continue to exercise real storage in scratch projects, including startup crash recovery, shutdown persistence, and expiry. See [[acp-records]].

Tests that deliberately break the system schedule store capture `process.stderr` and assert the reported error, so the expected failure line stays out of suite output without dropping coverage of the runtime report.

System schedule storage integration checks run against real scratch projects and real git repositories. They cover complete snapshot round-tripping, malformed and future-version stores, atomic replacement failure cleanup, local git excludes in nested paths with spaces, tracked targets, already-ignored rules, and symlinked storage. A repeated-startup-cleanup check confirms that persisted schedules and runscripts survive two startup cleanups while a per-run sentinel is removed by the cleanup.

### Client test isolation

Client tests run with a DOM environment and isolated module state for each test file. The DOM environment is prepared once per worker and reused across its files. Cleanup removes rendered React trees after each test.

Canvas contexts are unavailable throughout the client suite: requesting one returns `null`, so code that measures text or captures image frames takes its existing no-canvas fallback. This keeps jsdom's unimplemented-canvas warning out of test output without requiring a native canvas package, and tests that need drawing behavior supply their own fake context.

Media playback is stubbed the same way: `play()` resolves to a settled promise, so jsdom's unimplemented-media warning stays out of test output while the application's promise-based handling still works. Tests that need specific playback behavior supply their own override.

Canvas encoding is stubbed the same way: `toDataURL()` returns a minimal PNG data URL, so an image or video save keeps its intent payload valid and jsdom's unimplemented-canvas-encoder warning stays out of test output. Tests that assert the actual encoded bytes supply their own override.

### Pull request CI

Every pull request against `master` runs five checks in `.github/workflows/ci.yml`, each a separate job. Four install dependencies with `npm ci` first: `typescript` runs `npm run typecheck`, `lint` runs `npm run lint`, `tests` runs `npm run test`, and `build` runs `npm run build`, the production server and web build. The fifth, `agent-lint`, installs the linter package's dependencies with `npm ci --prefix agent-lint` and runs `npm run lint:agents`. The build job catches a broken Vite config, asset plugin, or alias that typecheck and tests don't exercise. `scripts/ci-workflow.test.mjs` fails when any of the five jobs or its command goes missing.

### agent-lint package lint

The `agent-lint` package lint ignores its generated build output, so its results are the same whether or not a build ran first. The root lint skips the `agent-lint` package entirely.

### Extension-free launcher lint

The root lint covers the `serve-web` launcher in `bin/`, which has no file extension, with the same options and Node globals as the package's other `bin/` scripts. Linting that file by name reports its problems rather than skipping it as unmatched.

### Test lint

The root lint holds test files (`*.test.ts`, `*.test.tsx`, and `*.test.mjs`) to extra rules, every one reported as an error. They run through the existing `lint` and `lint:files` commands, so CI's `lint` job and the diff-scoped check apply them with no command of their own. Those commands reuse cached results for unchanged files, and an edit to the test lint itself makes the next run check every test file again.

Every rule in the Vitest plugin's recommended preset applies, including the bans on focused, disabled, and commented-out tests. On top of the preset:

- A test needs an assertion. `expect`, any function whose name starts with `expect`, `assert`, and any `assert.*` call count. A helper with another name counts only in the test file it is registered for in `eslint.test-lint.mjs`.
- An `it` or `test` title has at least three words and doesn't start with "should". The title is judged as written in the source, so `rejects %s` counts as two words. A title built with an interpolation or by joining strings is not checked for either.
- A call check names its expected arguments. A positive `toHaveBeenCalled()` or `toBeCalled()` is reported, and the negated forms are not. This check allows a bare `toHaveBeenCalledOnce()`. The preset still reports one that is paired with a separate `toHaveBeenCalledWith()`.
- An `if` statement written directly in the test callback is reported. One nested in a loop, a `try`, or another callback is not, and neither is a ternary or a `switch`, so branching in those forms is left to review.
- A skipped test is reported, whether through `it.skip` or a `skip` call inside the test. A test that depends on the host uses `it.skipIf(condition)`, with the condition worked out before the tests are collected.
- Snapshot matchers are reported with "Snapshot assertions are not used in this repository; assert the specific values instead."
- A `new Promise` that calls `setTimeout` with a delay other than the literal `0`, and any import from `timers/promises`, are reported with "Avoid real sleeps in tests: use fake timers (vi.useFakeTimers with vi.advanceTimersByTimeAsync), vi.waitFor, or await the event itself." A zero-delay tick and a `setTimeout` outside a `new Promise` are allowed.
- `Math.random` is reported with "Use fixed or seeded values in tests; Math.random makes a failure unrepeatable." Random functions from `node:crypto` and `Date.now()` are allowed.
- A `fetch`, `http.request`, `http.get`, `https.request`, or `https.get` call whose literal URL names a host other than `127.0.0.1`, `localhost`, or `[::1]` is reported with "Tests must not reach a non-loopback host; serve the response from a local server on 127.0.0.1 or stub fetch." A URL that isn't a literal is not checked.

An inline `eslint-disable` comment works for these rules as it does for any other. The ban on re-exports still applies to server test files.

### Test lint baseline

The baseline is empty: every violation that predates the test lint has been fixed, so lint reports any new one directly. `eslint-suppressions.json` stays at the repository root for the case where a newly added rule has existing violations to record. The rest of this section describes how recorded violations behave.

The file holds a count per file and rule. Lint passes while a file stays at its recorded counts. One new violation puts the file over its count, and lint then reports every violation of that rule in the file, old ones included. Counts belong to a path, so a renamed file starts with none, and lint reports its old violations under the new name until its entry is renamed too.

When you rename or move a recorded test file, carry its entry over in the same change. In `eslint-suppressions.json`, change the old path to the new one and leave the rules and counts as they are. Lint then passes at the new path, and a violation added during the move still puts the file over its count. Do this before any prune, because a prune drops an entry whose file is gone, along with its counts. Don't use `--suppress-rule` for a move. It records whatever violations the file has at that moment, so it would hide any the move added.

The recorded counts only shrink, and only a prune shrinks them. Renaming an entry moves its counts without adding to them. After a recorded violation is fixed, lint exits 2 until `npx eslint . --prune-suppressions` lowers the count, and the smaller file is committed with the fix. To record the existing violations of a newly added rule, run `npx eslint . --suppress-rule <rule>` with that rule's name. `--suppress-all` is never used, because it would also hide violations of rules that have no baseline.

Lint doesn't ask for a prune when a recorded test file is deleted. It compares counts only for the files it checks, so the deleted file's entries stay, unreported, until `npx eslint . --prune-suppressions` runs. A file later created at that path inherits the counts, and lint hides that many violations in it. Run the prune whenever you delete a recorded test file, and commit the smaller baseline with that change. A prune run for another reason removes these entries too, so its diff can drop entries for files you didn't touch.

ESLint's `--fix` never edits a test on behalf of a Vitest rule, whether it runs through `lint:fix`, `lint-files --fix`, or an editor. ESLint applies fixes to recorded violations too, and some of the plugin's fixes change what a test checks, such as turning `toHaveBeenCalled()` into an assertion that the mock was called with no arguments. These violations are reported and left for a person to fix. Fixes from other rules still apply to test files.

The sleep check, the network check, and the re-export ban share one rule name, `no-restricted-syntax`, so they would share one count. No file has a recorded count for it, and none should be added: a file with one could lose a sleep and gain a re-export or a remote request without lint noticing.

### Runtime assertion check

A server or client test that finishes without running an `expect` assertion fails with "expected any number of assertion, but got none". This catches a test whose assertion sits in a branch or callback that never runs, which lint can't see. Only `expect` counts at runtime, so a test that relies on `node:assert` or on a query that throws needs an `expect` as well. A test that needs something the host lacks, such as macOS Seatbelt, is reported as skipped there, because returning early would leave it without an assertion. The opt-in browser, sandbox, and unsandboxed projects don't apply the check.

### Type tests

Ordinary server tests are not typechecked, so a compile-time rule, such as a field that must stay readonly, is pinned in a type test instead. A type test is a `*.test-d.ts` file beside the code it covers. `npm run typecheck` and the diff-scoped `npm run typecheck:diff` compile every type test, so an expected type error that stops occurring fails the typecheck. Vitest does not run type tests, coverage does not count them, and the production build does not emit them.

### Test-only modules

A distributed install does not carry the shared HTTP fixture used by the MCP contract suites, even though several suites share it. The browser end-to-end server fixture, the harness browser-manager fixture, and the fake remote channel are still shipped; each imports the test runner, so loading one in an installed application requires the test runner to be present. A shared helper may still check a response's status, its event-stream data, and its JSON-RPC result before the suites use the decoded value.

### Diff-scoped check runner

The diff-scoped check picks its checks from the changed paths: lint for lintable files, typecheck for `src/` or `web/`, server tests for `src/` or `scripts/`, web tests for `web/`, and the help tests for changed help Markdown. A check the diff does not need never runs. On a clean tree it prints `check:diff: no changes`; when files changed but no check applies, it prints `check:diff: no checks apply to the changed files`. Both exit 0.

Otherwise it prints one start line naming the checks in run order, such as `check:diff: running lint, tsc, test:server`. By default it starts all selected checks concurrently. Passing checks stay silent. Each failing check prints one block when it finishes, under a header such as `--- tsc ✗ exit 2: npm run typecheck:diff ---`. The block combines stdout and stderr in arrival order and shows up to the last 200 lines, with a `(… N earlier lines omitted)` marker when lines were dropped. Empty or whitespace-only output appears as `(no output)`.

The summary starts with a blank line, prints one line per check in run order, and ends with `total: Nms`. A passing line reads `lint ✓ (812ms)`. A failing line names the cause and the command to rerun, such as `tsc ✗ (4210ms) exit 2: npm run typecheck:diff`. A check killed by a signal reports that signal, such as `exit SIGKILL`. A check that fails to start reports the startup error, such as `could not start (spawn npm ENOENT)`. The lint check's command is shown as `$janissary/scripts/run.mjs lint-files`. The start line, failure blocks, and summary go to stdout. A run with selected checks exits 0 if all pass and 1 if any fails.

With `--seq` the checks run one at a time and the run stops at the first failure. That failure's block prints before the summary, and every check after it is reported as `<name> - skipped` without a timing. The rerun commands are the npm invocations a user would type, such as `npm run typecheck:diff` or `npm run test:server -- src/commands.test.ts`.

### Retained check logs

Routine checks can keep their full output in a log instead of sending it to the caller. Every run gets its own log, including the final output written just before the check closes, and the log stays available after the run so a failure can be searched later. A passing run gives the caller no log location and no child output. A failed run gives the caller the log location rather than an excerpt, keeps the check's failure status, and names a signal when the check was interrupted. If the log cannot be opened the check is not started, and a failure while writing the log still fails the check and points at the partial log. The detailed output shown to people and CI is unchanged.

### Quiet standalone checks

Typecheck, test, and build have `:quiet` variants for routine agent runs. Each reruns the same underlying command as its full counterpart, so a quiet test uses Vitest's minimal reporter and a quiet build still compiles the server before the web app. Selection arguments passed after the alias reach the underlying command unchanged, and a reporter supplied by the caller takes precedence over the minimal one.

A successful quiet check prints one status line and nothing else, with no path to a log. A failed one prints that same single line with the cause and a path to the retained log; the full tool output, including npm's launch banner, stays in the file for searching. Ctrl+C stops a quiet check, names the signal on the failure line, keeps a partial log, and exits 130. A check whose log cannot be opened reports the problem without starting the underlying command. The full commands used by people and CI are unchanged.

### Quiet lint wrapper

`lint-files --quiet` gives a caller captured lint output. ESLint's stdout and stderr reach the caller unchanged, and the wrapper adds no `lint-files: linting N file(s)` line, no status line, and no log path. The command that owns capture prints the only status line and, on failure, the path to the retained log. Lint errors still exit nonzero, and a clean run reports no log path. Baseline entries left over after a fix make ESLint, and so `lint` and `lint-files`, exit 2 with "There are suppressions left that do not occur anymore". When ESLint is present but cannot be started, the quiet wrapper exits 1 with no wrapper-added output, so a startup failure is distinguishable from the lint failure's own nonzero status.

`--eslint-quiet` is the spelling for ESLint's own warning suppression and reaches ESLint as `--quiet`. A bare `--quiet` belongs to the wrapper and never reaches ESLint; the two flags can be used together. Explicit paths, `--fix`, base-ref handling, and the `--cache --concurrency=auto` arguments behave exactly as they do in a detailed run.

`npm --silent run lint:quiet -- <path>` and `npm --silent run lint:diff:quiet -- --base <ref>` wrap the two detailed lint commands in that captured mode. The full `lint`, `lint:files`, and `lint:diff` commands stay detailed for people and CI: a successful detailed call still prints `lint-files: linting N file(s)` and ESLint's warning details. With no lintable files, lint prints `lint-files: no lintable files to check.` and exits 0 without starting ESLint; the wrapper allocates no log.

### Quiet diff-scoped checks

`check:diff --quiet` keeps the same check selection, base-ref scope, parallel default and `--seq` fail-fast policy, but replaces the detailed report with one status line per check. The start line and `total: Nms` ending stay unchanged, with a blank line before the summary. A passing line reads `lint ✓ (812ms)` and carries no log path. A failing line reads `tsc ✗ (4210ms) exit 2 · log: /path/to/log`, naming the cause returned by the check and its retained log instead of pasting any tool output. A check skipped by `--seq` reads `test:web - skipped` with no timing and no log. All status lines go to stdout, and no child output appears there.

Quiet server and web tests add Vitest's minimal reporter after their existing selection or base-ref arguments, and the lint check uses the wrapper's captured mode. The displayed rerun commands remain the detailed ones. The standalone `:quiet` aliases are not used here. A quiet run exits 1 when any selected check fails, and 130 when the runner itself is interrupted before it finishes, even when the interrupted check passes.

The clean-tree, no-applicable-check and bad-base lines are unchanged and reserve no log. A check whose log cannot be opened reports `could not open log (<reason>)` without a path and starts no child. A write failure reports `could not write log (<reason>) · log: <path>` when a partial log exists. An interrupted check keeps its partial log and shows the signal, such as `exit SIGINT`; Ctrl+C exits 130, while checks that never started print as skipped. Runner cancellation takes precedence over an all-pass result, so an interrupted check that still succeeds does not turn the run green. With `--seq`, the runner stops scheduling further checks as soon as one is cancelled and reports the ones that never started as skipped. An ordinary failure without runner cancellation still exits 1 with the same fail-fast skip lines.

### Quiet PR gate

`pr-check-gate.sh --quiet` runs typecheck, lint and test in that order through the same retained-log runner as the other quiet checks. It opens with `pr-check-gate: running typecheck, lint, test`, prints one status line per check, and ends with `total: Nms`. A passing line reads `typecheck:quiet ✓ (812ms)` with no log path. A failing line reads `lint:quiet ✗ (910ms) exit 1 · log: /path/to/log`, naming the cause and the retained log instead of pasting the check's output. Every check is attempted even after an ordinary failure, so a red first check still shows results for the other two. The gate exits 1 when any check fails. Without `--quiet`, the detailed `==> npm run <step>` lines, failure lines and `Check gate: passed` or `Check gate: FAILED (hard errors above)` summary are unchanged.

### Quiet checks in agent playbooks

Routine pass/fail checks in agent guidance use the quiet commands, named explicitly at each check so an agent never falls back to the detailed runner, build, or gate. The aliases are `lint:diff:quiet`, `typecheck:diff:quiet`, `test:diff:server:quiet`, `test:diff:web:quiet`, `test:diff:quiet`, `build:quiet`, `typecheck:quiet`, `test:quiet` and `lint:quiet`. Playbooks call each one as `npm --silent run <script>:quiet`, so npm's launch banner never reaches the response. They run the same checks as their detailed counterparts, and a quiet test adds Vitest's minimal reporter on top of its existing selection or base-ref arguments.

A passing quiet check prints one status line and no log path. A failing one prints that same line with the cause and the path of the retained log, keeps the check's failure status, and leaves the full output in the log. `--quiet` reaches `lint-files` as captured output, `check:diff` through `npm --silent run check:diff -- --quiet` as the quiet diff report, and `pr-check-gate` through `$janissary/scripts/run.mjs pr-check-gate --quiet` as one status line per check. `pr-rebase --quiet` forwards the flag to whichever gate the rebase selects, whether the quiet diff report or the quiet hard gate.

When a check fails, the playbook searches the reported log path with `rg -n` or reads the original log instead of quoting a tool excerpt. A red gate or a failed build still stops the workflow. The detailed commands used by people and CI keep their full output.

A playbook that consumes warning counts keeps a detailed lint at its verification step: both hygiene playbooks run `npm run lint:diff` in Step 6, while their typecheck and test gates stay quiet. A passing quiet check gives the caller no log path and no child output, so it cannot supply the `✖ … problems (… errors, … warnings)` totals those tasks compare against their baseline and report. The routine pass/fail checks elsewhere stay quiet.

### Diff-scoped checks against a base ref

`--base <ref>` (or `--base=<ref>`) adds the files the branch committed since that ref to the uncommitted and untracked ones, leaving out files the branch deleted. The lint check then lints that same set and shows as `$janissary/scripts/run.mjs lint-files --base <ref>`. The server and web tests run the tests related to it, shown as `npm run test:server -- --changed <ref>` and `npm run test:client -- --changed <ref>`. With nothing changed against the ref it prints `check:diff: no changes against <ref>` and exits 0. A ref git cannot resolve prints `check:diff: cannot diff against <ref>` with git's message and exits 1, so a bad base never passes as unchanged. `--base` without a ref prints `check:diff: --base needs a git ref` and exits 1. Without `--base`, committed branch changes are never checked.

`lint-files --base <ref>` lints the same set when no paths are named, and never passes `--base` on to ESLint.

### Merge rebase checks

When the merge workflow rebases a conflicting pull request onto `master`, it re-verifies the result with the diff-scoped checks against the freshly fetched `master` rather than the full typecheck, lint, and test gate. A pull request that changes no lintable file, project source, or test passes that step in seconds. The rebase step keeps running the full gate for every other workflow that uses it unless they ask for the scoped checks. A red result stops the rebase step before it pushes.

`pr-rebase --quiet` forwards quiet mode to whichever gate the rebase selects. With `--check-diff` it gets the quiet diff report; otherwise it gets the quiet gate's one status line per check. The flag is never read as the remote or branch, and the branch choice, fetch and rebase work, conflict handling, and stop-before-push behavior are the same as without it.

### Diff-scoped help tests

When a Markdown file under `help/` changes, the diff-scoped check runs `src/commands.test.ts` in the server project. That test reads the command table and help pages directly, so it covers help changes that Vitest's changed-source dependency detection cannot associate with a test file.

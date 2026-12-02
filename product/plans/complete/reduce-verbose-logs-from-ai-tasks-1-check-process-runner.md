# Extract a shared child-process runner for quiet checks

**Complexity: 5/10** — ~105 added production lines in one new runner module, 1 existing file edited, 11 requirements, 9 test scenarios (p=5.50)

## Goal

Agent tasks should get concise results from routine checks instead of a full lint, typecheck, test, or build dump on every run. This is one of six subplans decomposed from `./product/plans/complete/reduce-verbose-logs-from-ai-tasks.md`. This subplan lays the foundation: one reusable child-process runner in `scripts/` that keeps today's detailed behavior and adds a quiet mode which captures a command's complete output to a retained log and hands back a short result. Capture, failure status, and interruption all live in that one module, so every command that adopts it behaves the same way. This subplan depends on no earlier subplan and lands first; the quiet npm aliases, lint wrapper, `check-diff --quiet`, and gate and rebase subplans consume the runner.

## Requirements

1. "Log full output to file." Capture all stdout and stderr the selected command emits, including the final chunks that arrive just before the child closes.
2. "Write each run to a unique file under temp/quiet-checks/." Every invocation gets its own log path; two concurrent invocations never share a file.
3. "Keep every run's log after it exits." A completed, failed, or interrupted run leaves its log on disk for a later search.
4. "Print a path only when the check fails." A passing run exposes no log path to its caller and emits no child output there.
5. "On an error, allow agents to grep the output." The retained file is plain text a caller can search with `rg -n`.
6. "Keep the check's failure status." Preserve a child's nonzero exit as failure, report a signal as `exit <signal>`, and keep a failure caused by a write error nonzero.
7. "If the log cannot open, the check stays unrun." An open failure spawns no child.
8. "If a write fails mid-run, report the capture error and fail the quiet command." Release the failed writer, drain the remaining child output, and report the failure after the child closes.
9. At Ctrl+C, stop scheduling pending work and wait for interrupted checks to flush partial logs, and keep tools in the foreground process group so terminal interruption reaches them.
10. Format a log-open failure as `<check> ✗ (<milliseconds>ms) could not open log (<reason>)` and a mid-run write failure as `<check> ✗ (<milliseconds>ms) could not write log (<reason>) · log: <path>` when a partial log exists.
11. "Keep detailed reporting in the original caller." A detailed run still prints the `check:diff: running ...` start line, each failing check's `--- <name> ✗ <cause>: <display> ---` block with its captured output, the `total: Nms` summary, and exits 1 when a check fails; it must not print a retained log path or switch to the quiet status-line form. No existing test pins this, so `scripts/check-diff.test.mjs` gains a case that drives a failing check through `check-diff` in detailed mode and asserts the block, the summary, and the nonzero exit.

## Design decisions

- Extract `runCheck` from `scripts/check-diff.mjs` into `scripts/check-process.mjs` and rewire the caller in the same change. There is no intermediate state with two copies, because a consumer left pointing at the old home would break the tree.
- In quiet mode the runner owns the log file. Create `temp/quiet-checks/` under the working checkout with a recursive directory create, then reserve one unique subdirectory per invocation with `mkdtemp` from `node:fs/promises`, following the `mkdtempSync` pattern at `scripts/docs-screenshots/scratch.mjs:20` but inside the checkout rather than `os.tmpdir()`. Open one file in that subdirectory, stream both child outputs into it, and wait for child close and stream completion before resolving. Leave every log on disk; nothing deletes it after the run. (Assumption 1)
- Quiet mode returns a result carrying the check's name and display, status, cause, timing, and log path, with no captured output for the caller to print. A failure points at the saved file rather than embedding an excerpt, so the agent can search the log. Detailed mode returns the same result with the captured `output` text, which the unchanged `printFailure` in `scripts/check-diff.mjs` prints on failure.
- Open errors, write errors, and signal interruption are handled inside the runner so every consumer gets the same behavior. The runner emits no status line of its own. It returns the filesystem reason as the cause and the partial log path on a write failure, and the quiet callers in later subplans wrap those pieces into the two strings in requirement 10. No caller in this subplan prints them.
- Cancellation is a quiet-mode behavior. Keep the current spawn options at `scripts/check-diff.mjs:62` (`stdio: ['ignore', 'pipe', 'pipe']`, no `detached`), so tools stay in the foreground process group and a terminal Ctrl+C reaches them exactly as it does today. Detailed mode adds no signal handler, so its output, failure block, and exit status stay as they are. Quiet mode records SIGINT so callers can stop scheduling further checks, and waits for the interrupted child's partial log to flush before resolving with `exit SIGINT`.
- This subplan lands first and depends on none. The modules and flags added by the later quiet subplans are consumers, so none of them needs to land for this one's commit to be green.
- The server Vitest project runs `scripts/**/*.test.mjs`, so the new tests sit beside the new module. (Assumption 2)

## Preserved behavior

1. "The default diff scope uses uncommitted changes. It excludes committed-only changes. Keep `scripts/check-diff.test.mjs`'s 'prints no changes on a clean tree without a base, even with committed branch changes' passing." Negative assertion: committed-only branch changes must not appear in the diff when no base was given. This entry and its pinning test are explicitly shared with `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md`, which edits `check-diff.mjs` again.
2. "An explicit base includes committed branch changes. Dropping those changes is a regression. Keep `scripts/check-diff.test.mjs`'s 'finds the branch's committed changes against the base' passing." Negative assertion: the base-scoped set must not drop committed branch changes. This entry is explicitly shared with `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md`.
3. "An unresolved base ref fails diff verification. Treating an invalid ref as an empty diff is a regression. Keep `scripts/check-diff.test.mjs`'s 'fails on a base git cannot resolve' passing." Negative assertion: an unresolvable ref must not be treated as an empty diff. This entry is explicitly shared with `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md`.

## Assumptions

1. "The checkout ignores the log directory. See `.gitignore:3` (`temp/`)."
2. "The server Vitest project runs script tests. See `vitest.config.ts:14` (`scripts/**/*.test.mjs`)."

## Existing functionality

1. "`scripts/check-diff.mjs:60` (`runCheck`) captures child stdout and stderr and resolves the check's exit outcome."
2. "`scripts/docs-screenshots/scratch.mjs:20` (`mkdtempSync`) shows the existing pattern for reserving a unique scratch directory using Node's filesystem library."
3. "`scripts/diff-checks.mjs:13` (`makeCheck`) builds the `{ name, executable, args, display }` descriptors the runner accepts."
4. "`scripts/check-diff.mjs:62` (`spawn(check.executable, check.args, { stdio: ['ignore', 'pipe', 'pipe'] })`) shows the current foreground-process-group child spawn."

## Implementation steps

Create `scripts/check-process.mjs` with a single named export, `runCheck`. It accepts a check descriptor of the shape `makeCheck` builds at `scripts/diff-checks.mjs:13` (`name`, `executable`, `args`, `display`), a start time, and the mode. Detailed mode reproduces today's `runCheck` result contract exactly: it captures stdout and stderr into the returned `output`, keeps the once-only settlement that avoids a double report when a failed spawn also emits `close`, and prints nothing itself. Quiet mode creates `temp/quiet-checks/` under the checkout, reserves one `mkdtemp` directory for the invocation, opens one file in it, attaches stdout and stderr writable streams to it, and resolves only after both the child `close` event and the writable streams finish. On an open error it resolves without spawning, with a cause of `could not open log (<reason>)`. On a write error it releases the writer, keeps draining the child, and resolves with a cause of `could not write log (<reason>)` and the partial log path after close. Keep the spawn options at `scripts/check-diff.mjs:62`, with no `detached`, so tools stay in the foreground process group. In quiet mode only, mark cancellation on SIGINT so callers stop scheduling further checks, and wait for the interrupted child's partial log to flush before resolving with `exit SIGINT`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Edit `scripts/check-diff.mjs` to import `runCheck` from `./check-process.mjs` and remove the local copy. Leave `outputLines`, `printFailure`, `summaryLine`, the start line, the summary, and the exit-code assignment untouched; in detailed mode keep calling `printFailure` on a failed result so the failure block is unchanged. Grep confirms no other file imports the old local function, so the rewire leaves no stale caller. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Add `scripts/check-process.test.mjs`. Use controlled children that write several chunks to stdout and stderr before exiting 0 or nonzero, two checks started together, a child that exits by signal, a log-open failure, and a mid-run write failure. Assert each retained log is unique and holds every chunk including the last, concurrent results stay distinct, the invoker's own output contains none of the child chunks, an open error spawns no child, a write error yields a nonzero failure, and a signal interruption keeps the partial output. Build and verify with `$janissary/scripts/run.mjs check-diff`.

No migration is deferred: the import rewire and the new tests land in this subplan, so the module is complete and covered at its own commit. This subplan depends on no earlier subplan and lands before every quiet caller, so nothing here waits on later work to compile or run. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The surface is terminal command output. In detailed mode nothing changes: `check-diff` keeps its start line, failure blocks, and summary.
2. In quiet mode the runner writes nothing to the caller's terminal. It returns the pieces a status line needs: name, display, status, cause, timing, and log path on failure.
3. Quiet checks interrupted by SIGINT end with `exit SIGINT` and keep their partial log; a caller marks checks that never started as skipped. Detailed mode adds no signal handler and keeps today's terminal interruption behavior.
4. Log-open and mid-run write failures use the exact formats in requirement 10, with the cause copied from the filesystem error. The runner returns those pieces; a quiet caller in a later subplan prints the line.

## Tests

1. `scripts/check-process.test.mjs`: success and failure each retain a unique log containing stdout and stderr, including final chunks, with no child output reaching the caller; run two checks at once and confirm distinct files and results. Ties to requirements 1–5.
2. `scripts/check-process.test.mjs`: controlled children verify an open error starts no child, a write error fails the invocation, and a child interrupted by a signal flushes partial output with the expected status. Ties to requirements 6–9 and UI design item 3. The real terminal-interruption check is in Verification.
3. `scripts/check-diff.test.mjs` keeps the three preserved-behavior cases passing; they pin preserved behavior 1–3.
4. `scripts/check-process.test.mjs`: an open error and a write error each return a cause carrying the filesystem reason in the `could not open log` / `could not write log` wording, and a write error also returns the partial log path; the open error starts no child. Ties to requirements 7–8 and 10.
5. `scripts/check-diff.test.mjs`: a failing check in detailed mode still prints the `--- lint ✗ ... ---` block with the original diagnostic and the `total: Nms` summary and exits 1. Ties to requirement 11.

## Out of scope

- No change to full human or CI commands, and no change to `check-diff`'s visible output or exit status.
- No warning summaries on successful lint runs, no quiet coverage or quality commands, and no quiet web-only builds in screenshot tasks.
- The lint wrapper's ESLint warning-suppression spelling change is not part of this subplan.
- No `:quiet` npm aliases, no `check-diff --quiet` flag, and no gate or rebase changes; those land in later subplans.

## Verification

`$janissary/scripts/run.mjs check-diff`

In a disposable checkout with dependencies installed, import `runCheck` from `scripts/check-process.mjs` in a one-off `node` command and call it in quiet mode against a short-lived child that writes to both stdout and stderr and then exits nonzero; the new test file shows how to construct such a child. Confirm the returned result names a retained file under `temp/quiet-checks/`, that the file holds both streams' final chunks, and that none of those chunks appeared on the invoker's own output. Confirm the file is still on disk after the child closes. Then add an untracked `scripts/quiet-check-probe.mjs` containing `const =`, run `$janissary/scripts/run.mjs check-diff`, and confirm a `--- lint ✗ ... ---` failure block with the original ESLint diagnostic, the `total: Nms` summary, a nonzero exit, and no retained log path anywhere in the output; remove the probe afterwards. This proves the extraction left detailed mode intact.

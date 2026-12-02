# Give lint-files a quiet mode and an explicit ESLint suppression flag

**Complexity: 5/10** — ~45 added production lines, 2 existing files, 9 requirements (p=5.31)

## Goal

A routine lint call should give an agent one short result and a log path when it fails, while a task that inspects warnings still gets the full diagnostic text. This is one of six subplans decomposed from `./product/plans/complete/reduce-verbose-logs-from-ai-tasks.md`. This subplan changes the `lint-files` wrapper so `--quiet` means captured output and `--eslint-quiet` means ESLint's existing warning suppression, adds the two lint `:quiet` aliases, and pins the paths, `--fix`, base handling, and detailed output with tests.

## Requirements

1. "Use `lint-files --quiet` for captured output and `lint-files --eslint-quiet` for ESLint's existing warning-suppression behavior." In quiet mode the wrapper pipes ESLint's stdout and stderr and forwards them unchanged to its own stdout and stderr, so the enclosing runner writes them to the retained log. The wrapper prints no status line, no log path, and no ESLint detail of its own; the quiet command's status line comes from the enclosing runner.
2. "`--eslint-quiet` reaches ESLint as `--quiet`." The old warning-suppression behavior stays available under the new spelling.
3. "Use `--quiet` on lint-files." The spelling belongs to the wrapper, not to ESLint.
4. "Cover the selected safeguard to preserve explicit paths, fixes, and base-ref handling by adding a test for forwarding `--fix` to the workspace ESLint."
5. "Cover 'keep existing commands, reporting, and diagnostic consumers available' with a test that a direct detailed lint call still prints captured warning details on a successful exit."
6. "Cover the existing `lint-files: no lintable files to check.` result with a regression test that quiet mode exits successfully before allocating a log or spawning ESLint." The wrapper never allocates a log, because the enclosing runner owns it; the early exit at `scripts/lint-files.mjs:46` (`targets.length === 0`) returns before spawning ESLint and emits no diagnostic, so the successful exit stays cheap.
7. "Keep the check's failure status." A quiet lint run that finds lint errors exits nonzero.
8. "Print a path only when the check fails." A clean quiet lint run prints no log path.
9. "Provide a :quiet version of each npm entry used for the in-scope standalone checks and build." This subplan adds `lint:quiet` and `lint:diff:quiet` to the aliases delivered in `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`. `lint:quiet` wraps `lint:files` at `package.json:29` and `lint:diff:quiet` wraps `lint:diff` at `package.json:49`; both resolve to `node scripts/lint-files.mjs` and pass `--quiet` as a selection argument.

## Design decisions

- The wrapper owns the flag spelling today's `--quiet` had. `--quiet` selects captured output; `--eslint-quiet` translates to ESLint's native option. This is the one deliberate compatibility change in the feature.
- The enclosing command owns capture through the shared child-process runner from `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md`. The two consumers are the `lint:quiet` and `lint:diff:quiet` aliases routed through `scripts/quiet-npm.mjs` from `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`, and the lint check that `check-diff --quiet` selects from `scripts/diff-checks.mjs:17` (`lintCheck`) in `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md`. In quiet mode the wrapper pipes ESLint's stdout and stderr instead of inheriting them, and forwards both streams unchanged to its own stdout and stderr; the enclosing runner writes them to exactly one retained log and prints the only status line. The wrapper prints no log path and no diagnostic of its own, so the text is not duplicated.
- Explicit paths, `--fix`, and other ESLint options keep their current forwarding to the working project's ESLint, resolved from the working directory rather than from beside the script.
- The two flags compose. With both `--quiet` and `--eslint-quiet` present, `--quiet` still selects captured output and `--eslint-quiet` still becomes ESLint's `--quiet`; neither flag consumes the other.
- `parseBaseRef` still consumes `--base` itself, and the base ref is never forwarded to ESLint. (Assumption 2)
- The empty-target early exit at `scripts/lint-files.mjs:46` (`targets.length === 0`) remains before any child spawn. The wrapper allocates no log at all, so a quiet run with no lintable files is cheap and successful; a retained log exists only if an enclosing runner reserved one.
- This subplan depends on `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md` for the runner and on `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md` for `scripts/quiet-npm.mjs`; both must land first. `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md` consumes `lint-files --quiet` later and does not gate this checkpoint.

## Preserved behavior

1. "An explicit lint path reaches the ESLint executable from the working project. Selecting the installation's executable is a regression. Keep `scripts/lint-files.test.mjs`'s 'lints with the working directory's own ESLint, not the one beside the script' passing." Negative assertion: the ESLint binary beside the script must never be chosen.
2. "Base-scoped lint selects committed files and consumes the base option itself. Forwarding the ref or its flag to ESLint is a regression. Keep `scripts/lint-files.test.mjs`'s 'lints the branch's committed files with --base and never forwards it to ESLint' passing." Negative assertion: neither `master` nor `--base` may reach the ESLint arguments.

## Assumptions

1. "The checkout ignores the log directory. See `.gitignore:3` (`temp/`)."
2. "lint-files currently forwards any dash flag, including `--quiet`, straight to ESLint. See `scripts/lint-files.mjs:27` (`flags = arguments_.filter((a) => a.startsWith('-'))`) and `scripts/lint-files.mjs:63` (`execFileSync(eslintBin, [...flags, ...])`)."

## Existing functionality

1. "`scripts/lint-files.mjs:57` (`eslintBin`) resolves the working project's ESLint."
2. "`scripts/base-ref.mjs:4` (`parseBaseRef`) consumes an optional Git base without forwarding it to the lint tool."
3. "`package.json:49` (`lint:diff`) defines the diff-scoped lint command that the new lint aliases wrap."
4. "`scripts/lint-files.mjs:46` (`targets.length === 0`) is the existing empty-target early exit that quiet mode keeps ahead of the ESLint spawn."
5. "`scripts/lint-files.test.mjs:13` (`function run(cwd)`) plants a project ESLint in a scratch directory; the new cases reuse that stub instead of inventing a second fixture."
6. "`scripts/diff-checks.mjs:17` (`lintCheck`) builds the direct `lint-files` check descriptor; its verbose arguments stay as they are until `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md` adds `--quiet`."

## Implementation steps

Edit `scripts/lint-files.mjs` so `--quiet` is consumed by the wrapper and selects captured output, while `--eslint-quiet` is translated to ESLint's native `--quiet` flag. Keep the existing separation of flags from paths, the working-project `eslintBin` resolution, `parseBaseRef` handling, the `--cache --concurrency=auto` arguments, and the empty-target early exit. In quiet mode use piped stdio for ESLint and forward both streams unchanged to the wrapper's own stdout and stderr, so the enclosing runner's single retained log holds the original ESLint text; print no status line, no log path, and no `linting N file(s)` line in that mode. In detailed mode leave the current console behavior, including the `linting N file(s)` line, unchanged. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Add `lint:quiet` and `lint:diff:quiet` to `package.json`, each routed through `scripts/quiet-npm.mjs` with the original lint script and the `--quiet` flag: `lint:quiet` wraps `lint:files` at `package.json:29` and `lint:diff:quiet` wraps `lint:diff` at `package.json:49`. Both aliases rely on the quiet-npm entry from `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`. Leave `lint`, `lint:files`, and `lint:diff` unchanged so users and CI keep the detailed commands. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Extend `scripts/lint-files.test.mjs` with the planted-ESLint stub pattern at `scripts/lint-files.test.mjs:13` (`function run(cwd)`). Cover forwarding of explicit paths and `--fix` to that stub, the wrapper meaning of `--quiet` (no wrapper-authored status line, log path, or `linting N file(s)` line; the stub's text reaches the wrapper's streams for the enclosing runner to retain), `--eslint-quiet` arriving at ESLint as `--quiet`, a direct detailed call still printing warning details on a successful exit, and a quiet run with no lintable files exiting 0 on the exact `lint-files: no lintable files to check.` message with no ESLint child spawned. For the failure case, have the stub exit nonzero: the wrapper exits nonzero, and the alias enclosing it through `scripts/quiet-npm.mjs` reports the retained log holding the stub's output. Keep the two preserved-behavior cases in this same file. Build and verify with `$janissary/scripts/run.mjs check-diff`.

The wrapper, its aliases, and their tests all land in one checkpoint; the runner from `reduce-verbose-logs-from-ai-tasks-1-check-process-runner.md` and `scripts/quiet-npm.mjs` from `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md` must already be present for the aliases to run, and nothing here waits on a later subplan to compile or run. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A quiet lint run, driven through the `lint:quiet` alias or `check-diff --quiet`, prints one status line and, on failure, ` · log: <path>` pointing at the retained file. The enclosing runner prints that line; the wrapper prints none. No warning details appear in the response.
2. A detailed lint run keeps today's console output, including the `lint-files: linting N file(s)` line and ESLint's own diagnostics.
3. The empty-target case keeps the exact `lint-files: no lintable files to check.` message and exits 0 before spawning ESLint. The wrapper allocates no log; when `check-diff --quiet` sees no lintable path it selects no lint check, so no per-check log is reserved.
4. A check that cannot start or exits by a signal uses the cause wording from the shared runner, so the quiet line stays consistent with other quiet commands.

## Tests

1. `scripts/lint-files.test.mjs`: cover `--fix`, the wrapper meaning of `--quiet` (no wrapper-authored status line, path, or diagnostic; the stub's text reaches the wrapper's streams), `--eslint-quiet` reaching ESLint as `--quiet`, detailed direct lint output, and a quiet run with no lintable files exiting 0 on the exact message with no ESLint child spawned. Ties to requirements 1–6 and 8–9.
2. `scripts/lint-files.test.mjs`: a planted ESLint stub that exits nonzero makes the quiet wrapper exit nonzero; through the `lint:quiet` alias the same failure reports a retained log holding the stub's output. The path comes from the enclosing runner, not the wrapper. Ties to requirement 7.
3. The two preserved-behavior cases in `scripts/lint-files.test.mjs` keep passing and pin preserved behavior 1–2.

## Out of scope

- No warning summaries on successful lint runs, no quiet coverage or quality commands, and no quiet web-only builds in screenshot tasks.
- No change to full human or CI lint commands; the ESLint warning-suppression spelling is the single compatibility change.
- No change to how `--base` scopes the lintable file set.

## Verification

`$janissary/scripts/run.mjs check-diff`

In a disposable checkout with dependencies installed, create an untracked `scripts/quiet-check-probe.mjs` containing the invalid source `const =`. Run `npm --silent run lint:quiet -- scripts/quiet-check-probe.mjs`. Expect one status line, a nonzero exit, and a ` · log: <path>` suffix. A bare `./scripts/run.mjs lint-files --quiet ...` cannot show this: `scripts/run.mjs:35` (`stdio: 'inherit'`) owns no capture, and the wrapper prints no path of its own. Run `rg -n 'quiet-check-probe|Parsing error' <path>` against the reported file and expect the file name and the original ESLint diagnostic. Run `./scripts/run.mjs lint-files scripts/quiet-check-probe.mjs` and confirm the detailed diagnostic appears directly. An absent failure log, a diagnostic pasted into the quiet response, or a successful lint exit for the bad input fails the check. Remove the probe. This is the lint half of the source plan's manual verification; the build half is in `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`.

# Checking your changes

Run the check scripts that ship with Janissary to lint, typecheck, and test only what your changes touch. They work from any tab and act on the project that tab has open.

<img class="agent-float" src="/agents/aslan-south.png" alt="" />

The runner passes everything after the script name through unchanged, so flags such as `--seq`, `--base`, and `--quiet` behave the same through `$janissary/scripts/run.mjs` as they do through a project's own npm scripts. The scripts ship with the installation, so `$janissary` points at them whether the tab runs locally, inside a sandboxed workspace, or on a remote machine. This page covers the diff-scoped check, its quiet mode, the `:quiet` npm aliases, and the lint, gate, and rebase scripts built on the same runner.

## Check only your changes

```bash
$janissary/scripts/run.mjs check-diff
```

`check-diff` picks its checks from your changed files: staged, unstaged, and untracked ones, with deleted files left out.

| A change to | Runs |
|---|---|
| A lintable file (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, or a path with no extension) | `lint` |
| A file covered by the project's `agent-lint.config.json` | `agent-lint` |
| Anything under `src/` or `web/` | `tsc` |
| Anything under `src/` or `scripts/` | `test:server` |
| Anything under `web/` | `test:web` |
| A Markdown file under `help/` | `test:help` |

In a Janissary checkout, `agent-lint` checks changes to `AGENTS.md` and Markdown under `ai/` except `ai/AGENTS_TEMPLATE.md`. Install the linter's dependencies once with `npm ci --prefix agent-lint`. The diff check passes only the changed files to `npm run lint:agents`, including matches added by `--base`.

On a clean tree the script prints `check:diff: no changes` and exits 0. When files changed but no check applies it prints `check:diff: no checks apply to the changed files` and exits 0 too. Otherwise it prints a start line naming the checks in run order:

```
check:diff: running lint, tsc, test:server
```

## Read the output

Every selected check starts at once. A passing check stays silent. A failing check prints one block when it finishes, under a header like this:

```
--- tsc ✗ exit 2: npm run typecheck:diff ---
```

The block below that header combines the check's stdout and stderr in the order they arrived. It keeps at most the last 200 lines and marks what it dropped as `(… N earlier lines omitted)`. A check that produced no output shows `(no output)` under its header.

When every check has finished, a blank line is followed by one summary line per check in run order, ending with the total time:

```
lint ✓ (812ms)
tsc ✗ (4210ms) exit 2: npm run typecheck:diff
test:server ✓ (1204ms)
total: 4215ms
```

A failing line names the cause and the command to rerun. A check stopped by a signal reports the signal, such as `exit SIGKILL`. A check that could not start reports the startup error, such as `could not start (spawn npm ENOENT)`. The rerun command is the npm invocation you would type, such as `npm run typecheck:diff` or `npm run test:server -- src/commands.test.ts`, except the lint check, shown as `$janissary/scripts/run.mjs lint-files`.

The start line, failure blocks, and summary go to stdout. The run exits 0 when every check passes and 1 when any check fails.

## Run one check at a time

By default every selected check runs at once. Add `--seq` to run them one at a time:

```bash
$janissary/scripts/run.mjs check-diff --seq
```

The run stops at the first failure. That failure's block prints before the summary, and each check after it is reported as `<name> - skipped` with no timing. It is useful when you want to debug one failure without the noise of the others.

## Include committed changes

`--base <ref>` (or `--base=<ref>`) adds the files your branch committed since that ref to the uncommitted and untracked ones. Use either spelling with the same ref:

```bash
$janissary/scripts/run.mjs check-diff --base origin/master
$janissary/scripts/run.mjs check-diff --base=origin/master
```

Files the branch deleted are left out. The lint check then shows as `$janissary/scripts/run.mjs lint-files --base <ref>`, and the test checks run the tests related to the whole set, shown as `npm run test:server -- --changed <ref>` and `npm run test:client -- --changed <ref>`.

With nothing changed against the ref it prints `check:diff: no changes against <ref>` and exits 0. A ref git cannot resolve prints `check:diff: cannot diff against <ref>` with git's message and exits 1, so a bad base never passes as unchanged. `--base` with no ref prints `check:diff: --base needs a git ref` and exits 1. Without `--base`, changes already committed on the branch are not checked.

## Keep the output short

`--quiet` keeps each check's full output in a retained log and gives you one status line per check:

```bash
$janissary/scripts/run.mjs check-diff --quiet
```

It keeps the same check selection, base-ref scope, parallel default, and `--seq` fail-fast policy. The start line and the `total: Nms` ending stay, with a blank line before the summary.

```
lint ✓ (812ms)
tsc ✗ (4210ms) exit 2 · log: /path/to/log
test:web - skipped
total: 4215ms
```

A passing line carries no log path. A failing line names the cause and, when the check kept one, the path of its retained log instead of pasting tool output. Search that retained log path with `rg -n`, or read the original log, instead of quoting a tool excerpt. A skipped check has no timing and no log. All status lines go to stdout, and no child output appears there.

<img class="agent-float left" src="/agents/dogan-south-east.png" alt="" />

Quiet server and web tests add Vitest's minimal reporter after their selection arguments, and the lint check runs in the wrapper's captured mode. The rerun commands in the lines are still the detailed ones. A quiet run exits 1 when any check fails, and 130 when the runner itself is interrupted before it finishes, even when the interrupted check passed.

The clean-tree, no-applicable-check, and bad-base lines are the same in quiet mode and reserve no log. A check whose log cannot be opened reports `could not open log (<reason>)` without a path and starts no child. A failure while writing the log reports `could not write log (<reason>) · log: <path>` when a partial log exists. An interrupted check keeps its partial log and shows the signal, such as `exit SIGINT`. `Ctrl+C` exits 130, and checks that never started print as skipped. An interruption outranks an all-pass result, so an interrupted check that still succeeds does not turn the run green. With `--seq`, the runner stops scheduling once a check is cancelled and reports the rest as skipped, while an ordinary failure without an interruption still exits 1 with the same skip lines.

## The `:quiet` npm aliases

In a Janissary checkout, the package defines `:quiet` aliases for routine runs: `build:quiet`, `typecheck:quiet`, `typecheck:diff:quiet`, `test:quiet`, `test:diff:quiet`, `test:diff:server:quiet`, `test:diff:web:quiet`, `lint:quiet`, and `lint:diff:quiet`. Call one with `npm --silent run <script>:quiet` so npm's launch banner stays out of the output.

Each alias runs the same command as its full counterpart. Selection arguments after the alias reach the underlying command unchanged. Quiet test aliases add Vitest's minimal reporter, and a reporter you pass yourself wins over it. A quiet build still compiles the server before the web app.

A successful quiet check prints one status line and nothing else, with no log path. A failed one prints the same line with the cause and a path to the retained log, where the full output, including npm's launch banner, stays for searching. `Ctrl+C` stops a quiet check, names the signal on its line, keeps a partial log, and exits 130. A check whose log cannot be opened reports the problem without starting its command. Calling an alias with no underlying script name prints `usage: npm --silent run <script>:quiet [args...]` and exits 1.

## Lint only what you changed

`lint-files` lints the files you name, or every uncommitted file when you name none:

```bash
$janissary/scripts/run.mjs lint-files
$janissary/scripts/run.mjs lint-files src/foo.ts web/src/App.tsx
```

Pass `--base <ref>` with no paths to lint the same set `check-diff` would: the branch's committed changes since the ref plus your uncommitted work. The ref is never passed on to ESLint.

`--quiet` gives an enclosing runner captured output. ESLint's stdout and stderr reach you unchanged, but the wrapper adds no `lint-files: linting N file(s)` line, no status line, and no log path. The command that owns the capture prints the only status line and, on failure, the path to the retained log. Lint errors still exit nonzero, and a clean run reports no log path. If ESLint exists but cannot start, the quiet wrapper exits 1 with no wrapper-added output, so a startup failure stays distinguishable from lint errors.

`--eslint-quiet` is a different flag: it suppresses ESLint's warnings and reaches ESLint as its own `--quiet`. A bare `--quiet` belongs to the wrapper and never reaches ESLint. Use both when you want both:

```bash
$janissary/scripts/run.mjs lint-files --quiet --eslint-quiet src/foo.ts
```

Explicit paths, `--fix`, base-ref handling, and the `--cache --concurrency=auto` arguments ESLint receives behave the same in both modes. `npm --silent run lint:quiet -- <path>` and `npm --silent run lint:diff:quiet -- --base <ref>` are the aliases for the two captured lint commands. The detailed `lint`, `lint:files`, and `lint:diff` commands keep their full output for people and CI, including `lint-files: linting N file(s)` and ESLint's warning details. With no lintable files, `lint-files` prints `lint-files: no lintable files to check.` and exits 0 without starting ESLint, and the quiet run gives you no log path.

## Quiet gate and rebase

`$janissary/scripts/run.mjs pr-check-gate --quiet` runs typecheck, lint, and test in that order through the same retained-log runner. It opens with `pr-check-gate: running typecheck, lint, test`, prints one status line per check, and ends with `total: Nms`.

```
typecheck:quiet ✓ (812ms)
lint:quiet ✗ (910ms) exit 1 · log: /path/to/log
test:quiet ✓ (4210ms)
total: 5932ms
```

A passing line carries no log path. A failing line names the cause and, when one was kept, the retained log. Every check is attempted even after an ordinary failure, so a red first check still shows results for the other two. The gate exits 1 when any check fails.

<img class="agent-float" src="/agents/yusuf-south-west.png" alt="" />

Without `--quiet`, the detailed `==> npm run <step>` lines, failure lines, and the `Check gate: passed` or `Check gate: FAILED (hard errors above)` summary are unchanged.

`$janissary/scripts/run.mjs pr-rebase origin <branch> --quiet --check-diff` forwards `--quiet` to whichever gate the rebase selects: with `--check-diff` the quiet diff report, otherwise the quiet gate's one status line per check. The flag is never read as the remote or branch name. The branch choice, fetch and rebase, conflict handling, and stop-before-push behavior are the same as without it.

## Type tests

A `*.test-d.ts` file is a type test. It lives beside the code it covers and pins a compile-time rule, such as a field that must stay readonly. `npm run typecheck` and the diff-scoped `npm run typecheck:diff` compile every type test, so an expected type error that stops occurring fails the typecheck. Vitest does not run type tests, coverage does not count them, and the production build does not emit them.

## Pull request CI

A pull request against `master` runs five CI jobs: `typescript`, `lint`, `tests`, `build`, and `agent-lint`. Each job installs dependencies first, then runs its command: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, or, for `agent-lint`, `npm run lint:agents` after installing with `npm ci --prefix agent-lint`. The `scripts/ci-workflow.test.mjs` test reads the workflow and fails if any of those jobs or their commands goes missing or out of order. It also keeps `agent-lint` out of the root `build`, `lint`, `test`, `check`, and `check:full` scripts.

The root lint skips the `agent-lint/` package, so `npm run lint` never lints it. The separate `agent-lint` job lints that package itself, and that lint ignores its generated `dist/` build output.

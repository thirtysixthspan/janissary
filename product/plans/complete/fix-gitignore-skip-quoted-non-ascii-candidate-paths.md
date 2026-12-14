# fix(agent-lint): match quoted non-ASCII paths in the git-ignore skip

**Complexity: 2/10** — ~3 added production lines, 1 file edited, 2 requirements, 5 scenarios (p=3.61)

## Goal

A referenced path that git ignores must not be reported as missing by `missing-task-reference`, because such a path names a gitignored scratch file. That suppression currently fails for a candidate whose name git C-style quotes on output, such as a non-ASCII or backslash name, so an ignored scratch file with such a name produces a false missing-reference error that no ignore rule can silence except renaming the file or the reference. This repair, from the recorded pull-request backlog entry "Handle a gitignored referenced path with a non-ASCII or backslash name, which the ignore skip currently reports as missing", makes the comparison exact for every candidate by using NUL-terminated `git check-ignore` input and output.

## Requirements

1. A would-be missing report whose candidate path git ignores is suppressed even when the candidate contains a non-ASCII segment or a backslash, so the name git prints without quoting is compared exactly against the candidate as written (recorded entry: "Handle a gitignored referenced path with a non-ASCII or backslash name, which the ignore skip currently reports as missing" and "git C-style quotes output paths containing non-ASCII or backslash characters, so an ignored candidate whose name needs quoting never matches the returned set").
2. The ignore probe keeps its existing posture and failure behaviour: a fixed argument list with no shell, candidates supplied on standard input only and never as command-line arguments, and unchanged exit-status handling, so a spawn error or a non-zero status still skips nothing and candidates outside a git worktree are still reported (recorded entry Proposal: "keep the fixed argument list, no shell, and candidates on stdin only, so the injection posture is unchanged and the exit-status handling stays as it is").

## Design decisions

- `gitIgnoredPaths` passes `-z` alongside `--stdin` to `git check-ignore`, joins the deduplicated candidates with NUL characters and a trailing NUL as its standard input instead of joining them with newlines, and splits standard output on NUL while filtering empty entries instead of splitting on newline, so paths that need quoting round-trip unquoted and a candidate containing a newline cannot split into false entries.
- No other part of the helper changes: it stays private in `agent-lint/src/rules/missing-task-reference/rule.ts` with the same name, parameters, and return type, the same working directory, encoding, deduplication, and exit-status handling, and candidates stay on standard input only.
- The regression case is pinned through the existing fixture tree rather than a new temporary repository: one appended fixture line names a missing file under the existing ignored fixture directory with a non-ASCII segment, and the new test expects no violation at that line.
- No spec edit is made in this repair: `product/specs/agent-lint.md` has no missing-task-reference section yet, and adding the finished rule's section is owned by the still-ready subplan 6 that documents the rule in the spec and README, so a partial git-ignore-only section here would pre-empt that plan; Step 5's spec check for this fix is therefore recorded as no spec change, with the reason named in the report.

## Preserved behavior

1. An absent gitignored path is not reported: `ignored/pr-body.md` under the fixture `.gitignore` produces no violation, and that suppression must never regress to a false missing report. Pinned by `agent-lint/src/rules/missing-task-reference/rule.test.ts:230` "does not report a gitignored absent path".
2. A hinted would-be report whose token case is gitignored is not reported: `scratch/pr-body.md` in its token case is ignored even though it case-mismatches the on-disk `Scratch/Pr-Body.md`, and suppressing hinted reports must never regress. Pinned by `agent-lint/src/rules/missing-task-reference/rule.test.ts:235` "does not report a hinted report whose token case is gitignored".
3. Missing paths around a gitignored path are still reported in text order, with only the ignored path between them suppressed. Pinned by `agent-lint/src/rules/missing-task-reference/rule.test.ts:240` "reports missing paths around a gitignored path in order".
4. A would-be ignored path outside a git worktree is still reported plainly, because when git cannot report it ignored nothing is skipped. Pinned by `agent-lint/src/rules/missing-task-reference/rule.test.ts:252` "reports a would-be ignored path outside a git worktree".

## Assumptions

1. `gitIgnoredPaths` currently compares raw candidates against newline-split `git check-ignore --stdin` output — `agent-lint/src/rules/missing-task-reference/rule.ts:83` "`function gitIgnoredPaths(configDir: string, candidates: string[]): Set<string>`", `:85` "`spawnSync('git', ['check-ignore', '--stdin']`", `:88` "`input: `${unique.join('\n')}\n``", and `:93` "`return new Set(result.stdout.split('\n').filter((candidate) => candidate.length > 0));`".
2. Git C-style quotes a non-ASCII ignored path on stdout in newline mode and prints it unquoted in `-z` mode — verified against the fixture worktree before planning: newline mode printed `"ignored/caf\303\251.md"` while `-z` mode printed `ignored/café.md` followed by a NUL, for the same ignored candidate.
3. The fixture ignore rules already cover the directory the new token names — `agent-lint/src/rules/missing-task-reference/fixtures/.gitignore:1` "`ignored/`".
4. A non-ASCII segment survives token extraction and candidate construction — `agent-lint/src/markdown/referenced-paths.ts:83` "`function tokenFromRun`" returns the run prefix through the first qualifying `.md` with no ASCII-only restriction on the token body, and `agent-lint/src/fs/resolve-path.ts:12` "`export function resolveDestination`" splits the destination on `/` and pushes each part unchanged.
5. The exit-status contract is status 0 when at least one candidate is ignored, status 1 when none is, and anything else or a spawn error means skip nothing — `agent-lint/src/rules/missing-task-reference/rule.ts:90` "`if (result.error || result.status !== 0)`" returns an empty set.

## Existing functionality

1. The private git-ignore helper and its once-per-file collection of would-be reports — `agent-lint/src/rules/missing-task-reference/rule.ts:83` "`function gitIgnoredPaths`" and `:160` "`const allCandidates = pending.flatMap((entry) => entry.candidates);`", reused unchanged except for the `-z` input and output framing.
2. The fixture-driven rule tests through `runCli`, with the fixture config linting `main.md` and `sub/page.md` — `agent-lint/src/rules/missing-task-reference/rule.test.ts:24` "`function runFixture(config = 'agent-lint.config.json')`" and `agent-lint/src/rules/missing-task-reference/fixtures/agent-lint.config.json:2` "`\"files\": [\"main.md\", \"sub/page.md\"]`", extended by appending one line to `main.md` so no existing line-pinned expectation shifts.
3. The agent-lint package's own verification scripts, which root `check-diff` does not cover because root ESLint ignores `agent-lint/` — `agent-lint/package.json:8` "`\"typecheck\": \"tsc --noEmit -p tsconfig.json\"`", `:9` "`\"test\": \"vitest run\"`", and `:10` "`\"lint\": \"eslint .\"`".

## Implementation steps

Install agent-lint's own dependencies first: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then run `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, so every step also runs the agent-lint scripts. Build for every step: `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. Reproduce first, in `agent-lint/src/rules/missing-task-reference/fixtures/main.md` append one line naming a missing file under the existing ignored fixture directory with a non-ASCII segment, and in `agent-lint/src/rules/missing-task-reference/rule.test.ts` add a test expecting no violation at that appended line. Run the agent-lint test for the rule file: the new test must fail with the false `Referenced file not found` report for that line, proving the quoted-output mismatch, before any production change. Build: `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint test`, with only the new test failing as the reproduction.
2. In `agent-lint/src/rules/missing-task-reference/rule.ts`, change only `gitIgnoredPaths`: pass `-z` alongside `--stdin`, join the deduplicated candidates with NUL and a trailing NUL as standard input, split standard output on NUL filtering empty entries, and keep the fixed argument list, no shell, standard-input-only candidates, and the existing exit-status handling. Build: `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green, with the new test now passing and the existing git-ignore tests passing untouched.

## UI design

1. **Command line.** The surface is unchanged: the same seven-field NDJSON lines in file order then text order, an `error` finding exiting 1, and no new flag, with one observable correction — a gitignored path whose name needs quoting produces no line at all instead of a false `Referenced file not found: <path>` line.

## Tests

Extend `agent-lint/src/rules/missing-task-reference/rule.test.ts` and its `fixtures/main.md`; every existing scenario there stays in force unchanged.

- Non-ASCII gitignored candidate: the appended `main.md` line naming `ignored/café.md`, absent on disk under the fixture `.gitignore`'s `ignored/`, produces no violation at its line (requirement 1). Before the fix this scenario fails, because newline-mode git output quotes the candidate and never matches it.
- Preserved git-ignore scenarios, already pinned and kept passing untouched: the absent ignored path at `main.md` line 25 (Preserved behavior 1), the token-case ignored path at line 26 (Preserved behavior 2), the missing paths around an ignored path at lines 27 to 29 (Preserved behavior 3), and the outside-worktree path reported plainly (Preserved behavior 4).

## Out of scope

- Documenting `missing-task-reference` in `product/specs/agent-lint.md` or `agent-lint/README.md`; the ready subplan 6 owns the finished rule's spec section and README entry, including its statement of the git-ignore skip.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`; user and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan.
- Reading `.gitignore` files directly, adding a git dependency or fallback for old git binaries without `-z`, changing candidate construction, case hints, or exit-status handling, and any other backlog entry on this pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Manual check: from `agent-lint/src/rules/missing-task-reference/fixtures/`, run the built CLI with `node ../../../../dist/cli.js --config agent-lint.config.json` after `npm --prefix agent-lint run build` and confirm no line is printed for the non-ASCII ignored token or the other ignored fixture tokens, while the neighbouring missing tokens are still reported; a printed `Referenced file not found` line for the non-ASCII token shows the fix is incomplete.

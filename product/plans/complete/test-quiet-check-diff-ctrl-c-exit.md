# Cover the quiet check runner's Ctrl+C exit code with a test

**Complexity: 2/10** — no production lines or files changed, 5 requirements and 5 test scenarios (p=3.50)

## Goal

The quiet diff-scoped runner promises that Ctrl+C exits 130, but the only existing signal test interrupts a grandchild check and asserts exit 1, so the promise has no coverage. Add a CLI-level test that interrupts the `check-diff` process itself while a quiet check is running and pins the exit code and the complete quiet report. The fix is a test; production code changes only if the test proves the promised behavior is not real.

## Requirements

1. "The new quiet exit-code branch in scripts/check-diff.mjs maps a cancelled check to exit 130." A quiet run whose own process receives SIGINT while a check is running exits 130.
2. "asserts that it exits 130 while still printing the start line, one status line per check, and the `total:` line." The interrupted run prints the start line, one status line per selected check, and the `total:` line.
3. "with any check that never started reported as skipped." Selected checks whose children never started print as `<name> - skipped` with no timing and no log path.
4. "Leave the existing child-interruption test in the same file untouched because it verifies the separate `exit SIGINT` cause and the exit-1 path." That test stays byte-for-byte unchanged and keeps asserting exit 1.
5. "No production change is intended; if the test shows the cancellation flag is not set on the checks that were running, fix that in scripts/check-diff.mjs so the 130 exit promised in product/specs/testing.md is real." The cancellation flag from the interrupted check must reach the exit-code decision.

## Design decisions

- Extend `scripts/check-diff.test.mjs` in place; no new test file and no new helper module.
- Use the existing `controlledRepo`, `shimEnv`, `start`, `waitFor` and `BLOCKING` helpers so the test drives the real `scripts/check-diff.mjs` CLI in a scratch git repository with shimmed children.
- Run with `--seq` so the run holds at the first check and the later checks genuinely never start; that is what produces the skipped lines requirement 3 asks for.
- Wait for the `lint-started` marker before signalling: the shared runner registers its SIGINT listener in `capture()` before it spawns the child, so this guarantees the listener exists and the default SIGINT termination cannot win.
- Send SIGINT to the `check-diff` child itself through `started.child.kill('SIGINT')`, not to a shim, so the cancellation flag the runner sets is the one under test.
- Release the blocked shim after signalling so the child can settle, and always release and await `done` in a `finally` block so a failed assertion cannot leave a child behind.
- Change production code only if the test fails because cancellation is not propagated; keep the ordinary-failure exit 1 path intact.

## Preserved behavior

1. A quiet run fails with exit 1 when a child is interrupted but the `check-diff` process itself is not. Negative assertion: the existing self-signalling-child test must not be rewritten to expect 130. Pinned by `scripts/check-diff.test.mjs`'s 'names a signal interruption with the partial log kept for searching'.
2. A quiet run with a failing check and no cancellation still exits 1. Negative assertion: the failing quiet run must not return 130 merely because a check failed. Pinned by `scripts/check-diff.test.mjs`'s 'reports one status line per check, with the retained log only on the failing line'.

## Assumptions

1. "The server Vitest project runs script tests. See `vitest.config.ts:14` (`scripts/**/*.test.mjs`)."
2. "The checkout ignores `temp/`, so retained logs never appear as working-tree changes. See `.gitignore:3` (`temp/`)."
3. "Each quiet check registers a SIGINT listener before its child starts. See `scripts/check-process.mjs:74` (`const onSigint = () => {`) and `scripts/check-process.mjs:77` (`process.on('SIGINT', onSigint)`)."
4. "The cancellation flag reaches the exit-code decision. See `scripts/check-diff.mjs:115` (`return quiet && results.some((result) => result.cancelled) ? 130 : 1;`)."

## Existing functionality

1. "`scripts/check-diff.test.mjs:15` (`start`) spawns `check-diff` with piped stdio and resolves on close with the exit code and the full stdout and stderr."
2. "`scripts/check-diff.test.mjs:29` (`waitFor`) polls a predicate at 20ms intervals while the child is still alive."
3. "`scripts/check-diff.test.mjs:47` (`controlledRepo`) builds a scratch git repo with shims under an ignored `bin/` and `node_modules/`."
4. "`scripts/check-diff.test.mjs:66` (`BLOCKING`) writes a `lint-started` marker and waits for a `release` file before failing."
5. "`scripts/check-diff.test.mjs:43` (`shimEnv`) prepends the repo's `bin` directory to PATH."
6. "`scripts/check-process.mjs:74` (`onSigint`) marks an in-flight quiet check as cancelled when its process receives SIGINT."
7. "`scripts/check-diff.mjs:115` maps a cancelled failing quiet run to exit 130."

## Implementation steps

In `scripts/check-diff.test.mjs`, add one case to the `check-diff quiet reporting` block after the existing signal-interruption test near line 251. Build the repo with `controlledRepo(BLOCKING)`, start it with `start(repo, ['--quiet', '--seq'], shimEnv(repo))`, wait for `lint-started`, then call `started.child.kill('SIGINT')`. Write the `release` file so the blocked lint shim finishes, and await `started.done`. Put the release and the awaited `done` in a `finally` block so cleanup runs even when an assertion throws. Assert `result.status === 130`, that the start line and the blank line come first, that exactly one lint failure line carries `· log:`, that `tsc - skipped` and `test:server - skipped` follow, and that the last line matches `total: <N>ms`. Assert the retained log holds the interrupted check's diagnostic. Build and verify with `$janissary/scripts/run.mjs check-diff`.

If the new case does not report 130 because the cancellation flag is not set on the check that was running, update `scripts/check-diff.mjs` so the flag from `capture()` reaches the exit-code decision at the end of `main`, without changing the exit 1 path used when no check was cancelled. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Leave the existing self-signalling-child test and the verbose reporting tests as they are. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The surface is terminal output from `check-diff --quiet`. The start line, blank line, one status line per check, and `total: <N>ms` ending keep their current form.
2. The interrupted check reports its own failure line with a retained log path; the checks that never started report `<name> - skipped` with no timing and no log path.
3. The interrupted run ends with exit status 130 instead of 1. No new text is printed for the interruption itself.
4. Ordinary quiet failures and detailed-mode output are unchanged.

## Tests

1. `scripts/check-diff.test.mjs`: a quiet `--seq` run whose own process receives SIGINT while the first check is blocked exits 130, prints the start line, one status line per selected check with the never-started checks skipped, and the `total:` line, and keeps the interrupted check's log. Ties to requirements 1–3 and 5.
2. `scripts/check-diff.test.mjs`: the existing 'names a signal interruption with the partial log kept for searching' case keeps passing unchanged. Ties to requirement 4 and preserved behavior 1.
3. `scripts/check-diff.test.mjs`: the existing quiet reporting cases keep passing, including the one that asserts exit 1 for a failing run. Ties to preserved behavior 2.

## Out of scope

- No change to verbose `check-diff` reporting, to detailed-mode exit codes, or to `check:diff --quiet` check selection.
- No production change unless the new test demonstrates the cancellation flag is missing; no refactor of the shared child-process runner.
- No edits to `help/`, `documentation/user-documentation/`, or `documentation/developer-documentation/`, and no pull request description change.
- No change to the specification: `product/specs/testing.md` already states that Ctrl+C exits 130 and that checks which never started print as skipped.

## Verification

`$janissary/scripts/run.mjs check-diff`

Read `scripts/check-diff.test.mjs` and confirm the new case sends `SIGINT` to `started.child` after `lint-started` appears, releases the shim, asserts exit 130 and the six quiet lines, and that the adjacent signal-interruption test still asserts exit 1 with `exit SIGINT` status lines. Read `scripts/check-diff.mjs` and confirm the closing exit-code line still returns 130 only for a cancelled quiet run. A missing SIGINT-to-parent, a rewritten legacy test, or an unconditional 130 fails this check.

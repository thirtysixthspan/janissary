<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add a colocated test for the quiet diff runner's Ctrl+C exit code, which is new logic with no coverage.

Existing Issue: The new quiet exit-code branch in scripts/check-diff.mjs maps a cancelled check to exit 130, but the commit's only signal test interrupts a child process and asserts exit 1, so the promised Ctrl+C behavior is never exercised. Severity: 4/10

Existing Risk: 3/10 - If the cancellation flag is not propagated or the branch is regressed, Ctrl+C would report an ordinary failure code for quiet runs and no test would catch it, leaving an interrupted agent check looking like a normal failed check.

Proposal Risk: 1/10 - A focused spawner test adds coverage without changing production behavior, and the existing child-interruption test still pins the distinct exit-1 path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "test the quiet diff runner's Ctrl+C exit code". Add a test in scripts/check-diff.test.mjs that spawns scripts/check-diff.mjs with `--quiet` using the existing controlled-repository helpers, waits until at least one check has started, sends SIGINT to the check-diff child process itself, and asserts that it exits 130 while still printing the start line, one status line per check, and the `total:` line, with any check that never started reported as skipped. Leave the existing child-interruption test in the same file untouched because it verifies the separate `exit SIGINT` cause and the exit-1 path. No production change is intended; if the test shows the cancellation flag is not set on the checks that were running, fix that in scripts/check-diff.mjs so the 130 exit promised in product/specs/testing.md is real.
